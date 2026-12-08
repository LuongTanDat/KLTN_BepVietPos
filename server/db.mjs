import { DatabaseSync } from 'node:sqlite';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');
export const DB_PATH = path.join(ROOT_DIR, 'data', 'bepviet.sqlite');

let dbInstance = null;

export function getDb() {
  if (!dbInstance) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    dbInstance = new DatabaseSync(DB_PATH);
    dbInstance.exec('PRAGMA journal_mode = WAL;');
    dbInstance.exec('PRAGMA foreign_keys = OFF;');
  }
  return dbInstance;
}

export function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role_code TEXT NOT NULL,
      role_name TEXT NOT NULL,
      status TEXT DEFAULT 'Đang hoạt động',
      note TEXT
    );

    CREATE TABLE IF NOT EXISTS permissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role_group TEXT,
      module TEXT,
      action_perm TEXT,
      note TEXT
    );

    CREATE TABLE IF NOT EXISTS employees (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      title TEXT NOT NULL,
      role_code TEXT NOT NULL,
      account_username TEXT,
      shift_rule TEXT,
      wage_per_shift REAL DEFAULT 0,
      status TEXT DEFAULT 'Đang làm',
      daily_wage REAL DEFAULT 0,
      monthly_wage REAL DEFAULT 0,
      note TEXT,
      work_days_30d INTEGER DEFAULT 0,
      orders_handled_30d INTEGER DEFAULT 0,
      revenue_linked_30d REAL DEFAULT 0,
      kds_tickets_30d INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS shifts (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      shift_name TEXT NOT NULL,
      start_time TEXT,
      end_time TEXT,
      min_cashier INTEGER DEFAULT 1,
      min_head_chef INTEGER DEFAULT 1,
      max_staff INTEGER DEFAULT 4,
      max_asst_chef INTEGER DEFAULT 4,
      max_cashier INTEGER DEFAULT 2,
      lead_cashier_id TEXT,
      lead_chef_id TEXT,
      status TEXT DEFAULT 'Đã công bố'
    );

    CREATE TABLE IF NOT EXISTS shift_assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shift_id TEXT NOT NULL,
      date TEXT NOT NULL,
      shift_name TEXT NOT NULL,
      employee_id TEXT NOT NULL,
      employee_name TEXT,
      position TEXT,
      status TEXT DEFAULT 'Đã phân công'
    );

    CREATE TABLE IF NOT EXISTS shift_requests (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL,
      employee_name TEXT,
      title TEXT,
      week_start TEXT,
      target_date TEXT NOT NULL,
      shift_name TEXT NOT NULL,
      request_type TEXT NOT NULL,
      status TEXT DEFAULT 'Chờ duyệt',
      approver_id TEXT,
      note TEXT,
      created_at TEXT
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id TEXT PRIMARY KEY,
      shift_id TEXT,
      employee_id TEXT,
      date TEXT,
      check_in TEXT,
      check_out TEXT,
      status TEXT,
      hours REAL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS dining_tables (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      zone TEXT NOT NULL,
      capacity INTEGER DEFAULT 4,
      status TEXT DEFAULT 'Đang hoạt động',
      clean_status TEXT DEFAULT 'Sạch'
    );

    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT,
      email TEXT,
      gender TEXT,
      tier TEXT DEFAULT 'Thường',
      points_start INTEGER DEFAULT 0,
      points_available INTEGER DEFAULT 0,
      status TEXT DEFAULT 'Đang hoạt động',
      recency_days INTEGER DEFAULT 0,
      frequency_orders INTEGER DEFAULT 0,
      monetary_vnd REAL DEFAULT 0,
      rfm_segment TEXT DEFAULT 'Thường'
    );

    CREATE TABLE IF NOT EXISTS vouchers (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      type TEXT DEFAULT 'Giảm trực tiếp',
      discount_value REAL NOT NULL,
      min_order_value REAL DEFAULT 0,
      start_date TEXT,
      end_date TEXT,
      max_uses INTEGER DEFAULT 1000,
      used_count INTEGER DEFAULT 0,
      status TEXT DEFAULT 'Đang hoạt động'
    );

    CREATE TABLE IF NOT EXISTS voucher_usages (
      id TEXT PRIMARY KEY,
      order_id TEXT,
      customer_id TEXT,
      voucher_code TEXT,
      discount_amount REAL DEFAULT 0,
      used_date TEXT,
      status TEXT
    );

    CREATE TABLE IF NOT EXISTS loyalty_history (
      id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL,
      tx_type TEXT NOT NULL,
      points_delta INTEGER NOT NULL,
      balance_before INTEGER DEFAULT 0,
      balance_after INTEGER DEFAULT 0,
      recorded_at TEXT,
      order_id TEXT,
      note TEXT
    );

    CREATE TABLE IF NOT EXISTS loyalty_pending (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id TEXT NOT NULL,
      customer_id TEXT NOT NULL,
      eligible_spend REAL DEFAULT 0,
      points_earned INTEGER DEFAULT 0,
      paid_at TEXT NOT NULL,
      available_at TEXT NOT NULL,
      available_epoch_ms INTEGER DEFAULT 0,
      status TEXT DEFAULT 'Khả dụng sau 60 phút'
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      region TEXT,
      price REAL NOT NULL,
      cost REAL DEFAULT 0,
      gross_profit REAL DEFAULT 0,
      margin_pct REAL DEFAULT 0,
      status TEXT DEFAULT 'Đang bán',
      image_url TEXT,
      recipe_summary TEXT,
      description TEXT,
      is_featured INTEGER DEFAULT 0,
      is_vegetarian INTEGER DEFAULT 0,
      sold_30d INTEGER DEFAULT 0,
      orders_count_30d INTEGER DEFAULT 0,
      revenue_30d REAL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS ingredients (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      group_name TEXT,
      unit TEXT,
      unit_cost REAL DEFAULT 0,
      supplier_id TEXT,
      current_stock REAL DEFAULT 0,
      min_stock REAL DEFAULT 0,
      stock_value REAL DEFAULT 0,
      alert_status TEXT DEFAULT 'Đủ hàng',
      avg_daily_use REAL DEFAULT 0,
      forecast_7d_need REAL DEFAULT 0,
      forecast_7d_value REAL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS recipes (
      id TEXT PRIMARY KEY,
      menu_item_id TEXT NOT NULL,
      menu_item_name TEXT,
      ingredient_id TEXT NOT NULL,
      ingredient_name TEXT,
      qty_per_serving REAL DEFAULT 0,
      unit TEXT,
      unit_cost REAL DEFAULT 0,
      component_cost REAL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category_desc TEXT,
      phone TEXT,
      status TEXT DEFAULT 'Đang hợp tác'
    );

    CREATE TABLE IF NOT EXISTS purchase_orders (
      id TEXT PRIMARY KEY,
      supplier_id TEXT,
      supplier_name TEXT,
      created_at TEXT,
      received_at TEXT,
      status TEXT DEFAULT 'Đã nhận đủ',
      total_amount REAL DEFAULT 0,
      payment_method TEXT DEFAULT 'Chuyển khoản',
      created_by TEXT DEFAULT 'Quản lý',
      note TEXT
    );

    CREATE TABLE IF NOT EXISTS purchase_order_items (
      id TEXT PRIMARY KEY,
      po_id TEXT NOT NULL,
      ingredient_id TEXT,
      ingredient_name TEXT,
      qty REAL DEFAULT 0,
      unit TEXT,
      unit_cost REAL DEFAULT 0,
      line_total REAL DEFAULT 0,
      received_at TEXT
    );

    CREATE TABLE IF NOT EXISTS inventory_logs (
      id TEXT PRIMARY KEY,
      date TEXT,
      ingredient_id TEXT,
      ingredient_name TEXT,
      tx_type TEXT,
      qty_delta REAL DEFAULT 0,
      unit TEXT,
      unit_cost REAL DEFAULT 0,
      stock_after REAL DEFAULT 0,
      note TEXT
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      created_at TEXT NOT NULL,
      shift_id TEXT,
      shift_name TEXT,
      channel TEXT DEFAULT 'Tại quán',
      table_id TEXT,
      customer_id TEXT,
      staff_id TEXT,
      cashier_id TEXT,
      order_status TEXT NOT NULL,
      payment_status TEXT NOT NULL,
      payment_method TEXT,
      payment_timing TEXT,
      subtotal REAL DEFAULT 0,
      voucher_code TEXT,
      voucher_discount REAL DEFAULT 0,
      points_used INTEGER DEFAULT 0,
      points_discount REAL DEFAULT 0,
      service_fee_rate REAL DEFAULT 2,
      service_fee_amount REAL DEFAULT 0,
      vat_rate REAL DEFAULT 8,
      vat_amount REAL DEFAULT 0,
      payable_amount REAL DEFAULT 0,
      actual_received REAL DEFAULT 0,
      estimated_cost REAL DEFAULT 0,
      estimated_profit REAL DEFAULT 0,
      kds_status TEXT DEFAULT 'Chưa gửi bếp',
      kds_started_at TEXT,
      kds_completed_at TEXT,
      head_chef_id TEXT,
      asst_chef_id TEXT,
      note TEXT
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      menu_item_id TEXT NOT NULL,
      menu_item_name TEXT NOT NULL,
      qty INTEGER DEFAULT 1,
      unit_price REAL DEFAULT 0,
      line_total REAL DEFAULT 0,
      unit_cost REAL DEFAULT 0,
      line_cost REAL DEFAULT 0,
      item_note TEXT
    );

    CREATE TABLE IF NOT EXISTS kds_tickets (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      shift_id TEXT,
      head_chef_id TEXT,
      asst_chef_id TEXT,
      received_at TEXT,
      started_at TEXT,
      completed_at TEXT,
      kds_status TEXT,
      staff_notify TEXT
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      paid_at TEXT,
      method TEXT,
      amount REAL DEFAULT 0,
      cashier_id TEXT,
      confirm_status TEXT DEFAULT 'Đã xác nhận',
      timing TEXT,
      ref_code TEXT
    );

    CREATE TABLE IF NOT EXISTS staff_calls (
      id TEXT PRIMARY KEY,
      order_id TEXT,
      table_id TEXT,
      customer_id TEXT,
      staff_id TEXT,
      called_at TEXT,
      content TEXT,
      status TEXT DEFAULT 'Đang xử lý',
      resolution TEXT
    );

    CREATE TABLE IF NOT EXISTS cashbook (
      id TEXT PRIMARY KEY,
      tx_time TEXT,
      tx_type TEXT,
      description TEXT,
      amount REAL DEFAULT 0,
      method TEXT,
      ref_id TEXT,
      actor TEXT,
      status TEXT DEFAULT 'Đã thanh toán'
    );

    CREATE TABLE IF NOT EXISTS shift_closings (
      id TEXT PRIMARY KEY,
      shift_id TEXT,
      date TEXT,
      shift_name TEXT,
      cashier_id TEXT,
      opening_cash REAL DEFAULT 1000000,
      cash_in REAL DEFAULT 0,
      qr_in REAL DEFAULT 0,
      cash_out REAL DEFAULT 0,
      expected_cash REAL DEFAULT 0,
      actual_cash REAL DEFAULT 0,
      discrepancy REAL DEFAULT 0,
      status TEXT DEFAULT 'Đã chốt',
      note TEXT
    );

    CREATE TABLE IF NOT EXISTS payroll (
      id TEXT PRIMARY KEY,
      employee_id TEXT,
      employee_name TEXT,
      title TEXT,
      from_date TEXT,
      to_date TEXT,
      work_shifts INTEGER DEFAULT 0,
      base_per_shift REAL DEFAULT 0,
      base_total REAL DEFAULT 0,
      allowance REAL DEFAULT 0,
      bonus REAL DEFAULT 0,
      deduction REAL DEFAULT 0,
      net_pay REAL DEFAULT 0,
      status TEXT,
      note TEXT
    );

    CREATE TABLE IF NOT EXISTS targets (
      id TEXT PRIMARY KEY,
      period_name TEXT,
      from_date TEXT,
      to_date TEXT,
      target_amount REAL DEFAULT 360000000,
      actual_amount REAL DEFAULT 0,
      completion_pct REAL DEFAULT 0,
      remaining_amount REAL DEFAULT 0,
      note TEXT
    );

    CREATE TABLE IF NOT EXISTS daily_metrics (
      date TEXT PRIMARY KEY,
      weekday TEXT,
      total_orders INTEGER DEFAULT 0,
      completed_orders INTEGER DEFAULT 0,
      cancelled_orders INTEGER DEFAULT 0,
      dine_in_orders INTEGER DEFAULT 0,
      takeaway_orders INTEGER DEFAULT 0,
      delivery_orders INTEGER DEFAULT 0,
      avg_order_value REAL DEFAULT 0,
      daily_revenue REAL DEFAULT 0,
      daily_target REAL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS forecast_7d (
      date TEXT PRIMARY KEY,
      weekday TEXT,
      predicted_orders INTEGER DEFAULT 0,
      low_bound INTEGER DEFAULT 0,
      high_bound INTEGER DEFAULT 0,
      avg_order_value REAL DEFAULT 0,
      predicted_revenue REAL DEFAULT 0,
      method TEXT
    );

    CREATE TABLE IF NOT EXISTS financial_30d (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_name TEXT,
      amount REAL DEFAULT 0,
      explanation TEXT
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      created_at TEXT,
      target_role TEXT,
      notif_type TEXT,
      content TEXT,
      status TEXT DEFAULT 'Chưa đọc'
    );

    CREATE TABLE IF NOT EXISTS system_logs (
      id TEXT PRIMARY KEY,
      log_time TEXT,
      role_code TEXT,
      action TEXT,
      result TEXT
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT,
      note TEXT
    );

    CREATE TABLE IF NOT EXISTS manager_proposals (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      details TEXT NOT NULL,
      priority TEXT DEFAULT 'Bình thường',
      estimated_budget REAL DEFAULT 0,
      target_employee TEXT DEFAULT '',
      expected_date TEXT DEFAULT '',
      created_by TEXT DEFAULT 'Trần Thu Hà (Quản lý)',
      created_at TEXT NOT NULL,
      status TEXT DEFAULT 'Chờ duyệt',
      owner_note TEXT DEFAULT '',
      reviewed_at TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS dish_targets (
      menu_item_id TEXT PRIMARY KEY,
      target_qty INTEGER NOT NULL DEFAULT 500,
      note TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS staff_kpi_targets (
      employee_id TEXT PRIMARY KEY,
      metric_type TEXT NOT NULL DEFAULT 'orders',
      target_value REAL NOT NULL DEFAULT 800,
      bonus_amount REAL NOT NULL DEFAULT 200000,
      note TEXT DEFAULT ''
    );

    CREATE INDEX IF NOT EXISTS idx_orders_date ON orders(date);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(order_status);
    CREATE INDEX IF NOT EXISTS idx_orders_table ON orders(table_id);
    CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);
    CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
    CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(order_id);
    CREATE INDEX IF NOT EXISTS idx_kds_status ON kds_tickets(kds_status);
    CREATE INDEX IF NOT EXISTS idx_shift_assign_date ON shift_assignments(date);
  `);

  // Safe migration: ensure payroll.bonus exists on pre-existing SQLite databases
  const payrollCols = db.prepare('PRAGMA table_info(payroll)').all();
  if (!payrollCols.some((c) => c.name === 'bonus')) {
    db.exec('ALTER TABLE payroll ADD COLUMN bonus REAL DEFAULT 0;');
  }

  // Safe migration: ensure extra KPI target columns exist on targets table
  const targetCols = db.prepare('PRAGMA table_info(targets)').all();
  if (!targetCols.some((c) => c.name === 'target_orders')) {
    db.exec('ALTER TABLE targets ADD COLUMN target_orders INTEGER DEFAULT 3500;');
  }
  if (!targetCols.some((c) => c.name === 'target_profit')) {
    db.exec('ALTER TABLE targets ADD COLUMN target_profit REAL DEFAULT 35000000;');
  }
  if (!targetCols.some((c) => c.name === 'target_aov')) {
    db.exec('ALTER TABLE targets ADD COLUMN target_aov REAL DEFAULT 115000;');
  }

  // Safe migration: ensure VAT & Service Fee (DV) columns exist on orders table
  const orderCols = db.prepare('PRAGMA table_info(orders)').all();
  let addedTaxCols = false;
  if (!orderCols.some((c) => c.name === 'service_fee_rate')) {
    db.exec('ALTER TABLE orders ADD COLUMN service_fee_rate REAL DEFAULT 2;');
    addedTaxCols = true;
  }
  if (!orderCols.some((c) => c.name === 'service_fee_amount')) {
    db.exec('ALTER TABLE orders ADD COLUMN service_fee_amount REAL DEFAULT 0;');
    addedTaxCols = true;
  }
  if (!orderCols.some((c) => c.name === 'vat_rate')) {
    db.exec('ALTER TABLE orders ADD COLUMN vat_rate REAL DEFAULT 8;');
    addedTaxCols = true;
  }
  if (!orderCols.some((c) => c.name === 'vat_amount')) {
    db.exec('ALTER TABLE orders ADD COLUMN vat_amount REAL DEFAULT 0;');
    addedTaxCols = true;
  }

  // Default configurable VAT (8%) and Service Fee (2%) -> exact 10% combined
  db.prepare(
    "INSERT OR IGNORE INTO settings (key, value, note) VALUES ('Thuế VAT (%)', '8', 'Thuế giá trị gia tăng (GTGT) áp dụng trên hóa đơn ăn uống')"
  ).run();
  db.prepare(
    "INSERT OR IGNORE INTO settings (key, value, note) VALUES ('Phí dịch vụ (%)', '2', 'Phí dịch vụ (DV) nhà hàng tính trên tiền món sau giảm giá (cùng VAT 8% = tròn 10%)')"
  ).run();

  // One-time non-destructive backfill of tax-inclusive VAT (8%) & DV (2%) (= 10%) on pre-existing orders
  // Preserves actual_received & payable_amount 100% so historical ledgers remain reconciled.
  const needsBackfill =
    addedTaxCols ||
    db
      .prepare("SELECT COUNT(*) as c FROM orders WHERE payable_amount > 0 AND vat_amount = 0 AND service_fee_amount = 0")
      .get().c > 0;
  if (needsBackfill) {
    db.exec(`
      UPDATE orders
      SET
        vat_rate = 8,
        service_fee_rate = 2,
        vat_amount = ROUND((CASE WHEN actual_received > 0 THEN actual_received ELSE payable_amount END) / 1.10 * 0.08),
        service_fee_amount = ROUND((CASE WHEN actual_received > 0 THEN actual_received ELSE payable_amount END) / 1.10 * 0.02)
      WHERE payable_amount > 0 AND vat_amount = 0 AND service_fee_amount = 0;
    `);
  }

  // Seed starter dish targets only if empty
  const dishTargetCnt = db.prepare('SELECT COUNT(*) as c FROM dish_targets').get().c;
  if (dishTargetCnt === 0) {
    const insDt = db.prepare('INSERT OR IGNORE INTO dish_targets (menu_item_id, target_qty, note) VALUES (?, ?, ?)');
    insDt.run('MP02', 1000, 'Món khai vị chủ lực');
    insDt.run('MC05', 700, 'Món chính bán chạy nhất');
    insDt.run('TM02', 620, 'Đẩy upsell món tráng miệng');
    insDt.run('NU03', 600, 'Biên lãi gộp cao (90,8%)');
    insDt.run('NU06', 600, 'Biên lãi gộp cao (86,6%)');
    insDt.run('MP04', 550, 'Món ăn kèm lãi cao (85,9%)');
  }

  // Seed realistic per-staff KPI targets only if empty
  const staffKpiCnt = db.prepare('SELECT COUNT(*) as c FROM staff_kpi_targets').get().c;
  if (staffKpiCnt === 0) {
    const emps = db.prepare("SELECT id, title FROM employees WHERE role_code != 'OWNER'").all();
    const insSk = db.prepare(
      'INSERT OR IGNORE INTO staff_kpi_targets (employee_id, metric_type, target_value, bonus_amount, note) VALUES (?, ?, ?, ?, ?)'
    );
    for (const e of emps) {
      if (e.title === 'Quản lý') {
        insSk.run(e.id, 'orders', 3400, 500000, 'Tổng đơn hoàn thành toàn quán');
      } else if (e.title === 'Nhân viên') {
        insSk.run(e.id, 'revenue', 95000000, 200000, 'Doanh số phục vụ trong kỳ');
      } else if (e.title === 'Thu ngân') {
        insSk.run(e.id, 'orders', 1500, 200000, 'Số đơn thanh toán chính xác');
      } else if (e.title === 'Bếp chính') {
        insSk.run(e.id, 'orders', 1500, 300000, 'Số đơn chế biến hoàn thành');
      } else if (e.title === 'Bếp phụ') {
        insSk.run(e.id, 'orders', 850, 150000, 'Số đơn hỗ trợ bếp hoàn thành');
      } else {
        insSk.run(e.id, 'orders', 800, 150000, 'KPI hoàn thành đơn trong kỳ');
      }
    }
  }

  // Seed realistic initial manager proposals only if table is empty (non-destructive)
  const propCount = db.prepare('SELECT COUNT(*) as c FROM manager_proposals').get().c;
  if (propCount === 0) {
    const insProp = db.prepare(`
      INSERT INTO manager_proposals (
        id, category, title, details, priority, estimated_budget,
        target_employee, expected_date, created_by, created_at, status, owner_note, reviewed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insProp.run(
      'DX001',
      'Tuyển thêm nhân sự',
      'Tuyển thêm 2 nhân viên phục vụ Ca Tối cuối tuần',
      'Lượng khách Thứ 6 – Chủ nhật tăng mạnh (dự báo 153–156 đơn/ngày), các ca tối cuối tuần đã kín 4/4 slot phục vụ. Đề xuất tuyển thêm 2 bạn part-time hỗ trợ chạy bàn và dọn bàn nhanh hơn.',
      'Cao',
      6000000,
      '',
      '2026-12-12',
      'Trần Thu Hà (Quản lý)',
      '2026-12-07 09:15:00',
      'Chờ duyệt',
      '',
      ''
    );
    insProp.run(
      'DX002',
      'Tăng lương / Thưởng',
      'Đề xuất tăng lương ca cho Thu ngân Nguyễn Ngọc Lan',
      'Hoàn thành đủ 30/30 ca đúng giờ, không sai lệch két tiền cuối ca, hỗ trợ khách thanh toán VietQR nhanh và nhận nhiều phản hồi tích cực. Đề xuất tăng từ 230.000 đ/ca lên 250.000 đ/ca.',
      'Bình thường',
      600000,
      'Nguyễn Ngọc Lan (Thu ngân)',
      '2026-12-15',
      'Trần Thu Hà (Quản lý)',
      '2026-12-07 10:05:00',
      'Chờ duyệt',
      '',
      ''
    );
    insProp.run(
      'DX003',
      'Sự kiện / Khuyến mãi',
      'Tổ chức sự kiện Đêm Ẩm Thực Ba Miền cuối tuần',
      'Trang trí không gian nhạc acoustic nhẹ buổi tối Thứ 7 & Chủ nhật, kết hợp ưu đãi tặng Chè sen long nhãn cho bàn đặt từ 4 khách trở lên nhằm tăng giá trị đơn trung bình.',
      'Bình thường',
      3500000,
      '',
      '2026-12-19',
      'Trần Thu Hà (Quản lý)',
      '2026-12-06 16:40:00',
      'Đã duyệt',
      'Đồng ý triển khai! Kết hợp phát mã voucher 20.000 đ cho bàn từ 4 người.',
      '2026-12-07 08:30:00'
    );
  }

  // Create feedback_messages table for 5-role -> Owner feedback inbox (non-destructive)
  db.exec(`
    CREATE TABLE IF NOT EXISTS feedback_messages (
      id TEXT PRIMARY KEY,
      created_at TEXT,
      sender_role TEXT NOT NULL,
      sender_role_label TEXT NOT NULL,
      sender_id TEXT,
      sender_name TEXT,
      is_anonymous INTEGER DEFAULT 0,
      category TEXT,
      rating INTEGER DEFAULT 5,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      status TEXT DEFAULT 'Chờ Chủ quán xem',
      owner_reply TEXT DEFAULT '',
      replied_at TEXT DEFAULT ''
    );
  `);

  const fbCount = db.prepare('SELECT COUNT(*) as c FROM feedback_messages').get().c;
  if (fbCount === 0) {
    const insFb = db.prepare(`
      INSERT INTO feedback_messages (
        id, created_at, sender_role, sender_role_label, sender_id, sender_name,
        is_anonymous, category, rating, title, content, status, owner_reply, replied_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insFb.run(
      'GY001',
      '2026-12-07 19:20:00',
      'CUSTOMER',
      'Khách hàng',
      'KH001',
      'Khách hàng thành viên 01',
      0,
      'Chất lượng món ăn',
      5,
      'Nước dùng Phở bò tái rất thơm ngọt, nhân viên phục vụ chu đáo',
      'Gia đình mình ăn tối tại bàn B11, Phở bò tái và Chả giò rất ngon, lên món nhanh. Mong quán có thêm nhiều combo gia đình 4 người cuối tuần!',
      'Chờ Chủ quán xem',
      '',
      ''
    );
    insFb.run(
      'GY002',
      '2026-12-07 14:45:00',
      'STAFF',
      'Nhân viên',
      'NV003',
      'Nguyễn Thị Mai (Nhân viên)',
      0,
      'Dịch vụ & Phục vụ',
      5,
      'Đề xuất bổ sung thêm khay bưng món chống trượt cho khu Sân vườn',
      'Buổi tối khu sân vườn khách đông, bổ sung thêm 4 khay chống trượt sẽ giúp nhân viên ra món nóng an toàn và nhanh hơn cho khách.',
      'Chờ Chủ quán xem',
      '',
      ''
    );
    insFb.run(
      'GY003',
      '2026-12-07 11:30:00',
      'KITCHEN',
      'Đầu bếp',
      'NV008',
      'Hoàng Minh Tuấn (Bếp chính)',
      0,
      'Vận hành & Quy trình',
      4,
      'Đề nghị nhập thêm rau thơm dự phòng vào khung giờ cao điểm Thứ 7',
      'Các món Phở và Bún chả cuối tuần tăng khoảng 25%, nên đặt tăng định mức rau thơm sáng Thứ 7 để bếp luôn có rau tươi cho ca tối.',
      'Đã phản hồi',
      'Cảm ơn bếp trưởng Tuấn! Chủ quán đã báo Quản lý tăng định mức đặt rau thơm từ tuần này.',
      '2026-12-07 13:10:00'
    );
    insFb.run(
      'GY004',
      '2026-12-06 22:15:00',
      'CASHIER',
      'Thu ngân',
      'NV012',
      'Nguyễn Ngọc Lan (Thu ngân)',
      0,
      'Thiết bị & Thanh toán',
      5,
      'Góp ý đặt thêm bảng mã VietQR để bàn nhỏ gọn tại quầy',
      'Khách hàng rất thích quét VietQR thanh toán nhanh, đặt thêm 1 bảng mica đứng ở quầy thu ngân sẽ giúp khách quét tiện hơn giờ cao điểm.',
      'Đã tiếp nhận',
      '',
      ''
    );
  }

  // Dish Star Ratings & Reviews (Customer Dish Reviews)
  db.exec(`
    CREATE TABLE IF NOT EXISTS dish_reviews (
      id TEXT PRIMARY KEY,
      menu_item_id TEXT NOT NULL,
      customer_id TEXT DEFAULT '',
      customer_name TEXT NOT NULL,
      rating INTEGER NOT NULL,
      comment TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_dish_reviews_menu ON dish_reviews(menu_item_id);
  `);

  const reviewCnt = db.prepare('SELECT COUNT(*) as c FROM dish_reviews').get().c;
  if (reviewCnt === 0) {
    const insRev = db.prepare(`
      INSERT OR IGNORE INTO dish_reviews (id, menu_item_id, customer_id, customer_name, rating, comment, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const starterReviews = [
      ['DG001', 'MC01', 'KH001', 'Nguyễn Minh Anh', 5, 'Nước dùng Phở bò ninh xương ngọt thanh tự nhiên, thịt bò tái mềm thơm!', '2026-12-07 19:25:00'],
      ['DG002', 'MC01', 'KH004', 'Trần Quốc Bảo', 5, 'Tô phở đầy đặn, bánh phở mềm, có đầy đủ rau quế và tương ớt Bắc rất chuẩn vị.', '2026-12-06 12:15:00'],
      ['DG003', 'MC01', 'KH009', 'Lê Thảo Vy', 4, 'Nước dùng ngon, phục vụ nhanh dù giờ trưa đông khách.', '2026-12-05 12:40:00'],
      ['DG004', 'MC02', 'KH002', 'Phạm Gia Huy', 5, 'Chả nướng than hoa thơm phức, nước chấm chua ngọt vừa miệng, đồ chua giòn.', '2026-12-07 13:10:00'],
      ['DG005', 'MC02', 'KH005', 'Hoàng Lan Chi', 5, 'Bún chả chuẩn Hà Nội ngay trung tâm Quận 1, sẽ quay lại ăn nữa!', '2026-12-06 18:50:00'],
      ['DG006', 'MC03', 'KH003', 'Đỗ Khánh Linh', 5, 'Thịt kho trứng đậm đà, ăn kèm cơm trắng nóng hổi cực đưa cơm.', '2026-12-06 12:05:00'],
      ['DG007', 'MC04', 'KH006', 'Vũ Hoàng Nam', 5, 'Cá kho tộ săn thịt, nước kho sánh kẹo, thơm tiêu xanh.', '2026-12-05 19:15:00'],
      ['DG008', 'MC05', 'KH001', 'Nguyễn Minh Anh', 5, 'Sườn nướng mật ong mềm không bị khô, bì chả ngon, nước mắm pha rất đỉnh!', '2026-12-07 12:20:00'],
      ['DG009', 'MC05', 'KH007', 'Bùi Thu Trang', 5, 'Món Best Sale xứng đáng 5 sao, khẩu phần ăn no căng.', '2026-12-06 13:00:00'],
      ['DG010', 'MC05', 'KH010', 'Ngô Thanh Tùng', 4, 'Cơm tấm tơi ngon, sườn ướp vừa miệng, lên món nhanh.', '2026-12-05 19:30:00'],
      ['DG011', 'MC06', 'KH008', 'Đặng Phương Uyên', 5, 'Bún bò Huế thơm mùi sả và mắm ruốc dịu, giò heo mềm béo rất ngon.', '2026-12-07 11:45:00'],
      ['DG012', 'MC06', 'KH002', 'Phạm Gia Huy', 5, 'Nước dùng đậm vị Huế, sa tế cay thơm ăn rất đã.', '2026-12-06 19:10:00'],
      ['DG013', 'MC07', 'KH004', 'Trần Quốc Bảo', 5, 'Sợi mì nghệ dai ngon, gà ta kho thấm vị ăn kèm bánh tráng nướng giòn rụm.', '2026-12-07 12:35:00'],
      ['DG014', 'MC08', 'KH005', 'Hoàng Lan Chi', 4, 'Hủ tiếu nước trong thanh, tôm tươi giòn ngọt.', '2026-12-06 11:50:00'],
      ['DG015', 'MC09', 'KH003', 'Đỗ Khánh Linh', 5, 'Bún thịt nướng thơm lừng, nhiều rau sống tươi sạch.', '2026-12-06 18:20:00'],
      ['DG016', 'MC10', 'KH006', 'Vũ Hoàng Nam', 5, 'Canh chua cá lóc chuẩn vị miền Tây, cá tươi chắc thịt.', '2026-12-05 19:45:00'],
      ['DG017', 'MP01', 'KH007', 'Bùi Thu Trang', 5, 'Gỏi cuốn tôm thịt cuốn chắc tay, tương đậu phộng béo thơm tuyệt vời.', '2026-12-07 18:30:00'],
      ['DG018', 'MP02', 'KH001', 'Nguyễn Minh Anh', 5, 'Chả giò chiên vàng giòn rụm không bị ngấm dầu, nhân đầy đặn!', '2026-12-07 19:20:00'],
      ['DG019', 'MP02', 'KH008', 'Đặng Phương Uyên', 5, 'Món khai vị cả nhà mình lần nào tới cũng gọi 2 đĩa.', '2026-12-06 19:00:00'],
      ['DG020', 'MP04', 'KH009', 'Lê Thảo Vy', 5, 'Khoai tây chiên giòn nóng hổi, chấm tương ớt rất ngon.', '2026-12-06 14:15:00'],
      ['DG021', 'NU01', 'KH005', 'Hoàng Lan Chi', 5, 'Trà đào cam sả thơm mát, miếng đào giòn ngọt vừa phải.', '2026-12-07 15:20:00'],
      ['DG022', 'NU03', 'KH004', 'Trần Quốc Bảo', 5, 'Cà phê sữa đá đậm đà đúng gu Sài Gòn, uống rất tỉnh táo.', '2026-12-07 08:30:00'],
      ['DG023', 'NU06', 'KH010', 'Ngô Thanh Tùng', 5, 'Nước mía tắc tươi mát, giải khát cực tốt.', '2026-12-06 13:15:00'],
      ['DG024', 'TM02', 'KH007', 'Bùi Thu Trang', 5, 'Chè khúc bạch béo nhẹ, hạnh nhân rang thơm, không bị ngọt gắt.', '2026-12-07 20:05:00'],
    ];
    for (const r of starterReviews) {
      insRev.run(...r);
    }
  }

  // Safe migration: hard shift rule columns on shifts table
  const shiftCols = db.prepare('PRAGMA table_info(shifts)').all();
  const addShiftCol = (col, def) => {
    if (!shiftCols.some((c) => c.name === col)) {
      db.exec(`ALTER TABLE shifts ADD COLUMN ${col} ${def};`);
    }
  };
  addShiftCol('min_manager', 'INTEGER DEFAULT 1');
  addShiftCol('max_head_chef', 'INTEGER DEFAULT 2');
  addShiftCol('min_asst_chef', 'INTEGER DEFAULT 2');
  addShiftCol('min_staff', 'INTEGER DEFAULT 3');
  addShiftCol('min_security', 'INTEGER DEFAULT 1');
  addShiftCol('min_janitor', 'INTEGER DEFAULT 1');
  addShiftCol('max_manager', 'INTEGER DEFAULT 1');
  addShiftCol('max_security', 'INTEGER DEFAULT 2');
  addShiftCol('max_janitor', 'INTEGER DEFAULT 2');

  // Enforce updated Min/Max matrix on existing shifts:
  // Min: 1 QL, 1 Thu ngân, 1 Đầu bếp, 2 Bếp phụ, 3 NV, 1 Bảo vệ, 1 Tạp vụ (10/ca)
  // Max: 1 QL, 1 Thu ngân, 2 Đầu bếp, 4 Bếp phụ, 6 NV, 2 Bảo vệ, 2 Tạp vụ (18/ca)
  db.exec(`
    UPDATE shifts
    SET
      min_manager = 1, max_manager = 1,
      min_cashier = 1, max_cashier = 1,
      min_head_chef = 1, max_head_chef = 2,
      min_asst_chef = 2, max_asst_chef = 4,
      min_staff = 3, max_staff = 6,
      min_security = 1, max_security = 2,
      min_janitor = 1, max_janitor = 2
    WHERE min_staff < 3 OR max_staff < 6 OR max_manager != 1 OR max_cashier != 1 OR max_head_chef IS NULL;
  `);

  // Dedicated portal account for Bảo vệ & Tạp vụ (SUPPORT)
  db.prepare(`
    INSERT OR IGNORE INTO accounts (id, username, password, role_code, role_name, note)
    VALUES ('TK007', 'Baovetapvu', '123', 'SUPPORT', 'Bảo vệ & Tạp vụ', 'Tài khoản Bảo vệ & Tạp vụ: Chấm công Check-in/Check-out & Đăng ký ca')
  `).run();

  // Ensure expanded operational staff exist: +1 Quản lý, +2 Nhân viên phục vụ (NV007, NV008), +2 Bảo vệ, +2 Tạp vụ
  db.prepare("UPDATE employees SET shift_rule = 'Cố định ca Sáng' WHERE id = 'NV002' AND shift_rule = 'Hành chính'").run();
  // Move BV001..TV002 to SUPPORT role & Baovetapvu account + allow Đăng ký ca
  db.prepare(
    "UPDATE employees SET role_code = 'SUPPORT', account_username = 'Baovetapvu', shift_rule = 'Đăng ký ca' WHERE id IN ('BV001', 'BV002', 'TV001', 'TV002')"
  ).run();

  const insEmp = db.prepare(`
    INSERT OR IGNORE INTO employees (
      id, name, title, role_code, account_username, shift_rule, wage_per_shift, status, daily_wage, monthly_wage, note
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Đang làm', ?, ?, ?)
  `);
  const extraStaff = [
    ['QL002', 'Nguyễn Hữu Tín', 'Quản lý', 'MANAGER', 'Quanly', 'Cố định ca Tối', 500000, 500000, 15000000, 'Quản lý ca Tối – điều phối vận hành & giám sát chất lượng'],
    ['NV007', 'Trần Gia Huy', 'Nhân viên', 'STAFF', 'Nhanvien', 'Đăng ký ca', 200000, 200000, 6000000, 'Nhân viên phục vụ bàn & hỗ trợ khách (Ca Sáng)'],
    ['NV008', 'Đinh Thảo Nhi', 'Nhân viên', 'STAFF', 'Nhanvien', 'Đăng ký ca', 200000, 200000, 6000000, 'Nhân viên phục vụ bàn & hỗ trợ khách (Ca Tối)'],
    ['BV001', 'Lê Văn Cường', 'Bảo vệ', 'SUPPORT', 'Baovetapvu', 'Đăng ký ca', 220000, 220000, 6600000, 'Nhân viên Bảo vệ – trông giữ xe & an ninh (Ca Sáng)'],
    ['BV002', 'Trần Minh Dũng', 'Bảo vệ', 'SUPPORT', 'Baovetapvu', 'Đăng ký ca', 220000, 220000, 6600000, 'Nhân viên Bảo vệ – trông giữ xe & an ninh (Ca Tối)'],
    ['TV001', 'Nguyễn Thị Hoa', 'Tạp vụ', 'SUPPORT', 'Baovetapvu', 'Đăng ký ca', 200000, 200000, 6000000, 'Tạp vụ dọn vệ sinh & rửa chén (Ca Sáng)'],
    ['TV002', 'Phạm Thị Lan', 'Tạp vụ', 'SUPPORT', 'Baovetapvu', 'Đăng ký ca', 200000, 200000, 6000000, 'Tạp vụ dọn vệ sinh & rửa chén (Ca Tối)'],
  ];
  for (const s of extraStaff) {
    insEmp.run(...s);
  }

  // Ensure payroll & staff_kpi_targets exist for all newly added staff
  const insPay = db.prepare(`
    INSERT OR IGNORE INTO payroll (
      id, employee_id, employee_name, title, from_date, to_date, work_shifts,
      base_per_shift, base_total, allowance, bonus, deduction, net_pay, status, note
    ) VALUES (?, ?, ?, ?, '2026-11-07', '2026-12-06', 30, ?, ?, ?, 0, 0, ?, 'Đã thanh toán', ?)
  `);
  for (const [id, name, title, , , , wage, , , note] of extraStaff) {
    const hasPay = db.prepare('SELECT 1 FROM payroll WHERE employee_id = ?').get(id);
    if (!hasPay) {
      const baseTotal = 30 * wage;
      const allowance = Math.round(baseTotal * 0.03);
      insPay.run(`BL_${id}`, id, name, title, wage, baseTotal, allowance, baseTotal + allowance, note);
    }
    db.prepare(
      'INSERT OR IGNORE INTO staff_kpi_targets (employee_id, metric_type, target_value, bonus_amount, note) VALUES (?, ?, ?, ?, ?)'
    ).run(
      id,
      title === 'Nhân viên' ? 'revenue' : ['Bảo vệ', 'Tạp vụ'].includes(title) ? 'shifts' : 'orders',
      title === 'Quản lý' ? 3400 : title === 'Nhân viên' ? 60000000 : ['Bảo vệ', 'Tạp vụ'].includes(title) ? 26 : 1200,
      title === 'Quản lý' ? 500000 : 200000,
      title === 'Quản lý'
        ? 'Điều phối & đảm bảo định biên ca Tối'
        : title === 'Nhân viên'
        ? 'Doanh số phục vụ trong kỳ'
        : title === 'Bảo vệ'
        ? 'Đảm bảo an ninh & đón tiếp bãi xe 100% ca trực'
        : 'Đảm bảo vệ sinh khu bếp, bàn ăn & rửa chén đúng tiến độ'
    );
  }

  // Upgrade Bảo vệ & Tạp vụ KPI from old POS orders (1200) -> shift attendance (26 ca)
  db.prepare(`
    UPDATE staff_kpi_targets
    SET metric_type = 'shifts', target_value = 26
    WHERE employee_id IN ('BV001', 'BV002', 'TV001', 'TV002') AND metric_type = 'orders' AND target_value = 1200
  `).run();

  // Sync settings table with exact 10–18 staffing bounds
  db.prepare("UPDATE settings SET value = '6' WHERE key = 'Tối đa nhân viên/ca' AND value != '6'").run();
  db.prepare("UPDATE settings SET value = '4' WHERE key = 'Tối đa phụ bếp/ca' AND value != '4'").run();

  // Clean up accidental non-manager assignments on legacy 'Hành chính' (QL*) shift rows
  db.prepare("DELETE FROM shift_assignments WHERE shift_id LIKE 'QL%' AND employee_id != 'NV002'").run();

  // Ensure ALL Sáng/Tối shifts (including next week) meet the full 10-person hard-rule core roster:
  // 1 QL, 1 Thu ngân, 1 Đầu bếp, 2 Bếp phụ, 3 Nhân viên, 1 Bảo vệ, 1 Tạp vụ
  const allShifts = db.prepare("SELECT id, date, shift_name FROM shifts WHERE shift_name IN ('Sáng', 'Tối')").all();
  const hasPosStmt = db.prepare('SELECT COUNT(*) as c FROM shift_assignments WHERE shift_id = ? AND position = ?');
  const hasEmpStmt = db.prepare('SELECT 1 FROM shift_assignments WHERE shift_id = ? AND employee_id = ?');
  const insAssign = db.prepare(`
    INSERT INTO shift_assignments (shift_id, date, shift_name, employee_id, employee_name, position, status)
    VALUES (?, ?, ?, ?, ?, ?, 'Đã phân công')
  `);
  for (const sh of allShifts) {
    const isMorning = sh.shift_name === 'Sáng';
    const requiredCore = isMorning
      ? [
          ['NV002', 'Trần Thu Hà', 'Quản lý', 1],
          ['TN001', 'Nguyễn Ngọc Lan', 'Thu ngân', 1],
          ['BP001', 'Nguyễn Văn Hùng', 'Bếp chính', 1],
          ['BA001', 'Đặng Quốc Thịnh', 'Bếp phụ', 2],
          ['BA002', 'Phan Minh Đức', 'Bếp phụ', 2],
          ['NV003', 'Nguyễn Thị Mai', 'Nhân viên', 3],
          ['NV004', 'Phạm Quốc Bảo', 'Nhân viên', 3],
          ['NV007', 'Trần Gia Huy', 'Nhân viên', 3],
          ['BV001', 'Lê Văn Cường', 'Bảo vệ', 1],
          ['TV001', 'Nguyễn Thị Hoa', 'Tạp vụ', 1],
        ]
      : [
          ['QL002', 'Nguyễn Hữu Tín', 'Quản lý', 1],
          ['TN002', 'Phạm Thị Hương', 'Thu ngân', 1],
          ['BP002', 'Lý Minh Khoa', 'Bếp chính', 1],
          ['BA003', 'Bùi Thanh Long', 'Bếp phụ', 2],
          ['BA004', 'Ngô Văn Hải', 'Bếp phụ', 2],
          ['NV005', 'Võ Thanh Tâm', 'Nhân viên', 3],
          ['NV006', 'Lê Hoàng Phúc', 'Nhân viên', 3],
          ['NV008', 'Đinh Thảo Nhi', 'Nhân viên', 3],
          ['BV002', 'Trần Minh Dũng', 'Bảo vệ', 1],
          ['TV002', 'Phạm Thị Lan', 'Tạp vụ', 1],
        ];
    for (const [eid, ename, pos, minReq] of requiredCore) {
      if (hasPosStmt.get(sh.id, pos).c < minReq && !hasEmpStmt.get(sh.id, eid)) {
        insAssign.run(sh.id, sh.date, sh.shift_name, eid, ename, pos);
      }
    }
  }

  // Sync 30-day attendance (2026-11-07..2026-12-06) for any non-owner staff missing attendance records
  const nonOwnerEmps = db.prepare("SELECT * FROM employees WHERE role_code != 'OWNER' ORDER BY id").all();
  const ins30dAtt = db.prepare(`
    INSERT OR IGNORE INTO attendance (id, shift_id, employee_id, date, check_in, check_out, status, hours)
    VALUES (?, ?, ?, ?, ?, ?, 'Đúng giờ', 8)
  `);
  for (const emp of nonOwnerEmps) {
    const existingAtt = db
      .prepare("SELECT COUNT(*) as c FROM attendance WHERE employee_id = ? AND date BETWEEN '2026-11-07' AND '2026-12-06'")
      .get(emp.id).c;
    if (existingAtt === 0) {
      const assigned30d = db
        .prepare(`
          SELECT sa.shift_id, sa.date, sa.shift_name
          FROM shift_assignments sa
          JOIN shifts s ON s.id = sa.shift_id
          WHERE sa.employee_id = ? AND s.shift_name IN ('Sáng', 'Tối') AND sa.date BETWEEN '2026-11-07' AND '2026-12-06'
          ORDER BY sa.date ASC
        `)
        .all(emp.id);
      for (const a of assigned30d) {
        const isMorning = a.shift_name === 'Sáng';
        const attId = `CC_${emp.id}_${a.date.replace(/-/g, '')}`;
        ins30dAtt.run(attId, a.shift_id, emp.id, a.date, isMorning ? '07:00' : '15:00', isMorning ? '15:00' : '23:00');
      }
    }
  }

  // One-time idempotent rebalance: distribute ~1/3 of historical Ca Sáng/Tối orders to NV007 & NV008 so all 6 waitstaff have real stats
  const nv007Orders = db.prepare("SELECT COUNT(*) as c FROM orders WHERE staff_id = 'NV007'").get().c;
  const nv003Orders = db.prepare("SELECT COUNT(*) as c FROM orders WHERE staff_id = 'NV003'").get().c;
  if (nv007Orders === 0 && nv003Orders > 500) {
    const morningOrdIds = db
      .prepare("SELECT id FROM orders WHERE staff_id IN ('NV003', 'NV004') ORDER BY date ASC, id ASC")
      .all()
      .map((r) => r.id);
    const eveningOrdIds = db
      .prepare("SELECT id FROM orders WHERE staff_id IN ('NV005', 'NV006') ORDER BY date ASC, id ASC")
      .all()
      .map((r) => r.id);
    const updOrdStaff = db.prepare('UPDATE orders SET staff_id = ? WHERE id = ?');
    for (let i = 2; i < morningOrdIds.length; i += 3) {
      updOrdStaff.run('NV007', morningOrdIds[i]);
    }
    for (let i = 2; i < eveningOrdIds.length; i += 3) {
      updOrdStaff.run('NV008', eveningOrdIds[i]);
    }
    // Rebalance 6-waitstaff monthly revenue target from 95M (4-staff) -> 60M (6-staff)
    db.prepare(`
      UPDATE staff_kpi_targets
      SET target_value = 60000000
      WHERE employee_id IN ('NV003', 'NV004', 'NV005', 'NV006', 'NV007', 'NV008') AND target_value = 95000000
    `).run();
  }

  // Sync employees.work_days_30d, orders_handled_30d, revenue_linked_30d & payroll rows from source tables
  const updEmpStats = db.prepare(`
    UPDATE employees
    SET work_days_30d = ?, orders_handled_30d = ?, revenue_linked_30d = ?
    WHERE id = ?
  `);
  const updPaySync = db.prepare(`
    UPDATE payroll
    SET employee_name = ?, title = ?, work_shifts = ?, base_per_shift = ?, base_total = ?, allowance = ?, net_pay = ?, status = 'Đã thanh toán'
    WHERE employee_id = ?
  `);
  for (const emp of nonOwnerEmps) {
    const att30d = db
      .prepare("SELECT COUNT(*) as c FROM attendance WHERE employee_id = ? AND date BETWEEN '2026-11-07' AND '2026-12-06'")
      .get(emp.id).c;
    const ordAgg =
      emp.title === 'Nhân viên'
        ? db
            .prepare("SELECT COUNT(*) as c, COALESCE(SUM(actual_received), 0) as rev FROM orders WHERE staff_id = ? AND payment_status = 'Đã thanh toán'")
            .get(emp.id)
        : { c: emp.orders_handled_30d || 0, rev: emp.revenue_linked_30d || 0 };
    updEmpStats.run(att30d, Number(ordAgg.c || 0), Number(ordAgg.rev || 0), emp.id);

    const pr = db.prepare('SELECT * FROM payroll WHERE employee_id = ?').get(emp.id);
    if (pr && att30d > 0) {
      const rate = Number(emp.wage_per_shift || pr.base_per_shift || 200000);
      const baseTotal = att30d * rate;
      const allowance = Math.round(baseTotal * 0.03);
      const bonus = Number(pr.bonus || 0);
      const deduction = Number(pr.deduction || 0);
      const netPay = baseTotal + allowance + bonus - deduction;
      if (
        pr.work_shifts !== att30d ||
        pr.base_per_shift !== rate ||
        pr.base_total !== baseTotal ||
        pr.allowance !== allowance ||
        pr.net_pay !== netPay ||
        pr.employee_name !== emp.name ||
        pr.title !== emp.title ||
        pr.status !== 'Đã thanh toán'
      ) {
        updPaySync.run(emp.name, emp.title, att30d, rate, baseTotal, allowance, netPay, emp.id);
      }
    }
  }

  // Attendance Check-in / Check-out Logs (for all staff including Bảo vệ & Tạp vụ)
  db.exec(`
    CREATE TABLE IF NOT EXISTS attendance_logs (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL,
      employee_name TEXT NOT NULL,
      title TEXT NOT NULL,
      role_code TEXT NOT NULL,
      date TEXT NOT NULL,
      shift_name TEXT NOT NULL,
      check_in_at TEXT NOT NULL,
      check_out_at TEXT DEFAULT '',
      work_minutes INTEGER DEFAULT 0,
      status TEXT DEFAULT 'Đang trong ca',
      note TEXT DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance_logs(date);
    CREATE INDEX IF NOT EXISTS idx_attendance_emp ON attendance_logs(employee_id);
  `);

  const attCount = db.prepare('SELECT COUNT(*) as c FROM attendance_logs').get().c;
  if (attCount === 0) {
    const insAtt = db.prepare(`
      INSERT INTO attendance_logs (
        id, employee_id, employee_name, title, role_code, date, shift_name,
        check_in_at, check_out_at, work_minutes, status, note
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const starterAttendance = [
      ['CC001', 'NV002', 'Trần Thu Hà', 'Quản lý', 'MANAGER', '2026-12-07', 'Sáng', '2026-12-07 06:52:00', '2026-12-07 15:05:00', 493, 'Đã hoàn thành ca', 'Mở cửa & kiểm tra định biên ca Sáng'],
      ['CC002', 'TN001', 'Nguyễn Ngọc Lan', 'Thu ngân', 'CASHIER', '2026-12-07', 'Sáng', '2026-12-07 06:55:00', '2026-12-07 15:02:00', 487, 'Đã hoàn thành ca', 'Nhận quỹ đầu ca 1.000.000 đ'],
      ['CC003', 'BP001', 'Nguyễn Văn Hùng', 'Bếp chính', 'KITCHEN', '2026-12-07', 'Sáng', '2026-12-07 06:48:00', '2026-12-07 15:00:00', 492, 'Đã hoàn thành ca', 'Chuẩn bị nước dùng Phở & Bún'],
      ['CC004', 'NV003', 'Nguyễn Thị Mai', 'Nhân viên', 'STAFF', '2026-12-07', 'Sáng', '2026-12-07 06:57:00', '2026-12-07 15:01:00', 484, 'Đã hoàn thành ca', 'Phục vụ khu Trong nhà'],
      ['CC005', 'NV007', 'Trần Gia Huy', 'Nhân viên', 'STAFF', '2026-12-07', 'Sáng', '2026-12-07 06:58:00', '2026-12-07 15:03:00', 485, 'Đã hoàn thành ca', 'Phục vụ khu Ngoài trời'],
      ['CC006', 'BV001', 'Lê Văn Cường', 'Bảo vệ', 'SUPPORT', '2026-12-07', 'Sáng', '2026-12-07 06:45:00', '2026-12-07 15:05:00', 500, 'Đã hoàn thành ca', 'Trực bãi xe & đón khách Ca Sáng'],
      ['CC007', 'TV001', 'Nguyễn Thị Hoa', 'Tạp vụ', 'SUPPORT', '2026-12-07', 'Sáng', '2026-12-07 06:50:00', '2026-12-07 15:10:00', 500, 'Đã hoàn thành ca', 'Vệ sinh sảnh, khu bếp & rửa chén Ca Sáng'],
      ['CC008', 'QL002', 'Nguyễn Hữu Tín', 'Quản lý', 'MANAGER', '2026-12-07', 'Tối', '2026-12-07 14:55:00', '', 0, 'Đang trong ca', 'Bàn giao quản lý Ca Tối'],
      ['CC009', 'BV002', 'Trần Minh Dũng', 'Bảo vệ', 'SUPPORT', '2026-12-07', 'Tối', '2026-12-07 14:52:00', '', 0, 'Đang trong ca', 'Nhận bàn giao bãi xe Ca Tối'],
      ['CC010', 'TV002', 'Phạm Thị Lan', 'Tạp vụ', 'SUPPORT', '2026-12-07', 'Tối', '2026-12-07 14:56:00', '', 0, 'Đang trong ca', 'Trực dọn vệ sinh & rửa chén Ca Tối'],
    ];
    for (const row of starterAttendance) {
      insAtt.run(...row);
    }
  }

  // Sync employee daily/monthly wage fields with wage_per_shift (fixes BP001, BA003 stale 2x fields)
  db.exec(`
    UPDATE employees
    SET daily_wage = wage_per_shift, monthly_wage = wage_per_shift * 30
    WHERE role_code != 'OWNER' AND (daily_wage != wage_per_shift OR monthly_wage != wage_per_shift * 30);
  `);

  // Sync ingredients stock_value & forecast_7d_value exact rounding
  db.exec(`
    UPDATE ingredients
    SET stock_value = ROUND(current_stock * unit_cost),
        forecast_7d_value = ROUND(forecast_7d_need * unit_cost)
    WHERE ABS(stock_value - ROUND(current_stock * unit_cost)) > 1
       OR ABS(forecast_7d_value - ROUND(forecast_7d_need * unit_cost)) > 1;
  `);

  // Sync cashbook PAYROLL_30D & financial_30d with live SUM(payroll.net_pay)
  syncPayrollCashbook(db);
}

export function syncPayrollCashbook(db) {
  const agg = db.prepare('SELECT COUNT(*) AS cnt, COALESCE(SUM(net_pay), 0) AS total FROM payroll').get();
  const totalPayroll = Math.round(Number(agg?.total || 0));
  const staffCount = Number(agg?.cnt || 0);
  if (totalPayroll <= 0) return totalPayroll;

  const payEntry = db
    .prepare("SELECT id, amount, description FROM cashbook WHERE ref_id = 'PAYROLL_30D' OR (tx_type = 'Chi' AND description LIKE 'Thanh toán lương%') ORDER BY id ASC LIMIT 1")
    .get();
  const nextDesc = `Thanh toán lương 30 ngày (${staffCount} nhân sự)`;
  if (payEntry) {
    if (Number(payEntry.amount) !== totalPayroll || payEntry.description !== nextDesc) {
      db.prepare('UPDATE cashbook SET amount = ?, description = ? WHERE id = ?').run(
        totalPayroll,
        nextDesc,
        payEntry.id
      );
    }
  } else {
    db.prepare(`
      INSERT INTO cashbook (id, tx_time, tx_type, description, amount, method, ref_id, actor, status)
      VALUES ('TC00003534', '2026-12-06 21:00:00', 'Chi', ?, ?, 'Chuyển khoản', 'PAYROLL_30D', 'Chủ quán', 'Đã thanh toán')
    `).run(nextDesc, totalPayroll);
  }

  // Also keep static financial_30d summary rows aligned with live cashbook & orders
  const paidRev = Number(
    db.prepare("SELECT COALESCE(SUM(actual_received), 0) AS rev FROM orders WHERE payment_status = 'Đã thanh toán'").get()?.rev || 0
  );
  const totalChi = Number(
    db.prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM cashbook WHERE tx_type = 'Chi'").get()?.total || 0
  );
  const netCashFlow = paidRev - totalChi;
  db.prepare("UPDATE financial_30d SET amount = ? WHERE item_name IN ('Lương và phụ cấp', 'Tiền chi lương')").run(totalPayroll);
  db.prepare("UPDATE financial_30d SET amount = ? WHERE item_name = 'TỔNG CHI TIỀN'").run(totalChi);
  db.prepare("UPDATE financial_30d SET amount = ? WHERE item_name = 'DÒNG TIỀN THUẦN'").run(netCashFlow);
  db.prepare("UPDATE financial_30d SET amount = ? WHERE item_name IN ('DOANH THU THUẦN', 'Tiền thu từ thanh toán')").run(paidRev);
  return totalPayroll;
}
