import React, { useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  MessageSquarePlus,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import AttendanceBoard from './AttendanceBoard';
import { apiGet, formatShortDate, formatVND } from '../lib/api';

const ROLE_DUTY_CONFIG = {
  'Quản lý': {
    badge: 'Điều phối & Quản lý ca',
    headline: 'Quy tắc cứng mỗi ca bắt buộc đủ tối thiểu 10 người/ca (tối đa 18 người/ca). Hãy Check-in đầu ca và kiểm tra định biên trực nhé!',
    checklistTitle: 'Checklist ca trực (Quản lý)',
    checklist: [
      'Kiểm tra đủ định biên quy tắc cứng 10 người/ca (QL, Thu ngân, Đầu bếp, Bếp phụ, NV, Bảo vệ, Tạp vụ)',
      'Duyệt các yêu cầu đăng ký / đổi ca và kiểm tra cảnh báo nguyên liệu sắp hết',
      'Giám sát chất lượng phục vụ 20 bàn ăn và tốc độ ra món KDS giờ cao điểm',
      'Đối chiếu chốt ca cùng Thu ngân và bàn giao nhật ký vận hành cuối ca',
    ],
  },
  'Thu ngân': {
    badge: 'Bộ phận Thu ngân & Quỹ ca',
    headline: 'Mỗi ca bắt buộc có 1 Thu ngân trực quầy. Đừng quên Check-in đầu ca, kiểm đếm quỹ tiền mặt và chốt ca đối chiếu cuối buổi!',
    checklistTitle: 'Checklist ca trực (Thu ngân)',
    checklist: [
      'Kiểm đếm tiền mặt đầu ca, tiền lẻ thối khách, máy in hóa đơn & mã VietQR',
      'Xác nhận thanh toán Tiền mặt / VietQR chính xác và xuất hóa đơn đủ VAT 8% + DV 2%',
      'Ghi nhận đầy đủ mọi khoản thu – chi phát sinh trong ca vào sổ quỹ',
      'Thực hiện Chốt ca & Đối chiếu chênh lệch quỹ, bàn giao ca kế tiếp',
    ],
  },
  'Bếp chính': {
    badge: 'Bộ phận Bếp chính / Bếp trưởng',
    headline: 'Mỗi ca bắt buộc tối thiểu 1 Đầu bếp chính (tối đa 2). Hãy Check-in vào ca và kiểm tra chất lượng nguyên liệu trước khi mở bếp!',
    checklistTitle: 'Checklist ca trực (Bếp chính)',
    checklist: [
      'Kiểm tra độ tươi nguyên liệu đầu ca, nồi nước dùng và định lượng khẩu phần',
      'Phân công Bếp phụ chế biến đơn hàng trên màn hình KDS đúng thứ tự ưu tiên',
      'Kiểm soát hương vị, độ nóng & trình bày món ăn trước khi báo Nhân viên',
      'Kiểm tra tắt gas/điện, vệ sinh bếp nóng và báo nguyên liệu cần nhập bổ sung',
    ],
  },
  'Bếp phụ': {
    badge: 'Bộ phận Bếp phụ & Sơ chế',
    headline: 'Quy tắc cứng mỗi ca tối thiểu 2 Bếp phụ (tối đa 4). Đừng quên Check-in vào ca và hoàn tất sơ chế đầu buổi nhé!',
    checklistTitle: 'Checklist ca trực (Bếp phụ)',
    checklist: [
      'Sơ chế rau củ, thịt cá và chuẩn bị đầy đủ gia vị theo đúng định lượng',
      'Nhận đơn phân công trên KDS, hỗ trợ chế biến và báo hoàn thành kịp tiến độ',
      'Giữ quầy sơ chế & dụng cụ nấu luôn sạch gọn, phối hợp nhịp nhàng với Bếp chính',
      'Vệ sinh khu sơ chế, bảo quản thực phẩm tủ mát và bàn giao nguyên liệu tồn cuối ca',
    ],
  },
  'Nhân viên': {
    badge: 'Bộ phận Phục vụ bàn & POS',
    headline: 'Quy tắc cứng mỗi ca tối thiểu 3 Nhân viên phục vụ (tối đa 6). Đừng quên Check-in đầu ca và kiểm tra 20 bàn ăn sẵn sàng đón khách!',
    checklistTitle: 'Checklist ca trực (Nhân viên phục vụ)',
    checklist: [
      'Kiểm tra vệ sinh 20 bàn ăn (Trong nhà & Sân vườn), đầy đủ gia vị, đũa muỗng, khăn giấy',
      'Đón tiếp khách, xác nhận đơn đặt món tại bàn và đẩy phiếu ngay sang Bếp KDS',
      'Theo dõi chuông gọi bàn, bưng món nóng nhanh chóng và hỗ trợ thanh toán chu đáo',
      'Thu dọn bàn sau khi khách rời đi, cập nhật trạng thái bàn sạch và bàn giao ca',
    ],
  },
  'Bảo vệ': {
    badge: 'Bộ phận Bảo vệ & An ninh',
    headline: 'Quy tắc cứng mỗi ca bắt buộc tối thiểu 1 Bảo vệ & 1 Tạp vụ (tối đa 2 người/vị trí). Đừng quên Check-in khi nhận ca và Check-out khi tan ca nhé!',
    checklistTitle: 'Checklist ca trực (Bảo vệ)',
    checklist: [
      'Kiểm tra khu vực bãi xe, thẻ xe và bảng chỉ dẫn đầu ca',
      'Đón tiếp, dắt xe và hướng dẫn khách ra vào an toàn',
      'Tuần tra an ninh khu vực cửa chính, kho hàng & sân ngoài trời',
      'Bàn giao thẻ xe, chìa khóa và kiểm tra đóng cửa cuối ca',
    ],
  },
  'Tạp vụ': {
    badge: 'Bộ phận Tạp vụ & Rửa chén',
    headline: 'Quy tắc cứng mỗi ca bắt buộc tối thiểu 1 Bảo vệ & 1 Tạp vụ (tối đa 2 người/vị trí). Đừng quên Check-in khi nhận ca và Check-out khi tan ca nhé!',
    checklistTitle: 'Checklist ca trực (Tạp vụ & Rửa chén)',
    checklist: [
      'Vệ sinh sàn khu sảnh ăn, khu sân vườn & nhà vệ sinh đầu ca',
      'Thu gom, rửa sạch và tiệt trùng chén đĩa, đũa muỗng liên tục',
      'Lau dọn khu vực rửa chén, phân loại rác bếp & bổ sung nước rửa chén',
      'Tổng vệ sinh cuối ca, sắp xếp kệ chén khô ráo & bàn giao dụng cụ',
    ],
  },
};

export default function ShiftDutyWorkspace({
  employeeId = '',
  employeeName = '',
  employeeTitle = 'Nhân viên',
  onOpenSchedule,
  onOpenFeedback,
  showToast,
}) {
  const cfg = ROLE_DUTY_CONFIG[employeeTitle] || ROLE_DUTY_CONFIG['Nhân viên'];
  const storageKey = `bv_duty_checks_${employeeId || employeeTitle}`;
  const [checkedTasks, setCheckedTasks] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      setCheckedTasks(saved ? JSON.parse(saved) : {});
    } catch {
      setCheckedTasks({});
    }
  }, [storageKey]);

  const toggleTask = (idx) => {
    setCheckedTasks((prev) => {
      const next = { ...prev, [idx]: !prev[idx] };
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const [payrollMode, setPayrollMode] = useState('nov'); // 'nov' | 'dec'
  const [payrollRow, setPayrollRow] = useState(null);
  const [payrollPeriod, setPayrollPeriod] = useState({ from: '2026-11-07', to: '2026-11-30', isOfficial: false });
  const [payrollLoading, setPayrollLoading] = useState(false);

  const loadPersonalPayroll = async (mode = payrollMode) => {
    if (!employeeId) return;
    setPayrollLoading(true);
    try {
      const fromDate = mode === 'dec' ? '2026-12-01' : '2026-11-07';
      const toDate = mode === 'dec' ? todayIso : '2026-11-30';
      const res = await apiGet(`/api/owner/payroll?from=${fromDate}&to=${toDate}`);
      const list = res?.payroll || [];
      const mine = list.find((r) => r.employee_id === employeeId) || null;
      setPayrollRow(mine);
      setPayrollPeriod({
        from: res?.from || fromDate,
        to: res?.to || toDate,
        isOfficial: mode === 'nov',
      });
    } catch {
      setPayrollRow(null);
    } finally {
      setPayrollLoading(false);
    }
  };

  useEffect(() => {
    loadPersonalPayroll(payrollMode);
  }, [employeeId, payrollMode]);

  const completedCount = cfg.checklist.filter((_, idx) => !!checkedTasks[idx]).length;

  return (
    <div className="space-y-4">
      {/* Role Welcome Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#0B5B33] via-[#0E6B3C] to-[#137C47] text-white p-4 sm:p-5 shadow-[0_14px_32px_-12px_rgba(11,91,51,0.45)] border border-emerald-400/20">
        <div className="pointer-events-none absolute -right-12 -top-12 w-56 h-56 rounded-full bg-amber-300/15 blur-2xl" />
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 border border-white/20 text-[11px] font-bold text-amber-200">
              <ShieldCheck className="w-3.5 h-3.5" />
              {cfg.badge} {employeeId ? `• ${employeeId}` : ''}
            </span>
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
              Xin chào, {employeeName || employeeTitle}
            </h2>
            <p className="text-xs text-emerald-50/90 max-w-2xl leading-relaxed">
              {cfg.headline}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenSchedule && (
              <button
                type="button"
                onClick={onOpenSchedule}
                className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0B3B22] text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition-all active:scale-95 cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Đăng ký ca tuần</span>
              </button>
            )}
            {onOpenFeedback && (
              <button
                type="button"
                onClick={onOpenFeedback}
                className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-bold inline-flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                <span>Góp ý kiến</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main 2-Column Layout: Personal Check-in / Check-out + Role Checklist */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-8">
          <AttendanceBoard
            mode="self"
            employeeId={employeeId}
            employeeName={employeeName}
            employeeTitle={employeeTitle}
            allowSelfClock
            showToast={showToast}
          />
        </div>

        <div className="xl:col-span-4 bv-card rounded-3xl p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-emerald-50 text-[#0E6B3C] border border-emerald-200 flex items-center justify-center shrink-0">
                <ClipboardCheck className="w-4 h-4" />
              </span>
              <div>
                <h3 className="font-extrabold text-sm text-[#113522]">{cfg.checklistTitle}</h3>
                <p className="text-[11px] text-gray-500">
                  Hoàn thành {completedCount}/{cfg.checklist.length} hạng mục
                </p>
              </div>
            </div>
            {completedCount === cfg.checklist.length && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-extrabold whitespace-nowrap">
                ✓ Đủ 100%
              </span>
            )}
          </div>

          <div className="space-y-2 text-xs">
            {cfg.checklist.map((item, idx) => {
              const done = !!checkedTasks[idx];
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => toggleTask(idx)}
                  className={`w-full text-left p-3 rounded-2xl border flex items-start gap-2.5 transition-all cursor-pointer ${
                    done
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : 'bg-[#FBF9F5] border-[#E6E0D3] text-[#183927] hover:border-emerald-300'
                  }`}
                >
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 mt-0.5 ${done ? 'text-[#0E6B3C]' : 'text-gray-300'}`}
                  />
                  <span className={`leading-relaxed font-semibold ${done ? 'line-through opacity-75' : ''}`}>
                    {item}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Personal Payroll Breakdown (Bảng lương cá nhân) */}
      <div className="bv-card rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-emerald-50 text-[#0E6B3C] border border-emerald-200 flex items-center justify-center shrink-0">
              <Wallet className="w-4.5 h-4.5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-extrabold text-[15px] text-[#113522]">
                  Bảng lương cá nhân — {employeeName || employeeTitle}
                </h3>
                {payrollRow && (
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border whitespace-nowrap ${
                      ['Đã chốt', 'Đã thanh toán'].includes(payrollRow.status)
                        ? 'bg-emerald-50 text-[#0B5B33] border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {payrollRow.status || (payrollPeriod.isOfficial ? 'Đã chốt' : 'Tạm tính')}
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-500">
                Kỳ công {formatShortDate(payrollPeriod.from)} – {formatShortDate(payrollPeriod.to)}
                {payrollMode === 'dec' ? ' (Hiện tại)' : ''} • Đồng bộ trực tiếp với Bảng lương Chủ quán
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex items-center gap-1 bg-[#F5F2EB] p-1 rounded-xl border border-[#E6E0D3] text-xs">
              <button
                type="button"
                onClick={() => setPayrollMode('nov')}
                className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer whitespace-nowrap ${
                  payrollMode === 'nov'
                    ? 'bg-[#0B5B33] text-white shadow-2xs'
                    : 'text-[#3B5244] hover:bg-white'
                }`}
              >
                Tháng 11 (07/11–30/11)
              </button>
              <button
                type="button"
                onClick={() => setPayrollMode('dec')}
                className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer whitespace-nowrap ${
                  payrollMode === 'dec'
                    ? 'bg-[#0B5B33] text-white shadow-2xs'
                    : 'text-[#3B5244] hover:bg-white'
                }`}
              >
                Tháng 12 (01/12–Hiện tại)
              </button>
            </div>
            <button
              type="button"
              onClick={() => loadPersonalPayroll(payrollMode)}
              disabled={payrollLoading}
              title="Làm mới bảng lương"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#DCE5DF] hover:border-emerald-400 text-xs font-bold text-[#183E2A] cursor-pointer transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${payrollLoading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Làm mới</span>
            </button>
          </div>
        </div>

        {payrollLoading && !payrollRow ? (
          <div className="py-6 text-center text-xs text-gray-500">Đang tải dữ liệu bảng lương cá nhân...</div>
        ) : !payrollRow ? (
          <div className="py-6 text-center text-xs text-gray-500 bg-[#FBF9F5] rounded-2xl border border-[#EAE4D7]">
            Chưa có dữ liệu bảng lương cho nhân sự <strong>{employeeId}</strong> trong kỳ này.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-2xl bg-[#FBF9F5] border border-[#EAE4D7]">
                <div className="text-[11.5px] font-semibold text-[#5C6F63]">Số ca công trong kỳ</div>
                <div className="text-lg font-extrabold text-[#123524] tabular-nums mt-0.5">
                  {payrollRow.work_shifts} ca
                </div>
                <div className="text-[11px] text-gray-500 tabular-nums">
                  Đơn giá: {formatVND(payrollRow.base_per_shift)}/ca
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#FBF9F5] border border-[#EAE4D7]">
                <div className="text-[11.5px] font-semibold text-[#5C6F63]">Lương cơ bản</div>
                <div className="text-lg font-extrabold text-[#123524] tabular-nums mt-0.5">
                  {formatVND(payrollRow.base_total)}
                </div>
                <div className="text-[11px] text-gray-500 tabular-nums">
                  {payrollRow.work_shifts} ca × {formatVND(payrollRow.base_per_shift)}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#FFF9ED] border border-amber-200/80">
                <div className="text-[11.5px] font-semibold text-[#69563A]">Phụ cấp &amp; Thưởng KPI</div>
                <div className="text-lg font-extrabold text-amber-800 tabular-nums mt-0.5">
                  +{formatVND(Number(payrollRow.allowance || 0) + Number(payrollRow.bonus || 0))}
                </div>
                <div className="text-[11px] text-amber-900/80 tabular-nums">
                  PC: {formatVND(payrollRow.allowance)} • Thưởng: {formatVND(payrollRow.bonus)}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#EEF8F2] border border-emerald-300/80">
                <div className="text-[11.5px] font-bold text-[#0B5B33]">Thực lĩnh (Net)</div>
                <div className="text-lg sm:text-xl font-extrabold text-[#0B5B33] tabular-nums mt-0.5">
                  {formatVND(payrollRow.net_pay)}
                </div>
                <div className="text-[11px] text-emerald-700 font-semibold tabular-nums">
                  {Number(payrollRow.deduction || 0) > 0
                    ? `Đã trừ khấu trừ: ${formatVND(payrollRow.deduction)}`
                    : 'Không phát sinh khấu trừ'}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-[13px]">
                <thead>
                  <tr className="text-left text-gray-500 border-b border-gray-200">
                    <th className="py-2.5 pr-3 whitespace-nowrap">Mã phiếu</th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">Tháng</th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">Nhân sự</th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">Chức vụ</th>
                    <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Số ca công</th>
                    <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Đơn giá / ca</th>
                    <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Lương cơ bản</th>
                    <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Phụ cấp</th>
                    <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Thưởng</th>
                    <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Khấu trừ</th>
                    <th className="py-2.5 pl-2.5 text-right whitespace-nowrap">Thực lĩnh</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="bg-emerald-50/45 font-semibold text-[#143623]">
                    <td className="py-3 pr-3 font-mono font-bold text-[#0B5B33] whitespace-nowrap">
                      {payrollRow.id}
                    </td>
                    <td className="py-3 px-2.5 font-bold text-[#0B5B33] whitespace-nowrap tabular-nums">
                      Tháng {Number((payrollPeriod.to || '2026-12-06').slice(5, 7))}/{(payrollPeriod.to || '2026-12-06').slice(0, 4)}
                    </td>
                    <td className="py-3 px-2.5 font-extrabold whitespace-nowrap">
                      {payrollRow.employee_name}{' '}
                      <span className="text-xs font-normal text-gray-500">({payrollRow.employee_id})</span>
                    </td>
                    <td className="py-3 px-2.5 whitespace-nowrap">{payrollRow.title}</td>
                    <td className="py-3 px-2.5 text-right font-bold whitespace-nowrap tabular-nums">
                      {payrollRow.work_shifts} ca
                    </td>
                    <td className="py-3 px-2.5 text-right whitespace-nowrap tabular-nums">
                      {formatVND(payrollRow.base_per_shift)}
                    </td>
                    <td className="py-3 px-2.5 text-right whitespace-nowrap tabular-nums">
                      {formatVND(payrollRow.base_total)}
                    </td>
                    <td className="py-3 px-2.5 text-right text-emerald-700 whitespace-nowrap tabular-nums">
                      +{formatVND(payrollRow.allowance)}
                    </td>
                    <td className="py-3 px-2.5 text-right text-amber-700 font-bold whitespace-nowrap tabular-nums">
                      +{formatVND(payrollRow.bonus)}
                    </td>
                    <td className="py-3 px-2.5 text-right text-rose-600 whitespace-nowrap tabular-nums">
                      {Number(payrollRow.deduction || 0) > 0 ? `-${formatVND(payrollRow.deduction)}` : '0 đ'}
                    </td>
                    <td className="py-3 pl-2.5 text-right font-extrabold text-[13.5px] text-[#0B5B33] whitespace-nowrap tabular-nums">
                      {formatVND(payrollRow.net_pay)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="text-[11.5px] text-gray-500 pt-1 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
              <span>
                Công thức: <strong className="text-[#143623]">Thực lĩnh = (Số ca công × Đơn giá/ca) + Phụ cấp + Thưởng − Khấu trừ</strong>
              </span>
              <span className="font-semibold text-[#0B5B33]">
                Nếu có thắc mắc về công/lương, bấm &ldquo;Góp ý kiến&rdquo; để gửi trực tiếp Chủ quán.
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
