import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Calculator,
  Calendar,
  CheckCircle2,
  Coins,
  FileText,
  History,
  Home,
  MessageSquarePlus,
  PlusCircle,
  Printer,
  QrCode,
  Scale,
  Shield,
  Wallet,
} from 'lucide-react';
import { AreaLineChart, DonutChart, FormattedNumberInput, ReceiptModal, RoleShell } from '../components/SharedUI';
import FeedbackWorkspace from '../components/FeedbackWorkspace';
import ShiftDutyWorkspace from '../components/ShiftDutyWorkspace';
import WeeklyShiftCalendar from '../components/WeeklyShiftCalendar';
import {
  apiGet,
  apiPost,
  formatDateTime,
  formatNumber,
  formatShortDate,
  formatVND,
} from '../lib/api';

export default function CashierPortal({
  session,
  onQuickSwitchRole,
  onSelectProfile,
  onOpenLogin,
  onLogout,
  notifications,
  onMarkNotificationsRead,
  lang,
  showToast,
}) {
  const [activeTab, setActiveTab] = useState('overview');
  const [scope, setScope] = useState('active');
  const [page, setPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [data, setData] = useState(null);
  const [receiptOrder, setReceiptOrder] = useState(null);

  const [closeShiftName, setCloseShiftName] = useState('Sáng');
  const [openingCash, setOpeningCash] = useState(1000000);
  const [actualCashInput, setActualCashInput] = useState('');
  const [closeNote, setCloseNote] = useState('Thu chi trong ca bình thường, đối chiếu khớp giao dịch.');
  const [shiftClosingFilter, setShiftClosingFilter] = useState('ALL');

  const [cbType, setCbType] = useState('Chi');
  const [cbDesc, setCbDesc] = useState('');
  const [cbAmount, setCbAmount] = useState('');
  const [cbMethod, setCbMethod] = useState('Tiền mặt');

  const [regDate, setRegDate] = useState('2026-12-10');
  const [regShift, setRegShift] = useState('Sáng');
  const [shiftRequests, setShiftRequests] = useState([]);

  const activeCashierId = session?.activeProfile?.id || 'TN001';

  const loadData = async () => {
    try {
      const [res, reqRes] = await Promise.all([
        apiGet(`/api/cashier/overview?scope=${scope}`),
        apiGet(`/api/shift-requests?employee_id=${activeCashierId}`),
      ]);
      setData(res);
      setShiftRequests(reqRes.requests || []);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  useEffect(() => {
    setPage(1);
    loadData();
    const timer = setInterval(loadData, 8000);
    return () => clearInterval(timer);
  }, [activeCashierId, scope]);

  const pendingOrders = useMemo(() => {
    const raw = data?.pendingOrders || [];
    return raw.filter((o) => {
      if (methodFilter === 'CASH' && o.payment_method && o.payment_method !== 'Tiền mặt') return false;
      if (methodFilter === 'QR' && o.payment_method === 'Tiền mặt') return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          o.id.toLowerCase().includes(q) ||
          (o.table_id || '').toLowerCase().includes(q) ||
          (o.staff_id || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [data, methodFilter, searchQuery]);

  const pageSize = 8;
  const totalPages = Math.max(1, Math.ceil(pendingOrders.length / pageSize));
  const pagedPending = pendingOrders.slice((page - 1) * pageSize, page * pageSize);

  const handleConfirmPayment = async (order, chosenMethod, autoSendKitchen = false) => {
    try {
      const res = await apiPost('/api/cashier/confirm-payment', {
        order_id: order.id,
        cashier_id: activeCashierId,
        method: chosenMethod,
        auto_send_kitchen: autoSendKitchen,
      });
      await loadData();
      const ptsMsg =
        res.points_earned > 0
          ? ` • +${formatNumber(res.points_earned)} điểm chờ (khả dụng sau 60 phút)`
          : '';
      showToast(
        `Đã xác nhận ${chosenMethod} (${formatVND(order.payable_amount)}) cho đơn #${order.id} và báo lại Nhân viên${ptsMsg}!`
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleCreateCashbook = async (e) => {
    e.preventDefault();
    try {
      await apiPost('/api/cashier/cashbook', {
        tx_type: cbType,
        description: cbDesc,
        amount: Number(cbAmount),
        method: cbMethod,
        actor: session?.activeProfile?.name || activeCashierId,
      });
      setCbDesc('');
      setCbAmount('');
      await loadData();
      showToast(`Đã ghi sổ phiếu ${cbType.toLowerCase()} thành công!`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleCloseShift = async (e) => {
    e.preventDefault();
    try {
      const res = await apiPost('/api/cashier/close-shift', {
        shift_name: closeShiftName,
        cashier_id: activeCashierId,
        opening_cash: Number(openingCash),
        actual_cash: actualCashInput === '' ? undefined : Number(actualCashInput),
        note: closeNote,
      });
      setActualCashInput('');
      await loadData();
      showToast(
        `Đã chốt ca ${closeShiftName} thành công (${res.closing.id}) – Chênh lệch: ${formatVND(res.closing.discrepancy)}!`
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRegisterShift = async (e) => {
    e.preventDefault();
    try {
      await apiPost('/api/shift-requests', {
        employee_id: activeCashierId,
        target_date: regDate,
        shift_name: regShift,
        request_type: 'Đăng ký ca',
        note: 'Thu ngân đăng ký ca làm tuần',
      });
      await loadData();
      showToast('Đã gửi yêu cầu đăng ký ca Thu ngân chờ Quản lý duyệt!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const kpis = data?.kpis || {};
  // Accurate cash drawer math: Opening Cash + Cash Sales - Cash Drawer Expenses ONLY (excludes bank-transfer salary/suppliers!)
  const expectedDrawerCash =
    Number(openingCash || 0) + Number(kpis.cashToday || 0) - Number(kpis.cashExpenseToday || 0);

  const navItems = [
    { id: 'overview', label: 'Tổng quan thu ngân', icon: Home },
    { id: 'duty', label: 'Chấm công & Trực ca', icon: Shield },
    { id: 'pending', label: 'Chờ xác nhận TT', icon: FileText, badge: kpis.pendingCount || 0 },
    { id: 'history', label: 'Lịch sử giao dịch', icon: History },
    { id: 'cashbook', label: 'Quản lý thu chi', icon: Wallet },
    { id: 'close_shift', label: 'Chốt ca & Đối chiếu', icon: Calculator },
    { id: 'reports', label: 'Tổng kết tháng', icon: BarChart3 },
    { id: 'schedule', label: 'Đăng ký ca làm', icon: Calendar },
    { id: 'feedback', label: 'Góp ý kiến', icon: MessageSquarePlus },
  ];

  const tabTitles = {
    overview: 'Bảng điều khiển Thu ngân',
    duty: 'Thu ngân – Chấm công & Trực ca',
    pending: 'Danh sách đơn chờ xác nhận thanh toán',
    history: 'Lịch sử giao dịch thanh toán',
    cashbook: 'Quản lý sổ quỹ Thu – Chi',
    close_shift: 'Chốt ca & Đối chiếu két tiền mặt',
    reports: 'Báo cáo tổng kết thu chi cuối tháng',
    schedule: 'Thu ngân đăng ký ca làm tuần',
    feedback: 'Góp ý kiến gửi Chủ quán',
  };

  const chartData = (data?.hourlyTrend || []).map((h) => ({
    label: h.hour_slot,
    value: h.total,
  }));

  return (
    <RoleShell
      roleTitle={tabTitles[activeTab] || 'Bảng điều khiển Thu ngân'}
      roleSubtitle="Xác nhận thanh toán tiền mặt / VietQR, phản hồi Nhân viên, quản lý thu chi trong ca và chốt ca đối chiếu."
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      searchPlaceholder="Tìm mã đơn, nhân viên, số bàn..."
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      session={session}
      onQuickSwitchRole={onQuickSwitchRole}
      onSelectProfile={onSelectProfile}
      onOpenLogin={onOpenLogin}
      onLogout={onLogout}
      notifications={notifications}
      onMarkNotificationsRead={onMarkNotificationsRead}
      showToast={showToast}
      lang={lang}
    >
      {/* 4 Balanced KPI Cards on Overview */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 mb-5">
          <div className="bv-kpi bg-gradient-to-br from-[#EEF8F2] to-white border border-emerald-200/80 rounded-2xl p-3.5 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white text-[#0E6B3C] flex items-center justify-center shadow-xs ring-1 ring-emerald-100 shrink-0">
              <Coins className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#486353] truncate">Tiền mặt ({data?.referenceDate})</div>
              <div className="text-lg xl:text-xl font-extrabold text-[#113522] whitespace-nowrap tabular-nums">
                {formatVND(kpis.cashToday)}
              </div>
            </div>
          </div>

          <div className="bv-kpi bg-gradient-to-br from-[#FFF8F3] to-white border border-red-200/70 rounded-2xl p-3.5 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white text-red-600 flex items-center justify-center shadow-xs ring-1 ring-red-100 shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#6E4747] truncate">QR Chuyển khoản</div>
              <div className="text-lg xl:text-xl font-extrabold text-[#113522] whitespace-nowrap tabular-nums">
                {formatVND(kpis.qrToday)}
              </div>
            </div>
          </div>

          <div className="bv-kpi bg-gradient-to-br from-[#FFF9ED] to-white border border-amber-200/80 rounded-2xl p-3.5 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white text-amber-600 flex items-center justify-center shadow-xs ring-1 ring-amber-100 shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#69563A] truncate">Đơn chờ xác nhận (Phiên)</div>
              <div className="text-lg xl:text-xl font-extrabold text-[#113522] whitespace-nowrap">
                {kpis.pendingCount || 0} đơn
              </div>
            </div>
          </div>

          <div className="bv-kpi bg-gradient-to-br from-[#EEF8F2] to-white border border-emerald-200/80 rounded-2xl p-3.5 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white text-[#0E6B3C] flex items-center justify-center shadow-xs ring-1 ring-emerald-100 shrink-0">
              <Scale className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#486353] leading-snug">Chênh lệch chốt ca gần nhất</div>
              <div className="text-lg xl:text-xl font-extrabold text-[#0B5B33] whitespace-nowrap tabular-nums">
                {formatVND(kpis.lastDiscrepancy)}
              </div>
              <div className="text-[11px] font-bold text-emerald-700">✓ Đang cân đối</div>
            </div>
          </div>
        </div>
      )}

      {/* OVERVIEW OR PENDING PAYMENTS */}
      {(activeTab === 'overview' || activeTab === 'pending') && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* PAGINATED PENDING PAYMENTS TABLE (8/12) */}
            <div className="xl:col-span-8 bv-card rounded-3xl p-4.5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <CheckCircle2 className="w-4.5 h-4.5 text-[#0E6B3C]" />
                  <h2 className="font-extrabold text-[15px] text-[#123524]">
                    Đơn chờ xác nhận thanh toán
                  </h2>
                  <button
                    onClick={() => setScope(scope === 'active' ? 'all' : 'active')}
                    className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[#0B5B33] text-[11px] font-bold cursor-pointer hover:bg-emerald-100 transition-colors active:scale-95"
                  >
                    {scope === 'active'
                      ? `Phiên hiện tại (${pendingOrders.length}) • Xem tồn đọng (+${data?.backlogPendingCount || 0})`
                      : `Tất cả (${pendingOrders.length}) • Về phiên hiện tại`}
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  {[
                    { id: 'ALL', label: 'Tất cả' },
                    { id: 'CASH', label: 'Tiền mặt' },
                    { id: 'QR', label: 'Mã QR' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      onClick={() => {
                        setMethodFilter(f.id);
                        setPage(1);
                      }}
                      className={`px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap transition-all active:scale-95 cursor-pointer ${
                        methodFilter === f.id
                          ? 'bg-gradient-to-r from-[#0E6B3C] to-[#0B5B33] text-white shadow-xs'
                          : 'bg-[#F5F2EB] text-gray-700 hover:bg-emerald-50'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-gray-500 border-b border-gray-100">
                      <th className="py-2 pr-3 whitespace-nowrap">Mã đơn</th>
                      <th className="py-2 pr-3 whitespace-nowrap">NV</th>
                      <th className="py-2 pr-3 whitespace-nowrap">Bàn / Kênh</th>
                      <th className="py-2 pr-3 whitespace-nowrap">Tổng tiền</th>
                      <th className="py-2 pr-3 whitespace-nowrap">Bếp KDS</th>
                      <th className="py-2 text-right whitespace-nowrap">Xác nhận thanh toán</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {pagedPending.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-gray-400">
                          Tất cả đơn trong phiên hiện tại đã được xác nhận thanh toán!
                        </td>
                      </tr>
                    ) : (
                      pagedPending.map((o) => (
                        <tr key={o.id} className="transition-colors hover:bg-emerald-50/45">
                          <td className="py-2.5 pr-3 font-extrabold text-[#123524] whitespace-nowrap">#{o.id}</td>
                          <td className="py-2.5 pr-3 text-gray-700 whitespace-nowrap">{o.staff_id || 'NV003'}</td>
                          <td className="py-2.5 pr-3 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-[#0B5B33] font-bold">
                              {o.table_id || o.channel}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 whitespace-nowrap tabular-nums">
                            <div className="font-extrabold text-[#0B5B33]">{formatVND(o.payable_amount)}</div>
                            <div className="text-[11px] text-gray-500">
                              VAT {o.vat_rate ?? kpis.vatRate ?? 8}% + DV {o.service_fee_rate ?? kpis.serviceFeeRate ?? 2}%
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 text-gray-600 whitespace-nowrap">{o.kds_status}</td>
                          <td className="py-2.5 text-right space-x-1 whitespace-nowrap">
                            <button
                              onClick={() => handleConfirmPayment(o, 'Tiền mặt', o.kds_status === 'Chưa gửi bếp')}
                              className="px-2.5 py-1.5 rounded-lg bg-[#0E6B3C] hover:bg-[#094928] text-white font-bold shadow-2xs transition-all active:scale-95 cursor-pointer"
                            >
                              ✓ Tiền mặt
                            </button>
                            <button
                              onClick={() => handleConfirmPayment(o, 'QR', o.kds_status === 'Chưa gửi bếp')}
                              className="px-2.5 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white font-bold shadow-2xs transition-all active:scale-95 cursor-pointer"
                            >
                              ✓ QR
                            </button>
                            <button
                              onClick={() => setReceiptOrder(o)}
                              className="px-2 py-1.5 rounded-lg border border-gray-200 hover:bg-white hover:border-emerald-300 font-semibold inline-flex items-center gap-1 transition-all active:scale-95 cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" /> In
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Clean Pagination Controls */}
              {totalPages > 1 && (
                <div className="mt-3 pt-2.5 border-t border-gray-100 flex items-center justify-between text-xs">
                  <span className="text-gray-500">
                    Trang {page} / {totalPages} ({pendingOrders.length} đơn)
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      disabled={page <= 1}
                      onClick={() => setPage((p) => p - 1)}
                      className="px-3 py-1 rounded-lg border border-gray-200 disabled:opacity-40 font-semibold cursor-pointer"
                    >
                      ← Trước
                    </button>
                    <button
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => p + 1)}
                      className="px-3 py-1 rounded-lg border border-gray-200 disabled:opacity-40 font-semibold cursor-pointer"
                    >
                      Sau →
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* CASHFLOW SUMMARY CARD (4/12) — Clearly separating Drawer Cash vs Bank Transfer */}
            <div className="xl:col-span-4 bv-card rounded-3xl p-4.5 space-y-3">
              <h2 className="font-extrabold text-[15px] text-[#123524]">Tổng quan thu chi trong ngày</h2>
              <div className="space-y-2 text-xs">
                <div className="p-3 rounded-2xl bg-[#EEF8F2] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-gray-700">Tổng Thu (TM + QR)</span>
                    <span className="font-extrabold text-sm text-[#0B5B33] whitespace-nowrap tabular-nums">
                      {formatVND(kpis.totalInToday)}
                    </span>
                  </div>
                  <div className="pt-1.5 border-t border-emerald-200/80 space-y-0.5 text-[11px] text-[#3B5244]">
                    <div className="flex justify-between gap-2">
                      <span>• Doanh thu món thuần:</span>
                      <strong className="tabular-nums whitespace-nowrap">{formatVND(kpis.foodRevenueToday)}</strong>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>• Thuế VAT ({kpis.vatRate ?? 8}%) thu hộ:</span>
                      <strong className="text-indigo-700 tabular-nums whitespace-nowrap">+{formatVND(kpis.vatToday)}</strong>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>• Phí dịch vụ (DV {kpis.serviceFeeRate ?? 2}%):</span>
                      <strong className="text-amber-700 tabular-nums whitespace-nowrap">+{formatVND(kpis.serviceFeeToday)}</strong>
                    </div>
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-[#FFF2F1] flex items-center justify-between gap-2">
                  <span className="font-semibold text-gray-700">Chi tiền mặt tại quầy</span>
                  <span className="font-extrabold text-sm text-red-600 whitespace-nowrap tabular-nums">
                    {formatVND(kpis.cashExpenseToday)}
                  </span>
                </div>
                {kpis.transferExpenseToday > 0 && (
                  <div className="p-2.5 rounded-2xl bg-[#FBF9F5] border border-gray-200 flex items-center justify-between gap-2">
                    <span className="text-gray-500">Chi chuyển khoản (Lương/NCC)</span>
                    <span className="font-bold text-gray-700 whitespace-nowrap tabular-nums">
                      {formatVND(kpis.transferExpenseToday)}
                    </span>
                  </div>
                )}
                <div className="p-2.5 rounded-2xl bg-[#FBF9F5] border border-gray-200 flex items-center justify-between gap-2">
                  <span className="font-semibold text-gray-700">Số giao dịch xác nhận</span>
                  <span className="font-extrabold text-[#123524] whitespace-nowrap">{kpis.txCountToday || 0} đơn</span>
                </div>
                <div className="p-2.5 rounded-2xl bg-[#FBF9F5] border border-gray-200 flex items-center justify-between gap-2">
                  <span className="font-semibold text-gray-700">Giá trị TB / đơn</span>
                  <span className="font-extrabold text-[#0B5B33] whitespace-nowrap tabular-nums">{formatVND(kpis.avgTxValue)}</span>
                </div>
              </div>

              <button
                onClick={() => setActiveTab('cashbook')}
                className="bv-btn-primary w-full py-2.5 rounded-xl text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" /> Ghi phiếu Thu / Chi phát sinh
              </button>
            </div>
          </div>

          {/* BOTTOM ROW: Balanced 2-Column Layout (Chốt ca 5/12 | Trend Chart + Recent 7/12) */}
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              {/* Chốt ca hiện tại (5/12) */}
              <div className="xl:col-span-5 bv-card rounded-3xl p-5">
                <form onSubmit={handleCloseShift} className="space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-extrabold text-[15px] text-[#123524]">Chốt ca & Đối chiếu két tiền mặt</h3>
                    <select
                      value={closeShiftName}
                      onChange={(e) => setCloseShiftName(e.target.value)}
                      className="px-2.5 py-1 rounded-lg border border-gray-200 font-bold text-[#0B5B33]"
                    >
                      <option value="Sáng">Ca Sáng (07:00–15:00)</option>
                      <option value="Tối">Ca Tối (15:00–23:00)</option>
                    </select>
                  </div>

                  <div className="space-y-2 bg-[#FBF9F5] p-3.5 rounded-2xl border border-[#EAE4D7]">
                    <div className="flex items-center justify-between gap-2">
                      <span>Tiền mặt đầu ca:</span>
                      <FormattedNumberInput
                        value={openingCash}
                        onChange={(n) => setOpeningCash(n)}
                        placeholder="1.000.000"
                        className="w-36 text-right font-bold tabular-nums bg-white border border-gray-200 rounded-lg px-2.5 py-1 focus:outline-none focus:border-[#0E6B3C]"
                      />
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>Thu tiền mặt trong ca:</span>
                      <strong className="text-emerald-700 whitespace-nowrap tabular-nums">+{formatVND(kpis.cashToday)}</strong>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>Thu QR (vào tài khoản ngân hàng):</span>
                      <strong className="text-purple-700 whitespace-nowrap tabular-nums">+{formatVND(kpis.qrToday)}</strong>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>Chi tiền mặt tại quầy:</span>
                      <strong className="text-red-600 whitespace-nowrap tabular-nums">-{formatVND(kpis.cashExpenseToday)}</strong>
                    </div>
                    <div className="flex justify-between gap-2 pt-2 border-t border-gray-200 text-sm font-extrabold text-[#0B5B33]">
                      <span>Tồn quỹ tiền mặt dự kiến:</span>
                      <span className="whitespace-nowrap tabular-nums">{formatVND(expectedDrawerCash)}</span>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-gray-600 mb-1">
                      Tiền mặt kiểm đếm thực tế (để trống nếu khớp 100%)
                    </label>
                    <FormattedNumberInput
                      value={actualCashInput === '' ? 0 : Number(actualCashInput)}
                      onChange={(n) => setActualCashInput(n > 0 ? String(n) : '')}
                      placeholder={formatNumber(expectedDrawerCash)}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 font-bold tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                    />
                  </div>

                  <textarea
                    rows={2}
                    value={closeNote}
                    onChange={(e) => setCloseNote(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                  />

                  <button
                    type="submit"
                    className="bv-btn-primary w-full py-2.5 rounded-xl text-white font-extrabold text-xs cursor-pointer"
                  >
                    ✓ Xác nhận Chốt ca
                  </button>
                </form>
              </div>

              {/* Right 7/12: Recent Confirmed Transactions */}
              <div className="xl:col-span-7">
                <div className="bv-card rounded-3xl p-5 h-full">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-extrabold text-sm text-[#123524]">Giao dịch vừa xác nhận gần nhất</h3>
                    <button onClick={() => setActiveTab('history')} className="text-xs font-bold text-[#0E6B3C] hover:underline whitespace-nowrap cursor-pointer">
                      Xem tất cả →
                    </button>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                    {(data?.recentPayments || []).slice(0, 10).map((p) => (
                      <div key={p.id} className="p-2.5 rounded-xl bg-[#FBF9F5] border border-gray-100 hover:border-emerald-200 hover:bg-emerald-50/35 transition-colors flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-[#143623] truncate">Đơn #{p.order_id}</div>
                          <div className="text-[11px] text-gray-500">
                            {p.method} • {formatDateTime(p.paid_at)}
                          </div>
                        </div>
                        <span className="font-extrabold text-[#0B5B33] whitespace-nowrap tabular-nums">+{formatVND(p.amount)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB: TRANSACTION HISTORY */}
      {activeTab === 'history' && (
        <div className="bv-card rounded-3xl p-5">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-gray-500 border-b">
                  <th className="py-2 pr-3 whitespace-nowrap">Mã GD</th>
                  <th className="py-2 pr-3 whitespace-nowrap">Mã đơn</th>
                  <th className="py-2 pr-3 whitespace-nowrap">Thời gian</th>
                  <th className="py-2 pr-3 whitespace-nowrap">Phương thức</th>
                  <th className="py-2 pr-3 whitespace-nowrap">VAT + Phí DV</th>
                  <th className="py-2 pr-3 whitespace-nowrap">Số tiền thu</th>
                  <th className="py-2 pr-3 whitespace-nowrap">Thu ngân</th>
                  <th className="py-2 whitespace-nowrap">Thời điểm thu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(data?.recentPayments || []).map((p) => {
                  const taxAndFee = Number(p.service_fee_amount || 0) + Number(p.vat_amount || 0);
                  return (
                    <tr key={p.id} className="transition-colors hover:bg-emerald-50/40">
                      <td className="py-2.5 pr-3 font-mono font-bold whitespace-nowrap">{p.id}</td>
                      <td className="py-2.5 pr-3 font-bold text-[#0B5B33] whitespace-nowrap">#{p.order_id}</td>
                      <td className="py-2.5 pr-3 text-gray-500 whitespace-nowrap">{p.paid_at}</td>
                      <td className="py-2.5 pr-3 font-semibold whitespace-nowrap">{p.method}</td>
                      <td className="py-2.5 pr-3 text-[11px] text-gray-600 whitespace-nowrap tabular-nums">
                        {formatVND(taxAndFee)}
                        <span className="text-[11px] text-gray-400 ml-1">
                          ({p.vat_rate ?? kpis.vatRate ?? 8}%+{p.service_fee_rate ?? kpis.serviceFeeRate ?? 2}%)
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-extrabold text-[#0B5B33] whitespace-nowrap tabular-nums">{formatVND(p.amount)}</td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">{p.cashier_id}</td>
                      <td className="py-2.5 text-gray-600">{p.timing}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: CASHBOOK */}
      {activeTab === 'cashbook' && (
        <div className="space-y-4">
          {/* VAT + Service Fee Accounting Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="bv-kpi bg-gradient-to-br from-[#EEF8F2] to-white border border-emerald-200/80 rounded-2xl p-3.5">
              <div className="text-xs font-semibold text-[#486353]">Doanh thu món thuần (trước VAT & DV)</div>
              <div className="text-lg font-extrabold text-[#0B5B33] mt-1 tabular-nums whitespace-nowrap">
                {formatVND(kpis.monthFoodRevenue)}
              </div>
              <div className="text-[11px] text-gray-500 mt-0.5">
                Hôm nay: <strong className="text-[#143623]">{formatVND(kpis.foodRevenueToday)}</strong>
              </div>
            </div>
            <div className="bv-kpi bg-gradient-to-br from-[#F4F3FF] to-white border border-indigo-200/80 rounded-2xl p-3.5">
              <div className="text-xs font-semibold text-indigo-900">Tổng Thuế GTGT (VAT {kpis.vatRate ?? 8}%) thu hộ</div>
              <div className="text-lg font-extrabold text-indigo-700 mt-1 tabular-nums whitespace-nowrap">
                +{formatVND(kpis.monthVatTotal)}
              </div>
              <div className="text-[11px] text-indigo-700/80 mt-0.5">
                Hôm nay: <strong>+{formatVND(kpis.vatToday)}</strong> • Tách riêng nộp NS
              </div>
            </div>
            <div className="bv-kpi bg-gradient-to-br from-[#FFF9ED] to-white border border-amber-200/80 rounded-2xl p-3.5">
              <div className="text-xs font-semibold text-[#7A5416]">Tổng Phí dịch vụ (DV {kpis.serviceFeeRate ?? 2}%)</div>
              <div className="text-lg font-extrabold text-amber-700 mt-1 tabular-nums whitespace-nowrap">
                +{formatVND(kpis.monthServiceFeeTotal)}
              </div>
              <div className="text-[11px] text-amber-800/80 mt-0.5">
                Hôm nay: <strong>+{formatVND(kpis.serviceFeeToday)}</strong>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
            <div className="md:col-span-4 min-w-0 bv-card rounded-3xl p-4 sm:p-5 space-y-3">
              <h2 className="font-extrabold text-base text-[#123524]">Tạo phiếu Thu / Chi mới</h2>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: 'Nộp thuế VAT', type: 'Chi', desc: 'Chi nộp thuế GTGT (VAT) định kỳ vào ngân sách', method: 'Chuyển khoản' },
                  { label: 'Trích quỹ Phí DV', type: 'Chi', desc: 'Chi trích quỹ Phí dịch vụ (DV) thưởng nhân sự ca', method: 'Chuyển khoản' },
                  { label: 'Mua vật tư quầy', type: 'Chi', desc: 'Chi mua đá viên, giấy in hóa đơn tại quầy', method: 'Tiền mặt' },
                  { label: 'Thu phụ phí DV', type: 'Thu', desc: 'Thu phụ phí dịch vụ tiệc bàn đặt riêng', method: 'Tiền mặt' },
                ].map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => {
                      setCbType(tpl.type);
                      setCbDesc(tpl.desc);
                      setCbMethod(tpl.method);
                    }}
                    className="px-2 py-1 rounded-lg bg-[#F5F2EB] hover:bg-emerald-50 border border-[#E5DEC9] hover:border-emerald-300 text-[10.5px] font-bold text-[#284534] cursor-pointer transition-colors"
                  >
                    + {tpl.label}
                  </button>
                ))}
              </div>
              <form onSubmit={handleCreateCashbook} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-gray-600 mb-1">Loại phiếu</label>
                <select value={cbType} onChange={(e) => setCbType(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-gray-300 font-bold">
                  <option value="Chi">Phiếu Chi</option>
                  <option value="Thu">Phiếu Thu khác</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-gray-600 mb-1">Nội dung</label>
                <input
                  type="text"
                  value={cbDesc}
                  onChange={(e) => setCbDesc(e.target.value)}
                  placeholder="VD: Mua đá viên bổ sung, chi bao bì..."
                  className="w-full px-3 py-2 rounded-xl border border-gray-300"
                  required
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-600 mb-1">Số tiền (VNĐ)</label>
                <FormattedNumberInput
                  value={cbAmount === '' ? 0 : Number(cbAmount)}
                  onChange={(n) => setCbAmount(n > 0 ? String(n) : '')}
                  placeholder="150.000"
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 font-bold tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                  required
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-600 mb-1">Phương thức</label>
                <select value={cbMethod} onChange={(e) => setCbMethod(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-gray-300">
                  <option value="Tiền mặt">Tiền mặt (tính vào két ca)</option>
                  <option value="Chuyển khoản">Chuyển khoản ngân hàng</option>
                </select>
              </div>
              <button type="submit" className="bv-btn-primary w-full py-2.5 rounded-xl text-white font-extrabold cursor-pointer">
                Lưu vào Sổ thu chi
              </button>
            </form>
          </div>

          <div className="md:col-span-8 min-w-0 bv-card rounded-3xl p-4 sm:p-5">
            <h2 className="font-extrabold text-base text-[#123524] mb-3">Sổ thu chi gần đây</h2>
            <div className="overflow-x-auto max-h-[500px] pr-1.5">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-white">
                  <tr className="text-left text-gray-500 border-b">
                    <th className="py-2 pr-2 whitespace-nowrap">Mã / Giờ</th>
                    <th className="py-2 pr-2 whitespace-nowrap">Loại</th>
                    <th className="py-2 pr-2">Nội dung</th>
                    <th className="py-2 pr-2 whitespace-nowrap">PT</th>
                    <th className="py-2 text-right whitespace-nowrap">Số tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(data?.recentCashbook || []).map((c) => (
                    <tr key={c.id} className="hover:bg-emerald-50/35 transition-colors">
                      <td className="py-2 pr-2 whitespace-nowrap">
                        <div className="font-mono font-bold text-[#143623] text-[11px]">{c.id}</div>
                        <div className="text-[11px] text-gray-400 tabular-nums">{c.tx_time?.slice(5, 16) || c.tx_time}</div>
                      </td>
                      <td className="py-2 pr-2 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold text-[10.5px] ${
                            c.tx_type === 'Thu' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {c.tx_type}
                        </span>
                      </td>
                      <td className="py-2 pr-2 font-medium max-w-[170px] truncate" title={c.description}>
                        {c.description}
                      </td>
                      <td className="py-2 pr-2 whitespace-nowrap text-[11px] text-gray-600">{c.method}</td>
                      <td className={`py-2 text-right font-extrabold whitespace-nowrap tabular-nums ${c.tx_type === 'Thu' ? 'text-[#0B5B33]' : 'text-red-600'}`}>
                        {c.tx_type === 'Thu' ? '+' : '-'}{formatVND(c.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          </div>
        </div>
      )}

      {/* TAB: CLOSE SHIFT & RECONCILIATION (Dedicated Shift Handover & Cash Drawer Audit) */}
      {activeTab === 'close_shift' && (() => {
        const parsedActual = actualCashInput === '' ? expectedDrawerCash : Number(actualCashInput || 0);
        const liveDiscrepancy = parsedActual - expectedDrawerCash;
        const filteredClosings = (data?.shiftClosings || []).filter(
          (sc) => shiftClosingFilter === 'ALL' || sc.shift_name === shiftClosingFilter
        );
        return (
          <div className="space-y-5">
            {/* 4 Live Shift Drawer Audit KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
              <div className="bv-kpi bg-gradient-to-br from-[#F7FAF7] to-white border border-emerald-200/80 rounded-2xl p-3.5">
                <div className="text-xs font-semibold text-[#486353]">Tiền mặt đầu ca ({closeShiftName})</div>
                <div className="text-lg xl:text-xl font-extrabold text-[#113522] mt-1 tabular-nums whitespace-nowrap">
                  {formatVND(openingCash)}
                </div>
                <div className="text-[11px] text-gray-500 mt-0.5">Quỹ bàn giao đầu ca</div>
              </div>
              <div className="bv-kpi bg-gradient-to-br from-[#EEF8F2] to-white border border-emerald-200/80 rounded-2xl p-3.5">
                <div className="text-xs font-semibold text-[#486353]">Thu Tiền mặt trong ca</div>
                <div className="text-lg xl:text-xl font-extrabold text-emerald-700 mt-1 tabular-nums whitespace-nowrap">
                  +{formatVND(kpis.cashToday)}
                </div>
                <div className="text-[11px] text-purple-700 font-semibold mt-0.5">
                  QR ngân hàng: +{formatVND(kpis.qrToday)}
                </div>
              </div>
              <div className="bv-kpi bg-gradient-to-br from-[#FFF5F5] to-white border border-red-200/70 rounded-2xl p-3.5">
                <div className="text-xs font-semibold text-[#6E4747]">Chi Tiền mặt tại quầy</div>
                <div className="text-lg xl:text-xl font-extrabold text-red-600 mt-1 tabular-nums whitespace-nowrap">
                  -{formatVND(kpis.cashExpenseToday)}
                </div>
                <div className="text-[11px] text-gray-500 mt-0.5">Phiếu chi tiền mặt trong ca</div>
              </div>
              <div className="bv-kpi bg-gradient-to-br from-[#FFF9ED] to-white border border-amber-200/80 rounded-2xl p-3.5">
                <div className="text-xs font-semibold text-[#69563A]">Tồn quỹ dự kiến & Đối chiếu</div>
                <div className="text-lg xl:text-xl font-extrabold text-[#0B5B33] mt-1 tabular-nums whitespace-nowrap">
                  {formatVND(expectedDrawerCash)}
                </div>
                <div
                  className={`text-[11px] font-extrabold mt-0.5 ${
                    liveDiscrepancy === 0
                      ? 'text-emerald-700'
                      : liveDiscrepancy > 0
                      ? 'text-blue-700'
                      : 'text-red-600'
                  }`}
                >
                  {liveDiscrepancy === 0
                    ? '✓ Khớp két 100% (0 đ)'
                    : liveDiscrepancy > 0
                    ? `▲ Thừa quỹ +${formatVND(liveDiscrepancy)}`
                    : `▼ Thiếu quỹ ${formatVND(liveDiscrepancy)}`}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              {/* Left 5/12: Live Shift Closing Form */}
              <div className="xl:col-span-5 min-w-0 bv-card rounded-3xl p-4 sm:p-5">
                <form onSubmit={handleCloseShift} className="space-y-3.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-extrabold text-base text-[#123524] flex items-center gap-2">
                      <Calculator className="w-4 h-4 text-[#0E6B3C]" />
                      <span>Lập biên bản chốt ca</span>
                    </h2>
                    <select
                      value={closeShiftName}
                      onChange={(e) => setCloseShiftName(e.target.value)}
                      className="px-2.5 py-1 rounded-xl border border-gray-200 font-bold text-[#0B5B33] bg-white"
                    >
                      <option value="Sáng">Ca Sáng (07:00–15:00)</option>
                      <option value="Tối">Ca Tối (15:00–23:00)</option>
                    </select>
                  </div>

                  <div className="space-y-2 bg-[#FBF9F5] p-3.5 rounded-2xl border border-[#EAE4D7]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-gray-600">Tiền mặt đầu ca (VNĐ):</span>
                      <FormattedNumberInput
                        value={openingCash}
                        onChange={(n) => setOpeningCash(n)}
                        placeholder="1.000.000"
                        className="w-36 text-right font-bold tabular-nums bg-white border border-gray-200 rounded-lg px-2.5 py-1 focus:outline-none focus:border-[#0E6B3C]"
                      />
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-600">Thu tiền mặt trong ca:</span>
                      <strong className="text-emerald-700 whitespace-nowrap tabular-nums">+{formatVND(kpis.cashToday)}</strong>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-600">Thu VietQR (tài khoản ngân hàng):</span>
                      <strong className="text-purple-700 whitespace-nowrap tabular-nums">+{formatVND(kpis.qrToday)}</strong>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-600">Chi tiền mặt tại quầy:</span>
                      <strong className="text-red-600 whitespace-nowrap tabular-nums">-{formatVND(kpis.cashExpenseToday)}</strong>
                    </div>
                    <div className="flex justify-between gap-2 pt-2 border-t border-gray-200 text-sm font-extrabold text-[#0B5B33]">
                      <span>Tồn quỹ tiền mặt dự kiến:</span>
                      <span className="whitespace-nowrap tabular-nums">{formatVND(expectedDrawerCash)}</span>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="font-bold text-[#486353]">
                        Tiền mặt kiểm đếm thực tế (VNĐ)
                      </label>
                      <button
                        type="button"
                        onClick={() => setActualCashInput(String(expectedDrawerCash))}
                        className="px-2 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#0B5B33] text-[10.5px] font-extrabold cursor-pointer"
                      >
                        Điền khớp 100%
                      </button>
                    </div>
                    <FormattedNumberInput
                      value={actualCashInput === '' ? 0 : Number(actualCashInput)}
                      onChange={(n) => setActualCashInput(n > 0 ? String(n) : '')}
                      placeholder={formatNumber(expectedDrawerCash)}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 font-extrabold tabular-nums text-[#123524] focus:outline-none focus:border-[#0E6B3C]"
                    />
                  </div>

                  {/* Live Discrepancy Banner */}
                  <div
                    className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${
                      liveDiscrepancy === 0
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : liveDiscrepancy > 0
                        ? 'bg-blue-50 border-blue-200 text-blue-900'
                        : 'bg-red-50 border-red-200 text-red-900'
                    }`}
                  >
                    <span className="font-bold">Chênh lệch đối chiếu thực tế:</span>
                    <span className="text-sm font-extrabold tabular-nums whitespace-nowrap">
                      {liveDiscrepancy > 0 ? `+${formatVND(liveDiscrepancy)}` : formatVND(liveDiscrepancy)}
                    </span>
                  </div>

                  <div>
                    <label className="block font-semibold text-gray-600 mb-1">Ghi chú bàn giao ca</label>
                    <textarea
                      rows={2}
                      value={closeNote}
                      onChange={(e) => setCloseNote(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-[#0E6B3C]"
                    />
                  </div>

                  <button
                    type="submit"
                    className="bv-btn-primary w-full py-2.5 rounded-xl text-white font-extrabold text-xs cursor-pointer"
                  >
                    ✓ Xác nhận Chốt ca & Lưu biên bản
                  </button>
                </form>
              </div>

              {/* Right 7/12: Shift Closing Audit Log with Shift Filter */}
              <div className="xl:col-span-7 min-w-0 bv-card rounded-3xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-extrabold text-base text-[#123524]">Biên bản chốt ca & bàn giao két</h2>
                    <p className="text-[11px] text-gray-500">
                      Hiển thị {filteredClosings.length} biên bản gần nhất đã lưu trong sổ đối chiếu
                    </p>
                  </div>
                  <div className="inline-flex items-center p-0.5 rounded-full bg-[#F2F6F3] border border-emerald-200/80 text-[11px] font-bold">
                    {[
                      { id: 'ALL', label: 'Tất cả ca' },
                      { id: 'Sáng', label: 'Ca Sáng' },
                      { id: 'Tối', label: 'Ca Tối' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setShiftClosingFilter(opt.id)}
                        className={`px-2.5 py-1 rounded-full transition-all cursor-pointer ${
                          shiftClosingFilter === opt.id
                            ? 'bg-[#0E6B3C] text-white shadow-2xs'
                            : 'text-[#3D594A] hover:text-[#0B5B33]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-gray-500 border-b">
                        <th className="py-2 pr-3 whitespace-nowrap">Mã chốt</th>
                        <th className="py-2 pr-3 whitespace-nowrap">Ngày</th>
                        <th className="py-2 pr-3 whitespace-nowrap">Ca</th>
                        <th className="py-2 pr-3 whitespace-nowrap">Thu ngân</th>
                        <th className="py-2 pr-3 whitespace-nowrap">Đầu ca</th>
                        <th className="py-2 pr-3 whitespace-nowrap">Thu TM</th>
                        <th className="py-2 pr-3 whitespace-nowrap">Thu QR</th>
                        <th className="py-2 pr-3 whitespace-nowrap">Thực tế</th>
                        <th className="py-2 whitespace-nowrap">Chênh lệch</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {filteredClosings.map((sc) => (
                        <tr key={sc.id} className="hover:bg-emerald-50/35 transition-colors">
                          <td className="py-2.5 pr-3 font-mono font-bold whitespace-nowrap">{sc.id}</td>
                          <td className="py-2.5 pr-3 whitespace-nowrap">{formatShortDate(sc.date)}</td>
                          <td className="py-2.5 pr-3 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                                sc.shift_name === 'Sáng'
                                  ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                  : 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                              }`}
                            >
                              {sc.shift_name}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 whitespace-nowrap">{sc.cashier_id}</td>
                          <td className="py-2.5 pr-3 whitespace-nowrap tabular-nums">{formatVND(sc.opening_cash)}</td>
                          <td className="py-2.5 pr-3 text-emerald-700 font-semibold whitespace-nowrap tabular-nums">{formatVND(sc.cash_in)}</td>
                          <td className="py-2.5 pr-3 text-purple-700 font-semibold whitespace-nowrap tabular-nums">{formatVND(sc.qr_in)}</td>
                          <td className="py-2.5 pr-3 font-extrabold whitespace-nowrap tabular-nums">{formatVND(sc.actual_cash)}</td>
                          <td
                            className={`py-2.5 font-extrabold whitespace-nowrap tabular-nums ${
                              Number(sc.discrepancy || 0) === 0
                                ? 'text-emerald-700'
                                : Number(sc.discrepancy || 0) > 0
                                ? 'text-blue-700'
                                : 'text-red-600'
                            }`}
                          >
                            {Number(sc.discrepancy || 0) > 0 ? `+${formatVND(sc.discrepancy)}` : formatVND(sc.discrepancy)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* TAB: MONTHLY REPORT (Dedicated 30-Day Financial Analytics & Cashflow Summary) */}
      {activeTab === 'reports' && (() => {
        const payMethods = data?.monthPayByMethod || [];
        const totalMonthRevenue = payMethods.reduce((s, m) => s + Number(m.total || 0), 0);
        const totalMonthTx = payMethods.reduce((s, m) => s + Number(m.cnt || 0), 0);
        const qrRow = payMethods.find((m) => String(m.method || '').toUpperCase().includes('QR'));
        const qrSharePct = totalMonthRevenue > 0 ? Math.round((Number(qrRow?.total || 0) / totalMonthRevenue) * 100) : 0;

        const cashSummary = data?.monthCashSummary || [];
        const totalThu = Number(cashSummary.find((r) => r.tx_type === 'Thu')?.total || 0);
        const totalChi = Number(cashSummary.find((r) => r.tx_type === 'Chi')?.total || 0);
        const netCashflow = totalThu - totalChi;

        const closings = data?.shiftClosings || [];
        const perfectClosings = closings.filter((sc) => Number(sc.discrepancy || 0) === 0).length;
        const totalDiscrepancy = closings.reduce((s, sc) => s + Number(sc.discrepancy || 0), 0);

        const donutSegments = payMethods.map((m, i) => ({
          label: m.method,
          value: Number(m.total || 0),
          color: String(m.method || '').toUpperCase().includes('QR')
            ? '#7C3AED'
            : i === 0
            ? '#0E6B3C'
            : '#F59E0B',
        }));

        return (
          <div className="space-y-5">
            {/* 4 Executive Monthly KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
              <div className="bv-kpi bg-gradient-to-br from-[#EEF8F2] to-white border border-emerald-200/80 rounded-2xl p-4">
                <div className="text-xs font-semibold text-[#486353]">Tổng thu bán hàng (30 ngày)</div>
                <div className="text-xl font-extrabold text-[#0B5B33] mt-1 tabular-nums whitespace-nowrap">
                  {formatVND(totalMonthRevenue)}
                </div>
                <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                  {formatNumber(totalMonthTx)} giao dịch đã xác nhận
                </div>
              </div>

              <div className="bv-kpi bg-gradient-to-br from-[#F4FBF7] to-white border border-emerald-200/80 rounded-2xl p-4">
                <div className="text-xs font-semibold text-[#486353]">Tổng Thu sổ quỹ (30 ngày)</div>
                <div className="text-xl font-extrabold text-emerald-700 mt-1 tabular-nums whitespace-nowrap">
                  +{formatVND(totalThu)}
                </div>
                <div className="text-[11px] text-gray-500 mt-0.5">
                  Bao gồm bán hàng & thu khác
                </div>
              </div>

              <div className="bv-kpi bg-gradient-to-br from-[#FFF5F5] to-white border border-red-200/70 rounded-2xl p-4">
                <div className="text-xs font-semibold text-[#6E4747]">Tổng Chi sổ quỹ (30 ngày)</div>
                <div className="text-xl font-extrabold text-red-600 mt-1 tabular-nums whitespace-nowrap">
                  -{formatVND(totalChi)}
                </div>
                <div className="text-[11px] text-gray-500 mt-0.5">
                  Chi quầy, nhập hàng & vận hành
                </div>
              </div>

              <div className="bv-kpi bg-gradient-to-br from-[#F5F3FF] to-white border border-purple-200/80 rounded-2xl p-4">
                <div className="text-xs font-semibold text-[#5B477D]">Dòng tiền ròng (Thu − Chi)</div>
                <div className={`text-xl font-extrabold mt-1 tabular-nums whitespace-nowrap ${netCashflow >= 0 ? 'text-[#0B5B33]' : 'text-red-600'}`}>
                  {netCashflow >= 0 ? `+${formatVND(netCashflow)}` : formatVND(netCashflow)}
                </div>
                <div className="text-[11px] text-purple-700 font-semibold mt-0.5">
                  Tỷ trọng thanh toán QR: {qrSharePct}%
                </div>
              </div>
            </div>

            {/* 30-Day VAT + Service Fee Breakdown Strip */}
            <div className="bv-card rounded-3xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-2xl bg-[#EEF8F2] border border-emerald-200/70">
                <div className="font-semibold text-[#486353]">Doanh thu món thuần (30 ngày)</div>
                <div className="text-base font-extrabold text-[#0B5B33] mt-0.5 tabular-nums">{formatVND(kpis.monthFoodRevenue)}</div>
                <div className="text-[10.5px] text-gray-500">Tiền món sau giảm giá, trước thuế & phí</div>
              </div>
              <div className="p-3 rounded-2xl bg-[#F4F3FF] border border-indigo-200/70">
                <div className="font-semibold text-indigo-900">Tổng Thuế GTGT (VAT {kpis.vatRate ?? 8}%) thu hộ</div>
                <div className="text-base font-extrabold text-indigo-700 mt-0.5 tabular-nums">+{formatVND(kpis.monthVatTotal)}</div>
                <div className="text-[10.5px] text-indigo-700/80">Khoản thuế VAT cần kê khai nộp ngân sách</div>
              </div>
              <div className="p-3 rounded-2xl bg-[#FFF9ED] border border-amber-200/70">
                <div className="font-semibold text-[#7A5416]">Tổng Phí dịch vụ (DV {kpis.serviceFeeRate ?? 2}%)</div>
                <div className="text-base font-extrabold text-amber-700 mt-0.5 tabular-nums">+{formatVND(kpis.monthServiceFeeTotal)}</div>
                <div className="text-[10.5px] text-amber-800/80">Phí phục vụ ghi nhận trên hóa đơn</div>
              </div>
            </div>

            {/* Middle Visual Analytics Row */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              {/* Left 5/12: Payment Method Donut & Breakdown */}
              <div className="xl:col-span-5 bv-card rounded-3xl p-5 space-y-4">
                <div>
                  <h2 className="font-extrabold text-base text-[#123524]">Cơ cấu phương thức thanh toán (30 ngày)</h2>
                  <p className="text-[11px] text-gray-500 mt-0.5">So sánh tỷ trọng Tiền mặt và VietQR toàn kỳ</p>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-5">
                  <DonutChart
                    segments={donutSegments}
                    centerTop={`${qrSharePct}%`}
                    centerBottom="Thanh toán QR"
                    size={146}
                  />
                  <div className="flex-1 w-full space-y-2.5 text-xs">
                    {payMethods.map((m) => {
                      const pct = totalMonthRevenue > 0 ? Math.round((Number(m.total || 0) / totalMonthRevenue) * 100) : 0;
                      const avgOrder = Number(m.cnt || 0) > 0 ? Math.round(Number(m.total || 0) / Number(m.cnt)) : 0;
                      const isQr = String(m.method || '').toUpperCase().includes('QR');
                      return (
                        <div key={m.method} className="p-3 rounded-2xl bg-[#FBF9F5] border border-[#EAE4D7] space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold text-[#123524] flex items-center gap-1.5">
                              <span className={`w-2.5 h-2.5 rounded-full ${isQr ? 'bg-purple-600' : 'bg-[#0E6B3C]'}`} />
                              {m.method}
                            </span>
                            <span className="font-extrabold text-[#0B5B33] tabular-nums whitespace-nowrap">
                              {formatVND(m.total)}
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-gray-200 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${isQr ? 'bg-purple-600' : 'bg-[#0E6B3C]'}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-gray-500">
                            <span>{formatNumber(m.cnt)} giao dịch ({pct}%)</span>
                            <span>TB: {formatVND(avgOrder)}/đơn</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right 7/12: Cashflow Comparison + Shift Accuracy Summary + Hourly Chart */}
              <div className="xl:col-span-7 space-y-5">
                <div className="bv-card rounded-3xl p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-extrabold text-base text-[#123524]">Tổng kết Thu – Chi & Độ chính xác quỹ tháng</h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[#0B5B33] text-[11px] font-bold">
                      Kỳ 30 ngày
                    </span>
                  </div>
                  <div className="grid sm:grid-cols-3 gap-3 text-xs">
                    {cashSummary.map((row) => (
                      <div
                        key={row.tx_type}
                        className={`p-3.5 rounded-2xl border ${
                          row.tx_type === 'Thu'
                            ? 'bg-emerald-50/80 border-emerald-200'
                            : 'bg-red-50/80 border-red-200'
                        }`}
                      >
                        <div className="font-bold text-gray-600">Tổng {row.tx_type} sổ quỹ</div>
                        <div className={`text-base font-extrabold mt-1 tabular-nums whitespace-nowrap ${row.tx_type === 'Thu' ? 'text-[#0B5B33]' : 'text-red-600'}`}>
                          {formatVND(row.total)}
                        </div>
                        <div className="text-[11px] text-gray-500 mt-0.5">{formatNumber(row.cnt)} bút toán</div>
                      </div>
                    ))}
                    <div className="p-3.5 rounded-2xl bg-[#FFFDF5] border border-amber-200">
                      <div className="font-bold text-amber-900">Độ chính xác chốt ca</div>
                      <div className="text-base font-extrabold text-[#0B5B33] mt-1">
                        {perfectClosings}/{closings.length} ca khớp 100%
                      </div>
                      <div className="text-[11px] text-gray-600 mt-0.5 tabular-nums">
                        Chênh lệch lũy kế: <strong>{formatVND(totalDiscrepancy)}</strong>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bv-card rounded-3xl p-5">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-extrabold text-[15px] text-[#123524]">Phân bổ doanh thu theo khung giờ cao điểm</h3>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-[#0B5B33] text-xs font-bold whitespace-nowrap">
                      {data?.referenceDate}
                    </span>
                  </div>
                  <AreaLineChart data={chartData} xKey="label" yKey="value" height={195} />
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* TAB: DUTY & ATTENDANCE */}
      {activeTab === 'duty' && (
        <ShiftDutyWorkspace
          employeeId={activeCashierId}
          employeeName={session?.activeProfile?.name || activeCashierId}
          employeeTitle={session?.activeProfile?.title || 'Thu ngân'}
          onOpenSchedule={() => setActiveTab('schedule')}
          onOpenFeedback={() => setActiveTab('feedback')}
          showToast={showToast}
        />
      )}

      {/* TAB: SCHEDULE — Interactive 2-Shift Weekly Calendar */}
      {activeTab === 'schedule' && (
        <WeeklyShiftCalendar
          employeeId={activeCashierId}
          employeeName={session?.activeProfile?.name || activeCashierId}
          employeeTitle={session?.activeProfile?.title || 'Thu ngân'}
          onRequestCreated={loadData}
          showToast={showToast}
        />
      )}

      {/* TAB: FEEDBACK TO OWNER */}
      {activeTab === 'feedback' && (
        <FeedbackWorkspace
          senderRole="CASHIER"
          senderId={activeCashierId}
          senderName={
            session?.activeProfile?.name
              ? `${session.activeProfile.name} (${session.activeProfile.title || 'Thu ngân'})`
              : activeCashierId
          }
          showToast={showToast}
        />
      )}

      <ReceiptModal order={receiptOrder} onClose={() => setReceiptOrder(null)} />
    </RoleShell>
  );
}
