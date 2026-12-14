import express from 'express';
import fs from 'fs';
import path from 'path';
import { ROOT_DIR, getDb, initSchema, syncPayrollCashbook } from './db.mjs';
import { seedDatabase } from './seed.mjs';

const app = express();
app.use(express.json({ limit: '8mb' }));

// Initialize & auto-seed if database doesn't exist yet
seedDatabase({ force: false });
const db = getDb();
initSchema(db);

// Ensure current week has realistic mixed open-slot & full-slot shifts for live demo testing
try {
  const friEve = db.prepare('SELECT id, max_staff FROM shifts WHERE id = ?').get('CA261211T');
  if (friEve && friEve.max_staff === 4) {
    const friStaff = db.prepare("SELECT COUNT(*) as c FROM shift_assignments WHERE shift_id = 'CA261211T' AND position = 'Nhân viên'").get().c;
    if (friStaff === 2) {
      db.prepare('UPDATE shifts SET max_staff = 2 WHERE id = ?').run('CA261211T');
    }
  }
  const satEve = db.prepare('SELECT id, max_cashier, max_asst_chef FROM shifts WHERE id = ?').get('CA261212T');
  if (satEve && satEve.max_cashier === 2 && satEve.max_asst_chef === 4) {
    const satCash = db.prepare("SELECT COUNT(*) as c FROM shift_assignments WHERE shift_id = 'CA261212T' AND position = 'Thu ngân'").get().c;
    const satAsst = db.prepare("SELECT COUNT(*) as c FROM shift_assignments WHERE shift_id = 'CA261212T' AND position = 'Bếp phụ'").get().c;
    if (satCash === 1 && satAsst === 2) {
      db.prepare('UPDATE shifts SET max_cashier = 1, max_asst_chef = 2 WHERE id = ?').run('CA261212T');
    }
  }
} catch {
  // ignore
}

function nowVNDateObj() {
  return new Date(Date.now() + 7 * 3600 * 1000);
}

function nowVNDateTime() {
  const d = nowVNDateObj();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

function nowVNDate() {
  return nowVNDateTime().slice(0, 10);
}

function currentShiftInfo() {
  const d = nowVNDateObj();
  const hr = d.getUTCHours();
  const date = nowVNDate();
  const ymd = date.slice(2).replace(/-/g, '');
  const isMorning = hr < 15;
  return {
    date,
    shift_name: isMorning ? 'Sáng' : 'Tối',
    shift_id: `CA${ymd}${isMorning ? 'S' : 'T'}`,
  };
}

function genId(prefix) {
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}${Date.now().toString().slice(-6)}${rand}`;
}

function logSystem(role_code, action, result = 'Thành công') {
  try {
    db.prepare(
      'INSERT INTO system_logs (id, log_time, role_code, action, result) VALUES (?, ?, ?, ?, ?)'
    ).run(genId('LOG'), nowVNDateTime(), role_code, action, result);
  } catch {
    // ignore logging failure
  }
}

function pushNotification(target_role, notif_type, content) {
  try {
    db.prepare(
      'INSERT INTO notifications (id, created_at, target_role, notif_type, content, status) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(genId('TB'), nowVNDateTime(), target_role, notif_type, content, 'Chưa đọc');
  } catch {
    // ignore
  }
}

/**
 * Automatically unlocks pending loyalty points whose 60-minute window has elapsed.
 */
function unlockMaturePoints() {
  const nowMs = Date.now();
  const due = db
    .prepare(
      "SELECT * FROM loyalty_pending WHERE status = 'Khả dụng sau 60 phút' AND available_epoch_ms > 0 AND available_epoch_ms <= ?"
    )
    .all(nowMs);
  if (!due.length) return 0;

  db.exec('BEGIN TRANSACTION;');
  try {
    for (const row of due) {
      const cust = db.prepare('SELECT points_available FROM customers WHERE id = ?').get(row.customer_id);
      if (cust) {
        const before = Number(cust.points_available || 0);
        const after = before + Number(row.points_earned || 0);
        db.prepare('UPDATE customers SET points_available = ? WHERE id = ?').run(after, row.customer_id);
        db.prepare(
          'INSERT INTO loyalty_history (id, customer_id, tx_type, points_delta, balance_before, balance_after, recorded_at, order_id, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).run(
          genId('DIEM'),
          row.customer_id,
          'Tích điểm',
          row.points_earned,
          before,
          after,
          nowVNDateTime(),
          row.order_id,
          'Đã mở khóa sau 60 phút kể từ thanh toán (50 VNĐ = 1 điểm)'
        );
      }
      db.prepare("UPDATE loyalty_pending SET status = 'Đã cộng khả dụng' WHERE id = ?").run(row.id);
    }
    db.exec('COMMIT;');
  } catch (e) {
    db.exec('ROLLBACK;');
    console.error('unlockMaturePoints error:', e);
  }
  return due.length;
}

function attachOrderItems(orders) {
  if (!orders.length) return [];
  const ids = orders.map((o) => o.id);
  const placeholders = ids.map(() => '?').join(',');
  const items = db
    .prepare(
      `SELECT oi.*, mi.image_url, mi.category
       FROM order_items oi
       LEFT JOIN menu_items mi ON mi.id = oi.menu_item_id
       WHERE oi.order_id IN (${placeholders})`
    )
    .all(...ids);
  const byOrder = {};
  for (const it of items) {
    if (!byOrder[it.order_id]) byOrder[it.order_id] = [];
    byOrder[it.order_id].push(it);
  }
  return orders.map((o) => ({ ...o, items: byOrder[o.id] || [] }));
}

function deductInventoryForOrder(orderId) {
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);
  for (const item of items) {
    const recs = db.prepare('SELECT * FROM recipes WHERE menu_item_id = ?').all(item.menu_item_id);
    for (const rec of recs) {
      const deductQty = +(Number(rec.qty_per_serving || 0) * Number(item.qty || 1)).toFixed(2);
      if (deductQty <= 0) continue;
      const ing = db.prepare('SELECT * FROM ingredients WHERE id = ?').get(rec.ingredient_id);
      if (!ing) continue;
      const newStock = Math.max(0, +(Number(ing.current_stock || 0) - deductQty).toFixed(2));
      const newVal = Math.round(newStock * Number(ing.unit_cost || 0));
      let alert = 'Đủ hàng';
      if (newStock <= 0) alert = 'Hết hàng';
      else if (ing.min_stock > 0 && newStock <= ing.min_stock) alert = 'Sắp hết';
      else if (ing.forecast_7d_need > newStock) alert = 'Cần nhập tuần tới';

      db.prepare(
        'UPDATE ingredients SET current_stock = ?, stock_value = ?, alert_status = ? WHERE id = ?'
      ).run(newStock, newVal, alert, ing.id);

      db.prepare(
        'INSERT INTO inventory_logs (id, date, ingredient_id, ingredient_name, tx_type, qty_delta, unit, unit_cost, stock_after, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        genId('KN'),
        nowVNDate(),
        ing.id,
        ing.name,
        'Xuất dùng theo công thức',
        -deductQty,
        ing.unit,
        ing.unit_cost,
        newStock,
        `Tự động trừ theo đơn #${orderId} (${item.menu_item_name} x${item.qty})`
      );
    }
  }
}

// ==========================================
// 1. AUTH & BOOTSTRAP
// ==========================================
app.post('/api/auth/login', (req, res) => {
  unlockMaturePoints();
  const rawUser = String(req.body?.username || '').trim();
  const rawPass = String(req.body?.password || '').trim();

  if (!rawUser || !rawPass) {
    return res.status(400).json({ error: 'Vui lòng nhập tên đăng nhập và mật khẩu.' });
  }

  const acc = db
    .prepare('SELECT * FROM accounts WHERE LOWER(username) = LOWER(?)')
    .get(rawUser);

  if (acc) {
    if (acc.password !== rawPass) {
      return res.status(401).json({ error: 'Mật khẩu không chính xác.' });
    }
    const profiles = db
      .prepare('SELECT * FROM employees WHERE LOWER(account_username) = LOWER(?) ORDER BY id')
      .all(acc.username);
    let defaultCustomer = null;
    if (acc.role_code === 'CUSTOMER') {
      defaultCustomer = db.prepare("SELECT * FROM customers WHERE id = 'KH001'").get();
    }
    const perms = db
      .prepare("SELECT * FROM permissions WHERE role_group = ? OR (? = 'KITCHEN' AND role_group IN ('Đầu bếp', 'Bếp chính', 'Bếp phụ'))")
      .all(acc.role_name, acc.role_code);

    logSystem(acc.role_code, `Đăng nhập tài khoản ${acc.username}`);
    return res.json({
      account: {
        id: acc.id,
        username: acc.username,
        role_code: acc.role_code,
        role_name: acc.role_name,
        note: acc.note,
      },
      profiles,
      activeProfile: profiles[0] || null,
      customer: defaultCustomer,
      permissions: perms,
    });
  }

  // Also allow customer login by Customer ID (KH001..KH080) or phone (0901000001) with password 123
  const cust = db
    .prepare('SELECT * FROM customers WHERE LOWER(id) = LOWER(?) OR phone = ?')
    .get(rawUser, rawUser);
  if (cust && rawPass === '123') {
    return res.json({
      account: {
        id: cust.id,
        username: cust.id,
        role_code: 'CUSTOMER',
        role_name: 'Khách hàng',
        note: `Thành viên ${cust.name}`,
      },
      profiles: [],
      activeProfile: null,
      customer: cust,
      permissions: db.prepare("SELECT * FROM permissions WHERE role_group = 'Khách hàng'").all(),
    });
  }

  return res.status(401).json({ error: 'Tài khoản không tồn tại hoặc thông tin chưa đúng.' });
});

app.get('/api/bootstrap', (req, res) => {
  unlockMaturePoints();
  const settingsRows = db.prepare('SELECT * FROM settings').all();
  const settings = {};
  for (const r of settingsRows) settings[r.key] = r.value;

  const menu = db.prepare('SELECT * FROM menu_items ORDER BY id').all();
  const recipes = db.prepare('SELECT * FROM recipes ORDER BY menu_item_id, id').all();
  const recipesByDish = {};
  for (const rec of recipes) {
    if (!recipesByDish[rec.menu_item_id]) recipesByDish[rec.menu_item_id] = [];
    recipesByDish[rec.menu_item_id].push(rec);
  }
  const reviewAggRows = db
    .prepare('SELECT menu_item_id, ROUND(AVG(rating), 1) as avg_rating, COUNT(*) as review_count FROM dish_reviews GROUP BY menu_item_id')
    .all();
  const reviewAggByDish = Object.fromEntries(
    reviewAggRows.map((r) => [r.menu_item_id, { avg_rating: Number(r.avg_rating || 0), review_count: Number(r.review_count || 0) }])
  );
  const menuWithRecipes = menu.map((m) => ({
    ...m,
    recipes: recipesByDish[m.id] || [],
    avg_rating: reviewAggByDish[m.id]?.avg_rating || 0,
    review_count: reviewAggByDish[m.id]?.review_count || 0,
  }));

  const tables = db.prepare('SELECT * FROM dining_tables ORDER BY id').all();
  const openOrders = db
    .prepare("SELECT * FROM orders WHERE date >= '2026-12-06' AND order_status NOT IN ('Hoàn thành', 'Đã hủy') ORDER BY created_at DESC")
    .all();
  const openByTable = {};
  for (const o of openOrders) {
    if (o.table_id && !openByTable[o.table_id]) openByTable[o.table_id] = o;
  }
  const tablesWithState = tables.map((t) => ({
    ...t,
    active_order: openByTable[t.id] || null,
    occupancy_state: openByTable[t.id]
      ? openByTable[t.id].order_status === 'Chờ nhân viên xác nhận'
        ? 'Chờ xác nhận'
        : 'Đang phục vụ'
      : t.clean_status === 'Cần dọn'
      ? 'Cần dọn'
      : 'Trống',
  }));

  const vouchers = db.prepare("SELECT * FROM vouchers WHERE status = 'Đang hoạt động'").all();
  const accounts = db
    .prepare('SELECT id, username, role_code, role_name, note FROM accounts ORDER BY id')
    .all();
  const employees = db.prepare('SELECT * FROM employees ORDER BY id').all();
  const suppliers = db.prepare('SELECT * FROM suppliers ORDER BY id').all();
  const permissions = db.prepare('SELECT * FROM permissions').all();

  res.json({
    settings,
    settingsRows,
    menu: menuWithRecipes,
    tables: tablesWithState,
    vouchers,
    accounts,
    employees,
    suppliers,
    permissions,
    serverTime: nowVNDateTime(),
  });
});

// ==========================================
// 2. CUSTOMER & LOYALTY / VOUCHERS / CALLS
// ==========================================
app.get('/api/customers', (req, res) => {
  unlockMaturePoints();
  const q = String(req.query.q || '').trim();
  let rows;
  if (q) {
    rows = db
      .prepare(
        'SELECT * FROM customers WHERE id LIKE ? OR name LIKE ? OR phone LIKE ? ORDER BY monetary_vnd DESC LIMIT 100'
      )
      .all(`%${q}%`, `%${q}%`, `%${q}%`);
  } else {
    rows = db.prepare('SELECT * FROM customers ORDER BY id ASC').all();
  }
  res.json({ customers: rows });
});

app.get('/api/customers/:id', (req, res) => {
  unlockMaturePoints();
  const cust = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);
  if (!cust) return res.status(404).json({ error: 'Không tìm thấy khách hàng.' });

  const pending = db
    .prepare(
      "SELECT * FROM loyalty_pending WHERE customer_id = ? AND status = 'Khả dụng sau 60 phút' ORDER BY id DESC"
    )
    .all(cust.id)
    .map((p) => ({
      ...p,
      seconds_remaining: Math.max(0, Math.ceil((Number(p.available_epoch_ms || 0) - Date.now()) / 1000)),
    }));

  const history = db
    .prepare('SELECT * FROM loyalty_history WHERE customer_id = ? ORDER BY recorded_at DESC LIMIT 30')
    .all(cust.id);

  const recentOrdersRaw = db
    .prepare('SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC LIMIT 15')
    .all(cust.id);
  const recentOrders = attachOrderItems(recentOrdersRaw);

  const activeCalls = db
    .prepare('SELECT * FROM staff_calls WHERE customer_id = ? ORDER BY called_at DESC LIMIT 10')
    .all(cust.id);

  res.json({
    customer: cust,
    pending_points: pending,
    pending_points_total: pending.reduce((acc, r) => acc + Number(r.points_earned || 0), 0),
    loyalty_history: history,
    orders: recentOrders,
    staff_calls: activeCalls,
  });
});

app.post('/api/customers/:id/fast-forward-points', (req, res) => {
  const custId = req.params.id;
  db.prepare(
    "UPDATE loyalty_pending SET available_epoch_ms = ? WHERE customer_id = ? AND status = 'Khả dụng sau 60 phút'"
  ).run(Date.now() - 1000, custId);
  const unlocked = unlockMaturePoints();
  res.json({ unlocked });
});

function getTaxAndFeeRates() {
  const rows = db
    .prepare("SELECT key, value FROM settings WHERE key IN ('Phí dịch vụ (%)', 'Thuế VAT (%)')")
    .all();
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const rawVat = map['Thuế VAT (%)'] !== undefined ? Number(map['Thuế VAT (%)']) : 8;
  const rawSvc = map['Phí dịch vụ (%)'] !== undefined ? Number(map['Phí dịch vụ (%)']) : 2;
  const vatRate = Number.isFinite(rawVat) ? Math.max(0, Math.min(20, rawVat)) : 8;
  const serviceFeeRate = Number.isFinite(rawSvc) ? Math.max(0, Math.min(20, rawSvc)) : 2;
  return { serviceFeeRate, vatRate };
}

function validateAndComputeDiscounts({ subtotal, voucher_code, points_used, customer_id }) {
  let vDiscount = 0;
  let validVoucherCode = '';
  if (voucher_code) {
    const v = db
      .prepare("SELECT * FROM vouchers WHERE UPPER(code) = UPPER(?) AND status = 'Đang hoạt động'")
      .get(String(voucher_code).trim());
    if (!v) {
      throw new Error(`Mã voucher "${voucher_code}" không tồn tại hoặc đã hết hạn.`);
    }
    if (subtotal < Number(v.min_order_value || 0)) {
      throw new Error(
        `Mã ${v.code} yêu cầu đơn tối thiểu ${Number(v.min_order_value).toLocaleString('vi-VN')} đ.`
      );
    }
    if (Number(v.used_count || 0) >= Number(v.max_uses || 1000)) {
      throw new Error(`Mã ${v.code} đã hết lượt sử dụng.`);
    }
    vDiscount = Number(v.discount_value || 0);
    validVoucherCode = v.code;
  }

  let pts = Math.max(0, Math.floor(Number(points_used || 0)));
  if (pts > 0) {
    if (!customer_id) throw new Error('Cần đăng nhập thành viên để sử dụng điểm tích lũy.');
    const cust = db.prepare('SELECT * FROM customers WHERE id = ?').get(customer_id);
    if (!cust) throw new Error('Không tìm thấy tài khoản thành viên.');
    if (pts > Number(cust.points_available || 0)) {
      throw new Error(`Số điểm khả dụng không đủ (hiện có ${cust.points_available} điểm). Điểm mới chỉ khả dụng sau 60 phút.`);
    }
    const maxApplicable = Math.max(0, subtotal - vDiscount);
    if (pts > maxApplicable) pts = maxApplicable;
  }

  const taxableBase = Math.max(0, subtotal - vDiscount - pts);
  const { serviceFeeRate, vatRate } = getTaxAndFeeRates();
  const vatAmount = Math.round((taxableBase * vatRate) / 100);
  const serviceFeeAmount = Math.round((taxableBase * serviceFeeRate) / 100);
  const payable = taxableBase + vatAmount + serviceFeeAmount;
  return {
    validVoucherCode,
    vDiscount,
    pts,
    taxableBase,
    serviceFeeRate,
    serviceFeeAmount,
    vatRate,
    vatAmount,
    payable,
  };
}

app.post('/api/orders/customer-request', (req, res) => {
  unlockMaturePoints();
  const {
    table_id = 'B01',
    channel = 'Tại quán',
    customer_id = '',
    items = [],
    voucher_code = '',
    points_used = 0,
    note = '',
  } = req.body || {};

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Giỏ hàng đang trống. Vui lòng chọn ít nhất 1 món.' });
  }

  try {
    let subtotal = 0;
    let estCost = 0;
    const normalizedItems = [];
    for (const it of items) {
      const m = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(it.menu_item_id);
      if (!m) throw new Error(`Không tìm thấy món ${it.menu_item_id}`);
      const qty = Math.max(1, Number(it.qty || 1));
      const lineTotal = qty * Number(m.price);
      const lineCost = qty * Number(m.cost || 0);
      subtotal += lineTotal;
      estCost += lineCost;
      normalizedItems.push({
        menu_item_id: m.id,
        menu_item_name: m.name,
        qty,
        unit_price: Number(m.price),
        line_total: lineTotal,
        unit_cost: Number(m.cost || 0),
        line_cost: lineCost,
        item_note: String(it.item_note || '').trim(),
      });
    }

    const {
      validVoucherCode,
      vDiscount,
      pts,
      taxableBase,
      serviceFeeRate,
      serviceFeeAmount,
      vatRate,
      vatAmount,
      payable,
    } = validateAndComputeDiscounts({
      subtotal,
      voucher_code,
      points_used,
      customer_id,
    });

    const sh = currentShiftInfo();
    const orderId = genId('DH');
    const createdAt = nowVNDateTime();

    db.exec('BEGIN TRANSACTION;');
    try {
      db.prepare(`
        INSERT INTO orders (
          id, date, created_at, shift_id, shift_name, channel, table_id, customer_id,
          staff_id, cashier_id, order_status, payment_status, payment_method, payment_timing,
          subtotal, voucher_code, voucher_discount, points_used, points_discount,
          service_fee_rate, service_fee_amount, vat_rate, vat_amount,
          payable_amount, actual_received, estimated_cost, estimated_profit,
          kds_status, kds_started_at, kds_completed_at, head_chef_id, asst_chef_id, note
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        orderId,
        sh.date,
        createdAt,
        sh.shift_id,
        sh.shift_name,
        channel,
        channel === 'Tại quán' ? table_id : '',
        customer_id || '',
        '',
        '',
        'Chờ nhân viên xác nhận',
        'Chưa thanh toán',
        '',
        '',
        subtotal,
        validVoucherCode,
        vDiscount,
        pts,
        pts,
        serviceFeeRate,
        serviceFeeAmount,
        vatRate,
        vatAmount,
        payable,
        0,
        estCost,
        taxableBase + serviceFeeAmount - estCost,
        'Chưa gửi bếp',
        '',
        '',
        '',
        '',
        String(note || '').trim()
      );

      const insItem = db.prepare(`
        INSERT INTO order_items (id, order_id, menu_item_id, menu_item_name, qty, unit_price, line_total, unit_cost, line_cost, item_note)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      normalizedItems.forEach((ni, idx) => {
        insItem.run(
          `${orderId}_${idx + 1}`,
          orderId,
          ni.menu_item_id,
          ni.menu_item_name,
          ni.qty,
          ni.unit_price,
          ni.line_total,
          ni.unit_cost,
          ni.line_cost,
          ni.item_note
        );
      });

      if (validVoucherCode) {
        db.prepare('UPDATE vouchers SET used_count = used_count + 1 WHERE code = ?').run(validVoucherCode);
        db.prepare(
          'INSERT INTO voucher_usages (id, order_id, customer_id, voucher_code, discount_amount, used_date, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
        ).run(genId('SDVC'), orderId, customer_id || 'GUEST', validVoucherCode, vDiscount, sh.date, 'Đã sử dụng');
      }

      if (pts > 0 && customer_id) {
        const cust = db.prepare('SELECT points_available FROM customers WHERE id = ?').get(customer_id);
        const before = Number(cust.points_available || 0);
        const after = Math.max(0, before - pts);
        db.prepare('UPDATE customers SET points_available = ? WHERE id = ?').run(after, customer_id);
        db.prepare(
          'INSERT INTO loyalty_history (id, customer_id, tx_type, points_delta, balance_before, balance_after, recorded_at, order_id, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).run(
          genId('DIEM'),
          customer_id,
          'Dùng điểm',
          -pts,
          before,
          after,
          createdAt,
          orderId,
          `Sử dụng ${pts} điểm cũ (1 điểm = 1 VNĐ) cho đơn #${orderId}`
        );
      }

      // Also create a staff call notification so waiter sees the table calling immediately
      db.prepare(
        'INSERT INTO staff_calls (id, order_id, table_id, customer_id, staff_id, called_at, content, status, resolution) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        genId('CALL'),
        orderId,
        channel === 'Tại quán' ? table_id : '',
        customer_id || '',
        '',
        createdAt,
        `Yêu cầu xác nhận đơn mới #${orderId} (${normalizedItems.length} món)`,
        'Đang xử lý',
        'Chờ nhân viên tiếp nhận'
      );

      pushNotification(
        'STAFF',
        'Đơn hàng mới từ khách',
        `Khách ${channel === 'Tại quán' ? `bàn ${table_id}` : channel} gửi yêu cầu đơn #${orderId} (${payable.toLocaleString('vi-VN')} đ)`
      );
      logSystem('CUSTOMER', `Tạo yêu cầu đặt món #${orderId}`);
      db.exec('COMMIT;');
    } catch (innerErr) {
      db.exec('ROLLBACK;');
      throw innerErr;
    }

    const created = attachOrderItems([db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId)])[0];
    res.json({ order: created });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/staff-calls', (req, res) => {
  const { table_id = 'B01', customer_id = '', order_id = '', content = 'Gọi nhân viên hỗ trợ tại bàn' } = req.body || {};
  const id = genId('CALL');
  const calledAt = nowVNDateTime();
  db.prepare(
    'INSERT INTO staff_calls (id, order_id, table_id, customer_id, staff_id, called_at, content, status, resolution) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(id, order_id, table_id, customer_id, '', calledAt, content, 'Đang xử lý', 'Chờ nhân viên tiếp nhận');

  pushNotification('STAFF', 'Yêu cầu gọi nhân viên', `Bàn ${table_id || 'Khách'}: ${content}`);
  res.json({ call: db.prepare('SELECT * FROM staff_calls WHERE id = ?').get(id) });
});

// ==========================================
// 3. STAFF (NHÂN VIÊN) POS & TABLE WORKFLOW
// ==========================================
app.get('/api/staff/overview', (req, res) => {
  unlockMaturePoints();
  const staffId = String(req.query.staff_id || 'NV003');
  const scope = String(req.query.scope || 'active');
  const dateFilter = scope === 'all' ? '' : "AND date >= '2026-12-06'";

  const openOrdersRaw = db
    .prepare(`SELECT * FROM orders WHERE order_status NOT IN ('Hoàn thành', 'Đã hủy') ${dateFilter} ORDER BY created_at DESC`)
    .all();
  const openOrders = attachOrderItems(openOrdersRaw);

  const backlogOpenCount = db
    .prepare("SELECT COUNT(*) as c FROM orders WHERE date < '2026-12-06' AND order_status NOT IN ('Hoàn thành', 'Đã hủy')")
    .get().c;

  const recentCompletedRaw = db
    .prepare("SELECT * FROM orders WHERE order_status IN ('Hoàn thành', 'Đã hủy') ORDER BY created_at DESC LIMIT 25")
    .all();
  const recentCompleted = attachOrderItems(recentCompletedRaw);

  const tables = db.prepare('SELECT * FROM dining_tables ORDER BY id').all();
  // Floor plan always reflects active shift orders (date >= 2026-12-06)
  const liveFloorOrders = scope === 'active'
    ? openOrders
    : attachOrderItems(
        db
          .prepare("SELECT * FROM orders WHERE date >= '2026-12-06' AND order_status NOT IN ('Hoàn thành', 'Đã hủy') ORDER BY created_at DESC")
          .all()
      );
  const openByTable = {};
  for (const o of liveFloorOrders) {
    if (o.table_id && !openByTable[o.table_id]) openByTable[o.table_id] = o;
  }
  const tablesWithState = tables.map((t) => ({
    ...t,
    active_order: openByTable[t.id] || null,
    occupancy_state: openByTable[t.id]
      ? openByTable[t.id].order_status === 'Chờ nhân viên xác nhận'
        ? 'Chờ xác nhận'
        : 'Đang phục vụ'
      : t.clean_status === 'Cần dọn'
      ? 'Cần dọn'
      : 'Trống',
  }));

  const calls = db
    .prepare("SELECT * FROM staff_calls WHERE substr(called_at, 1, 10) >= '2026-12-06' OR status = 'Đang xử lý' ORDER BY CASE WHEN status = 'Đang xử lý' THEN 0 ELSE 1 END, called_at DESC LIMIT 30")
    .all();

  const weekSchedule = db
    .prepare(
      "SELECT * FROM shift_assignments WHERE employee_id = ? AND date >= '2026-12-07' AND date <= '2026-12-13' ORDER BY date ASC"
    )
    .all(staffId);

  const personalRequests = db
    .prepare('SELECT * FROM shift_requests WHERE employee_id = ? ORDER BY created_at DESC LIMIT 20')
    .all(staffId);

  const personalHistory = attachOrderItems(
    db.prepare('SELECT * FROM orders WHERE staff_id = ? ORDER BY created_at DESC LIMIT 30').all(staffId)
  );

  const waitingConfirmCount = openOrders.filter((o) => o.order_status === 'Chờ nhân viên xác nhận').length;
  const kitchenTrackedOrders = openOrders.filter((o) => o.kds_status !== 'Chưa gửi bếp');
  const servingCount = kitchenTrackedOrders.length;
  const activeCallCount = calls.filter((c) => c.status === 'Đang xử lý').length;
  const waitingPayOrders = openOrders.filter(
    (o) => o.payment_status !== 'Đã thanh toán' && o.order_status !== 'Chờ nhân viên xác nhận'
  );

  res.json({
    scope,
    backlogOpenCount,
    kpis: {
      waitingConfirmCount,
      servingCount,
      activeCallCount,
      waitingPaymentCount: waitingPayOrders.length,
      waitingPaymentAmount: waitingPayOrders.reduce((s, o) => s + Number(o.payable_amount || 0), 0),
      totalOpenOrders: openOrders.length,
    },
    tables: tablesWithState,
    openOrders,
    recentCompleted,
    calls,
    weekSchedule,
    personalRequests,
    personalHistory,
  });
});

// Staff directly creates a POS order
app.post('/api/orders/pos', (req, res) => {
  unlockMaturePoints();
  const {
    table_id = 'B01',
    channel = 'Tại quán',
    customer_id = '',
    staff_id = 'NV003',
    items = [],
    voucher_code = '',
    points_used = 0,
    payment_timing = 'Sau khi bếp hoàn thành',
    payment_method = 'Tiền mặt',
    send_to_kitchen = true,
    note = '',
  } = req.body || {};

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Vui lòng chọn ít nhất 1 món ăn vào đơn POS.' });
  }

  try {
    let subtotal = 0;
    let estCost = 0;
    const normalizedItems = [];
    for (const it of items) {
      const m = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(it.menu_item_id);
      if (!m) throw new Error(`Món ${it.menu_item_id} không tồn tại.`);
      const qty = Math.max(1, Number(it.qty || 1));
      subtotal += qty * Number(m.price);
      estCost += qty * Number(m.cost || 0);
      normalizedItems.push({
        menu_item_id: m.id,
        menu_item_name: m.name,
        qty,
        unit_price: Number(m.price),
        line_total: qty * Number(m.price),
        unit_cost: Number(m.cost || 0),
        line_cost: qty * Number(m.cost || 0),
        item_note: String(it.item_note || '').trim(),
      });
    }

    const {
      validVoucherCode,
      vDiscount,
      pts,
      taxableBase,
      serviceFeeRate,
      serviceFeeAmount,
      vatRate,
      vatAmount,
      payable,
    } = validateAndComputeDiscounts({
      subtotal,
      voucher_code,
      points_used,
      customer_id,
    });

    const sh = currentShiftInfo();
    const orderId = genId('DH');
    const createdAt = nowVNDateTime();
    const payBefore = payment_timing === 'Trước khi bếp chế biến';

    let orderStatus = 'Chờ thanh toán';
    let payStatus = payBefore ? 'Chờ thanh toán' : 'Chưa thanh toán';
    let kdsStatus = 'Chưa gửi bếp';

    if (send_to_kitchen && !payBefore) {
      orderStatus = 'Đang chế biến';
      kdsStatus = 'Đơn mới';
    }

    db.exec('BEGIN TRANSACTION;');
    try {
      db.prepare(`
        INSERT INTO orders (
          id, date, created_at, shift_id, shift_name, channel, table_id, customer_id,
          staff_id, cashier_id, order_status, payment_status, payment_method, payment_timing,
          subtotal, voucher_code, voucher_discount, points_used, points_discount,
          service_fee_rate, service_fee_amount, vat_rate, vat_amount,
          payable_amount, actual_received, estimated_cost, estimated_profit,
          kds_status, kds_started_at, kds_completed_at, head_chef_id, asst_chef_id, note
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        orderId,
        sh.date,
        createdAt,
        sh.shift_id,
        sh.shift_name,
        channel,
        channel === 'Tại quán' ? table_id : '',
        customer_id || '',
        staff_id,
        '',
        orderStatus,
        payStatus,
        payment_method,
        payment_timing,
        subtotal,
        validVoucherCode,
        vDiscount,
        pts,
        pts,
        serviceFeeRate,
        serviceFeeAmount,
        vatRate,
        vatAmount,
        payable,
        0,
        estCost,
        taxableBase + serviceFeeAmount - estCost,
        kdsStatus,
        '',
        '',
        sh.shift_name === 'Sáng' ? 'BP001' : 'BP002',
        sh.shift_name === 'Sáng' ? 'BA001' : 'BA003',
        String(note || '').trim()
      );

      const insItem = db.prepare(`
        INSERT INTO order_items (id, order_id, menu_item_id, menu_item_name, qty, unit_price, line_total, unit_cost, line_cost, item_note)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      normalizedItems.forEach((ni, idx) => {
        insItem.run(
          `${orderId}_${idx + 1}`,
          orderId,
          ni.menu_item_id,
          ni.menu_item_name,
          ni.qty,
          ni.unit_price,
          ni.line_total,
          ni.unit_cost,
          ni.line_cost,
          ni.item_note
        );
      });

      if (validVoucherCode) {
        db.prepare('UPDATE vouchers SET used_count = used_count + 1 WHERE code = ?').run(validVoucherCode);
        db.prepare(
          'INSERT INTO voucher_usages (id, order_id, customer_id, voucher_code, discount_amount, used_date, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
        ).run(genId('SDVC'), orderId, customer_id || 'GUEST', validVoucherCode, vDiscount, sh.date, 'Đã sử dụng');
      }

      if (pts > 0 && customer_id) {
        const cust = db.prepare('SELECT points_available FROM customers WHERE id = ?').get(customer_id);
        const before = Number(cust.points_available || 0);
        const after = Math.max(0, before - pts);
        db.prepare('UPDATE customers SET points_available = ? WHERE id = ?').run(after, customer_id);
        db.prepare(
          'INSERT INTO loyalty_history (id, customer_id, tx_type, points_delta, balance_before, balance_after, recorded_at, order_id, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).run(genId('DIEM'), customer_id, 'Dùng điểm', -pts, before, after, createdAt, orderId, `Dùng ${pts} điểm cho đơn POS #${orderId}`);
      }

      if (kdsStatus === 'Đơn mới') {
        db.prepare(
          'INSERT INTO kds_tickets (id, order_id, shift_id, head_chef_id, asst_chef_id, received_at, started_at, completed_at, kds_status, staff_notify) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).run(
          genId('BE'),
          orderId,
          sh.shift_id,
          sh.shift_name === 'Sáng' ? 'BP001' : 'BP002',
          sh.shift_name === 'Sáng' ? 'BA001' : 'BA003',
          createdAt,
          '',
          '',
          'Đơn mới',
          'Chờ chế biến'
        );
        deductInventoryForOrder(orderId);
        pushNotification('KITCHEN', 'Đơn hàng mới vào Bếp', `Đơn #${orderId} (${channel === 'Tại quán' ? `Bàn ${table_id}` : channel}) đã gửi xuống Bếp`);
      }

      if (payBefore) {
        pushNotification('CASHIER', 'Đơn chờ xác nhận thanh toán', `Nhân viên ${staff_id} chuyển đơn #${orderId} (${payable.toLocaleString('vi-VN')} đ - ${payment_method}) chờ Thu ngân xác nhận`);
      }

      logSystem('STAFF', `Nhập đơn POS #${orderId} (${staff_id})`);
      db.exec('COMMIT;');
    } catch (inner) {
      db.exec('ROLLBACK;');
      throw inner;
    }

    const created = attachOrderItems([db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId)])[0];
    res.json({ order: created });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Staff confirms Customer order into official POS
app.patch('/api/orders/:id/confirm', (req, res) => {
  const orderId = req.params.id;
  const {
    staff_id = 'NV003',
    payment_timing = 'Trước khi bếp chế biến',
    payment_method = 'QR',
    send_to_kitchen = false,
  } = req.body || {};

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });

  const sh = currentShiftInfo();
  const payBefore = payment_timing === 'Trước khi bếp chế biến';
  const nextPayStatus = payBefore ? 'Chờ thanh toán' : order.payment_status;
  let nextOrderStatus = payBefore ? 'Chờ thanh toán' : 'Đang chế biến';
  let nextKdsStatus = order.kds_status;

  db.exec('BEGIN TRANSACTION;');
  try {
    if (!payBefore || send_to_kitchen) {
      nextOrderStatus = 'Đang chế biến';
      nextKdsStatus = 'Đơn mới';
    }

    db.prepare(`
      UPDATE orders
      SET staff_id = ?, order_status = ?, payment_status = ?, payment_method = ?, payment_timing = ?,
          kds_status = ?, head_chef_id = COALESCE(NULLIF(head_chef_id,''), ?), asst_chef_id = COALESCE(NULLIF(asst_chef_id,''), ?)
      WHERE id = ?
    `).run(
      staff_id,
      nextOrderStatus,
      nextPayStatus,
      payment_method,
      payment_timing,
      nextKdsStatus,
      sh.shift_name === 'Sáng' ? 'BP001' : 'BP002',
      sh.shift_name === 'Sáng' ? 'BA001' : 'BA003',
      orderId
    );

    // Resolve related staff call
    db.prepare(
      "UPDATE staff_calls SET status = 'Đã xử lý', staff_id = ?, resolution = 'Đã xác nhận và nhập POS' WHERE order_id = ? AND status = 'Đang xử lý'"
    ).run(staff_id, orderId);

    if (nextKdsStatus === 'Đơn mới' && order.kds_status === 'Chưa gửi bếp') {
      db.prepare(
        'INSERT INTO kds_tickets (id, order_id, shift_id, head_chef_id, asst_chef_id, received_at, started_at, completed_at, kds_status, staff_notify) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        genId('BE'),
        orderId,
        order.shift_id || sh.shift_id,
        sh.shift_name === 'Sáng' ? 'BP001' : 'BP002',
        sh.shift_name === 'Sáng' ? 'BA001' : 'BA003',
        nowVNDateTime(),
        '',
        '',
        'Đơn mới',
        'Chờ chế biến'
      );
      deductInventoryForOrder(orderId);
      pushNotification('KITCHEN', 'Đơn mới vào Bếp', `Đơn #${orderId} đã được Nhân viên xác nhận và gửi Bếp`);
    }

    if (payBefore) {
      pushNotification(
        'CASHIER',
        'Yêu cầu xác nhận thanh toán',
        `Đơn #${orderId} (${Number(order.payable_amount).toLocaleString('vi-VN')} đ - ${payment_method}) chờ Thu ngân xác nhận`
      );
    }

    logSystem('STAFF', `Xác nhận đơn khách #${orderId} vào POS`);
    db.exec('COMMIT;');
  } catch (e) {
    db.exec('ROLLBACK;');
    return res.status(500).json({ error: e.message });
  }

  const updated = attachOrderItems([db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId)])[0];
  res.json({ order: updated });
});

// Staff sends payment request to Cashier
app.patch('/api/orders/:id/request-payment', (req, res) => {
  const orderId = req.params.id;
  const { payment_method = 'Tiền mặt', staff_id = 'NV003' } = req.body || {};
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });

  db.prepare(
    "UPDATE orders SET payment_status = 'Chờ thanh toán', payment_method = ?, order_status = CASE WHEN kds_status = 'Hoàn thành' OR kds_status = 'Chưa gửi bếp' THEN 'Chờ thanh toán' ELSE order_status END, staff_id = COALESCE(NULLIF(staff_id,''), ?) WHERE id = ?"
  ).run(payment_method, staff_id, orderId);

  pushNotification(
    'CASHIER',
    'Đơn chờ xác nhận thanh toán',
    `Nhân viên ${staff_id} gửi yêu cầu thanh toán ${payment_method} cho đơn #${orderId} (${Number(order.payable_amount).toLocaleString('vi-VN')} đ)`
  );
  const updated = attachOrderItems([db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId)])[0];
  res.json({ order: updated });
});

// Staff sends order to Kitchen KDS
app.patch('/api/orders/:id/send-kitchen', (req, res) => {
  const orderId = req.params.id;
  const { staff_id = 'NV003' } = req.body || {};
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });

  if (order.kds_status !== 'Chưa gửi bếp') {
    return res.status(400).json({ error: 'Đơn hàng này đã được gửi xuống Bếp trước đó.' });
  }

  const sh = currentShiftInfo();
  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(
      "UPDATE orders SET order_status = 'Đang chế biến', kds_status = 'Đơn mới', staff_id = COALESCE(NULLIF(staff_id,''), ?) WHERE id = ?"
    ).run(staff_id, orderId);

    db.prepare(
      'INSERT INTO kds_tickets (id, order_id, shift_id, head_chef_id, asst_chef_id, received_at, started_at, completed_at, kds_status, staff_notify) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      genId('BE'),
      orderId,
      order.shift_id || sh.shift_id,
      sh.shift_name === 'Sáng' ? 'BP001' : 'BP002',
      sh.shift_name === 'Sáng' ? 'BA001' : 'BA003',
      nowVNDateTime(),
      '',
      '',
      'Đơn mới',
      'Chờ chế biến'
    );

    deductInventoryForOrder(orderId);
    pushNotification('KITCHEN', 'Đơn hàng mới từ POS', `Nhân viên ${staff_id} gửi đơn #${orderId} xuống Bếp`);
    logSystem('STAFF', `Gửi đơn #${orderId} xuống Bếp KDS`);
    db.exec('COMMIT;');
  } catch (e) {
    db.exec('ROLLBACK;');
    return res.status(500).json({ error: e.message });
  }

  const updated = attachOrderItems([db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId)])[0];
  res.json({ order: updated });
});

// Staff serves completed kitchen dishes to customer
app.patch('/api/orders/:id/serve', (req, res) => {
  const orderId = req.params.id;
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });

  const isPaid = order.payment_status === 'Đã thanh toán';
  const nextStatus = isPaid ? 'Hoàn thành' : 'Chờ thanh toán';
  const nextPayStatus = isPaid ? 'Đã thanh toán' : 'Chờ thanh toán';

  db.prepare(
    'UPDATE orders SET order_status = ?, payment_status = ? WHERE id = ?'
  ).run(nextStatus, nextPayStatus, orderId);

  if (isPaid && order.table_id) {
    db.prepare("UPDATE dining_tables SET clean_status = 'Cần dọn' WHERE id = ?").run(order.table_id);
  }
  if (!isPaid) {
    pushNotification('CASHIER', 'Khách dùng bữa xong - chờ thanh toán', `Đơn #${orderId} đã phục vụ món, chờ xác nhận thanh toán`);
  }
  logSystem('STAFF', `Phục vụ món đơn #${orderId} -> ${nextStatus}`);

  const updated = attachOrderItems([db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId)])[0];
  res.json({ order: updated });
});

// Cancel an unpaid order (refunding points if reserved)
app.patch('/api/orders/:id/cancel', (req, res) => {
  const orderId = req.params.id;
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
  if (order.payment_status === 'Đã thanh toán') {
    return res.status(400).json({ error: 'Không thể hủy đơn đã thanh toán.' });
  }

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(
      "UPDATE orders SET order_status = 'Đã hủy', payment_status = 'Không phát sinh' WHERE id = ?"
    ).run(orderId);

    if (order.voucher_code) {
      db.prepare('UPDATE vouchers SET used_count = MAX(0, used_count - 1) WHERE code = ?').run(order.voucher_code);
      db.prepare("UPDATE voucher_usages SET status = 'Đã hoàn' WHERE order_id = ?").run(orderId);
    }

    db.prepare(
      "UPDATE staff_calls SET status = 'Đã xử lý', resolution = 'Đơn hàng đã hủy' WHERE order_id = ? AND status = 'Đang xử lý'"
    ).run(orderId);

    if (order.points_used > 0 && order.customer_id) {
      const cust = db.prepare('SELECT points_available FROM customers WHERE id = ?').get(order.customer_id);
      if (cust) {
        const before = Number(cust.points_available || 0);
        const after = before + Number(order.points_used);
        db.prepare('UPDATE customers SET points_available = ? WHERE id = ?').run(after, order.customer_id);
        db.prepare(
          'INSERT INTO loyalty_history (id, customer_id, tx_type, points_delta, balance_before, balance_after, recorded_at, order_id, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).run(genId('DIEM'), order.customer_id, 'Hoàn điểm', order.points_used, before, after, nowVNDateTime(), orderId, `Hoàn điểm do hủy đơn #${orderId}`);
      }
    }
    logSystem('STAFF', `Hủy đơn hàng #${orderId}`);
    db.exec('COMMIT;');
  } catch (e) {
    db.exec('ROLLBACK;');
    return res.status(500).json({ error: e.message });
  }

  res.json({ order: db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) });
});

app.patch('/api/staff-calls/:id', (req, res) => {
  const { status = 'Đã xử lý', resolution = 'Đã hỗ trợ khách tại bàn', staff_id = 'NV003' } = req.body || {};
  db.prepare(
    'UPDATE staff_calls SET status = ?, resolution = ?, staff_id = ? WHERE id = ?'
  ).run(status, resolution, staff_id, req.params.id);
  res.json({ call: db.prepare('SELECT * FROM staff_calls WHERE id = ?').get(req.params.id) });
});

app.patch('/api/tables/:id/clean', (req, res) => {
  const { clean_status = 'Sạch' } = req.body || {};
  db.prepare('UPDATE dining_tables SET clean_status = ? WHERE id = ?').run(clean_status, req.params.id);
  res.json({ table: db.prepare('SELECT * FROM dining_tables WHERE id = ?').get(req.params.id) });
});

// ==========================================
// 4. CASHIER (THU NGÂN) PAYMENTS, CASHBOOK, CHỐT CA
// ==========================================
app.get('/api/cashier/overview', (req, res) => {
  unlockMaturePoints();
  const scope = String(req.query.scope || 'active');
  const dateFilter = scope === 'all' ? '' : "AND date >= '2026-12-06'";

  const pendingOrdersRaw = db
    .prepare(
      `SELECT * FROM orders
       WHERE payment_status IN ('Chờ thanh toán', 'Chưa thanh toán')
         AND order_status NOT IN ('Hoàn thành', 'Đã hủy', 'Chờ nhân viên xác nhận')
         ${dateFilter}
       ORDER BY CASE WHEN payment_status = 'Chờ thanh toán' THEN 0 ELSE 1 END, created_at DESC`
    )
    .all();
  const pendingOrders = attachOrderItems(pendingOrdersRaw);

  const backlogPendingCount = db
    .prepare(
      "SELECT COUNT(*) as c FROM orders WHERE date < '2026-12-06' AND payment_status IN ('Chờ thanh toán', 'Chưa thanh toán') AND order_status NOT IN ('Hoàn thành', 'Đã hủy', 'Chờ nhân viên xác nhận')"
    )
    .get().c;

  // Latest active date metrics (live today + latest historical day 2026-12-06)
  const latestDay = db.prepare('SELECT MAX(substr(paid_at, 1, 10)) as d FROM payments').get()?.d || '2026-12-06';
  const dayPayments = db
    .prepare('SELECT method, SUM(amount) as total, COUNT(*) as cnt FROM payments WHERE substr(paid_at, 1, 10) = ? GROUP BY method')
    .all(latestDay);
  let cashToday = 0;
  let qrToday = 0;
  let txCountToday = 0;
  for (const p of dayPayments) {
    if (p.method === 'Tiền mặt') cashToday += Number(p.total || 0);
    else qrToday += Number(p.total || 0);
    txCountToday += Number(p.cnt || 0);
  }

  // Separate drawer cash expenses (Tiền mặt) from bank transfer expenses (Chuyển khoản: lương / NCC)
  const cashExpenseToday =
    db
      .prepare("SELECT SUM(amount) as total FROM cashbook WHERE tx_type = 'Chi' AND method = 'Tiền mặt' AND substr(tx_time, 1, 10) = ?")
      .get(latestDay)?.total || 0;
  const transferExpenseToday =
    db
      .prepare("SELECT SUM(amount) as total FROM cashbook WHERE tx_type = 'Chi' AND method != 'Tiền mặt' AND substr(tx_time, 1, 10) = ?")
      .get(latestDay)?.total || 0;

  const recentPayments = db
    .prepare(
      `SELECT p.*, o.table_id, o.channel, o.staff_id, o.customer_id,
              o.subtotal, o.voucher_code, o.voucher_discount, o.points_used, o.points_discount,
              o.service_fee_rate, o.service_fee_amount, o.vat_rate, o.vat_amount, o.payable_amount
       FROM payments p
       LEFT JOIN orders o ON o.id = p.order_id
       ORDER BY p.paid_at DESC LIMIT 40`
    )
    .all();

  const dayTaxAgg = db
    .prepare(
      `SELECT SUM(o.vat_amount) as vat_total, SUM(o.service_fee_amount) as svc_total
       FROM payments p
       JOIN orders o ON o.id = p.order_id
       WHERE substr(p.paid_at, 1, 10) = ?`
    )
    .get(latestDay);
  const monthTaxAgg = db
    .prepare(
      `SELECT SUM(vat_amount) as vat_total, SUM(service_fee_amount) as svc_total, SUM(actual_received) as rev_total
       FROM orders
       WHERE payment_status = 'Đã thanh toán'`
    )
    .get();
  const { serviceFeeRate, vatRate } = getTaxAndFeeRates();
  const vatToday = Number(dayTaxAgg?.vat_total || 0);
  const serviceFeeToday = Number(dayTaxAgg?.svc_total || 0);
  const totalInToday = cashToday + qrToday;
  const foodRevenueToday = Math.max(0, totalInToday - vatToday - serviceFeeToday);
  const monthVatTotal = Number(monthTaxAgg?.vat_total || 0);
  const monthServiceFeeTotal = Number(monthTaxAgg?.svc_total || 0);
  const monthFoodRevenue = Math.max(0, Number(monthTaxAgg?.rev_total || 0) - monthVatTotal - monthServiceFeeTotal);

  const recentCashbook = db
    .prepare('SELECT * FROM cashbook ORDER BY tx_time DESC LIMIT 50')
    .all();

  const shiftClosings = db
    .prepare('SELECT * FROM shift_closings ORDER BY date DESC, id DESC LIMIT 30')
    .all();

  const hourlyTrend = db
    .prepare(
      `SELECT substr(paid_at, 12, 2) || ':00' as hour_slot, SUM(amount) as total, COUNT(*) as cnt
       FROM payments
       WHERE substr(paid_at, 1, 10) = ?
       GROUP BY substr(paid_at, 12, 2)
       ORDER BY hour_slot ASC`
    )
    .all(latestDay);

  // Monthly summary
  const monthPayByMethod = db
    .prepare('SELECT method, COUNT(*) as cnt, SUM(amount) as total FROM payments GROUP BY method')
    .all();
  const monthCashSummary = db
    .prepare('SELECT tx_type, SUM(amount) as total, COUNT(*) as cnt FROM cashbook GROUP BY tx_type')
    .all();

  res.json({
    scope,
    backlogPendingCount,
    referenceDate: latestDay,
    kpis: {
      cashToday,
      qrToday,
      totalInToday,
      vatToday,
      serviceFeeToday,
      foodRevenueToday,
      monthVatTotal,
      monthServiceFeeTotal,
      monthFoodRevenue,
      vatRate,
      serviceFeeRate,
      cashExpenseToday: Number(cashExpenseToday || 0),
      transferExpenseToday: Number(transferExpenseToday || 0),
      expenseToday: Number(cashExpenseToday || 0) + Number(transferExpenseToday || 0),
      pendingCount: pendingOrders.length,
      txCountToday,
      avgTxValue: txCountToday > 0 ? Math.round(totalInToday / txCountToday) : 0,
      lastDiscrepancy: shiftClosings[0]?.discrepancy || 0,
    },
    pendingOrders,
    recentPayments,
    recentCashbook,
    shiftClosings,
    hourlyTrend,
    monthPayByMethod,
    monthCashSummary,
  });
});

app.post('/api/cashier/confirm-payment', (req, res) => {
  unlockMaturePoints();
  const { order_id, cashier_id = 'TN001', method = 'Tiền mặt', auto_send_kitchen = false } = req.body || {};
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(order_id);
  if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
  if (order.payment_status === 'Đã thanh toán') {
    return res.status(400).json({ error: 'Đơn hàng này đã được xác nhận thanh toán trước đó.' });
  }

  const paidAt = nowVNDateTime();
  const finalMethod = method || order.payment_method || 'Tiền mặt';
  const amount = Number(order.payable_amount || 0);
  const payId = genId('TT');
  const refCode = genId('GD');

  let nextOrderStatus = order.order_status;
  let nextKdsStatus = order.kds_status;
  if (order.kds_status === 'Hoàn thành') {
    nextOrderStatus = 'Hoàn thành';
  } else if (order.kds_status === 'Chưa gửi bếp') {
    if (auto_send_kitchen) {
      nextOrderStatus = 'Đang chế biến';
      nextKdsStatus = 'Đơn mới';
    } else {
      nextOrderStatus = 'Chờ gửi bếp';
    }
  } else {
    nextOrderStatus = 'Đang chế biến';
  }

  let pointsEarned = 0;
  let availableAtStr = '';

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(`
      UPDATE orders
      SET payment_status = 'Đã thanh toán', payment_method = ?, cashier_id = ?,
          actual_received = ?, order_status = ?, kds_status = ?
      WHERE id = ?
    `).run(finalMethod, cashier_id, amount, nextOrderStatus, nextKdsStatus, order_id);

    db.prepare(`
      INSERT INTO payments (id, order_id, paid_at, method, amount, cashier_id, confirm_status, timing, ref_code)
      VALUES (?, ?, ?, ?, ?, ?, 'Đã xác nhận', ?, ?)
    `).run(
      payId,
      order_id,
      paidAt,
      finalMethod,
      amount,
      cashier_id,
      order.kds_status === 'Hoàn thành' ? 'Sau khi bếp hoàn thành' : 'Trước khi bếp chế biến',
      refCode
    );

    db.prepare(`
      INSERT INTO cashbook (id, tx_time, tx_type, description, amount, method, ref_id, actor, status)
      VALUES (?, ?, 'Thu', ?, ?, ?, ?, ?, 'Đã thanh toán')
    `).run(
      genId('TC'),
      paidAt,
      `Thu tiền đơn hàng #${order_id}`,
      amount,
      finalMethod,
      order_id,
      cashier_id
    );

    if (auto_send_kitchen && order.kds_status === 'Chưa gửi bếp') {
      const sh = currentShiftInfo();
      db.prepare(
        'INSERT INTO kds_tickets (id, order_id, shift_id, head_chef_id, asst_chef_id, received_at, started_at, completed_at, kds_status, staff_notify) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        genId('BE'),
        order_id,
        order.shift_id || sh.shift_id,
        sh.shift_name === 'Sáng' ? 'BP001' : 'BP002',
        sh.shift_name === 'Sáng' ? 'BA001' : 'BA003',
        paidAt,
        '',
        '',
        'Đơn mới',
        'Chờ chế biến'
      );
      deductInventoryForOrder(order_id);
      pushNotification('KITCHEN', 'Đơn đã thanh toán vào Bếp', `Đơn #${order_id} đã thanh toán và gửi Bếp`);
    }

    // 60-minute loyalty rule: 50 VND = 1 point, unlocks 60 minutes after payment
    if (order.customer_id && amount > 0) {
      pointsEarned = Math.floor(amount / 50);
      if (pointsEarned > 0) {
        const availEpoch = Date.now() + 60 * 60 * 1000;
        const availDateObj = new Date(availEpoch + 7 * 3600 * 1000);
        const pad = (n) => String(n).padStart(2, '0');
        availableAtStr = `${availDateObj.getUTCFullYear()}-${pad(availDateObj.getUTCMonth() + 1)}-${pad(availDateObj.getUTCDate())} ${pad(availDateObj.getUTCHours())}:${pad(availDateObj.getUTCMinutes())}:${pad(availDateObj.getUTCSeconds())}`;

        db.prepare(`
          INSERT INTO loyalty_pending (order_id, customer_id, eligible_spend, points_earned, paid_at, available_at, available_epoch_ms, status)
          VALUES (?, ?, ?, ?, ?, ?, ?, 'Khả dụng sau 60 phút')
        `).run(order_id, order.customer_id, amount, pointsEarned, paidAt, availableAtStr, availEpoch);

        // Update customer's total monetary & frequency
        db.prepare(
          'UPDATE customers SET frequency_orders = frequency_orders + 1, monetary_vnd = monetary_vnd + ?, recency_days = 0 WHERE id = ?'
        ).run(amount, order.customer_id);
      }
    }

    if (nextOrderStatus === 'Hoàn thành' && order.table_id) {
      db.prepare("UPDATE dining_tables SET clean_status = 'Cần dọn' WHERE id = ?").run(order.table_id);
    }

    // Sync menu item sales stats & daily_metrics for live Owner analytics
    const paidItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order_id);
    for (const pi of paidItems) {
      db.prepare(
        'UPDATE menu_items SET sold_30d = sold_30d + ?, orders_count_30d = orders_count_30d + 1, revenue_30d = revenue_30d + ? WHERE id = ?'
      ).run(Number(pi.qty || 1), Number(pi.line_total || 0), pi.menu_item_id);
    }
    const orderDate = paidAt.slice(0, 10);
    const existingDm = db.prepare('SELECT * FROM daily_metrics WHERE date = ?').get(orderDate);
    if (existingDm) {
      const nextCompleted = Number(existingDm.completed_orders || 0) + 1;
      const nextRev = Number(existingDm.daily_revenue || 0) + amount;
      db.prepare(
        'UPDATE daily_metrics SET total_orders = total_orders + 1, completed_orders = ?, daily_revenue = ?, avg_order_value = ? WHERE date = ?'
      ).run(nextCompleted, nextRev, Math.round(nextRev / Math.max(1, nextCompleted)), orderDate);
    } else {
      const weekdays = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
      const wd = weekdays[new Date(orderDate + 'T12:00:00+07:00').getDay()] || 'Thứ Hai';
      db.prepare(`
        INSERT INTO daily_metrics (date, weekday, total_orders, completed_orders, cancelled_orders, dine_in_orders, takeaway_orders, delivery_orders, avg_order_value, daily_revenue, daily_target)
        VALUES (?, ?, 1, 1, 0, ?, ?, ?, ?, ?, 12000000)
      `).run(
        orderDate,
        wd,
        order.channel === 'Tại quán' ? 1 : 0,
        order.channel === 'Mang đi' ? 1 : 0,
        order.channel === 'Giao hàng' ? 1 : 0,
        amount,
        amount
      );
    }

    pushNotification(
      'STAFF',
      'Thu ngân đã xác nhận thanh toán',
      `Thu ngân ${cashier_id} đã xác nhận ${finalMethod} (${amount.toLocaleString('vi-VN')} đ) cho đơn #${order_id}. ${nextOrderStatus === 'Chờ gửi bếp' ? 'Nhân viên có thể gửi Bếp ngay!' : ''}`
    );
    logSystem('CASHIER', `Xác nhận thanh toán ${finalMethod} đơn #${order_id} (${amount.toLocaleString('vi-VN')} đ)`);
    db.exec('COMMIT;');
  } catch (e) {
    db.exec('ROLLBACK;');
    return res.status(500).json({ error: e.message });
  }

  const updated = attachOrderItems([db.prepare('SELECT * FROM orders WHERE id = ?').get(order_id)])[0];
  res.json({
    order: updated,
    payment_id: payId,
    points_earned: pointsEarned,
    points_available_at: availableAtStr,
  });
});

app.post('/api/cashier/cashbook', (req, res) => {
  const {
    tx_type = 'Chi',
    description = '',
    amount = 0,
    method = 'Tiền mặt',
    actor = 'Thu ngân',
  } = req.body || {};
  if (!description || Number(amount) <= 0) {
    return res.status(400).json({ error: 'Vui lòng nhập nội dung và số tiền hợp lệ.' });
  }
  const id = genId('TC');
  db.prepare(`
    INSERT INTO cashbook (id, tx_time, tx_type, description, amount, method, ref_id, actor, status)
    VALUES (?, ?, ?, ?, ?, ?, '', ?, 'Đã thanh toán')
  `).run(id, nowVNDateTime(), tx_type, description, Number(amount), method, actor);
  logSystem('CASHIER', `Ghi phiếu ${tx_type}: ${description} (${Number(amount).toLocaleString('vi-VN')} đ)`);
  res.json({ entry: db.prepare('SELECT * FROM cashbook WHERE id = ?').get(id) });
});

app.post('/api/cashier/close-shift', (req, res) => {
  const {
    shift_name = 'Sáng',
    cashier_id = 'TN001',
    opening_cash = 1000000,
    actual_cash,
    note = 'Đối chiếu cuối ca bình thường',
  } = req.body || {};

  const sh = currentShiftInfo();
  const latestDay = db.prepare('SELECT MAX(substr(paid_at, 1, 10)) as d FROM payments').get()?.d || sh.date;

  const cashIn =
    db
      .prepare("SELECT SUM(amount) as t FROM payments WHERE substr(paid_at, 1, 10) = ? AND method = 'Tiền mặt'")
      .get(latestDay)?.t || 0;
  const qrIn =
    db
      .prepare("SELECT SUM(amount) as t FROM payments WHERE substr(paid_at, 1, 10) = ? AND method != 'Tiền mặt'")
      .get(latestDay)?.t || 0;
  const cashOut =
    db
      .prepare("SELECT SUM(amount) as t FROM cashbook WHERE substr(tx_time, 1, 10) = ? AND tx_type = 'Chi' AND method = 'Tiền mặt'")
      .get(latestDay)?.t || 0;

  const expectedCash = Number(opening_cash) + Number(cashIn) - Number(cashOut);
  const actual = actual_cash !== undefined && actual_cash !== '' ? Number(actual_cash) : expectedCash;
  const discrepancy = actual - expectedCash;

  const id = genId('CHOT');
  db.prepare(`
    INSERT INTO shift_closings (
      id, shift_id, date, shift_name, cashier_id, opening_cash, cash_in, qr_in,
      cash_out, expected_cash, actual_cash, discrepancy, status, note
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Đã chốt', ?)
  `).run(
    id,
    sh.shift_id,
    latestDay,
    shift_name,
    cashier_id,
    Number(opening_cash),
    Number(cashIn),
    Number(qrIn),
    Number(cashOut),
    expectedCash,
    actual,
    discrepancy,
    note
  );

  logSystem('CASHIER', `Chốt ca ${shift_name} (${cashier_id}) - Chênh lệch: ${discrepancy.toLocaleString('vi-VN')} đ`);
  res.json({ closing: db.prepare('SELECT * FROM shift_closings WHERE id = ?').get(id) });
});

// ==========================================
// 5. KITCHEN (ĐẦU BẾP - KDS & CA LÀM)
// ==========================================
app.get('/api/kitchen/overview', (req, res) => {
  const scope = String(req.query.scope || 'active');
  const dateFilter = scope === 'all' ? '' : "AND date >= '2026-12-06'";

  const activeOrdersRaw = db
    .prepare(
      `SELECT * FROM orders WHERE kds_status IN ('Đơn mới', 'Đã nhận', 'Đang chế biến') AND order_status != 'Đã hủy' ${dateFilter} ORDER BY created_at ASC`
    )
    .all();
  const backlogKdsCount = db
    .prepare(
      "SELECT COUNT(*) as c FROM orders WHERE date < '2026-12-06' AND kds_status IN ('Đơn mới', 'Đã nhận', 'Đang chế biến') AND order_status != 'Đã hủy'"
    )
    .get().c;
  const completedOrdersRaw = db
    .prepare(
      "SELECT * FROM orders WHERE kds_status = 'Hoàn thành' AND order_status != 'Đã hủy' ORDER BY COALESCE(NULLIF(kds_completed_at,''), created_at) DESC LIMIT 10"
    )
    .all();

  const activeOrders = attachOrderItems(activeOrdersRaw);
  const completedOrders = attachOrderItems(completedOrdersRaw);

  const todayShifts = db
    .prepare("SELECT * FROM shift_assignments WHERE date = '2026-12-07' ORDER BY shift_name, position")
    .all();

  const specialNotesCount = activeOrders.reduce(
    (acc, o) => acc + o.items.filter((i) => i.item_note && i.item_note.trim() !== '').length + (o.note ? 1 : 0),
    0
  );

  const latestDay = db.prepare("SELECT MAX(date) as d FROM orders WHERE kds_status = 'Hoàn thành'").get()?.d || '2026-12-06';
  const completedDishesToday =
    db
      .prepare(
        "SELECT SUM(oi.qty) as total FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.date = ? AND o.kds_status = 'Hoàn thành'"
      )
      .get(latestDay)?.total || 0;

  res.json({
    scope,
    backlogKdsCount,
    kpis: {
      newCount: activeOrders.filter((o) => o.kds_status === 'Đơn mới').length,
      acceptedCount: activeOrders.filter((o) => o.kds_status === 'Đã nhận').length,
      cookingCount: activeOrders.filter((o) => o.kds_status === 'Đang chế biến').length,
      completedDishesToday,
      specialNotesCount,
    },
    columns: {
      newOrders: activeOrders.filter((o) => o.kds_status === 'Đơn mới'),
      acceptedOrders: activeOrders.filter((o) => o.kds_status === 'Đã nhận'),
      cookingOrders: activeOrders.filter((o) => o.kds_status === 'Đang chế biến'),
      completedOrders,
    },
    todayShifts,
  });
});

app.patch('/api/kitchen/tickets/:orderId', (req, res) => {
  const orderId = req.params.orderId;
  const { kds_status, chef_id = 'BP001', asst_chef_id = '' } = req.body || {};
  const valid = ['Đơn mới', 'Đã nhận', 'Đang chế biến', 'Hoàn thành'];
  if (!valid.includes(kds_status)) {
    return res.status(400).json({ error: 'Trạng thái Bếp không hợp lệ.' });
  }

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });

  const ts = nowVNDateTime();
  let nextOrderStatus = order.order_status;
  let startedAt = order.kds_started_at;
  let completedAt = order.kds_completed_at;
  const headId = chef_id.startsWith('BP') ? chef_id : '';
  const asstId = asst_chef_id || (chef_id.startsWith('BA') ? chef_id : '');

  if (kds_status === 'Đang chế biến' && !startedAt) {
    startedAt = ts;
    nextOrderStatus = 'Đang chế biến';
  }
  if (kds_status === 'Hoàn thành') {
    completedAt = ts;
    nextOrderStatus = 'Chờ phục vụ';
  }

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(`
      UPDATE orders
      SET kds_status = ?, order_status = ?, kds_started_at = ?, kds_completed_at = ?,
          head_chef_id = COALESCE(NULLIF(?, ''), head_chef_id),
          asst_chef_id = COALESCE(NULLIF(?, ''), asst_chef_id)
      WHERE id = ?
    `).run(kds_status, nextOrderStatus, startedAt, completedAt, headId, asstId, orderId);

    const existingTicket = db.prepare('SELECT * FROM kds_tickets WHERE order_id = ?').get(orderId);
    if (existingTicket) {
      db.prepare(`
        UPDATE kds_tickets
        SET kds_status = ?, started_at = ?, completed_at = ?,
            head_chef_id = COALESCE(NULLIF(?, ''), head_chef_id),
            asst_chef_id = COALESCE(NULLIF(?, ''), asst_chef_id),
            staff_notify = CASE WHEN ? = 'Hoàn thành' THEN 'Đã báo Nhân viên' ELSE staff_notify END
        WHERE order_id = ?
      `).run(kds_status, startedAt, completedAt, headId, asstId, kds_status, orderId);
    }

    if (kds_status === 'Hoàn thành' && order.kds_status !== 'Hoàn thành') {
      pushNotification(
        'STAFF',
        'Bếp hoàn thành món',
        `Đơn #${orderId} (${order.table_id ? `Bàn ${order.table_id}` : order.channel}) đã chế biến xong, sẵn sàng phục vụ!`
      );
    }

    logSystem('KITCHEN', `Cập nhật phiếu Bếp đơn #${orderId} -> ${kds_status} (${chef_id})`);
    db.exec('COMMIT;');
  } catch (e) {
    db.exec('ROLLBACK;');
    return res.status(500).json({ error: e.message });
  }

  const updated = attachOrderItems([db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId)])[0];
  res.json({ order: updated });
});

// ==========================================
// 6. SHIFTS & SHIFT REQUESTS (NHÂN VIÊN, BẾP, THU NGÂN, QUẢN LÝ)
// ==========================================
function getMondayOfWeek(dateStr) {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '2026-12-07';
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const day = d.getUTCDay(); // 0=Sun..6=Sat
  const diff = (day + 6) % 7; // offset to Monday
  d.setUTCDate(d.getUTCDate() - diff);
  return d.toISOString().slice(0, 10);
}

function ensureShiftRow(dateStr, shiftName) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))) return null;
  const sName = shiftName === 'Tối' ? 'Tối' : 'Sáng';
  const ymd = dateStr.slice(2).replace(/-/g, '');
  const shiftId = `CA${ymd}${sName === 'Sáng' ? 'S' : 'T'}`;
  let sh = db.prepare('SELECT * FROM shifts WHERE id = ?').get(shiftId);
  if (!sh) {
    const isMorning = sName === 'Sáng';
    db.prepare(`
      INSERT INTO shifts (
        id, date, shift_name, start_time, end_time,
        min_manager, min_cashier, min_head_chef, min_asst_chef, min_staff, min_security, min_janitor,
        max_manager, max_cashier, max_head_chef, max_asst_chef, max_staff, max_security, max_janitor,
        lead_cashier_id, lead_chef_id, status
      ) VALUES (?, ?, ?, ?, ?, 1, 1, 1, 2, 3, 1, 1, 1, 1, 2, 4, 6, 2, 2, ?, ?, 'Đã công bố')
    `).run(
      shiftId,
      dateStr,
      sName,
      isMorning ? '07:00' : '15:00',
      isMorning ? '15:00' : '23:00',
      isMorning ? 'TN001' : 'TN002',
      isMorning ? 'BP001' : 'BP002'
    );
    sh = db.prepare('SELECT * FROM shifts WHERE id = ?').get(shiftId);

    // Auto-populate default 10-person hard-rule core roster for newly created shifts
    const coreIds = isMorning
      ? ['NV002', 'TN001', 'BP001', 'BA001', 'BA002', 'NV003', 'NV004', 'NV007', 'BV001', 'TV001']
      : ['QL002', 'TN002', 'BP002', 'BA003', 'BA004', 'NV005', 'NV006', 'NV008', 'BV002', 'TV002'];
    const insA = db.prepare(
      "INSERT INTO shift_assignments (shift_id, date, shift_name, employee_id, employee_name, position, status) VALUES (?, ?, ?, ?, ?, ?, 'Đã phân công')"
    );
    for (const eid of coreIds) {
      const emp = db.prepare('SELECT id, name, title FROM employees WHERE id = ?').get(eid);
      if (emp) {
        insA.run(shiftId, dateStr, sName, emp.id, emp.name, emp.title);
      }
    }
  }
  return sh;
}

function ensureShiftsInRange(fromStr, toStr) {
  const f = String(fromStr || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const t = String(toStr || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!f || !t) return;
  const start = new Date(Date.UTC(Number(f[1]), Number(f[2]) - 1, Number(f[3])));
  const end = new Date(Date.UTC(Number(t[1]), Number(t[2]) - 1, Number(t[3])));
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return;
  const maxDays = 14;
  for (let i = 0; i < maxDays; i++) {
    const cur = new Date(start.getTime() + i * 86400000);
    if (cur > end) break;
    const iso = cur.toISOString().slice(0, 10);
    ensureShiftRow(iso, 'Sáng');
    ensureShiftRow(iso, 'Tối');
  }
}

function roleCodeForTitle(title) {
  if (title === 'Thu ngân') return 'CASHIER';
  if (title === 'Bếp chính' || title === 'Bếp phụ') return 'KITCHEN';
  if (title === 'Quản lý') return 'MANAGER';
  if (title === 'Bảo vệ' || title === 'Tạp vụ') return 'SUPPORT';
  return 'STAFF';
}

app.get('/api/shifts', (req, res) => {
  const from = String(req.query.from || '2026-12-07');
  const to = String(req.query.to || '2026-12-13');

  ensureShiftsInRange(from, to);

  const shifts = db
    .prepare('SELECT * FROM shifts WHERE date >= ? AND date <= ? ORDER BY date ASC, CASE WHEN shift_name = \'Sáng\' THEN 0 ELSE 1 END ASC')
    .all(from, to);
  const assignments = db
    .prepare('SELECT * FROM shift_assignments WHERE date >= ? AND date <= ? ORDER BY date ASC, id ASC')
    .all(from, to);
  const requests = db
    .prepare('SELECT * FROM shift_requests WHERE target_date >= ? AND target_date <= ? ORDER BY created_at DESC')
    .all(from, to);

  const assignByShift = {};
  for (const a of assignments) {
    if (!assignByShift[a.shift_id]) assignByShift[a.shift_id] = [];
    assignByShift[a.shift_id].push(a);
  }

  const reqByKey = {};
  for (const r of requests) {
    const key = `${r.target_date}__${r.shift_name}`;
    if (!reqByKey[key]) reqByKey[key] = [];
    reqByKey[key].push(r);
  }

  const enriched = shifts.map((sh) => {
    const members = assignByShift[sh.id] || [];
    const shiftReqs = reqByKey[`${sh.date}__${sh.shift_name}`] || [];
    const pendingReqs = shiftReqs.filter((r) => r.status === 'Chờ duyệt');

    const managerCount = members.filter((m) => m.position === 'Quản lý').length;
    const cashierCount = members.filter((m) => m.position === 'Thu ngân').length;
    const headChefCount = members.filter((m) => m.position === 'Bếp chính').length;
    const staffCount = members.filter((m) => m.position === 'Nhân viên').length;
    const asstChefCount = members.filter((m) => m.position === 'Bếp phụ').length;
    const securityCount = members.filter((m) => m.position === 'Bảo vệ').length;
    const janitorCount = members.filter((m) => m.position === 'Tạp vụ').length;

    const minManager = Number(sh.min_manager || 1);
    const minHeadChef = Number(sh.min_head_chef || 1);
    const minAsstChef = Number(sh.min_asst_chef || 2);
    const minStaff = Number(sh.min_staff || 3);
    const minCashier = Number(sh.min_cashier || 1);
    const minSecurity = Number(sh.min_security || 1);
    const minJanitor = Number(sh.min_janitor || 1);

    const maxManager = Number(sh.max_manager || 1);
    const maxCashier = Number(sh.max_cashier || 1);
    const maxHeadChef = Number(sh.max_head_chef || 2);
    const maxAsstChef = Number(sh.max_asst_chef || 4);
    const maxStaff = Number(sh.max_staff || 6);
    const maxSecurity = Number(sh.max_security || 2);
    const maxJanitor = Number(sh.max_janitor || 2);

    const remaining = {
      manager: Math.max(0, maxManager - managerCount),
      staff: Math.max(0, maxStaff - staffCount),
      cashier: Math.max(0, maxCashier - cashierCount),
      asstChef: Math.max(0, maxAsstChef - asstChefCount),
      headChef: Math.max(0, maxHeadChef - headChefCount),
      security: Math.max(0, maxSecurity - securityCount),
      janitor: Math.max(0, maxJanitor - janitorCount),
    };

    const pendingCounts = {
      manager: pendingReqs.filter((r) => r.title === 'Quản lý').length,
      staff: pendingReqs.filter((r) => r.title === 'Nhân viên').length,
      cashier: pendingReqs.filter((r) => r.title === 'Thu ngân').length,
      asstChef: pendingReqs.filter((r) => r.title === 'Bếp phụ').length,
      headChef: pendingReqs.filter((r) => r.title === 'Bếp chính').length,
      security: pendingReqs.filter((r) => r.title === 'Bảo vệ').length,
      janitor: pendingReqs.filter((r) => r.title === 'Tạp vụ').length,
      total: pendingReqs.length,
    };

    const missingRules = [];
    if (managerCount < minManager) missingRules.push(`Thiếu Quản lý (${managerCount}/${minManager})`);
    if (headChefCount < minHeadChef) missingRules.push(`Thiếu Đầu bếp (${headChefCount}/${minHeadChef})`);
    if (asstChefCount < minAsstChef) missingRules.push(`Thiếu Bếp phụ (${asstChefCount}/${minAsstChef})`);
    if (staffCount < minStaff) missingRules.push(`Thiếu Nhân viên (${staffCount}/${minStaff})`);
    if (cashierCount < minCashier) missingRules.push(`Thiếu Thu ngân (${cashierCount}/${minCashier})`);
    if (securityCount < minSecurity) missingRules.push(`Thiếu Bảo vệ (${securityCount}/${minSecurity})`);
    if (janitorCount < minJanitor) missingRules.push(`Thiếu Tạp vụ (${janitorCount}/${minJanitor})`);

    const ruleOk = missingRules.length === 0;
    return {
      ...sh,
      min_manager: minManager,
      min_head_chef: minHeadChef,
      min_asst_chef: minAsstChef,
      min_staff: minStaff,
      min_cashier: minCashier,
      min_security: minSecurity,
      min_janitor: minJanitor,
      max_manager: maxManager,
      max_cashier: maxCashier,
      max_head_chef: maxHeadChef,
      max_asst_chef: maxAsstChef,
      max_staff: maxStaff,
      max_security: maxSecurity,
      max_janitor: maxJanitor,
      members,
      requests: shiftReqs,
      counts: {
        managerCount,
        cashierCount,
        headChefCount,
        staffCount,
        asstChefCount,
        securityCount,
        janitorCount,
        total: members.length,
      },
      remaining,
      pendingCounts,
      missingRules,
      ruleOk,
    };
  });

  res.json({ shifts: enriched });
});

app.patch('/api/shifts/:id', (req, res) => {
  const shiftId = req.params.id;
  const { max_staff, max_asst_chef, max_cashier, max_head_chef, max_security, max_janitor, max_manager } = req.body || {};
  const sh = db.prepare('SELECT * FROM shifts WHERE id = ?').get(shiftId);
  if (!sh) return res.status(404).json({ error: 'Không tìm thấy ca làm.' });

  const nextMaxStaff = max_staff !== undefined ? Math.max(Number(sh.min_staff || 3), Number(max_staff)) : sh.max_staff;
  const nextMaxAsst = max_asst_chef !== undefined ? Math.max(Number(sh.min_asst_chef || 2), Number(max_asst_chef)) : sh.max_asst_chef;
  const nextMaxCash = max_cashier !== undefined ? Math.max(Number(sh.min_cashier || 1), Number(max_cashier)) : sh.max_cashier;
  const nextMaxHead = max_head_chef !== undefined ? Math.max(Number(sh.min_head_chef || 1), Number(max_head_chef)) : (sh.max_head_chef || 2);
  const nextMaxSec = max_security !== undefined ? Math.max(Number(sh.min_security || 1), Number(max_security)) : (sh.max_security || 2);
  const nextMaxJan = max_janitor !== undefined ? Math.max(Number(sh.min_janitor || 1), Number(max_janitor)) : (sh.max_janitor || 2);
  const nextMaxMgr = max_manager !== undefined ? Math.max(Number(sh.min_manager || 1), Number(max_manager)) : (sh.max_manager || 1);

  db.prepare(
    'UPDATE shifts SET max_staff = ?, max_asst_chef = ?, max_cashier = ?, max_head_chef = ?, max_security = ?, max_janitor = ?, max_manager = ? WHERE id = ?'
  ).run(nextMaxStaff, nextMaxAsst, nextMaxCash, nextMaxHead, nextMaxSec, nextMaxJan, nextMaxMgr, shiftId);
  logSystem('MANAGER', `Cập nhật giới hạn slot ca ${shiftId}`);
  res.json({ shift: db.prepare('SELECT * FROM shifts WHERE id = ?').get(shiftId) });
});

app.post('/api/shifts/:id/assign', (req, res) => {
  const shiftId = req.params.id;
  const { employee_id } = req.body || {};
  const sh = db.prepare('SELECT * FROM shifts WHERE id = ?').get(shiftId);
  const emp = db.prepare('SELECT * FROM employees WHERE id = ?').get(employee_id);
  if (!sh || !emp) return res.status(404).json({ error: 'Không tìm thấy ca làm hoặc nhân sự.' });

  const exists = db
    .prepare('SELECT * FROM shift_assignments WHERE shift_id = ? AND employee_id = ?')
    .get(shiftId, employee_id);
  if (exists) return res.status(400).json({ error: `${emp.name} đã có trong ca này.` });

  const members = db.prepare('SELECT * FROM shift_assignments WHERE shift_id = ?').all(shiftId);
  const samePosCount = members.filter((m) => m.position === emp.title).length;
  const maxByPos = {
    'Quản lý': Number(sh.max_manager || 1),
    'Thu ngân': Number(sh.max_cashier || 1),
    'Bếp chính': Number(sh.max_head_chef || 2),
    'Bếp phụ': Number(sh.max_asst_chef || 4),
    'Nhân viên': Number(sh.max_staff || 6),
    'Bảo vệ': Number(sh.max_security || 2),
    'Tạp vụ': Number(sh.max_janitor || 2),
  };
  if (maxByPos[emp.title] !== undefined && samePosCount >= maxByPos[emp.title]) {
    return res.status(400).json({ error: `Ca đã đạt tối đa ${maxByPos[emp.title]} ${emp.title}.` });
  }

  db.prepare(
    "INSERT INTO shift_assignments (shift_id, date, shift_name, employee_id, employee_name, position, status) VALUES (?, ?, ?, ?, ?, ?, 'Đã phân công')"
  ).run(shiftId, sh.date, sh.shift_name, emp.id, emp.name, emp.title);

  logSystem('MANAGER', `Phân công ${emp.name} (${emp.title}) vào ca ${shiftId}`);
  res.json({ ok: true });
});

app.delete('/api/shifts/:id/assign/:employeeId', (req, res) => {
  const { id: shiftId, employeeId } = req.params;
  const sh = db.prepare('SELECT * FROM shifts WHERE id = ?').get(shiftId);
  if (!sh) return res.status(404).json({ error: 'Không tìm thấy ca làm.' });

  const members = db.prepare('SELECT * FROM shift_assignments WHERE shift_id = ?').all(shiftId);
  const target = members.find((m) => m.employee_id === employeeId);
  if (!target) return res.status(404).json({ error: 'Nhân sự không có trong ca này.' });

  // Enforce hard minimum rule per shift:
  // ≥ 1 Quản lý, 1 Đầu bếp (Bếp chính), 2 Bếp phụ, 2 Nhân viên, 1 Thu ngân, 1 Bảo vệ, 1 Tạp vụ
  const hardMins = {
    'Quản lý': { min: Number(sh.min_manager || 1), label: 'Quản lý' },
    'Bếp chính': { min: Number(sh.min_head_chef || 1), label: 'Đầu bếp (Bếp chính)' },
    'Bếp phụ': { min: Number(sh.min_asst_chef || 2), label: 'Bếp phụ' },
    'Nhân viên': { min: Number(sh.min_staff || 3), label: 'Nhân viên phục vụ' },
    'Thu ngân': { min: Number(sh.min_cashier || 1), label: 'Thu ngân' },
    'Bảo vệ': { min: Number(sh.min_security || 1), label: 'Bảo vệ' },
    'Tạp vụ': { min: Number(sh.min_janitor || 1), label: 'Tạp vụ (dọn vệ sinh & rửa chén)' },
  };
  const rule = hardMins[target.position];
  if (rule) {
    const currentCnt = members.filter((m) => m.position === target.position).length;
    if (currentCnt <= rule.min) {
      return res.status(400).json({
        error: `Quy tắc cứng: Mỗi ca bắt buộc tối thiểu ${rule.min} ${rule.label}. Hãy phân công người thay thế trước khi gỡ.`,
      });
    }
  }

  db.prepare('DELETE FROM shift_assignments WHERE shift_id = ? AND employee_id = ?').run(shiftId, employeeId);
  logSystem('MANAGER', `Gỡ ${target.employee_name} khỏi ca ${shiftId}`);
  res.json({ ok: true });
});

app.get('/api/shift-requests', (req, res) => {
  const employeeId = req.query.employee_id;
  const rows = employeeId
    ? db.prepare('SELECT * FROM shift_requests WHERE employee_id = ? ORDER BY created_at DESC').all(employeeId)
    : db.prepare("SELECT * FROM shift_requests ORDER BY CASE WHEN status = 'Chờ duyệt' THEN 0 ELSE 1 END, created_at DESC LIMIT 60").all();
  res.json({ requests: rows });
});

app.post('/api/shift-requests', (req, res) => {
  const { employee_id, target_date, shift_name = 'Sáng', request_type, note = '' } = req.body || {};
  const emp = db.prepare('SELECT * FROM employees WHERE id = ?').get(employee_id);
  if (!emp) return res.status(404).json({ error: 'Không tìm thấy hồ sơ nhân sự.' });
  if (!target_date) return res.status(400).json({ error: 'Vui lòng chọn ngày đăng ký / đổi ca.' });

  const sName = shift_name === 'Tối' ? 'Tối' : 'Sáng';
  const finalType =
    request_type || (emp.title === 'Bếp chính' ? 'Yêu cầu đổi lịch' : 'Đăng ký ca');

  const sh = ensureShiftRow(target_date, sName);
  if (!sh) return res.status(400).json({ error: 'Ngày đăng ký không hợp lệ.' });

  // Prevent duplicate registration if already scheduled on this exact shift
  const alreadyAssigned = db
    .prepare('SELECT * FROM shift_assignments WHERE shift_id = ? AND employee_id = ?')
    .get(sh.id, emp.id);
  if (alreadyAssigned && finalType === 'Đăng ký ca') {
    return res.status(400).json({
      code: 'ALREADY_ASSIGNED',
      error: `Bạn đã được xếp lịch ở Ca ${sName} ngày ${target_date} (Đăng ký thành công).`,
    });
  }

  // Prevent duplicate pending request for same day & shift
  const existingPending = db
    .prepare("SELECT * FROM shift_requests WHERE employee_id = ? AND target_date = ? AND shift_name = ? AND status = 'Chờ duyệt'")
    .get(emp.id, target_date, sName);
  if (existingPending) {
    return res.status(400).json({
      code: 'ALREADY_PENDING',
      error: `Bạn đã đăng ký Ca ${sName} ngày ${target_date} và đang chờ Quản lý duyệt.`,
    });
  }

  // Automatic real-time slot check for shift registration
  if (finalType === 'Đăng ký ca') {
    const members = db.prepare('SELECT * FROM shift_assignments WHERE shift_id = ?').all(sh.id);
    const samePosCount = members.filter((m) => m.position === emp.title).length;
    let maxSlot = null;
    if (emp.title === 'Nhân viên') maxSlot = Number(sh.max_staff || 6);
    else if (emp.title === 'Thu ngân') maxSlot = Number(sh.max_cashier || 1);
    else if (emp.title === 'Quản lý') maxSlot = Number(sh.max_manager || 1);
    else if (emp.title === 'Bếp chính') maxSlot = Number(sh.max_head_chef || 2);
    else if (emp.title === 'Bếp phụ') maxSlot = Number(sh.max_asst_chef || 4);
    else if (emp.title === 'Bảo vệ') maxSlot = Number(sh.max_security || 2);
    else if (emp.title === 'Tạp vụ') maxSlot = Number(sh.max_janitor || 2);

    if (maxSlot !== null && samePosCount >= maxSlot) {
      return res.status(409).json({
        code: 'SLOT_FULL',
        error: 'Hết Slot! Vui lòng chọn Ca khác hoặc Ngày khác.',
      });
    }
  }

  const id = genId('DK');
  const weekStart = getMondayOfWeek(target_date);
  const cleanNote = note?.trim() || `${finalType} ${sName} ngày ${target_date}`;
  db.prepare(`
    INSERT INTO shift_requests (
      id, employee_id, employee_name, title, week_start, target_date,
      shift_name, request_type, status, approver_id, note, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Chờ duyệt', '', ?, ?)
  `).run(id, emp.id, emp.name, emp.title, weekStart, target_date, sName, finalType, cleanNote, nowVNDateTime());

  pushNotification(
    'MANAGER',
    finalType,
    `${emp.name} (${emp.title}) đã đăng ký Ca ${sName} ngày ${target_date} — đang chờ Quản lý duyệt`
  );
  res.json({
    request: db.prepare('SELECT * FROM shift_requests WHERE id = ?').get(id),
    status_label: 'Đã đăng ký',
    message: 'Đã đăng ký! Yêu cầu đã được chuyển sang cho Quản lý chờ duyệt.',
  });
});

app.patch('/api/shift-requests/:id', (req, res) => {
  const { status, approver_id = 'NV002', note } = req.body || {};
  const rq = db.prepare('SELECT * FROM shift_requests WHERE id = ?').get(req.params.id);
  if (!rq) return res.status(404).json({ error: 'Không tìm thấy yêu cầu.' });

  let statusCode = 500;
  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(
      'UPDATE shift_requests SET status = ?, approver_id = ?, note = COALESCE(?, note) WHERE id = ?'
    ).run(status, approver_id, note ?? null, rq.id);

    if (status === 'Đã duyệt') {
      const sh = ensureShiftRow(rq.target_date, rq.shift_name);
      const shiftId = sh.id;
      const already = db
        .prepare('SELECT * FROM shift_assignments WHERE shift_id = ? AND employee_id = ?')
        .get(shiftId, rq.employee_id);
      if (!already) {
        const members = db.prepare('SELECT * FROM shift_assignments WHERE shift_id = ?').all(shiftId);
        const samePosMembers = members.filter((m) => m.position === rq.title);
        const samePos = samePosMembers.length;
        const maxMap = {
          'Quản lý': Number(sh.max_manager || 1),
          'Thu ngân': Number(sh.max_cashier || 1),
          'Bếp chính': Number(sh.max_head_chef || 2),
          'Bếp phụ': Number(sh.max_asst_chef || 4),
          'Nhân viên': Number(sh.max_staff || 6),
          'Bảo vệ': Number(sh.max_security || 2),
          'Tạp vụ': Number(sh.max_janitor || 2),
        };
        const maxForPos = maxMap[rq.title];

        if (rq.request_type === 'Yêu cầu đổi lịch' && maxForPos && samePos >= maxForPos && samePosMembers.length > 0) {
          // Cleanly swap with an existing holder on the target shift and move them to the requester's opposite shift that day
          const holder = samePosMembers.find((m) => m.employee_id !== rq.employee_id) || samePosMembers[0];
          const oppShiftName = rq.shift_name === 'Sáng' ? 'Tối' : 'Sáng';
          const oppShift = ensureShiftRow(rq.target_date, oppShiftName);
          db.prepare('DELETE FROM shift_assignments WHERE shift_id = ? AND employee_id = ?').run(shiftId, holder.employee_id);
          db.prepare(
            "INSERT INTO shift_assignments (shift_id, date, shift_name, employee_id, employee_name, position, status) VALUES (?, ?, ?, ?, ?, ?, 'Đã phân công')"
          ).run(shiftId, rq.target_date, rq.shift_name, rq.employee_id, rq.employee_name, rq.title);
          if (oppShift) {
            db.prepare('DELETE FROM shift_assignments WHERE shift_id = ? AND employee_id = ?').run(oppShift.id, rq.employee_id);
            const holderAlreadyOpp = db
              .prepare('SELECT 1 FROM shift_assignments WHERE shift_id = ? AND employee_id = ?')
              .get(oppShift.id, holder.employee_id);
            if (!holderAlreadyOpp) {
              db.prepare(
                "INSERT INTO shift_assignments (shift_id, date, shift_name, employee_id, employee_name, position, status) VALUES (?, ?, ?, ?, ?, ?, 'Đã phân công')"
              ).run(oppShift.id, rq.target_date, oppShiftName, holder.employee_id, holder.employee_name, holder.position);
            }
          }
        } else {
          if (maxForPos && samePos >= maxForPos) {
            statusCode = 409;
            throw new Error(`Hết Slot! Ca ${rq.shift_name} ngày ${rq.target_date} đã đủ tối đa ${maxForPos} ${rq.title}.`);
          }
          db.prepare(
            "INSERT INTO shift_assignments (shift_id, date, shift_name, employee_id, employee_name, position, status) VALUES (?, ?, ?, ?, ?, ?, 'Đã phân công')"
          ).run(shiftId, rq.target_date, rq.shift_name, rq.employee_id, rq.employee_name, rq.title);
        }
      }

      pushNotification(
        roleCodeForTitle(rq.title),
        'Đăng Ký Thành Công',
        `Quản lý đã duyệt yêu cầu Ca ${rq.shift_name} ngày ${rq.target_date} của ${rq.employee_name} — Đăng Ký Thành Công!`
      );
    } else if (status === 'Từ chối') {
      pushNotification(
        roleCodeForTitle(rq.title),
        'Yêu cầu ca bị từ chối',
        `Quản lý đã từ chối yêu cầu Ca ${rq.shift_name} ngày ${rq.target_date} của ${rq.employee_name}. Vui lòng chọn ca hoặc ngày khác.`
      );
    }
    logSystem('MANAGER', `${status} yêu cầu ${rq.id} của ${rq.employee_name}`);
    db.exec('COMMIT;');
  } catch (e) {
    db.exec('ROLLBACK;');
    return res.status(statusCode).json({ error: e.message });
  }

  res.json({
    request: db.prepare('SELECT * FROM shift_requests WHERE id = ?').get(rq.id),
    status_label: status === 'Đã duyệt' ? 'Đăng Ký Thành Công' : status,
    message:
      status === 'Đã duyệt'
        ? `Đăng Ký Thành Công! Đã duyệt và xếp ${rq.employee_name} vào Ca ${rq.shift_name} ngày ${rq.target_date}.`
        : `Đã cập nhật trạng thái "${status}" cho yêu cầu ${rq.id}.`,
  });
});

// ==========================================
// 7. MANAGER (QUẢN LÝ): MENU, INVENTORY, PURCHASING
// ==========================================
app.get('/api/manager/overview', (req, res) => {
  const pendingReqs = db
    .prepare("SELECT * FROM shift_requests WHERE status = 'Chờ duyệt' ORDER BY created_at DESC")
    .all();
  const allReqs = db
    .prepare('SELECT * FROM shift_requests ORDER BY created_at DESC LIMIT 30')
    .all();

  const ingredients = db.prepare('SELECT * FROM ingredients ORDER BY current_stock / CASE WHEN min_stock > 0 THEN min_stock ELSE 9999 END ASC').all();
  const needRestock7d = ingredients.filter((i) =>
    ['Hết hàng', 'Sắp hết', 'Cần nhập tuần tới'].includes(i.alert_status)
  );
  const lowStockStrict = ingredients.filter((i) => ['Hết hàng', 'Sắp hết'].includes(i.alert_status));

  const purchaseOrders = db
    .prepare('SELECT * FROM purchase_orders ORDER BY created_at DESC LIMIT 25')
    .all();

  const openOrdersCount = db
    .prepare("SELECT COUNT(*) as c FROM orders WHERE date >= '2026-12-06' AND order_status NOT IN ('Hoàn thành', 'Đã hủy')")
    .get().c;

  const todayShifts = db
    .prepare("SELECT * FROM shifts WHERE date = '2026-12-07' ORDER BY shift_name")
    .all();

  const recentLogs = db
    .prepare('SELECT * FROM system_logs ORDER BY log_time DESC LIMIT 12')
    .all();

  const proposals = db
    .prepare("SELECT * FROM manager_proposals ORDER BY CASE WHEN status = 'Chờ duyệt' THEN 0 ELSE 1 END, created_at DESC")
    .all();
  const pendingProposalsCount = proposals.filter((p) => p.status === 'Chờ duyệt').length;

  res.json({
    kpis: {
      shiftsTodayCount: todayShifts.length,
      openOrdersCount,
      pendingRequestsCount: pendingReqs.length,
      restockAlertCount: needRestock7d.length,
      lowStockStrictCount: lowStockStrict.length,
      totalIngredients: ingredients.length,
      pendingProposalsCount,
    },
    pendingRequests: pendingReqs,
    recentRequests: allReqs,
    ingredients,
    purchaseOrders,
    proposals,
    recentLogs,
  });
});

app.get('/api/proposals', (req, res) => {
  const proposals = db
    .prepare("SELECT * FROM manager_proposals ORDER BY CASE WHEN status = 'Chờ duyệt' THEN 0 ELSE 1 END, created_at DESC")
    .all();
  const pendingCount = proposals.filter((p) => p.status === 'Chờ duyệt').length;
  res.json({ proposals, pendingCount });
});

app.post('/api/proposals', (req, res) => {
  const {
    category = 'Đề xuất khác',
    title = '',
    details = '',
    priority = 'Bình thường',
    estimated_budget = 0,
    target_employee = '',
    expected_date = '',
    created_by = 'Trần Thu Hà (Quản lý)',
  } = req.body || {};

  const cleanTitle = String(title).trim();
  const cleanDetails = String(details).trim();
  if (!cleanTitle || !cleanDetails) {
    return res.status(400).json({ error: 'Vui lòng nhập đầy đủ tiêu đề và nội dung đề xuất.' });
  }

  const maxRow = db
    .prepare("SELECT MAX(CAST(SUBSTR(id, 3) AS INTEGER)) as m FROM manager_proposals WHERE id LIKE 'DX%'")
    .get();
  const nextNum = Number(maxRow?.m || 0) + 1;
  const id = `DX${String(nextNum).padStart(3, '0')}`;
  const createdAt = nowVNDateTime();
  const budgetVal = Math.max(0, Math.round(Number(estimated_budget || 0)));

  db.prepare(`
    INSERT INTO manager_proposals (
      id, category, title, details, priority, estimated_budget,
      target_employee, expected_date, created_by, created_at, status, owner_note, reviewed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Chờ duyệt', '', '')
  `).run(
    id,
    String(category).trim() || 'Đề xuất khác',
    cleanTitle,
    cleanDetails,
    String(priority).trim() || 'Bình thường',
    budgetVal,
    String(target_employee || '').trim(),
    String(expected_date || '').trim(),
    String(created_by || 'Quản lý').trim(),
    createdAt
  );

  pushNotification(
    'OWNER',
    `Đề xuất mới: ${category}`,
    `${created_by} gửi đề xuất #${id}: "${cleanTitle}"${budgetVal > 0 ? ` (Dự kiến ${budgetVal.toLocaleString('vi-VN')} đ)` : ''}`
  );
  logSystem('MANAGER', `Gửi đề xuất #${id} (${category}): ${cleanTitle}`);

  res.json({ proposal: db.prepare('SELECT * FROM manager_proposals WHERE id = ?').get(id) });
});

app.patch('/api/proposals/:id', (req, res) => {
  const prop = db.prepare('SELECT * FROM manager_proposals WHERE id = ?').get(req.params.id);
  if (!prop) return res.status(404).json({ error: 'Không tìm thấy đề xuất.' });

  const status = String(req.body?.status || prop.status).trim();
  const ownerNote = req.body?.owner_note !== undefined ? String(req.body.owner_note).trim() : prop.owner_note;
  const reviewedAt = status !== 'Chờ duyệt' ? nowVNDateTime() : '';

  db.prepare('UPDATE manager_proposals SET status = ?, owner_note = ?, reviewed_at = ? WHERE id = ?').run(
    status,
    ownerNote,
    reviewedAt,
    prop.id
  );

  pushNotification(
    'MANAGER',
    `Chủ quán ${status === 'Đã duyệt' ? 'đã duyệt' : status === 'Từ chối' ? 'từ chối' : 'cập nhật'} đề xuất #${prop.id}`,
    `"${prop.title}" → ${status}${ownerNote ? ` (${ownerNote})` : ''}`
  );
  logSystem('OWNER', `${status} đề xuất #${prop.id}: ${prop.title}`);

  res.json({ proposal: db.prepare('SELECT * FROM manager_proposals WHERE id = ?').get(prop.id) });
});

app.delete('/api/proposals/:id', (req, res) => {
  const prop = db.prepare('SELECT * FROM manager_proposals WHERE id = ?').get(req.params.id);
  if (!prop) return res.status(404).json({ error: 'Không tìm thấy đề xuất.' });
  if (prop.status !== 'Chờ duyệt') {
    return res.status(400).json({ error: 'Chỉ có thể thu hồi đề xuất đang ở trạng thái Chờ duyệt.' });
  }
  db.prepare('DELETE FROM manager_proposals WHERE id = ?').run(prop.id);
  logSystem('MANAGER', `Thu hồi đề xuất #${prop.id}: ${prop.title}`);
  res.json({ ok: true });
});

app.post('/api/upload/dish-image', (req, res) => {
  try {
    const { dataUrl } = req.body || {};
    const m = String(dataUrl || '').match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/);
    if (!m) {
      return res.status(400).json({ error: 'Định dạng ảnh không hợp lệ. Vui lòng chọn ảnh PNG, JPG, WEBP hoặc GIF.' });
    }
    const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
    const buf = Buffer.from(m[2].replace(/\s+/g, ''), 'base64');
    if (buf.length > 5 * 1024 * 1024) {
      return res.status(400).json({ error: 'Dung lượng ảnh vượt quá 5MB. Vui lòng chọn ảnh nhẹ hơn.' });
    }
    const dishesDir = path.join(ROOT_DIR, 'public', 'images', 'dishes');
    fs.mkdirSync(dishesDir, { recursive: true });
    const fileName = `CUSTOM_${Date.now()}_${Math.floor(100 + Math.random() * 900)}.${ext}`;
    fs.writeFileSync(path.join(dishesDir, fileName), buf);
    logSystem('OWNER', `Tải lên hình ảnh món ăn: ${fileName}`);
    res.json({ image_url: `/images/dishes/${fileName}` });
  } catch (err) {
    res.status(500).json({ error: `Không thể lưu ảnh: ${err.message}` });
  }
});

app.post('/api/menu', (req, res) => {
  const {
    id,
    name,
    category = 'Món chính',
    region = 'Toàn quốc',
    price,
    cost = 0,
    status = 'Đang bán',
    image_url = '/images/dishes/MC01.png',
    recipe_summary = '',
    description = '',
    is_featured = 0,
    is_vegetarian = 0,
  } = req.body || {};

  if (!name || !price) return res.status(400).json({ error: 'Vui lòng nhập tên món và giá bán.' });
  const prefix = category.includes('Nước') ? 'NU' : category.includes('Tráng') ? 'TM' : category.includes('phụ') ? 'MP' : 'MC';
  const code = id || genId(prefix).slice(0, 6);
  const p = Number(price);
  const c = Number(cost || Math.round(p * 0.45));
  const gp = p - c;
  const margin = p > 0 ? +((gp / p) * 100).toFixed(2) : 0;

  db.prepare(`
    INSERT INTO menu_items (
      id, name, category, region, price, cost, gross_profit, margin_pct, status,
      image_url, recipe_summary, description, is_featured, is_vegetarian
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(code, name, category, region, p, c, gp, margin, status, image_url, recipe_summary, description || `Món ${name} đặc sản Bếp Việt.`, is_featured ? 1 : 0, is_vegetarian ? 1 : 0);

  logSystem('MANAGER', `Thêm món mới vào thực đơn: ${name} (${code})`);
  res.json({ item: db.prepare('SELECT * FROM menu_items WHERE id = ?').get(code) });
});

app.put('/api/menu/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Không tìm thấy món ăn.' });

  const name = req.body.name ?? existing.name;
  const category = req.body.category ?? existing.category;
  const region = req.body.region ?? existing.region;
  const p = req.body.price !== undefined ? Number(req.body.price) : existing.price;
  const c = req.body.cost !== undefined ? Number(req.body.cost) : existing.cost;
  const gp = p - c;
  const margin = p > 0 ? +((gp / p) * 100).toFixed(2) : 0;
  const status = req.body.status ?? existing.status;
  const description = req.body.description ?? existing.description;
  const recipe_summary = req.body.recipe_summary ?? existing.recipe_summary;
  const image_url = req.body.image_url ?? existing.image_url;
  const is_featured = req.body.is_featured !== undefined ? (req.body.is_featured ? 1 : 0) : existing.is_featured;
  const is_vegetarian = req.body.is_vegetarian !== undefined ? (req.body.is_vegetarian ? 1 : 0) : existing.is_vegetarian;

  db.prepare(`
    UPDATE menu_items
    SET name = ?, category = ?, region = ?, price = ?, cost = ?, gross_profit = ?, margin_pct = ?,
        status = ?, description = ?, recipe_summary = ?, image_url = ?, is_featured = ?, is_vegetarian = ?
    WHERE id = ?
  `).run(name, category, region, p, c, gp, margin, status, description, recipe_summary, image_url, is_featured, is_vegetarian, existing.id);

  logSystem('MANAGER', `Cập nhật thực đơn: ${name} (${existing.id})`);
  res.json({ item: db.prepare('SELECT * FROM menu_items WHERE id = ?').get(existing.id) });
});

app.get('/api/inventory', (req, res) => {
  const ingredients = db.prepare('SELECT * FROM ingredients ORDER BY id ASC').all();
  const logs = db.prepare('SELECT * FROM inventory_logs ORDER BY date DESC, id DESC LIMIT 80').all();
  const suppliers = db.prepare('SELECT * FROM suppliers ORDER BY id ASC').all();
  const purchaseOrders = db.prepare('SELECT * FROM purchase_orders ORDER BY created_at DESC LIMIT 40').all();
  res.json({ ingredients, logs, suppliers, purchaseOrders });
});

app.post('/api/purchase-orders', (req, res) => {
  const {
    supplier_id = 'NCC001',
    payment_method = 'Chuyển khoản',
    created_by = 'Quản lý',
    receive_immediately = true,
    note = 'Đặt mua bổ sung nguyên liệu theo định mức tuần',
    items = [],
  } = req.body || {};

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Vui lòng chọn ít nhất 1 nguyên liệu cần đặt mua.' });
  }

  const supp = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(supplier_id);
  const poId = genId('PN');
  const ts = nowVNDateTime();
  let total = 0;

  db.exec('BEGIN TRANSACTION;');
  try {
    const normalized = [];
    for (const it of items) {
      const ing = db.prepare('SELECT * FROM ingredients WHERE id = ?').get(it.ingredient_id);
      if (!ing) continue;
      const qty = Math.max(1, Number(it.qty || 1));
      const cost = Number(it.unit_cost ?? ing.unit_cost ?? 0);
      const lineTotal = Math.round(qty * cost);
      total += lineTotal;
      normalized.push({ ing, qty, cost, lineTotal });
    }

    db.prepare(`
      INSERT INTO purchase_orders (id, supplier_id, supplier_name, created_at, received_at, status, total_amount, payment_method, created_by, note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      poId,
      supplier_id,
      supp?.name || supplier_id,
      ts,
      receive_immediately ? ts : '',
      receive_immediately ? 'Đã nhận đủ' : 'Chờ giao hàng',
      total,
      payment_method,
      created_by,
      note
    );

    normalized.forEach((n, idx) => {
      db.prepare(`
        INSERT INTO purchase_order_items (id, po_id, ingredient_id, ingredient_name, qty, unit, unit_cost, line_total, received_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(`${poId}_${idx + 1}`, poId, n.ing.id, n.ing.name, n.qty, n.ing.unit, n.cost, n.lineTotal, receive_immediately ? ts : '');

      if (receive_immediately) {
        const newStock = +(Number(n.ing.current_stock || 0) + n.qty).toFixed(2);
        const newVal = Math.round(newStock * n.cost);
        let alert = 'Đủ hàng';
        if (n.ing.forecast_7d_need > newStock) alert = 'Cần nhập tuần tới';
        db.prepare(
          'UPDATE ingredients SET current_stock = ?, unit_cost = ?, stock_value = ?, alert_status = ? WHERE id = ?'
        ).run(newStock, n.cost, newVal, alert, n.ing.id);

        db.prepare(
          'INSERT INTO inventory_logs (id, date, ingredient_id, ingredient_name, tx_type, qty_delta, unit, unit_cost, stock_after, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).run(genId('KN'), nowVNDate(), n.ing.id, n.ing.name, 'Nhập kho', n.qty, n.ing.unit, n.cost, newStock, `Nhận từ phiếu nhập #${poId}`);
      }
    });

    if (receive_immediately && total > 0) {
      db.prepare(`
        INSERT INTO cashbook (id, tx_time, tx_type, description, amount, method, ref_id, actor, status)
        VALUES (?, ?, 'Chi', ?, ?, ?, ?, ?, 'Đã thanh toán')
      `).run(genId('TC'), ts, `Chi mua nguyên liệu (${supp?.name || supplier_id})`, total, payment_method, poId, created_by);
    }

    logSystem('MANAGER', `Tạo phiếu đặt thực phẩm #${poId} (${total.toLocaleString('vi-VN')} đ)`);
    db.exec('COMMIT;');
  } catch (e) {
    db.exec('ROLLBACK;');
    return res.status(500).json({ error: e.message });
  }

  res.json({ purchaseOrder: db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(poId) });
});

// ==========================================
// 8. OWNER / ADMIN (CHỦ QUÁN): EXECUTIVE DASHBOARD, HR, PAYROLL, TABLES, SETTINGS
// ==========================================
app.get('/api/owner/overview', (req, res) => {
  unlockMaturePoints();

  const dmBounds = db
    .prepare('SELECT MIN(date) as minDate, MAX(date) as maxDate FROM daily_metrics')
    .get();
  const paidBounds = db
    .prepare("SELECT MIN(date) as minDate, MAX(date) as maxDate FROM orders WHERE payment_status = 'Đã thanh toán'")
    .get();
  const minCandidates = [dmBounds?.minDate, paidBounds?.minDate].filter(Boolean).sort();
  const maxCandidates = [dmBounds?.maxDate, paidBounds?.maxDate].filter(Boolean).sort();
  const minDate = minCandidates[0] || '2026-11-07';
  const maxDate = maxCandidates[maxCandidates.length - 1] || '2026-12-06';

  const isoRe = /^\d{4}-\d{2}-\d{2}$/;
  let fromDate = isoRe.test(String(req.query.from || '')) ? String(req.query.from) : minDate;
  let toDate = isoRe.test(String(req.query.to || '')) ? String(req.query.to) : maxDate;
  if (fromDate < minDate) fromDate = minDate;
  if (fromDate > maxDate) fromDate = maxDate;
  if (toDate < minDate) toDate = minDate;
  if (toDate > maxDate) toDate = maxDate;
  if (fromDate > toDate) {
    const tmp = fromDate;
    fromDate = toDate;
    toDate = tmp;
  }

  const daysCount = Math.max(
    1,
    Math.round((new Date(`${toDate}T00:00:00Z`) - new Date(`${fromDate}T00:00:00Z`)) / 86400000) + 1
  );
  const isFullPeriod = fromDate === minDate && toDate === maxDate;

  const dailyMetrics = db
    .prepare('SELECT * FROM daily_metrics WHERE date >= ? AND date <= ? ORDER BY date ASC')
    .all(fromDate, toDate);
  const forecast7d = db.prepare('SELECT * FROM forecast_7d ORDER BY date ASC').all();
  const fullFinancial30d = db.prepare('SELECT * FROM financial_30d ORDER BY id ASC').all();
  const target = db.prepare('SELECT * FROM targets LIMIT 1').get();

  // Live revenue across paid orders in selected date range
  const paidAgg = isFullPeriod
    ? db
        .prepare("SELECT COUNT(*) as cnt, SUM(actual_received) as rev, SUM(estimated_cost) as cost, SUM(subtotal) as subtotal, SUM(voucher_discount) as v_disc, SUM(points_discount) as p_disc, SUM(service_fee_amount) as svc_fee, SUM(vat_amount) as vat_total FROM orders WHERE payment_status = 'Đã thanh toán'")
        .get()
    : db
        .prepare("SELECT COUNT(*) as cnt, SUM(actual_received) as rev, SUM(estimated_cost) as cost, SUM(subtotal) as subtotal, SUM(voucher_discount) as v_disc, SUM(points_discount) as p_disc, SUM(service_fee_amount) as svc_fee, SUM(vat_amount) as vat_total FROM orders WHERE payment_status = 'Đã thanh toán' AND date >= ? AND date <= ?")
        .get(fromDate, toDate);

  const totalNetRevenue = Number(paidAgg?.rev || 0);
  const totalCompletedOrders = Number(paidAgg?.cnt || 0);
  const totalCogs = Number(paidAgg?.cost || 0);
  const totalServiceFee = Number(paidAgg?.svc_fee || 0);
  const totalVat = Number(paidAgg?.vat_total || 0);
  const foodRevenueExTax = Math.max(0, totalNetRevenue - totalServiceFee - totalVat);
  const { serviceFeeRate, vatRate } = getTaxAndFeeRates();

  const statusBreakdown = isFullPeriod
    ? db.prepare('SELECT order_status, COUNT(*) as cnt FROM orders GROUP BY order_status').all()
    : db
        .prepare('SELECT order_status, COUNT(*) as cnt FROM orders WHERE date >= ? AND date <= ? GROUP BY order_status')
        .all(fromDate, toDate);

  const channelBreakdown = isFullPeriod
    ? db
        .prepare("SELECT channel, COUNT(*) as cnt, SUM(actual_received) as rev FROM orders WHERE payment_status = 'Đã thanh toán' GROUP BY channel")
        .all()
    : db
        .prepare("SELECT channel, COUNT(*) as cnt, SUM(actual_received) as rev FROM orders WHERE payment_status = 'Đã thanh toán' AND date >= ? AND date <= ? GROUP BY channel")
        .all(fromDate, toDate);

  const shiftBreakdown = isFullPeriod
    ? db
        .prepare("SELECT shift_name, COUNT(*) as cnt, SUM(actual_received) as rev FROM orders WHERE payment_status = 'Đã thanh toán' GROUP BY shift_name")
        .all()
    : db
        .prepare("SELECT shift_name, COUNT(*) as cnt, SUM(actual_received) as rev FROM orders WHERE payment_status = 'Đã thanh toán' AND date >= ? AND date <= ? GROUP BY shift_name")
        .all(fromDate, toDate);

  const paymentBreakdown = isFullPeriod
    ? db.prepare('SELECT method, COUNT(*) as cnt, SUM(amount) as rev FROM payments GROUP BY method').all()
    : db
        .prepare('SELECT method, COUNT(*) as cnt, SUM(amount) as rev FROM payments WHERE substr(paid_at, 1, 10) >= ? AND substr(paid_at, 1, 10) <= ? GROUP BY method')
        .all(fromDate, toDate);

  const topDishes = isFullPeriod
    ? db.prepare('SELECT * FROM menu_items ORDER BY revenue_30d DESC LIMIT 10').all()
    : db
        .prepare(
          `SELECT m.id, m.name, m.category, m.region, m.price, m.cost, m.image_url, m.status,
                  SUM(oi.qty) as sold_30d, SUM(oi.line_total) as revenue_30d
           FROM order_items oi
           JOIN orders o ON o.id = oi.order_id
           JOIN menu_items m ON m.id = oi.menu_item_id
           WHERE o.payment_status = 'Đã thanh toán' AND o.date >= ? AND o.date <= ?
           GROUP BY oi.menu_item_id
           ORDER BY revenue_30d DESC
           LIMIT 10`
        )
        .all(fromDate, toDate);

  const ingredientCostByGroup = isFullPeriod
    ? db
        .prepare(
          `SELECT i.group_name, SUM(poi.line_total) as total_spend
           FROM purchase_order_items poi
           JOIN ingredients i ON i.id = poi.ingredient_id
           GROUP BY i.group_name
           ORDER BY total_spend DESC`
        )
        .all()
    : db
        .prepare(
          `SELECT i.group_name, SUM(poi.line_total) as total_spend
           FROM purchase_order_items poi
           JOIN purchase_orders po ON po.id = poi.po_id
           JOIN ingredients i ON i.id = poi.ingredient_id
           WHERE substr(po.created_at, 1, 10) >= ? AND substr(po.created_at, 1, 10) <= ?
           GROUP BY i.group_name
           ORDER BY total_spend DESC`
        )
        .all(fromDate, toDate);

  const rfmSummary = db
    .prepare('SELECT rfm_segment, COUNT(*) as cnt, SUM(monetary_vnd) as total_spend FROM customers GROUP BY rfm_segment ORDER BY total_spend DESC')
    .all();

  const payroll = db.prepare('SELECT * FROM payroll ORDER BY id ASC').all();
  const employees = db.prepare('SELECT * FROM employees ORDER BY id ASC').all();
  const allVouchers = db.prepare('SELECT * FROM vouchers ORDER BY id ASC').all();
  const recentLogs = db.prepare('SELECT * FROM system_logs ORDER BY log_time DESC LIMIT 20').all();
  const proposals = db
    .prepare("SELECT * FROM manager_proposals ORDER BY CASE WHEN status = 'Chờ duyệt' THEN 0 ELSE 1 END, created_at DESC")
    .all();
  const pendingProposalsCount = proposals.filter((p) => p.status === 'Chờ duyệt').length;

  // Dish targets with real period actuals
  const dishTargetRows = db
    .prepare(
      `SELECT dt.menu_item_id, dt.target_qty, dt.note,
              m.name, m.category, m.price, m.cost, m.margin_pct, m.image_url, m.sold_30d, m.revenue_30d
       FROM dish_targets dt
       JOIN menu_items m ON m.id = dt.menu_item_id
       ORDER BY dt.target_qty DESC`
    )
    .all();
  let periodDishSalesMap = null;
  if (!isFullPeriod) {
    const periodSales = db
      .prepare(
        `SELECT oi.menu_item_id, SUM(oi.qty) as qty, SUM(oi.line_total) as rev
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE o.payment_status = 'Đã thanh toán' AND o.date >= ? AND o.date <= ?
         GROUP BY oi.menu_item_id`
      )
      .all(fromDate, toDate);
    periodDishSalesMap = Object.fromEntries(periodSales.map((r) => [r.menu_item_id, r]));
  }
  const dishTargets = dishTargetRows.map((dt) => {
    const actualQty = isFullPeriod
      ? Number(dt.sold_30d || 0)
      : Number(periodDishSalesMap?.[dt.menu_item_id]?.qty || 0);
    const actualRev = isFullPeriod
      ? Number(dt.revenue_30d || 0)
      : Number(periodDishSalesMap?.[dt.menu_item_id]?.rev || 0);
    const targetQty = Math.max(1, Number(dt.target_qty || 1));
    const pct = +((actualQty / targetQty) * 100).toFixed(1);
    return {
      menu_item_id: dt.menu_item_id,
      name: dt.name,
      category: dt.category,
      price: Number(dt.price || 0),
      margin_pct: Number(dt.margin_pct || 0),
      image_url: dt.image_url,
      target_qty: targetQty,
      actual_qty: actualQty,
      actual_rev: actualRev,
      completion_pct: pct,
      note: dt.note || '',
    };
  });

  // Per-staff KPIs with real period actuals from orders
  const dateFilterSql = isFullPeriod ? '' : ' AND date >= ? AND date <= ?';
  const dateFilterParams = isFullPeriod ? [] : [fromDate, toDate];
  const staffPerfRows = db
    .prepare(
      `SELECT staff_id as emp_id, COUNT(*) as cnt, SUM(actual_received) as rev
       FROM orders WHERE payment_status = 'Đã thanh toán' AND staff_id != ''${dateFilterSql}
       GROUP BY staff_id`
    )
    .all(...dateFilterParams);
  const cashierPerfRows = db
    .prepare(
      `SELECT cashier_id as emp_id, COUNT(*) as cnt, SUM(actual_received) as rev
       FROM orders WHERE payment_status = 'Đã thanh toán' AND cashier_id != ''${dateFilterSql}
       GROUP BY cashier_id`
    )
    .all(...dateFilterParams);
  const headChefPerfRows = db
    .prepare(
      `SELECT head_chef_id as emp_id, COUNT(*) as cnt, SUM(actual_received) as rev
       FROM orders WHERE payment_status = 'Đã thanh toán' AND head_chef_id != ''${dateFilterSql}
       GROUP BY head_chef_id`
    )
    .all(...dateFilterParams);
  const asstChefPerfRows = db
    .prepare(
      `SELECT asst_chef_id as emp_id, COUNT(*) as cnt, SUM(actual_received) as rev
       FROM orders WHERE payment_status = 'Đã thanh toán' AND asst_chef_id != ''${dateFilterSql}
       GROUP BY asst_chef_id`
    )
    .all(...dateFilterParams);

  const perfByEmp = {};
  for (const r of [...staffPerfRows, ...cashierPerfRows, ...headChefPerfRows, ...asstChefPerfRows]) {
    perfByEmp[r.emp_id] = { cnt: Number(r.cnt || 0), rev: Number(r.rev || 0) };
  }
  const attKpiRows = isFullPeriod
    ? db.prepare('SELECT employee_id as emp_id, COUNT(*) as shifts FROM attendance GROUP BY employee_id').all()
    : db
        .prepare('SELECT employee_id as emp_id, COUNT(*) as shifts FROM attendance WHERE date >= ? AND date <= ? GROUP BY employee_id')
        .all(fromDate, toDate);
  const shiftsByEmp = Object.fromEntries(attKpiRows.map((r) => [r.emp_id, Number(r.shifts || 0)]));
  const skRows = db.prepare('SELECT * FROM staff_kpi_targets').all();
  const skMap = Object.fromEntries(skRows.map((r) => [r.employee_id, r]));
  const payrollByEmp = Object.fromEntries(payroll.map((p) => [p.employee_id, p]));

  const staffKpis = employees
    .filter((e) => e.role_code !== 'OWNER')
    .map((e) => {
      const isSupportRole = ['Bảo vệ', 'Tạp vụ'].includes(e.title);
      const cfg = skMap[e.id] || {
        metric_type: e.title === 'Nhân viên' ? 'revenue' : isSupportRole ? 'shifts' : 'orders',
        target_value: e.title === 'Quản lý' ? 3400 : e.title === 'Nhân viên' ? 60000000 : isSupportRole ? 26 : e.title === 'Bếp phụ' ? 850 : 1500,
        bonus_amount: e.title === 'Quản lý' ? 500000 : e.title === 'Bếp chính' ? 300000 : 200000,
        note: '',
      };
      const perf =
        e.title === 'Quản lý'
          ? { cnt: totalCompletedOrders, rev: totalNetRevenue }
          : perfByEmp[e.id] || { cnt: 0, rev: 0 };
      const actualShifts = Number(shiftsByEmp[e.id] || 0);
      const actualVal =
        cfg.metric_type === 'revenue'
          ? perf.rev
          : cfg.metric_type === 'shifts'
          ? actualShifts
          : perf.cnt;
      const targetVal = Math.max(1, Number(cfg.target_value || 1));
      const pct = +((actualVal / targetVal) * 100).toFixed(1);
      const pr = payrollByEmp[e.id];
      return {
        employee_id: e.id,
        name: e.name,
        title: e.title,
        metric_type: cfg.metric_type,
        target_value: targetVal,
        actual_value: actualVal,
        actual_orders: perf.cnt,
        actual_revenue: perf.rev,
        actual_shifts: actualShifts,
        completion_pct: pct,
        bonus_amount: Number(cfg.bonus_amount || 0),
        current_payroll_bonus: Number(pr?.bonus || 0),
        note: cfg.note || '',
      };
    });
  const expenseAgg = isFullPeriod
    ? db.prepare("SELECT COUNT(*) as cnt, SUM(amount) as total FROM cashbook WHERE tx_type = 'Chi'").get()
    : db
        .prepare("SELECT COUNT(*) as cnt, SUM(amount) as total FROM cashbook WHERE tx_type = 'Chi' AND substr(tx_time, 1, 10) >= ? AND substr(tx_time, 1, 10) <= ?")
        .get(fromDate, toDate);
  const totalExpense = Number(expenseAgg?.total || 0);
  const expenseCount = Number(expenseAgg?.cnt || 0);
  const expenses = isFullPeriod
    ? db.prepare("SELECT * FROM cashbook WHERE tx_type = 'Chi' ORDER BY tx_time DESC, id DESC").all()
    : db
        .prepare("SELECT * FROM cashbook WHERE tx_type = 'Chi' AND substr(tx_time, 1, 10) >= ? AND substr(tx_time, 1, 10) <= ? ORDER BY tx_time DESC, id DESC")
        .all(fromDate, toDate);
  const expenseByMethod = isFullPeriod
    ? db
        .prepare("SELECT method, COUNT(*) as cnt, SUM(amount) as total FROM cashbook WHERE tx_type = 'Chi' GROUP BY method ORDER BY total DESC")
        .all()
    : db
        .prepare("SELECT method, COUNT(*) as cnt, SUM(amount) as total FROM cashbook WHERE tx_type = 'Chi' AND substr(tx_time, 1, 10) >= ? AND substr(tx_time, 1, 10) <= ? GROUP BY method ORDER BY total DESC")
        .all(fromDate, toDate);

  const latestDaily = dailyMetrics[dailyMetrics.length - 1] || { date: toDate, daily_revenue: 0, total_orders: 0 };
  const prevDaily = dailyMetrics[dailyMetrics.length - 2] || latestDaily;
  const targetAmount = Number(target?.target_amount || 360000000);
  const targetPct = targetAmount > 0 ? +((totalNetRevenue / targetAmount) * 100).toFixed(1) : 100;

  const vDiscVal = Number(paidAgg?.v_disc || 0);
  const pDiscVal = Number(paidAgg?.p_disc || 0);
  // Standardize gross food sales to the exact pre-tax (before VAT & Service Fee) basis
  // so that: grossFoodExTax - voucherDiscount - pointsDiscount === foodRevenueExTax (0 VND discrepancy)
  const grossFoodExTax = foodRevenueExTax + vDiscVal + pDiscVal;
  const grossProfitVal = foodRevenueExTax + totalServiceFee - totalCogs;
  const netCashFlow = totalNetRevenue - totalExpense;
  const netAfterVatCashFlow = totalNetRevenue - totalVat - totalExpense;
  const marginPct = totalNetRevenue > 0 ? +((netCashFlow / totalNetRevenue) * 100).toFixed(2) : 0;
  const financial30d = [
    { id: 1, item_name: 'Tổng tiền món trước giảm', amount: grossFoodExTax, explanation: `Giá trị món trước VAT & DV (${totalCompletedOrders.toLocaleString('vi-VN')} đơn hoàn thành)` },
    { id: 2, item_name: 'Giảm Voucher', amount: vDiscVal, explanation: 'Tổng giảm trực tiếp theo Voucher trong kỳ' },
    { id: 3, item_name: 'Giảm điểm thành viên', amount: pDiscVal, explanation: 'Điểm đã sử dụng (1 điểm = 1 VNĐ)' },
    { id: 4, item_name: 'Doanh thu món thuần (trước VAT & DV)', amount: foodRevenueExTax, explanation: 'Doanh thu bán hàng sau giảm giá, chưa tính VAT & Phí DV' },
    { id: 5, item_name: `Thuế GTGT (VAT ${vatRate}%) thu hộ`, amount: totalVat, explanation: 'Thuế VAT thu hộ trên hóa đơn (kê khai nộp ngân sách)' },
    { id: 6, item_name: `Phí dịch vụ (DV ${serviceFeeRate}%)`, amount: totalServiceFee, explanation: 'Phí dịch vụ phục vụ thu trên hóa đơn khách hàng' },
    { id: 7, item_name: 'TỔNG THU THỰC NHẬN (GỒM VAT + DV)', amount: totalNetRevenue, explanation: 'Tổng tiền thực thu khớp giao dịch Tiền mặt & VietQR' },
    { id: 8, item_name: 'Giá vốn đơn hoàn thành', amount: totalCogs, explanation: 'Giá vốn theo định lượng công thức các đơn trong kỳ' },
    { id: 9, item_name: 'Lãi gộp (trước VAT thu hộ)', amount: grossProfitVal, explanation: 'Doanh thu món thuần + Phí DV trừ giá vốn đơn hoàn thành' },
    { id: 10, item_name: 'TỔNG CHI TIỀN', amount: totalExpense, explanation: `Tổng ${expenseCount} phiếu chi vận hành phát sinh trong kỳ` },
    { id: 11, item_name: 'DÒNG TIỀN THUẦN (CHƯA TRỪ VAT NỘP)', amount: netCashFlow, explanation: 'Tổng thu thực nhận trừ tổng chi vận hành' },
    { id: 12, item_name: 'LỢI NHUẬN RÒNG SAU NGHĨA VỤ VAT', amount: netAfterVatCashFlow, explanation: 'Dòng tiền thuần trừ khoản thuế VAT thu hộ phải nộp' },
    { id: 13, item_name: 'Tỷ suất dòng tiền thuần (%)', amount: marginPct, explanation: 'Dòng tiền thuần / Tổng thu thực nhận' },
    { id: 14, item_name: 'Target doanh thu 30 ngày', amount: targetAmount, explanation: 'Mục tiêu doanh thu tháng hiện hành của Chủ quán' },
  ];

  res.json({
    dateRange: {
      from: fromDate,
      to: toDate,
      minDate,
      maxDate,
      daysCount,
      isFullPeriod,
    },
    kpis: {
      latestDayDate: latestDaily.date,
      latestDayRevenue: latestDaily.daily_revenue,
      prevDayRevenue: prevDaily.daily_revenue,
      latestDayOrders: latestDaily.total_orders,
      prevDayOrders: prevDaily.total_orders,
      totalNetRevenue,
      foodRevenueExTax,
      totalServiceFee,
      totalVat,
      serviceFeeRate,
      vatRate,
      totalCompletedOrders,
      targetAmount,
      targetPct,
      totalCogs30d: totalCogs,
      grossProfit30d: grossProfitVal,
      totalExpense,
      expenseCount,
    },
    target,
    dailyMetrics,
    forecast7d,
    financial30d,
    expenses,
    expenseByMethod,
    statusBreakdown,
    channelBreakdown,
    shiftBreakdown,
    paymentBreakdown,
    topDishes,
    ingredientCostByGroup,
    rfmSummary,
    payroll,
    employees,
    vouchers: allVouchers,
    proposals,
    pendingProposalsCount,
    dishTargets,
    staffKpis,
    recentLogs,
  });
});

app.get('/api/owner/payroll', (req, res) => {
  const officialRows = db.prepare('SELECT * FROM payroll ORDER BY id ASC').all();
  const defaultFrom = officialRows[0]?.from_date || '2026-11-07';
  const defaultTo = officialRows[0]?.to_date || '2026-12-06';
  const from = String(req.query.from || defaultFrom);
  const to = String(req.query.to || defaultTo);

  const officialBonusByEmp = Object.fromEntries(
    officialRows.map((r) => [r.employee_id, Number(r.bonus || 0)])
  );

  if (from === defaultFrom && to === defaultTo) {
    return res.json({
      from,
      to,
      isOfficial: true,
      payroll: officialRows.map((r) => ({ ...r, bonus: Number(r.bonus || 0) })),
    });
  }

  const employees = db.prepare('SELECT * FROM employees ORDER BY id ASC').all();
  const attRows = db
    .prepare('SELECT employee_id, COUNT(*) as shifts FROM attendance WHERE date >= ? AND date <= ? GROUP BY employee_id')
    .all(from, to);
  const attMap = Object.fromEntries(attRows.map((r) => [r.employee_id, Number(r.shifts || 0)]));

  // Also include scheduled shifts for dates after official attendance period (e.g. 2026-12-07+)
  const extraAssign = db
    .prepare("SELECT employee_id, COUNT(*) as shifts FROM shift_assignments WHERE date >= ? AND date <= ? AND date > '2026-12-06' GROUP BY employee_id")
    .all(from, to);
  for (const r of extraAssign) {
    attMap[r.employee_id] = (attMap[r.employee_id] || 0) + Number(r.shifts || 0);
  }

  const dynamicPayroll = employees
    .filter((e) => e.role_code !== 'OWNER')
    .map((e, idx) => {
      const workShifts = attMap[e.id] || 0;
      const basePerShift = Number(e.wage_per_shift || 200000);
      const baseTotal = workShifts * basePerShift;
      const allowance = Math.round(baseTotal * 0.03);
      const bonus = Number(officialBonusByEmp[e.id] || 0);
      const netPay = baseTotal + allowance + bonus;
      return {
        id: `BL${String(idx + 1).padStart(3, '0')}`,
        employee_id: e.id,
        employee_name: e.name,
        title: e.title,
        from_date: from,
        to_date: to,
        work_shifts: workShifts,
        base_per_shift: basePerShift,
        base_total: baseTotal,
        allowance,
        bonus,
        deduction: 0,
        net_pay: netPay,
        status: to <= defaultTo ? 'Đã chốt' : 'Tạm tính',
      };
    });

  res.json({ from, to, isOfficial: false, payroll: dynamicPayroll });
});

app.put('/api/owner/payroll/:employeeId/bonus', (req, res) => {
  const empId = String(req.params.employeeId || '').trim();
  const bonus = Math.max(0, Math.round(Number(req.body?.bonus ?? 0)));
  if (Number.isNaN(bonus)) {
    return res.status(400).json({ error: 'Số tiền thưởng không hợp lệ.' });
  }
  const note = req.body?.note !== undefined ? String(req.body.note).trim() : null;

  const pr = db.prepare('SELECT * FROM payroll WHERE employee_id = ?').get(empId);
  if (!pr) {
    return res.status(404).json({ error: 'Không tìm thấy bản ghi bảng lương của nhân sự này.' });
  }

  const netPay = Number(pr.base_total || 0) + Number(pr.allowance || 0) + bonus - Number(pr.deduction || 0);
  db.prepare(
    'UPDATE payroll SET bonus = ?, net_pay = ?, note = COALESCE(?, note) WHERE id = ?'
  ).run(bonus, netPay, note, pr.id);
  syncPayrollCashbook(db);

  const updated = db.prepare('SELECT * FROM payroll WHERE id = ?').get(pr.id);
  logSystem('OWNER', `Cập nhật thưởng cho ${pr.employee_name}: ${bonus.toLocaleString('vi-VN')} đ`);
  res.json({ payroll: updated });
});

app.put('/api/owner/target', (req, res) => {
  const { target_amount, target_orders, target_profit, target_aov, period_name, note } = req.body || {};
  if (!target_amount || Number(target_amount) <= 0) {
    return res.status(400).json({ error: 'Mục tiêu doanh thu phải lớn hơn 0.' });
  }
  const paidRev =
    db.prepare("SELECT SUM(actual_received) as rev FROM orders WHERE payment_status = 'Đã thanh toán'").get()?.rev || 0;
  const tgt = Number(target_amount);
  const pct = +((paidRev / tgt) * 100).toFixed(2);
  const rem = Math.max(0, tgt - paidRev);

  db.prepare(`
    UPDATE targets
    SET target_amount = ?,
        target_orders = COALESCE(?, target_orders),
        target_profit = COALESCE(?, target_profit),
        target_aov = COALESCE(?, target_aov),
        period_name = COALESCE(?, period_name),
        actual_amount = ?,
        completion_pct = ?,
        remaining_amount = ?,
        note = COALESCE(?, note)
    WHERE id = 'MT001'
  `).run(
    tgt,
    target_orders !== undefined ? Math.max(1, Math.round(Number(target_orders))) : null,
    target_profit !== undefined ? Math.max(0, Math.round(Number(target_profit))) : null,
    target_aov !== undefined ? Math.max(1000, Math.round(Number(target_aov))) : null,
    period_name ?? null,
    paidRev,
    pct,
    rem,
    note ?? null
  );

  logSystem('OWNER', `Cập nhật Mục tiêu tháng: Doanh thu ${tgt.toLocaleString('vi-VN')} đ`);
  res.json({ target: db.prepare("SELECT * FROM targets WHERE id = 'MT001'").get() });
});

app.post('/api/owner/dish-targets', (req, res) => {
  const { menu_item_id, target_qty = 500, note = '' } = req.body || {};
  if (!menu_item_id) return res.status(400).json({ error: 'Vui lòng chọn món ăn.' });
  const dish = db.prepare('SELECT id, name FROM menu_items WHERE id = ?').get(menu_item_id);
  if (!dish) return res.status(404).json({ error: 'Không tìm thấy món ăn trong thực đơn.' });
  const qty = Math.max(1, Math.round(Number(target_qty || 1)));
  db.prepare(`
    INSERT INTO dish_targets (menu_item_id, target_qty, note)
    VALUES (?, ?, ?)
    ON CONFLICT(menu_item_id) DO UPDATE SET target_qty = excluded.target_qty, note = excluded.note
  `).run(menu_item_id, qty, String(note || '').trim());
  logSystem('OWNER', `Đặt mục tiêu món ${dish.name}: ${qty} phần/tháng`);
  res.json({ ok: true });
});

app.delete('/api/owner/dish-targets/:menuItemId', (req, res) => {
  const id = String(req.params.menuItemId || '').trim();
  db.prepare('DELETE FROM dish_targets WHERE menu_item_id = ?').run(id);
  logSystem('OWNER', `Gỡ mục tiêu món ${id}`);
  res.json({ ok: true });
});

app.put('/api/owner/staff-kpi/:employeeId', (req, res) => {
  const empId = String(req.params.employeeId || '').trim();
  const emp = db.prepare('SELECT id, name, title FROM employees WHERE id = ?').get(empId);
  if (!emp) return res.status(404).json({ error: 'Không tìm thấy nhân sự.' });
  const metricType =
    req.body?.metric_type === 'revenue'
      ? 'revenue'
      : req.body?.metric_type === 'shifts'
      ? 'shifts'
      : 'orders';
  const targetVal = Math.max(1, Math.round(Number(req.body?.target_value || 1)));
  const bonusAmt = Math.max(0, Math.round(Number(req.body?.bonus_amount || 0)));
  const note = String(req.body?.note || '').trim();
  db.prepare(`
    INSERT INTO staff_kpi_targets (employee_id, metric_type, target_value, bonus_amount, note)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(employee_id) DO UPDATE SET
      metric_type = excluded.metric_type,
      target_value = excluded.target_value,
      bonus_amount = excluded.bonus_amount,
      note = excluded.note
  `).run(empId, metricType, targetVal, bonusAmt, note);
  logSystem('OWNER', `Cập nhật KPI nhân sự ${emp.name}: mục tiêu ${targetVal.toLocaleString('vi-VN')}`);
  res.json({ ok: true });
});

app.post('/api/owner/staff-kpi/:employeeId/apply-bonus', (req, res) => {
  const empId = String(req.params.employeeId || '').trim();
  const pr = db.prepare('SELECT * FROM payroll WHERE employee_id = ?').get(empId);
  if (!pr) return res.status(404).json({ error: 'Không tìm thấy bản ghi bảng lương của nhân sự này.' });
  const sk = db.prepare('SELECT * FROM staff_kpi_targets WHERE employee_id = ?').get(empId);
  const addBonus = Math.max(0, Math.round(Number(req.body?.bonus_amount ?? sk?.bonus_amount ?? 0)));
  if (addBonus <= 0) return res.status(400).json({ error: 'Mức thưởng KPI phải lớn hơn 0.' });

  const newBonus = Number(pr.bonus || 0) + addBonus;
  const netPay = Number(pr.base_total || 0) + Number(pr.allowance || 0) + newBonus - Number(pr.deduction || 0);
  const bonusNote = `Thưởng đạt KPI (+${addBonus.toLocaleString('vi-VN')} đ)`;
  db.prepare('UPDATE payroll SET bonus = ?, net_pay = ?, note = ? WHERE id = ?').run(
    newBonus,
    netPay,
    bonusNote,
    pr.id
  );
  syncPayrollCashbook(db);
  logSystem('OWNER', `Cộng thưởng KPI cho ${pr.employee_name}: +${addBonus.toLocaleString('vi-VN')} đ (Tổng thưởng: ${newBonus.toLocaleString('vi-VN')} đ)`);
  res.json({ payroll: db.prepare('SELECT * FROM payroll WHERE id = ?').get(pr.id) });
});

app.post('/api/employees', (req, res) => {
  const {
    name,
    title = 'Nhân viên',
    wage_per_shift = 200000,
    shift_rule = 'Đăng ký ca',
    note = '',
  } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Vui lòng nhập họ tên nhân sự.' });

  const roleMap = {
    'Chủ quán': ['OWNER', 'admin', 'NV'],
    'Quản lý': ['MANAGER', 'Quanly', 'QL'],
    'Nhân viên': ['STAFF', 'Nhanvien', 'NV'],
    'Bảo vệ': ['SUPPORT', 'Baovetapvu', 'BV'],
    'Tạp vụ': ['SUPPORT', 'Baovetapvu', 'TV'],
    'Bếp chính': ['KITCHEN', 'Daubep', 'BP'],
    'Bếp phụ': ['KITCHEN', 'Daubep', 'BA'],
    'Thu ngân': ['CASHIER', 'Thungan', 'TN'],
  };
  const [roleCode, accUser, prefix] = roleMap[title] || ['STAFF', 'Nhanvien', 'NV'];
  const id = genId(prefix).slice(0, 6);
  const w = Number(wage_per_shift || 200000);

  db.prepare(`
    INSERT INTO employees (id, name, title, role_code, account_username, shift_rule, wage_per_shift, status, daily_wage, monthly_wage, note)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'Đang làm', ?, ?, ?)
  `).run(id, name, title, roleCode, accUser, shift_rule, w, w, w * 30, note);

  logSystem('OWNER', `Thêm nhân sự mới: ${name} (${title} - ${id})`);
  res.json({ employee: db.prepare('SELECT * FROM employees WHERE id = ?').get(id) });
});

app.put('/api/employees/:id', (req, res) => {
  const emp = db.prepare('SELECT * FROM employees WHERE id = ?').get(req.params.id);
  if (!emp) return res.status(404).json({ error: 'Không tìm thấy nhân viên.' });

  const name = req.body.name ?? emp.name;
  const title = req.body.title ?? emp.title;
  const shift_rule = req.body.shift_rule ?? emp.shift_rule;
  const w = req.body.wage_per_shift !== undefined ? Number(req.body.wage_per_shift) : emp.wage_per_shift;
  const status = req.body.status ?? emp.status;
  const note = req.body.note ?? emp.note;

  const roleMap = {
    'Chủ quán': ['OWNER', 'admin'],
    'Quản lý': ['MANAGER', 'Quanly'],
    'Nhân viên': ['STAFF', 'Nhanvien'],
    'Bảo vệ': ['SUPPORT', 'Baovetapvu'],
    'Tạp vụ': ['SUPPORT', 'Baovetapvu'],
    'Bếp chính': ['KITCHEN', 'Daubep'],
    'Bếp phụ': ['KITCHEN', 'Daubep'],
    'Thu ngân': ['CASHIER', 'Thungan'],
  };
  const [roleCode, accUser] = roleMap[title] || [emp.role_code, emp.account_username];

  db.prepare(`
    UPDATE employees
    SET name = ?, title = ?, role_code = ?, account_username = ?, shift_rule = ?, wage_per_shift = ?, daily_wage = ?, monthly_wage = ?, status = ?, note = ?
    WHERE id = ?
  `).run(name, title, roleCode, accUser, shift_rule, w, w, w * 30, status, note, emp.id);

  // Sync payroll table if employee has a payroll record
  const pr = db.prepare('SELECT * FROM payroll WHERE employee_id = ?').get(emp.id);
  if (pr) {
    const baseTotal = pr.work_shifts * w;
    const allowance = Math.round(baseTotal * 0.03);
    const bonus = Number(pr.bonus || 0);
    const net = baseTotal + allowance + bonus - Number(pr.deduction || 0);
    db.prepare(
      'UPDATE payroll SET employee_name = ?, title = ?, base_per_shift = ?, base_total = ?, allowance = ?, net_pay = ? WHERE id = ?'
    ).run(name, title, w, baseTotal, allowance, net, pr.id);
    syncPayrollCashbook(db);
  }

  logSystem('OWNER', `Chỉnh sửa nhân sự & lương: ${name} (${w.toLocaleString('vi-VN')} đ/ca)`);
  res.json({ employee: db.prepare('SELECT * FROM employees WHERE id = ?').get(emp.id) });
});

app.post('/api/tables', (req, res) => {
  const { id, name, zone = 'Trong nhà', capacity = 4 } = req.body || {};
  const maxRow = db
    .prepare("SELECT MAX(CAST(SUBSTR(id, 2) AS INTEGER)) as m FROM dining_tables WHERE id LIKE 'B%'")
    .get();
  const nextNum = String(Number(maxRow?.m || 0) + 1).padStart(2, '0');
  const tId = id || `B${nextNum}`;
  const tName = name || `Bàn ${nextNum}`;

  const exists = db.prepare('SELECT id FROM dining_tables WHERE id = ?').get(tId);
  if (exists) return res.status(400).json({ error: `Bàn ${tId} đã tồn tại.` });

  db.prepare(
    "INSERT INTO dining_tables (id, name, zone, capacity, status, clean_status) VALUES (?, ?, ?, ?, 'Đang hoạt động', 'Sạch')"
  ).run(tId, tName, zone, Number(capacity || 4));
  logSystem('OWNER', `Thêm bàn mới: ${tName} (${zone}, ${capacity} người)`);
  res.json({ table: db.prepare('SELECT * FROM dining_tables WHERE id = ?').get(tId) });
});

app.put('/api/tables/:id', (req, res) => {
  const tbl = db.prepare('SELECT * FROM dining_tables WHERE id = ?').get(req.params.id);
  if (!tbl) return res.status(404).json({ error: 'Không tìm thấy bàn ăn.' });

  const name = req.body.name ?? tbl.name;
  const zone = req.body.zone ?? tbl.zone;
  const capacity = req.body.capacity !== undefined ? Number(req.body.capacity) : tbl.capacity;
  const status = req.body.status ?? tbl.status;
  const clean_status = req.body.clean_status ?? tbl.clean_status;

  db.prepare(
    'UPDATE dining_tables SET name = ?, zone = ?, capacity = ?, status = ?, clean_status = ? WHERE id = ?'
  ).run(name, zone, capacity, status, clean_status, tbl.id);
  logSystem('OWNER', `Cập nhật cấu hình ${name}: sức chứa ${capacity} người (${zone})`);
  res.json({ table: db.prepare('SELECT * FROM dining_tables WHERE id = ?').get(tbl.id) });
});

app.delete('/api/tables/:id', (req, res) => {
  const open = db
    .prepare("SELECT id FROM orders WHERE date >= '2026-12-06' AND table_id = ? AND order_status NOT IN ('Hoàn thành', 'Đã hủy')")
    .get(req.params.id);
  if (open) return res.status(400).json({ error: 'Bàn đang có đơn phục vụ trong phiên hiện tại, không thể xóa.' });
  db.prepare('DELETE FROM dining_tables WHERE id = ?').run(req.params.id);
  logSystem('OWNER', `Xóa bàn ${req.params.id}`);
  res.json({ ok: true });
});

app.post('/api/vouchers', (req, res) => {
  const {
    code,
    discount_value,
    min_order_value = 0,
    limit_mode = 'both',
    end_date,
    max_uses,
  } = req.body || {};
  if (!code || !discount_value) return res.status(400).json({ error: 'Vui lòng nhập mã code và mức giảm.' });
  const cleanCode = String(code).trim().toUpperCase();
  const existing = db.prepare('SELECT id FROM vouchers WHERE UPPER(code) = ?').get(cleanCode);
  if (existing) return res.status(400).json({ error: `Mã voucher "${cleanCode}" đã tồn tại.` });

  let finalEndDate = '2027-12-31';
  let finalMaxUses = 500;
  if (limit_mode === 'date') {
    if (!end_date) return res.status(400).json({ error: 'Vui lòng chọn ngày hết hạn voucher.' });
    finalEndDate = String(end_date);
    finalMaxUses = 999999;
  } else if (limit_mode === 'quantity') {
    if (!max_uses || Number(max_uses) < 1) return res.status(400).json({ error: 'Số lượng voucher phải tối thiểu là 1.' });
    finalEndDate = '2099-12-31';
    finalMaxUses = Number(max_uses);
  } else {
    finalEndDate = end_date ? String(end_date) : '2027-12-31';
    finalMaxUses = max_uses && Number(max_uses) >= 1 ? Number(max_uses) : 500;
  }

  const id = genId('VC').slice(0, 6);
  db.prepare(`
    INSERT INTO vouchers (id, code, type, discount_value, min_order_value, start_date, end_date, max_uses, used_count, status)
    VALUES (?, ?, 'Giảm trực tiếp', ?, ?, ?, ?, ?, 0, 'Đang hoạt động')
  `).run(id, cleanCode, Number(discount_value), Number(min_order_value), nowVNDate(), finalEndDate, finalMaxUses);
  logSystem(
    'OWNER',
    `Tạo mã Voucher mới: ${cleanCode} (${
      limit_mode === 'date'
        ? `HSD ${finalEndDate}`
        : limit_mode === 'quantity'
        ? `${finalMaxUses} mã`
        : `${finalMaxUses} mã • HSD ${finalEndDate}`
    })`
  );
  res.json({ voucher: db.prepare('SELECT * FROM vouchers WHERE id = ?').get(id) });
});

app.put('/api/vouchers/:id', (req, res) => {
  const v = db.prepare('SELECT * FROM vouchers WHERE id = ?').get(req.params.id);
  if (!v) return res.status(404).json({ error: 'Không tìm thấy voucher.' });
  db.prepare(`
    UPDATE vouchers
    SET discount_value = ?, min_order_value = ?, max_uses = ?, status = ?
    WHERE id = ?
  `).run(
    req.body.discount_value !== undefined ? Number(req.body.discount_value) : v.discount_value,
    req.body.min_order_value !== undefined ? Number(req.body.min_order_value) : v.min_order_value,
    req.body.max_uses !== undefined ? Number(req.body.max_uses) : v.max_uses,
    req.body.status ?? v.status,
    v.id
  );
  if (req.body.status && req.body.status !== v.status) {
    logSystem('OWNER', `Đổi trạng thái Voucher ${v.code} → ${req.body.status}`);
  }
  res.json({ voucher: db.prepare('SELECT * FROM vouchers WHERE id = ?').get(v.id) });
});

app.put('/api/settings', (req, res) => {
  const updates = req.body?.updates || {};
  const stmt = db.prepare(
    "INSERT INTO settings (key, value, note) VALUES (?, ?, 'Cập nhật từ hệ thống') ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  );
  for (const [k, val] of Object.entries(updates)) {
    stmt.run(k, String(val));
  }
  logSystem('OWNER', 'Cập nhật cài đặt hệ thống');
  res.json({ settings: db.prepare('SELECT * FROM settings').all() });
});

app.get('/api/notifications', (req, res) => {
  const role = String(req.query.role || '');
  const rows = role
    ? db.prepare('SELECT * FROM notifications WHERE target_role = ? ORDER BY created_at DESC LIMIT 30').all(role)
    : db.prepare('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 30').all();
  res.json({ notifications: rows });
});

app.patch('/api/notifications/read-all', (req, res) => {
  const role = String(req.body?.role || '');
  if (role) {
    db.prepare("UPDATE notifications SET status = 'Đã đọc' WHERE target_role = ?").run(role);
  } else {
    db.prepare("UPDATE notifications SET status = 'Đã đọc'").run();
  }
  res.json({ ok: true });
});

// ==================== 5-ROLE -> OWNER FEEDBACK INBOX API ====================
const FEEDBACK_ROLE_LABELS = {
  MANAGER: 'Quản lý',
  STAFF: 'Nhân viên',
  KITCHEN: 'Đầu bếp',
  CASHIER: 'Thu ngân',
  SUPPORT: 'Bảo vệ & Tạp vụ',
  CUSTOMER: 'Khách hàng',
};

app.get('/api/feedback', (req, res) => {
  const senderRole = String(req.query.sender_role || '').trim().toUpperCase();
  const senderId = String(req.query.sender_id || '').trim();
  const status = String(req.query.status || '').trim();

  const clauses = [];
  const params = [];
  if (senderRole && senderRole !== 'ALL') {
    clauses.push('sender_role = ?');
    params.push(senderRole);
  }
  if (senderId) {
    clauses.push('sender_id = ?');
    params.push(senderId);
  }
  if (status && status !== 'ALL') {
    clauses.push('status = ?');
    params.push(status);
  }
  const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT * FROM feedback_messages ${whereSql} ORDER BY created_at DESC, id DESC LIMIT 100`)
    .all(...params);
  const pendingCount = db
    .prepare("SELECT COUNT(*) as c FROM feedback_messages WHERE status = 'Chờ Chủ quán xem'")
    .get().c;
  res.json({ feedback: rows, pendingCount });
});

app.post('/api/feedback', (req, res) => {
  const {
    sender_role = 'CUSTOMER',
    sender_id = '',
    sender_name = '',
    is_anonymous = false,
    category = 'Chất lượng dịch vụ',
    rating = 5,
    title = '',
    content = '',
  } = req.body || {};

  const roleCode = String(sender_role || 'CUSTOMER').trim().toUpperCase();
  const roleLabel = FEEDBACK_ROLE_LABELS[roleCode] || 'Khách hàng';
  const cleanTitle = String(title || '').trim();
  const cleanContent = String(content || '').trim();
  if (!cleanTitle || !cleanContent) {
    return res.status(400).json({ error: 'Vui lòng nhập đầy đủ tiêu đề và nội dung góp ý.' });
  }

  const id = genId('GY').slice(0, 8);
  const createdAt = nowVNDateTime();
  const anonFlag = is_anonymous ? 1 : 0;
  const displaySender = anonFlag
    ? `${roleLabel} (Ẩn danh)`
    : String(sender_name || '').trim() || roleLabel;
  const cleanRating = Math.max(1, Math.min(5, Math.round(Number(rating || 5))));

  db.prepare(`
    INSERT INTO feedback_messages (
      id, created_at, sender_role, sender_role_label, sender_id, sender_name,
      is_anonymous, category, rating, title, content, status, owner_reply, replied_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Chờ Chủ quán xem', '', '')
  `).run(
    id,
    createdAt,
    roleCode,
    roleLabel,
    String(sender_id || '').trim(),
    displaySender,
    anonFlag,
    String(category || 'Khác').trim(),
    cleanRating,
    cleanTitle,
    cleanContent
  );

  logSystem(roleCode, `Gửi góp ý #${id} tới Chủ quán: ${cleanTitle}`);
  pushNotification(
    'OWNER',
    'Góp ý mới',
    `[${roleLabel}] ${displaySender} vừa gửi góp ý: "${cleanTitle}" (${cleanRating}★)`
  );

  const created = db.prepare('SELECT * FROM feedback_messages WHERE id = ?').get(id);
  res.json({ feedback: created });
});

app.patch('/api/feedback/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM feedback_messages WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Không tìm thấy góp ý.' });

  const replyText = req.body?.owner_reply !== undefined ? String(req.body.owner_reply).trim() : row.owner_reply;
  const nextStatus =
    req.body?.status ||
    (replyText ? 'Đã phản hồi' : 'Đã tiếp nhận');
  const repliedAt = replyText ? nowVNDateTime() : row.replied_at || nowVNDateTime();

  db.prepare(`
    UPDATE feedback_messages
    SET status = ?, owner_reply = ?, replied_at = ?
    WHERE id = ?
  `).run(nextStatus, replyText, repliedAt, row.id);

  logSystem('OWNER', `Cập nhật góp ý #${row.id} → ${nextStatus}`);
  if (row.sender_role && row.sender_role !== 'OWNER') {
    pushNotification(
      row.sender_role,
      'Phản hồi góp ý từ Chủ quán',
      replyText
        ? `Chủ quán đã phản hồi góp ý "${row.title}": ${replyText}`
        : `Chủ quán đã tiếp nhận góp ý "${row.title}" của bạn.`
    );
  }

  res.json({ feedback: db.prepare('SELECT * FROM feedback_messages WHERE id = ?').get(row.id) });
});

app.delete('/api/feedback/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM feedback_messages WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Không tìm thấy góp ý.' });
  db.prepare('DELETE FROM feedback_messages WHERE id = ?').run(row.id);
  res.json({ ok: true });
});

// ==================== DISH STAR RATINGS & REVIEWS API ====================
function getDishReviewSummary(menuItemId) {
  const rows = db
    .prepare('SELECT rating, COUNT(*) as cnt FROM dish_reviews WHERE menu_item_id = ? GROUP BY rating')
    .all(menuItemId);
  const dist = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let total = 0;
  let sum = 0;
  for (const r of rows) {
    const k = Math.max(1, Math.min(5, Number(r.rating || 5)));
    const c = Number(r.cnt || 0);
    dist[k] = c;
    total += c;
    sum += k * c;
  }
  return {
    avg_rating: total > 0 ? Number((sum / total).toFixed(1)) : 0,
    review_count: total,
    distribution: dist,
  };
}

app.get('/api/dish-reviews', (req, res) => {
  const menuItemId = String(req.query.menu_item_id || '').trim();
  if (menuItemId) {
    const reviews = db
      .prepare('SELECT * FROM dish_reviews WHERE menu_item_id = ? ORDER BY created_at DESC, id DESC LIMIT 100')
      .all(menuItemId);
    return res.json({ reviews, summary: getDishReviewSummary(menuItemId) });
  }
  const reviews = db
    .prepare('SELECT * FROM dish_reviews ORDER BY created_at DESC, id DESC LIMIT 150')
    .all();
  res.json({ reviews });
});

app.post('/api/dish-reviews', (req, res) => {
  const {
    menu_item_id = '',
    customer_id = '',
    customer_name = '',
    rating = 5,
    comment = '',
  } = req.body || {};

  const dishId = String(menu_item_id || '').trim();
  const dish = db.prepare('SELECT id, name FROM menu_items WHERE id = ?').get(dishId);
  if (!dish) {
    return res.status(404).json({ error: 'Không tìm thấy món ăn cần đánh giá.' });
  }
  const cleanRating = Math.max(1, Math.min(5, Math.round(Number(rating || 5))));
  const cleanName = String(customer_name || '').trim() || 'Khách hàng Bếp Việt';
  const cleanComment = String(comment || '').trim();
  const id = genId('DG').slice(0, 8);
  const createdAt = nowVNDateTime();

  db.prepare(`
    INSERT INTO dish_reviews (id, menu_item_id, customer_id, customer_name, rating, comment, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, dish.id, String(customer_id || '').trim(), cleanName, cleanRating, cleanComment, createdAt);

  logSystem('CUSTOMER', `Đánh giá ${cleanRating}★ món ${dish.name} (${cleanName})`);
  if (cleanRating <= 3) {
    pushNotification(
      'OWNER',
      'Đánh giá món cần lưu ý',
      `${cleanName} đánh giá ${cleanRating}★ cho món "${dish.name}"${cleanComment ? `: "${cleanComment}"` : ''}`
    );
  }

  const created = db.prepare('SELECT * FROM dish_reviews WHERE id = ?').get(id);
  res.json({ review: created, summary: getDishReviewSummary(dish.id) });
});

app.delete('/api/dish-reviews/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM dish_reviews WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Không tìm thấy đánh giá.' });
  db.prepare('DELETE FROM dish_reviews WHERE id = ?').run(row.id);
  res.json({ ok: true, summary: getDishReviewSummary(row.menu_item_id) });
});

// ==================== SHIFT ATTENDANCE (CHECK-IN / CHECK-OUT) API ====================
app.get('/api/attendance', (req, res) => {
  const employeeId = String(req.query.employee_id || '').trim();
  const date = String(req.query.date || '').trim();
  const shiftName = String(req.query.shift_name || '').trim();

  const clauses = [];
  const params = [];
  if (employeeId) {
    clauses.push('employee_id = ?');
    params.push(employeeId);
  }
  if (date) {
    clauses.push('date = ?');
    params.push(date);
  }
  if (shiftName && shiftName !== 'ALL') {
    clauses.push('shift_name = ?');
    params.push(shiftName);
  }
  const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const logs = db
    .prepare(`SELECT * FROM attendance_logs ${whereSql} ORDER BY check_in_at DESC, id DESC LIMIT 120`)
    .all(...params);

  const activeLog = employeeId
    ? db
        .prepare("SELECT * FROM attendance_logs WHERE employee_id = ? AND status = 'Đang trong ca' ORDER BY check_in_at DESC LIMIT 1")
        .get(employeeId) || null
    : null;

  const activeNowCount = db
    .prepare("SELECT COUNT(*) as c FROM attendance_logs WHERE status = 'Đang trong ca'")
    .get().c;
  const completedCount = db
    .prepare("SELECT COUNT(*) as c FROM attendance_logs WHERE status = 'Đã hoàn thành ca'")
    .get().c;

  res.json({
    logs,
    activeLog,
    summary: {
      activeNowCount,
      completedCount,
      totalCount: logs.length,
    },
  });
});

app.post('/api/attendance/check-in', (req, res) => {
  const { employee_id = '', shift_name, note = '' } = req.body || {};
  const emp = db.prepare('SELECT * FROM employees WHERE id = ?').get(String(employee_id).trim());
  if (!emp) return res.status(404).json({ error: 'Không tìm thấy hồ sơ nhân sự để chấm công.' });

  const openLog = db
    .prepare("SELECT * FROM attendance_logs WHERE employee_id = ? AND status = 'Đang trong ca' ORDER BY check_in_at DESC LIMIT 1")
    .get(emp.id);
  if (openLog) {
    return res.status(400).json({
      error: `${emp.name} đã Check-in Ca ${openLog.shift_name} lúc ${openLog.check_in_at.slice(11, 16)}. Vui lòng Check-out trước khi vào ca mới.`,
    });
  }

  const sh = currentShiftInfo();
  const sName = shift_name === 'Sáng' || shift_name === 'Tối' ? shift_name : sh.shift_name;
  const checkInAt = nowVNDateTime();
  const dateStr = checkInAt.slice(0, 10);
  const id = genId('CC').slice(0, 8);

  db.prepare(`
    INSERT INTO attendance_logs (
      id, employee_id, employee_name, title, role_code, date, shift_name,
      check_in_at, check_out_at, work_minutes, status, note
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', 0, 'Đang trong ca', ?)
  `).run(id, emp.id, emp.name, emp.title, emp.role_code || roleCodeForTitle(emp.title), dateStr, sName, checkInAt, String(note || '').trim());

  logSystem(emp.role_code || 'STAFF', `Check-in Ca ${sName}: ${emp.name} (${emp.title}) lúc ${checkInAt.slice(11, 16)}`);
  pushNotification('MANAGER', 'Chấm công vào ca', `${emp.name} (${emp.title}) vừa Check-in Ca ${sName} lúc ${checkInAt.slice(11, 16)}`);

  const created = db.prepare('SELECT * FROM attendance_logs WHERE id = ?').get(id);
  res.json({ log: created });
});

app.post('/api/attendance/check-out', (req, res) => {
  const { employee_id = '', log_id = '', note = '' } = req.body || {};
  const openLog = log_id
    ? db.prepare('SELECT * FROM attendance_logs WHERE id = ?').get(String(log_id).trim())
    : db
        .prepare("SELECT * FROM attendance_logs WHERE employee_id = ? AND status = 'Đang trong ca' ORDER BY check_in_at DESC LIMIT 1")
        .get(String(employee_id).trim());

  if (!openLog) {
    return res.status(400).json({ error: 'Chưa có lượt Check-in đang mở để Check-out.' });
  }
  if (openLog.status === 'Đã hoàn thành ca') {
    return res.status(400).json({ error: 'Lượt chấm công này đã Check-out trước đó.' });
  }

  const checkOutAt = nowVNDateTime();
  const tIn = new Date(openLog.check_in_at.replace(' ', 'T') + '+07:00').getTime();
  const tOut = new Date(checkOutAt.replace(' ', 'T') + '+07:00').getTime();
  const workMinutes = Number.isFinite(tIn) && Number.isFinite(tOut) ? Math.max(1, Math.round((tOut - tIn) / 60000)) : 1;
  const mergedNote = note ? (openLog.note ? `${openLog.note} | Ra ca: ${note}` : String(note).trim()) : openLog.note;

  db.prepare(`
    UPDATE attendance_logs
    SET check_out_at = ?, work_minutes = ?, status = 'Đã hoàn thành ca', note = ?
    WHERE id = ?
  `).run(checkOutAt, workMinutes, mergedNote, openLog.id);

  logSystem(openLog.role_code || 'STAFF', `Check-out Ca ${openLog.shift_name}: ${openLog.employee_name} (${openLog.title}) lúc ${checkOutAt.slice(11, 16)}`);
  const updated = db.prepare('SELECT * FROM attendance_logs WHERE id = ?').get(openLog.id);
  res.json({ log: updated });
});

app.delete('/api/attendance/:id', (req, res) => {
  db.prepare('DELETE FROM attendance_logs WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

app.post('/api/admin/reset-demo', (req, res) => {
  const result = seedDatabase({ force: true });
  res.json(result);
});

// Serve static frontend in production / single-port mode
const publicDir = path.join(ROOT_DIR, 'public');
const distDir = path.join(ROOT_DIR, 'dist');
app.use('/images', express.static(path.join(publicDir, 'images')));
if (fs.existsSync(distDir)) {
  app.use(
    express.static(distDir, {
      setHeaders(res, filePath) {
        if (filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        }
      },
    })
  );
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      return res.sendFile(path.join(distDir, 'index.html'));
    }
    next();
  });
}

const PORT = Number(process.env.PORT || 3001);
app.listen(PORT, () => {
  console.log(`[Bếp Việt POS] Website & API running at http://localhost:${PORT}`);
});
