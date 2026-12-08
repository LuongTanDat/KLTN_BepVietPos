import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DB_PATH, ROOT_DIR, getDb, initSchema } from './db.mjs';
import {
  excelSerialToDate,
  excelSerialToDateTime,
  excelTimeToHHMM,
  readXlsxSheets,
} from './xlsxReader.mjs';

const DISH_DESCRIPTIONS = {
  MC01: 'Nước dùng xương bò ninh 12 giờ thanh ngọt tự nhiên, thịt bò tái tươi mềm, đậm đà hương vị phở Hà Nội truyền thống.',
  MC02: 'Nước dùng sả ruốc thơm nồng chuẩn cố đô, bún sợi to ăn kèm bắp bò, giò heo và chả Huế đậm vị.',
  MC03: 'Sườn cốt lết nướng than hoa thấm vị mật ong, ăn cùng bì thính giòn, chả trứng hấp béo ngậy và mỡ hành.',
  MC04: 'Chả viên và ba chỉ nướng than thơm lừng, hòa quyện nước mắm chua ngọt đu đủ xanh, bún tươi và rau sống.',
  MC05: 'Riêu cua đồng nguyên chất thơm béo, đậu hũ non, cà chua đỏ mọng tạo vị chua thanh mộc mạc miền Bắc.',
  MC06: 'Sợi mì nghệ vàng óng, thịt gà ta kho thấm vị, nước nhân sánh đậm dùng kèm bánh tráng mè nướng giòn rụm.',
  MC07: 'Đặc sản xứ Huế dân dã với hến xào thơm ngọt, nước hến nóng hổi, tóp mỡ giòn, đậu phộng và rau sống thái nhỏ.',
  MC08: 'Sợi hủ tiếu Mỹ Tho dai trong, tôm tươi, thịt bằm, trứng cút cùng nước lèo ngọt thanh chuẩn miền Tây.',
  MC09: 'Cá lóc đồng kho tộ đất sét săn chắc, nước kho kẹo sánh cay nồng tiêu sọ, ăn cùng cơm trắng nóng dẻo.',
  MC10: 'Cơm nấu từ nước luộc gà vàng ươm dẻo thơm, gà ta xé phay trộn hành tây, rau răm đậm chất phố cổ.',
  MC11: 'Vỏ bánh xèo vàng giòn rụm thoảng hương cốt dừa nghệ tươi, nhân tôm thịt giá đỗ cuốn rau rừng chấm mắm chua ngọt.',
  MC12: 'Bánh cuốn tráng mỏng mềm mướt nhân thịt mộc nhĩ, rắc hành phi vàng giòn, ăn kèm chả lụa và nước mắm ấm.',
  MP01: 'Tôm luộc đỏ au, thịt ba chỉ mềm ngọt cuốn cùng bún tươi, rau thơm, chấm tương đậu phộng béo bùi.',
  MP02: 'Chả giò chiên vàng giòn rụm, nhân thịt heo, khoai môn, nấm mèo và miến thơm bùi hấp dẫn.',
  MP03: 'Bánh bèo chén mềm mịn phủ tôm chấy đỏ cam, mỡ hành xanh mướt và nước mắm ngọt dịu xứ Huế.',
  MP04: 'Rau muống non xào lửa lớn xanh giòn, dậy mùi tỏi phi thơm nồng chuẩn bữa cơm gia đình Việt.',
  MP05: 'Canh chua cá lóc miền Nam thanh mát với me chín, thơm, bạc hà, đậu bắp và hương ngò gai đặc trưng.',
  MP06: 'Nem nướng Nha Trang thơm phức nướng xém cạnh, cuốn bánh tráng rau sống và nước chấm tương nếp đặc biệt.',
  MP07: 'Đậu hũ non chiên vỏ giòn ruột mềm, áo đều lớp sả ớt băm nhuyễn thơm cay kích thích vị giác.',
  NU01: 'Cà phê phin truyền thống đậm đà quyện cùng sữa đặc ngọt béo và đá mát lạnh sảng khoái.',
  NU02: 'Trà ủ tươi pha cùng nước cốt tắc chín mọng chua ngọt thanh mát, giải nhiệt tức thì.',
  NU03: 'Nước sâm nấu từ thảo mộc la hán quả, rễ tranh, lá dứa cùng đường phèn thanh nhiệt dịu nhẹ.',
  NU04: 'Rau má tươi xay nhuyễn quyện đậu xanh bùi béo ngọt thanh, thức uống bổ dưỡng chuẩn vị Nam Bộ.',
  NU05: 'Nước mía ép tươi nguyên chất pha chút tắc thơm dịu, ngọt mát tự nhiên.',
  NU06: 'Sữa đậu nành nấu thủ công mỗi ngày cùng lá dứa thơm lừng, sánh mịn giàu dinh dưỡng.',
  TM01: 'Cùi bưởi giòn sần sật không đắng nấu cùng đậu xanh bùi mềm và nước cốt dừa béo ngậy.',
  TM02: 'Hạt sen bở tơi lồng trong cùi nhãn tươi mọng nước, nước đường phèn thanh khiết giải nhiệt.',
  TM03: 'Sự kết hợp bắt mắt của đậu đỏ, đậu xanh đánh nhuyễn, thạch lá dứa giòn mát và cốt dừa béo thơm.',
  TM04: 'Viên bánh nếp dẻo mềm bọc nhân đậu xanh ấm áp trong nước đường gừng thơm dịu rắc mè rang.',
  TM05: 'Bánh chuối sứ chín hấp dẻo ngọt tự nhiên, chan nước cốt dừa sánh béo và đậu phộng rang giòn.',
};

const VEGETARIAN_CODES = new Set([
  'MP04', 'MP07', 'NU01', 'NU02', 'NU03', 'NU04', 'NU05', 'NU06',
  'TM01', 'TM02', 'TM03', 'TM04', 'TM05',
]);
const FEATURED_CODES = new Set(['MC01', 'MC02', 'MC03', 'MC04', 'MP01', 'MP02', 'NU01', 'TM01']);

export function seedDatabase({ force = false } = {}) {
  if (!force && fs.existsSync(DB_PATH)) {
    const db = getDb();
    initSchema(db);
    const row = db.prepare('SELECT COUNT(*) as cnt FROM accounts').get();
    if (row && row.cnt > 0) {
      return { seeded: false, reason: 'Already seeded' };
    }
  }

  if (force && fs.existsSync(DB_PATH)) {
    try {
      fs.unlinkSync(DB_PATH);
    } catch {
      // If DB is open, clear tables instead
    }
  }

  const db = getDb();
  initSchema(db);

  const mainPath = path.join(ROOT_DIR, 'data', 'Bep_Viet_POS_Du_Lieu.xlsx');
  const menuPath = path.join(ROOT_DIR, 'data', 'Danh_sach_mon_an.xlsx');

  console.log('[Seed] Reading Excel datasets...');
  const s = readXlsxSheets(mainPath);
  const menuWb = readXlsxSheets(menuPath);
  const menuExtraRows = Object.values(menuWb)[0] || [];

  const recipeSummaryByName = {};
  for (let i = 1; i < menuExtraRows.length; i++) {
    const r = menuExtraRows[i];
    if (r[0]) recipeSummaryByName[String(r[0]).trim()] = String(r[2] || '').trim();
  }

  // Clear existing data if force re-seeding on open connection
  const tablesToClear = [
    'accounts', 'permissions', 'employees', 'shifts', 'shift_assignments',
    'shift_requests', 'attendance', 'dining_tables', 'customers', 'vouchers',
    'voucher_usages', 'loyalty_history', 'loyalty_pending', 'menu_items',
    'ingredients', 'recipes', 'suppliers', 'purchase_orders', 'purchase_order_items',
    'inventory_logs', 'orders', 'order_items', 'kds_tickets', 'payments',
    'staff_calls', 'cashbook', 'shift_closings', 'payroll', 'targets',
    'daily_metrics', 'forecast_7d', 'financial_30d', 'notifications',
    'system_logs', 'settings',
  ];

  db.exec('BEGIN TRANSACTION;');
  try {
    for (const tbl of tablesToClear) {
      db.exec(`DELETE FROM ${tbl};`);
    }

    // 1. Accounts (03_Tai_khoan)
    const insAccount = db.prepare(
      'INSERT INTO accounts (id, username, password, role_code, role_name, status, note) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    for (const r of (s['03_Tai_khoan'] || []).slice(1)) {
      if (!r[0]) continue;
      insAccount.run(String(r[0]), String(r[1]), String(r[2]), String(r[3]), String(r[4]), String(r[5]), String(r[6] || ''));
    }

    // 2. Permissions (04_Phan_quyen)
    const insPerm = db.prepare(
      'INSERT INTO permissions (role_group, module, action_perm, note) VALUES (?, ?, ?, ?)'
    );
    for (const r of (s['04_Phan_quyen'] || []).slice(1)) {
      if (!r[0]) continue;
      insPerm.run(String(r[0]), String(r[1]), String(r[2]), String(r[3] || ''));
    }

    // 3. Employees (05_Nhan_su + 37_Hieu_suat_nhan_vien)
    const perfMap = {};
    for (const r of (s['37_Hieu_suat_nhan_vien'] || []).slice(1)) {
      if (!r[0]) continue;
      perfMap[String(r[0])] = {
        workDays: Number(r[3] || 0),
        orders: Number(r[4] || 0),
        revenue: Number(r[5] || 0),
        kds: Number(r[6] || 0),
      };
    }
    const insEmp = db.prepare(`
      INSERT INTO employees (
        id, name, title, role_code, account_username, shift_rule,
        wage_per_shift, status, daily_wage, monthly_wage, note,
        work_days_30d, orders_handled_30d, revenue_linked_30d, kds_tickets_30d
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const empNameMap = {};
    for (const r of (s['05_Nhan_su'] || []).slice(1)) {
      const id = String(r[0] || '').trim();
      if (!id || !/^(NV|QL|BP|BA|TN|BV|TV)\d+/.test(id)) continue;
      const perf = perfMap[id] || { workDays: 0, orders: 0, revenue: 0, kds: 0 };
      const wagePerShift = Number(r[6] || 0);
      const dailyWage = r[8] !== '' ? Number(r[8]) : wagePerShift;
      const monthlyWage = r[9] !== '' ? Number(r[9]) : wagePerShift * 30;
      empNameMap[id] = String(r[1]);
      insEmp.run(
        id, String(r[1]), String(r[2]), String(r[3]), String(r[4]), String(r[5]),
        wagePerShift, String(r[7] || 'Đang làm'), dailyWage, monthlyWage, String(r[10] || ''),
        perf.workDays, perf.orders, perf.revenue, perf.kds
      );
    }

    // 4. Shifts (06_Ca_lam) + current live week 2026-12-07 .. 2026-12-13
    const insShift = db.prepare(`
      INSERT OR REPLACE INTO shifts (
        id, date, shift_name, start_time, end_time, min_cashier, min_head_chef,
        max_staff, max_asst_chef, max_cashier, lead_cashier_id, lead_chef_id, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of (s['06_Ca_lam'] || []).slice(1)) {
      if (!r[0]) continue;
      insShift.run(
        String(r[0]),
        excelSerialToDate(r[1]),
        String(r[2]),
        excelTimeToHHMM(r[3]),
        excelTimeToHHMM(r[4]),
        Number(r[5] || 1),
        Number(r[6] || 1),
        Number(r[7] || 4),
        Number(r[8] || 4),
        Number(r[9] || 2),
        String(r[10] || ''),
        String(r[11] || ''),
        String(r[12] || 'Đã công bố')
      );
    }

    // 5. Shift Assignments (07_Phan_ca) + extend for live week 2026-12-07..2026-12-13
    const insAssign = db.prepare(`
      INSERT INTO shift_assignments (shift_id, date, shift_name, employee_id, employee_name, position, status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of (s['07_Phan_ca'] || []).slice(1)) {
      if (!r[0]) continue;
      insAssign.run(
        String(r[0]),
        excelSerialToDate(r[1]),
        String(r[2]),
        String(r[3]),
        String(r[4]),
        String(r[5]),
        String(r[6] || 'Đã phân công')
      );
    }

    // Extend current week 2026-12-07 to 2026-12-13 so current-week views work seamlessly
    const liveWeekDates = [
      '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10',
      '2026-12-11', '2026-12-12', '2026-12-13',
    ];
    for (let idx = 0; idx < liveWeekDates.length; idx++) {
      const dt = liveWeekDates[idx];
      const ymd = dt.slice(2).replace(/-/g, ''); // 261207
      const sId = `CA${ymd}S`;
      const tId = `CA${ymd}T`;
      const hasS = db.prepare('SELECT 1 FROM shifts WHERE id = ?').get(sId);
      const hasT = db.prepare('SELECT 1 FROM shifts WHERE id = ?').get(tId);
      if (!hasS) {
        insShift.run(sId, dt, 'Sáng', '07:00', '15:00', 1, 1, 6, 4, 1, 'TN001', 'BP001', 'Đã công bố');
        const morningTeam = [
          ['TN001', 'Thu ngân'],
          ['BP001', 'Bếp chính'],
          ['NV003', 'Nhân viên'],
          ['NV004', 'Nhân viên'],
          ['BA001', 'Bếp phụ'],
          ['BA002', 'Bếp phụ'],
        ];
        for (const [eId, pos] of morningTeam) {
          insAssign.run(sId, dt, 'Sáng', eId, empNameMap[eId] || eId, pos, 'Đã phân công');
        }
      }
      if (!hasT) {
        insShift.run(tId, dt, 'Tối', '15:00', '23:00', 1, 1, 6, 4, 1, 'TN002', 'BP002', 'Đã công bố');
        const eveningTeam = [
          ['TN002', 'Thu ngân'],
          ['BP002', 'Bếp chính'],
          ['NV005', 'Nhân viên'],
          ['NV006', 'Nhân viên'],
          ['BA003', 'Bếp phụ'],
          ['BA004', 'Bếp phụ'],
        ];
        for (const [eId, pos] of eveningTeam) {
          insAssign.run(tId, dt, 'Tối', eId, empNameMap[eId] || eId, pos, 'Đã phân công');
        }
      }
    }

    // 6. Shift Requests (08_Dang_ky_ca) + 3 live pending requests for Manager demo
    const insReq = db.prepare(`
      INSERT INTO shift_requests (
        id, employee_id, employee_name, title, week_start, target_date,
        shift_name, request_type, status, approver_id, note, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of (s['08_Dang_ky_ca'] || []).slice(1)) {
      if (!r[0]) continue;
      insReq.run(
        String(r[0]),
        String(r[1]),
        String(r[2]),
        String(r[3]),
        excelSerialToDate(r[4]),
        excelSerialToDate(r[5]),
        String(r[6]),
        String(r[7]),
        String(r[8]),
        String(r[9] || ''),
        String(r[10] || ''),
        excelSerialToDate(r[4]) + ' 08:30:00'
      );
    }
    // Add 3 fresh pending requests for current week 2026-12-07..2026-12-13
    insReq.run('DK0131', 'NV003', 'Nguyễn Thị Mai', 'Nhân viên', '2026-12-07', '2026-12-09', 'Tối', 'Đăng ký ca', 'Chờ duyệt', '', 'Đăng ký tăng cường ca Tối thứ Tư', '2026-12-07 08:15:00');
    insReq.run('DK0132', 'BA002', 'Phan Minh Đức', 'Bếp phụ', '2026-12-07', '2026-12-10', 'Tối', 'Đăng ký ca', 'Chờ duyệt', '', 'Xin đăng ký thêm ca Tối thứ Năm', '2026-12-07 09:05:00');
    insReq.run('DK0133', 'BP001', 'Nguyễn Văn Hùng', 'Bếp chính', '2026-12-07', '2026-12-11', 'Tối', 'Yêu cầu đổi lịch', 'Chờ duyệt', '', 'Bếp chính xin đổi ca Sáng sang Tối ngày 11/12 với BP002', '2026-12-07 09:40:00');

    // 7. Attendance (09_Cham_cong)
    const insAtt = db.prepare(`
      INSERT INTO attendance (id, shift_id, employee_id, date, check_in, check_out, status, hours)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of (s['09_Cham_cong'] || []).slice(1)) {
      if (!r[0]) continue;
      insAtt.run(
        String(r[0]),
        String(r[1]),
        String(r[2]),
        excelSerialToDate(r[3]),
        excelSerialToDateTime(r[4]),
        excelSerialToDateTime(r[5]),
        String(r[6]),
        Number(r[7] || 0)
      );
    }

    // 8. Dining Tables (10_Ban_an)
    const insTable = db.prepare(`
      INSERT INTO dining_tables (id, name, zone, capacity, status, clean_status)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const r of (s['10_Ban_an'] || []).slice(1)) {
      if (!r[0]) continue;
      const tId = String(r[0]);
      insTable.run(
        tId,
        String(r[1]),
        String(r[2]),
        Number(r[3] || 4),
        String(r[4] || 'Đang hoạt động'),
        tId === 'B07' ? 'Cần dọn' : 'Sạch'
      );
    }

    // 9. Customers (11_Khach_hang + 45_Phan_khuc_RFM)
    const rfmMap = {};
    for (const r of (s['45_Phan_khuc_RFM'] || []).slice(1)) {
      if (!r[0]) continue;
      rfmMap[String(r[0])] = {
        recency: Number(r[2] || 0),
        frequency: Number(r[3] || 0),
        monetary: Number(r[4] || 0),
        segment: String(r[6] || 'Thường'),
      };
    }
    const insCust = db.prepare(`
      INSERT INTO customers (
        id, name, phone, email, gender, tier, points_start, points_available,
        status, recency_days, frequency_orders, monetary_vnd, rfm_segment
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of (s['11_Khach_hang'] || []).slice(1)) {
      if (!r[0]) continue;
      const cId = String(r[0]);
      const rfm = rfmMap[cId] || { recency: 0, frequency: 0, monetary: 0, segment: 'Thường' };
      insCust.run(
        cId,
        String(r[1]),
        String(r[2]),
        String(r[3]),
        String(r[4]),
        String(r[5]),
        Number(r[6] || 0),
        Number(r[7] || 0),
        String(r[8] || 'Đang hoạt động'),
        rfm.recency,
        rfm.frequency,
        rfm.monetary,
        rfm.segment
      );
    }

    // 10. Vouchers & Voucher Usages (12_Voucher, 13_Su_dung_voucher)
    const voucherUsedCount = {};
    const insVUsage = db.prepare(`
      INSERT INTO voucher_usages (id, order_id, customer_id, voucher_code, discount_amount, used_date, status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const orderVoucherMap = {};
    for (const r of (s['13_Su_dung_voucher'] || []).slice(1)) {
      if (!r[0]) continue;
      const vCode = String(r[3]);
      voucherUsedCount[vCode] = (voucherUsedCount[vCode] || 0) + 1;
      orderVoucherMap[String(r[1])] = vCode;
      insVUsage.run(
        String(r[0]),
        String(r[1]),
        String(r[2]),
        vCode,
        Number(r[4] || 0),
        excelSerialToDate(r[5]),
        String(r[6] || 'Đã sử dụng')
      );
    }

    const insVoucher = db.prepare(`
      INSERT INTO vouchers (id, code, type, discount_value, min_order_value, start_date, end_date, max_uses, used_count, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of (s['12_Voucher'] || []).slice(1)) {
      if (!r[0]) continue;
      const code = String(r[1]);
      // Extend voucher end_date to 2027-12-31 so customers can actively apply BV5K & BV10K live!
      insVoucher.run(
        String(r[0]),
        code,
        String(r[2]),
        Number(r[3] || 0),
        Number(r[4] || 0),
        excelSerialToDate(r[5]),
        '2027-12-31',
        Number(r[7] || 1000),
        voucherUsedCount[code] || 0,
        String(r[8] || 'Đang hoạt động')
      );
    }

function cleanSimText(raw) {
  return String(raw || '')
    .replace(/Số dư mô phỏng đầu kỳ/gi, 'Số dư đầu kỳ')
    .replace(/Số dư đầu kỳ mô phỏng/gi, 'Số dư đầu kỳ')
    .replace(/bổ sung theo tiêu thụ mô phỏng/gi, 'bổ sung theo nhu cầu tiêu thụ')
    .replace(/Mục tiêu mô phỏng/gi, 'Mục tiêu doanh thu tháng')
    .replace(/\s*mô\s*phỏng/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const HIDDEN_SETTING_KEYS = new Set([
  'Số đơn mục tiêu kiểm thử',
  'Tài khoản Bếp demo',
  'Phân biệt dữ liệu',
  'Quy mô đơn/ngày sau mở rộng',
]);

    // 11. Loyalty History & 60-min Pending Records (14_Lich_su_diem, 15_Diem_tich_luy_cho)
    const insLHist = db.prepare(`
      INSERT INTO loyalty_history (id, customer_id, tx_type, points_delta, balance_before, balance_after, recorded_at, order_id, note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of (s['14_Lich_su_diem'] || []).slice(1)) {
      if (!r[0]) continue;
      insLHist.run(
        String(r[0]),
        String(r[1]),
        String(r[2]),
        Number(r[3] || 0),
        Number(r[4] || 0),
        Number(r[5] || 0),
        typeof r[6] === 'number' ? excelSerialToDateTime(r[6]) : String(r[6] || ''),
        String(r[7] || ''),
        cleanSimText(r[8])
      );
    }

    const insLPend = db.prepare(`
      INSERT INTO loyalty_pending (order_id, customer_id, eligible_spend, points_earned, paid_at, available_at, available_epoch_ms, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of (s['15_Diem_tich_luy_cho'] || []).slice(1)) {
      if (!r[0]) continue;
      const availStr = excelSerialToDateTime(r[5]);
      const availEpoch = new Date(availStr.replace(' ', 'T') + '+07:00').getTime() || 0;
      insLPend.run(
        String(r[0]),
        String(r[1]),
        Number(r[2] || 0),
        Number(r[3] || 0),
        excelSerialToDateTime(r[4]),
        availStr,
        availEpoch,
        'Đã cộng khả dụng'
      );
    }

    // 12. Menu Items (16_Thuc_don + Danh_sach_mon_an.xlsx + 34_Phan_tich_mon)
    const dishPerfMap = {};
    for (const r of (s['34_Phan_tich_mon'] || []).slice(1)) {
      if (!r[0]) continue;
      dishPerfMap[String(r[0])] = {
        sold: Number(r[3] || 0),
        ordersCount: Number(r[4] || 0),
        netRev: Number(r[7] || 0),
      };
    }
    const insMenu = db.prepare(`
      INSERT INTO menu_items (
        id, name, category, region, price, cost, gross_profit, margin_pct, status,
        image_url, recipe_summary, description, is_featured, is_vegetarian,
        sold_30d, orders_count_30d, revenue_30d
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of (s['16_Thuc_don'] || []).slice(1)) {
      if (!r[0]) continue;
      const code = String(r[0]);
      const name = String(r[1]);
      const dp = dishPerfMap[code] || { sold: 0, ordersCount: 0, netRev: 0 };
      insMenu.run(
        code,
        name,
        String(r[2]),
        String(r[3]),
        Number(r[4] || 0),
        Number(r[5] || 0),
        Number(r[6] || 0),
        Number(r[7] || 0),
        String(r[8] || 'Đang bán'),
        `/images/dishes/${code}.png`,
        recipeSummaryByName[name] || '',
        DISH_DESCRIPTIONS[code] || `Món ${name} chế biến chuẩn hương vị truyền thống Bếp Việt.`,
        FEATURED_CODES.has(code) ? 1 : 0,
        VEGETARIAN_CODES.has(code) ? 1 : 0,
        dp.sold,
        dp.ordersCount,
        dp.netRev
      );
    }

    // 13. Ingredients (17_Nguyen_lieu + 24_Ton_hien_tai + 36_Du_bao_nguyen_lieu)
    const stockMap = {};
    for (const r of (s['24_Ton_hien_tai'] || []).slice(1)) {
      if (!r[0]) continue;
      stockMap[String(r[0])] = {
        currentStock: Number(r[5] || 0),
        minStock: Number(r[6] || 0),
        stockValue: Number(r[7] || 0),
        alert: String(r[8] || 'Đủ hàng'),
      };
    }
    const fcIngMap = {};
    for (const r of (s['36_Du_bao_nguyen_lieu'] || []).slice(1)) {
      if (!r[0]) continue;
      fcIngMap[String(r[0])] = {
        avgDaily: Number(r[4] || 0),
        need7d: Number(r[5] || 0),
        val7d: Number(r[6] || 0),
      };
    }
    const insIng = db.prepare(`
      INSERT INTO ingredients (
        id, name, group_name, unit, unit_cost, supplier_id,
        current_stock, min_stock, stock_value, alert_status,
        avg_daily_use, forecast_7d_need, forecast_7d_value
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of (s['17_Nguyen_lieu'] || []).slice(1)) {
      if (!r[0]) continue;
      const id = String(r[0]);
      const st = stockMap[id] || { currentStock: 0, minStock: 0, stockValue: 0, alert: 'Đủ hàng' };
      const fc = fcIngMap[id] || { avgDaily: 0, need7d: 0, val7d: 0 };
      let alert = st.alert;
      if (st.minStock <= 0 && fc.avgDaily <= 0) alert = 'Không phát sinh';
      else if (st.currentStock <= 0) alert = 'Hết hàng';
      else if (st.minStock > 0 && st.currentStock <= st.minStock) alert = 'Sắp hết';
      else if (fc.need7d > st.currentStock && st.minStock > 0) alert = 'Cần nhập tuần tới';
      else alert = 'Đủ hàng';
      insIng.run(
        id,
        String(r[1]),
        String(r[2]),
        String(r[3]),
        Number(r[4] || 0),
        String(r[5] || ''),
        +(st.currentStock.toFixed(2)),
        +(st.minStock.toFixed(2)),
        Math.round(st.stockValue),
        alert,
        +(fc.avgDaily.toFixed(2)),
        +(fc.need7d.toFixed(2)),
        Math.round(fc.val7d)
      );
    }

    // 14. Recipes (18_Cong_thuc)
    const insRecipe = db.prepare(`
      INSERT INTO recipes (id, menu_item_id, menu_item_name, ingredient_id, ingredient_name, qty_per_serving, unit, unit_cost, component_cost)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of (s['18_Cong_thuc'] || []).slice(1)) {
      if (!r[0]) continue;
      insRecipe.run(
        String(r[0]),
        String(r[1]),
        String(r[2]),
        String(r[3]),
        String(r[4]),
        Number(r[5] || 0),
        String(r[6]),
        Number(r[7] || 0),
        Number(r[8] || 0)
      );
    }

    // 15. Suppliers (19_Nha_cung_cap)
    const insSupp = db.prepare(`
      INSERT INTO suppliers (id, name, category_desc, phone, status)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const r of (s['19_Nha_cung_cap'] || []).slice(1)) {
      if (!r[0]) continue;
      insSupp.run(String(r[0]), String(r[1]), String(r[2]), String(r[3]), String(r[4]));
    }

    // 16. Purchase Orders & Items (20_Phieu_nhap, 21_CT_Phieu_nhap)
    const insPO = db.prepare(`
      INSERT INTO purchase_orders (id, supplier_id, supplier_name, created_at, received_at, status, total_amount, payment_method, created_by, note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of (s['20_Phieu_nhap'] || []).slice(1)) {
      if (!r[0]) continue;
      insPO.run(
        String(r[0]),
        String(r[1]),
        String(r[2]),
        excelSerialToDateTime(r[3]),
        excelSerialToDateTime(r[4]),
        String(r[5]),
        Number(r[6] || 0),
        String(r[7]),
        String(r[8]),
        cleanSimText(r[9])
      );
    }
    const insPOItem = db.prepare(`
      INSERT INTO purchase_order_items (id, po_id, ingredient_id, ingredient_name, qty, unit, unit_cost, line_total, received_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of (s['21_CT_Phieu_nhap'] || []).slice(1)) {
      if (!r[0]) continue;
      insPOItem.run(
        String(r[0]),
        String(r[1]),
        String(r[2]),
        String(r[3]),
        Number(r[4] || 0),
        String(r[5]),
        Number(r[6] || 0),
        Number(r[7] || 0),
        excelSerialToDateTime(r[8])
      );
    }

    // 17. Inventory Logs (23_Bien_dong_kho)
    const insInvLog = db.prepare(`
      INSERT INTO inventory_logs (id, date, ingredient_id, ingredient_name, tx_type, qty_delta, unit, unit_cost, stock_after, note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of (s['23_Bien_dong_kho'] || []).slice(1)) {
      if (!r[0]) continue;
      insInvLog.run(
        String(r[0]),
        excelSerialToDate(r[1]),
        String(r[2]),
        String(r[3]),
        String(r[4]),
        Number(r[5] || 0),
        String(r[6]),
        Number(r[7] || 0),
        Number(r[8] || 0),
        cleanSimText(r[9])
      );
    }

    // 18. Orders & Order Items (25_Don_hang, 26_Chi_tiet_don)
    const insOrder = db.prepare(`
      INSERT INTO orders (
        id, date, created_at, shift_id, shift_name, channel, table_id, customer_id,
        staff_id, cashier_id, order_status, payment_status, payment_method, payment_timing,
        subtotal, voucher_code, voucher_discount, points_used, points_discount,
        payable_amount, actual_received, estimated_cost, estimated_profit,
        kds_status, kds_started_at, kds_completed_at, head_chef_id, asst_chef_id, note
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // Diversify KDS stage on the latest day's active orders so all 4 Kanban columns are populated immediately
    let latestCookingIdx = 0;
    const kdsStageOverride = {};
    for (const r of (s['25_Don_hang'] || []).slice(1)) {
      if (!r[0]) continue;
      const oId = String(r[0]);
      const dateStr = excelSerialToDate(r[1]);
      const subtotal = Number(r[14] || 0);
      const vDisc = Number(r[15] || 0);
      const pDisc = Number(r[16] || 0);
      const actualRec = Number(r[17] || 0);
      const payable = actualRec > 0 ? actualRec : Math.max(0, subtotal - vDisc - pDisc);
      let kdsStat = String(r[20] || 'Chưa gửi bếp');
      if (dateStr === '2026-12-06' && kdsStat === 'Đang chế biến') {
        if (latestCookingIdx === 0) kdsStat = 'Đơn mới';
        else if (latestCookingIdx === 1) kdsStat = 'Đã nhận';
        kdsStageOverride[oId] = kdsStat;
        latestCookingIdx++;
      }
      let payMethod = String(r[12] || '');
      let payStatus = String(r[11] || 'Chưa thanh toán');
      if (String(r[10]) === 'Chờ thanh toán' && !payMethod) {
        payMethod = 'QR';
      }
      insOrder.run(
        oId,
        dateStr,
        excelSerialToDateTime(r[2]),
        String(r[3] || ''),
        String(r[4] || ''),
        String(r[5] || 'Tại quán'),
        String(r[6] || ''),
        String(r[7] || ''),
        String(r[8] || ''),
        String(r[9] || ''),
        String(r[10] || ''),
        payStatus,
        payMethod,
        String(r[13] || ''),
        subtotal,
        orderVoucherMap[oId] || '',
        vDisc,
        pDisc,
        pDisc,
        payable,
        actualRec,
        Number(r[18] || 0),
        Number(r[19] || 0),
        kdsStat,
        typeof r[21] === 'number' ? excelSerialToDateTime(r[21]) : '',
        typeof r[22] === 'number' ? excelSerialToDateTime(r[22]) : '',
        String(r[23] || ''),
        String(r[24] || ''),
        ''
      );
    }

    const insOItem = db.prepare(`
      INSERT INTO order_items (id, order_id, menu_item_id, menu_item_name, qty, unit_price, line_total, unit_cost, line_cost, item_note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const SAVORY_ONLY_NOTES = new Set(['Ít cay', 'Không hành', 'Không mỡ', 'Để riêng nước chấm', 'Nhiều rau']);
    for (const r of (s['26_Chi_tiet_don'] || []).slice(1)) {
      if (!r[0]) continue;
      const dishCode = String(r[2] || '');
      let itemNote = String(r[9] || '').trim();
      if (/^không$/i.test(itemNote)) itemNote = '';
      // Prevent savory-only notes from appearing on drinks (NU*) or sweet desserts (TM*)
      if (itemNote && (dishCode.startsWith('NU') || dishCode.startsWith('TM')) && SAVORY_ONLY_NOTES.has(itemNote)) {
        itemNote = dishCode.startsWith('NU') ? 'Ít đá, ít đường' : 'Ít ngọt';
      }
      insOItem.run(
        String(r[0]),
        String(r[1]),
        dishCode,
        String(r[3]),
        Number(r[4] || 1),
        Number(r[5] || 0),
        Number(r[6] || 0),
        Number(r[7] || 0),
        Number(r[8] || 0),
        itemNote
      );
    }

    // 19. KDS Tickets (27_Bep_KDS)
    const insKds = db.prepare(`
      INSERT INTO kds_tickets (id, order_id, shift_id, head_chef_id, asst_chef_id, received_at, started_at, completed_at, kds_status, staff_notify)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of (s['27_Bep_KDS'] || []).slice(1)) {
      if (!r[0]) continue;
      const oId = String(r[1]);
      const kStat = kdsStageOverride[oId] || String(r[8] || '');
      insKds.run(
        String(r[0]),
        oId,
        String(r[2] || ''),
        String(r[3] || ''),
        String(r[4] || ''),
        typeof r[5] === 'number' ? excelSerialToDateTime(r[5]) : '',
        typeof r[6] === 'number' ? excelSerialToDateTime(r[6]) : '',
        typeof r[7] === 'number' ? excelSerialToDateTime(r[7]) : '',
        kStat,
        String(r[9] || '')
      );
    }

    // 20. Payments (28_Thanh_toan)
    const insPay = db.prepare(`
      INSERT INTO payments (id, order_id, paid_at, method, amount, cashier_id, confirm_status, timing, ref_code)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of (s['28_Thanh_toan'] || []).slice(1)) {
      if (!r[0]) continue;
      insPay.run(
        String(r[0]),
        String(r[1]),
        excelSerialToDateTime(r[2]),
        String(r[3]),
        Number(r[4] || 0),
        String(r[5] || ''),
        String(r[6] || 'Đã xác nhận'),
        String(r[7] || ''),
        String(r[8] || '')
      );
    }

    // 21. Staff Calls (29_Goi_nhan_vien)
    const insCall = db.prepare(`
      INSERT INTO staff_calls (id, order_id, table_id, customer_id, staff_id, called_at, content, status, resolution)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of (s['29_Goi_nhan_vien'] || []).slice(1)) {
      if (!r[0]) continue;
      insCall.run(
        String(r[0]),
        String(r[1] || ''),
        String(r[2] || ''),
        String(r[3] || ''),
        String(r[4] || ''),
        excelSerialToDateTime(r[5]),
        String(r[6] || ''),
        String(r[7] || 'Đang xử lý'),
        String(r[8] || '')
      );
    }

    // 22. Cashbook (30_Thu_chi)
    const insCash = db.prepare(`
      INSERT INTO cashbook (id, tx_time, tx_type, description, amount, method, ref_id, actor, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of (s['30_Thu_chi'] || []).slice(1)) {
      if (!r[0]) continue;
      insCash.run(
        String(r[0]),
        excelSerialToDateTime(r[1]),
        String(r[2]),
        String(r[3]),
        Number(r[4] || 0),
        String(r[5]),
        String(r[6] || ''),
        String(r[7] || ''),
        String(r[8] || 'Đã thanh toán')
      );
    }

    // 23. Shift Closings (31_Chot_ca)
    const insClose = db.prepare(`
      INSERT INTO shift_closings (id, shift_id, date, shift_name, cashier_id, opening_cash, cash_in, qr_in, cash_out, expected_cash, actual_cash, discrepancy, status, note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of (s['31_Chot_ca'] || []).slice(1)) {
      if (!r[0]) continue;
      insClose.run(
        String(r[0]),
        String(r[1]),
        excelSerialToDate(r[2]),
        String(r[3]),
        String(r[4]),
        Number(r[5] || 0),
        Number(r[6] || 0),
        Number(r[7] || 0),
        Number(r[8] || 0),
        Number(r[9] || 0),
        Number(r[10] || 0),
        Number(r[11] || 0),
        String(r[12] || 'Đã chốt'),
        String(r[13] || '')
      );
    }

    // 24. Payroll (32_Bang_luong)
    const insPayr = db.prepare(`
      INSERT INTO payroll (id, employee_id, employee_name, title, from_date, to_date, work_shifts, base_per_shift, base_total, allowance, deduction, net_pay, status, note, bonus)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of (s['32_Bang_luong'] || []).slice(1)) {
      if (!r[0]) continue;
      insPayr.run(
        String(r[0]),
        String(r[1]),
        String(r[2]),
        String(r[3]),
        excelSerialToDate(r[4]),
        excelSerialToDate(r[5]),
        Number(r[6] || 0),
        Number(r[7] || 0),
        Number(r[8] || 0),
        Number(r[9] || 0),
        Number(r[10] || 0),
        Number(r[11] || 0),
        String(r[12] || 'Đã thanh toán'),
        String(r[13] || ''),
        Number(r[14] || 0)
      );
    }

    // 25. Targets (33_Target)
    const insTarget = db.prepare(`
      INSERT INTO targets (id, period_name, from_date, to_date, target_amount, actual_amount, completion_pct, remaining_amount, note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of (s['33_Target'] || []).slice(1)) {
      if (!r[0]) continue;
      insTarget.run(
        String(r[0]),
        String(r[1] || 'Kỳ 30 ngày').trim(),
        excelSerialToDate(r[2]),
        excelSerialToDate(r[3]),
        Number(r[4] || 360000000),
        Number(r[5] || 0),
        +(Number(r[6] || 0) * 100).toFixed(2),
        Number(r[7] || 0),
        String(r[8] || '')
      );
    }

    // 26. Daily Metrics (02_Du_lieu_nguon)
    const insDaily = db.prepare(`
      INSERT INTO daily_metrics (date, weekday, total_orders, completed_orders, cancelled_orders, dine_in_orders, takeaway_orders, delivery_orders, avg_order_value, daily_revenue, daily_target)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of (s['02_Du_lieu_nguon'] || []).slice(1)) {
      if (typeof r[0] !== 'number') continue;
      insDaily.run(
        excelSerialToDate(r[0]),
        String(r[1]),
        Number(r[2] || 0),
        Number(r[3] || 0),
        Number(r[4] || 0),
        Number(r[5] || 0),
        Number(r[6] || 0),
        Number(r[7] || 0),
        Number(r[8] || 0),
        Number(r[9] || 0),
        Number(r[10] || 12000000)
      );
    }

    // 27. 7-Day Forecast (35_Du_bao_7_ngay)
    const insFc = db.prepare(`
      INSERT INTO forecast_7d (date, weekday, predicted_orders, low_bound, high_bound, avg_order_value, predicted_revenue, method)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of (s['35_Du_bao_7_ngay'] || []).slice(1)) {
      if (typeof r[0] !== 'number') continue;
      insFc.run(
        excelSerialToDate(r[0]),
        String(r[1]),
        Number(r[2] || 0),
        Number(r[3] || 0),
        Number(r[4] || 0),
        Number(r[5] || 0),
        Number(r[6] || 0),
        String(r[7] || '')
      );
    }

    // 28. Financial 30d Summary (50_Tai_chinh_30_ngay)
    const insFin = db.prepare(`
      INSERT INTO financial_30d (item_name, amount, explanation)
      VALUES (?, ?, ?)
    `);
    for (const r of (s['50_Tai_chinh_30_ngay'] || []).slice(1)) {
      if (!r[0]) continue;
      const cleanExpl = cleanSimText(String(r[2] || '').replace(/32_Bang_luong/g, 'Bảng lương kỳ 30 ngày'));
      insFin.run(String(r[0]), Number(r[1] || 0), cleanExpl);
    }

    // 29. Notifications (38_Thong_bao)
    const insNotif = db.prepare(`
      INSERT INTO notifications (id, created_at, target_role, notif_type, content, status)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const r of (s['38_Thong_bao'] || []).slice(1)) {
      if (!r[0]) continue;
      insNotif.run(
        String(r[0]),
        excelSerialToDateTime(r[1]),
        String(r[2]),
        String(r[3]),
        String(r[4]),
        String(r[5] || 'Chưa đọc')
      );
    }

    // 30. System Logs (39_Nhat_ky_he_thong)
    const insLog = db.prepare(`
      INSERT INTO system_logs (id, log_time, role_code, action, result)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const r of (s['39_Nhat_ky_he_thong'] || []).slice(1)) {
      if (!r[0]) continue;
      insLog.run(
        String(r[0]),
        excelSerialToDateTime(r[1]),
        String(r[2]),
        String(r[3]),
        String(r[4])
      );
    }

    // 31. Settings (40_Cai_dat) + Brand identity settings
    const insSet = db.prepare(`
      INSERT OR REPLACE INTO settings (key, value, note)
      VALUES (?, ?, ?)
    `);
    insSet.run('Tên thương hiệu', 'Bếp Việt', 'Thương hiệu Bếp Việt – Ẩm thực Việt, Trọn vị nhà');
    insSet.run('Địa chỉ quán', '128 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh', 'Cơ sở chính Bếp Việt');
    insSet.run('Hotline', '1900 6886 – 0909 128 888', 'Hỗ trợ đặt bàn & giao hàng');
    insSet.run('Giờ mở cửa', '07:00 – 23:00 (Ca Sáng 07:00–15:00 | Ca Tối 15:00–23:00)', 'Phục vụ tất cả các ngày trong tuần');
    for (const r of (s['40_Cai_dat'] || []).slice(1)) {
      if (!r[0]) continue;
      const cleanKey = String(r[0]).replace(/^Tôi đa/i, 'Tối đa').trim();
      if (HIDDEN_SETTING_KEYS.has(cleanKey) || /kiểm\s*thử|demo|mô\s*phỏng|sau\s*mở\s*rộng/i.test(`${cleanKey} ${r[1] || ''}`)) {
        continue;
      }
      insSet.run(cleanKey, cleanSimText(r[1]), cleanSimText(r[2]));
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  const counts = {
    accounts: db.prepare('SELECT COUNT(*) as c FROM accounts').get().c,
    employees: db.prepare('SELECT COUNT(*) as c FROM employees').get().c,
    menu_items: db.prepare('SELECT COUNT(*) as c FROM menu_items').get().c,
    ingredients: db.prepare('SELECT COUNT(*) as c FROM ingredients').get().c,
    recipes: db.prepare('SELECT COUNT(*) as c FROM recipes').get().c,
    customers: db.prepare('SELECT COUNT(*) as c FROM customers').get().c,
    orders: db.prepare('SELECT COUNT(*) as c FROM orders').get().c,
    order_items: db.prepare('SELECT COUNT(*) as c FROM order_items').get().c,
    payments: db.prepare('SELECT COUNT(*) as c FROM payments').get().c,
    kds_tickets: db.prepare('SELECT COUNT(*) as c FROM kds_tickets').get().c,
  };
  console.log('[Seed] Completed successfully:', counts);
  return { seeded: true, counts };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  seedDatabase({ force: true });
}
