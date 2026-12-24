import React, { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  Calendar,
  CheckCircle2,
  ChefHat,
  ClipboardList,
  CreditCard,
  History,
  Home,
  LayoutGrid,
  MessageSquarePlus,
  Minus,
  Plus,
  PlusSquare,
  Printer,
  Send,
  Shield,
  Utensils,
  XCircle,
} from 'lucide-react';
import { computeOrderTaxBreakdown, FormattedNumberInput, ReceiptModal, RoleShell, useStoreInfo } from '../components/SharedUI';
import FeedbackWorkspace from '../components/FeedbackWorkspace';
import ShiftDutyWorkspace from '../components/ShiftDutyWorkspace';
import WeeklyShiftCalendar from '../components/WeeklyShiftCalendar';
import {
  apiGet,
  apiPatch,
  apiPost,
  formatDateTime,
  formatShortDate,
  formatVND,
  minutesSince,
} from '../lib/api';

export default function StaffPortal({
  bootstrap,
  session,
  onQuickSwitchRole,
  onSelectProfile,
  onOpenLogin,
  onLogout,
  notifications,
  onMarkNotificationsRead,
  onRefreshBootstrap,
  lang,
  showToast,
}) {
  const storeInfo = useStoreInfo();
  const [activeTab, setActiveTab] = useState('overview');
  const [scope, setScope] = useState('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [zoneFilter, setZoneFilter] = useState('ALL');
  const [menuCategory, setMenuCategory] = useState('ALL');
  const [data, setData] = useState(null);

  const [selectedTableId, setSelectedTableId] = useState('B02');
  const [posChannel, setPosChannel] = useState('Tại quán');
  const [posCustomerId, setPosCustomerId] = useState('');
  const [posVoucher, setPosVoucher] = useState('');
  const [posPoints, setPosPoints] = useState(0);
  const [posPaymentTiming, setPosPaymentTiming] = useState('Sau khi bếp hoàn thành');
  const [posPaymentMethod, setPosPaymentMethod] = useState('Tiền mặt');
  const [posNote, setPosNote] = useState('');
  const [posCart, setPosCart] = useState([]);
  const [viewingOrder, setViewingOrder] = useState(null);
  const [receiptOrder, setReceiptOrder] = useState(null);

  const [regDate, setRegDate] = useState('2026-12-09');
  const [regShift, setRegShift] = useState('Sáng');
  const [regNote, setRegNote] = useState('Đăng ký ca làm hàng tuần');

  const activeStaffId = session?.activeProfile?.id || 'NV003';

  const loadData = async () => {
    try {
      const res = await apiGet(`/api/staff/overview?staff_id=${activeStaffId}&scope=${scope}`);
      setData(res);
      if (viewingOrder) {
        const refreshed = res.openOrders.find((o) => o.id === viewingOrder.id);
        setViewingOrder(refreshed || null);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  useEffect(() => {
    loadData();
    const timer = setInterval(loadData, 8000);
    return () => clearInterval(timer);
  }, [activeStaffId, scope]);

  const menu = bootstrap?.menu || [];
  const vouchers = bootstrap?.vouchers || [];
  const tables = data?.tables || bootstrap?.tables || [];
  const openOrders = data?.openOrders || [];
  const calls = data?.calls || [];

  const filteredTables = useMemo(() => {
    return tables.filter((t) => {
      if (zoneFilter !== 'ALL' && t.zone !== zoneFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return t.name.toLowerCase().includes(q) || t.id.toLowerCase().includes(q);
      }
      return true;
    });
  }, [tables, zoneFilter, searchQuery]);

  const filteredMenu = useMemo(() => {
    return menu.filter((m) => {
      if (m.status !== 'Đang bán') return false;
      if (menuCategory !== 'ALL' && m.category !== menuCategory) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q);
      }
      return true;
    });
  }, [menu, menuCategory, searchQuery]);

  const handleSelectTable = (tbl) => {
    setSelectedTableId(tbl.id);
    setPosChannel('Tại quán');
    if (tbl.active_order) {
      const fullOrder = openOrders.find((o) => o.id === tbl.active_order.id) || tbl.active_order;
      setViewingOrder(fullOrder);
    } else {
      setViewingOrder(null);
    }
  };

  const addToPosCart = (dish) => {
    if (viewingOrder) setViewingOrder(null);
    setPosCart((prev) => {
      const found = prev.find((i) => i.menu_item_id === dish.id);
      if (found) return prev.map((i) => (i.menu_item_id === dish.id ? { ...i, qty: i.qty + 1 } : i));
      return [...prev, { menu_item_id: dish.id, name: dish.name, price: dish.price, image_url: dish.image_url, qty: 1, item_note: '' }];
    });
  };

  const updatePosCartQty = (id, delta) => {
    setPosCart((prev) =>
      prev.map((i) => (i.menu_item_id === id ? { ...i, qty: i.qty + delta } : i)).filter((i) => i.qty > 0)
    );
  };

  const posSubtotal = posCart.reduce((s, i) => s + i.price * i.qty, 0);
  const posVoucherObj = vouchers.find((v) => v.code === posVoucher);
  const posVoucherDisc = posVoucherObj && posSubtotal >= posVoucherObj.min_order_value ? posVoucherObj.discount_value : 0;
  const posPtsApplied = Math.min(Math.max(0, Number(posPoints || 0)), Math.max(0, posSubtotal - posVoucherDisc));
  const posTax = computeOrderTaxBreakdown(
    posSubtotal,
    posVoucherDisc + posPtsApplied,
    storeInfo.serviceFeeRate,
    storeInfo.vatRate
  );
  const posServiceFee = posTax.serviceFeeAmount;
  const posVatAmount = posTax.vatAmount;
  const posPayable = posTax.totalPayable;

  const handleCreatePosOrder = async (sendKitchenNow = true) => {
    if (!posCart.length) {
      showToast('Hãy chọn món vào đơn POS trước!', 'error');
      return;
    }
    try {
      const res = await apiPost('/api/orders/pos', {
        table_id: selectedTableId,
        channel: posChannel,
        customer_id: posCustomerId.trim(),
        staff_id: activeStaffId,
        items: posCart.map((i) => ({ menu_item_id: i.menu_item_id, qty: i.qty, item_note: i.item_note })),
        voucher_code: posVoucherDisc > 0 ? posVoucher : '',
        points_used: posPtsApplied,
        payment_timing: posPaymentTiming,
        payment_method: posPaymentMethod,
        send_to_kitchen: sendKitchenNow,
        note: posNote,
      });
      setPosCart([]);
      setPosNote('');
      setPosVoucher('');
      setPosPoints(0);
      setViewingOrder(res.order);
      await loadData();
      onRefreshBootstrap && onRefreshBootstrap();
      showToast(
        posPaymentTiming === 'Trước khi bếp chế biến'
          ? `Đã tạo đơn #${res.order.id} và chuyển Thu ngân xác nhận thanh toán!`
          : `Đã nhập đơn POS #${res.order.id} và gửi xuống Bếp KDS!`
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleConfirmCustomerOrder = async (order, payBefore = false, method = 'QR') => {
    try {
      const res = await apiPatch(`/api/orders/${order.id}/confirm`, {
        staff_id: activeStaffId,
        payment_timing: payBefore ? 'Trước khi bếp chế biến' : 'Sau khi bếp hoàn thành',
        payment_method: method,
        send_to_kitchen: !payBefore,
      });
      setViewingOrder(res.order);
      await loadData();
      onRefreshBootstrap && onRefreshBootstrap();
      showToast(
        payBefore
          ? `Đã xác nhận đơn #${order.id} và báo Thu ngân thu ${method}!`
          : `Đã xác nhận đơn #${order.id} và gửi thẳng xuống Bếp!`
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRequestCashierPayment = async (order, method) => {
    try {
      const res = await apiPatch(`/api/orders/${order.id}/request-payment`, {
        payment_method: method,
        staff_id: activeStaffId,
      });
      setViewingOrder(res.order);
      await loadData();
      showToast(`Đã gửi yêu cầu xác nhận ${method} đơn #${order.id} sang Thu ngân!`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSendToKitchen = async (order) => {
    try {
      const res = await apiPatch(`/api/orders/${order.id}/send-kitchen`, { staff_id: activeStaffId });
      setViewingOrder(res.order);
      await loadData();
      showToast(`Đã gửi đơn #${order.id} xuống Bếp KDS và trừ định lượng kho!`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleServeOrder = async (order) => {
    try {
      const res = await apiPatch(`/api/orders/${order.id}/serve`, {});
      setViewingOrder(res.order.order_status === 'Hoàn thành' ? null : res.order);
      await loadData();
      onRefreshBootstrap && onRefreshBootstrap();
      showToast(
        res.order.order_status === 'Hoàn thành'
          ? `Đã phục vụ hoàn tất đơn #${order.id}!`
          : `Đã phục vụ món đơn #${order.id}. Chờ Thu ngân xác nhận thanh toán!`
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleCancelOrder = async (order) => {
    try {
      await apiPatch(`/api/orders/${order.id}/cancel`, {});
      setViewingOrder(null);
      await loadData();
      onRefreshBootstrap && onRefreshBootstrap();
      showToast(`Đã hủy đơn #${order.id} (hoàn điểm & lượt voucher nếu có)!`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleCleanTable = async (tableId) => {
    try {
      await apiPatch(`/api/tables/${tableId}/clean`, { clean_status: 'Sạch' });
      await loadData();
      onRefreshBootstrap && onRefreshBootstrap();
      showToast(`Bàn ${tableId} đã dọn sạch, sẵn sàng đón khách!`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleResolveCall = async (callId, resolutionText = 'Đã hỗ trợ khách tại bàn') => {
    try {
      await apiPatch(`/api/staff-calls/${callId}`, {
        status: 'Đã xử lý',
        resolution: resolutionText,
        staff_id: activeStaffId,
      });
      await loadData();
      showToast('Đã đánh dấu xử lý yêu cầu gọi nhân viên!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRegisterShift = async (e) => {
    e.preventDefault();
    try {
      await apiPost('/api/shift-requests', {
        employee_id: activeStaffId,
        target_date: regDate,
        shift_name: regShift,
        request_type: 'Đăng ký ca',
        note: regNote,
      });
      await loadData();
      showToast('Đã gửi đăng ký ca làm chờ Quản lý duyệt!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const kpis = data?.kpis || {};
  const navItems = [
    { id: 'overview', label: 'Tổng quan POS', icon: Home },
    { id: 'duty', label: 'Chấm công & Trực ca', icon: Shield },
    { id: 'orders', label: 'Đơn hàng đang mở', icon: ClipboardList, badge: kpis.waitingConfirmCount || 0 },
    { id: 'calls', label: 'Chuông gọi bàn', icon: BellRing, badge: kpis.activeCallCount || 0 },
    { id: 'kitchen_track', label: 'Món từ Bếp KDS', icon: ChefHat },
    { id: 'payments', label: 'Chờ thanh toán', icon: CreditCard, badge: kpis.waitingPaymentCount || 0 },
    { id: 'schedule', label: 'Lịch & Đăng ký ca', icon: Calendar },
    { id: 'history', label: 'Lịch sử cá nhân', icon: History },
    { id: 'feedback', label: 'Góp ý kiến', icon: MessageSquarePlus },
  ];

  const tabTitles = {
    overview: 'Bảng điều khiển Nhân viên POS',
    duty: 'Nhân viên – Chấm công & Trực ca',
    orders: 'Danh sách đơn hàng đang xử lý',
    calls: 'Yêu cầu gọi nhân viên từ bàn khách',
    kitchen_track: 'Theo dõi tiến độ món từ Bếp KDS',
    payments: 'Phối hợp thanh toán với Thu ngân',
    schedule: 'Lịch làm việc & Đăng ký ca tuần',
    history: 'Lịch sử đơn hàng cá nhân',
    feedback: 'Góp ý kiến gửi Chủ quán',
  };

  const tableStats = {
    empty: tables.filter((t) => t.occupancy_state === 'Trống').length,
    serving: tables.filter((t) => t.occupancy_state === 'Đang phục vụ').length,
    waiting: tables.filter((t) => t.occupancy_state === 'Chờ xác nhận').length,
    dirty: tables.filter((t) => t.occupancy_state === 'Cần dọn').length,
  };

  const kitchenWatchOrders = openOrders.filter((o) => o.kds_status !== 'Chưa gửi bếp');

  return (
    <RoleShell
      roleTitle={tabTitles[activeTab] || 'Bảng điều khiển Nhân viên'}
      roleSubtitle="Tiếp nhận order từ khách, nhập đơn vào POS, phối hợp Thu ngân thanh toán, gửi Bếp và phục vụ món."
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      searchPlaceholder="Tìm món ăn, mã đơn, số bàn..."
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
      {/* 4 KPI Cards shown cleanly on Overview */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 mb-5">
          <div className="bv-kpi bg-gradient-to-br from-[#EEF8F2] to-white border border-emerald-200/80 rounded-2xl p-3.5 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white text-[#0E6B3C] flex items-center justify-center shadow-xs ring-1 ring-emerald-100 shrink-0">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#486353] truncate">Đơn phiên hiện tại</div>
              <div className="text-xl font-extrabold text-[#113522] whitespace-nowrap">
                {kpis.totalOpenOrders || 0} đơn{' '}
                {kpis.waitingConfirmCount > 0 && (
                  <span className="text-xs font-bold text-red-600">({kpis.waitingConfirmCount} mới)</span>
                )}
              </div>
            </div>
          </div>

          <div className="bv-kpi bg-gradient-to-br from-[#FFF9ED] to-white border border-amber-200/80 rounded-2xl p-3.5 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white text-amber-600 flex items-center justify-center shadow-xs ring-1 ring-amber-100 shrink-0">
              <Utensils className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#69563A] truncate">Đang ở Bếp / Chờ phục vụ</div>
              <div className="text-xl font-extrabold text-[#113522] whitespace-nowrap">{kpis.servingCount || 0} đơn</div>
            </div>
          </div>

          <div
            onClick={() => setActiveTab('calls')}
            className="bv-kpi bg-gradient-to-br from-[#FFF2F1] to-white border border-red-200/80 rounded-2xl p-3.5 flex items-center gap-3 cursor-pointer relative"
          >
            <div className="w-10 h-10 rounded-xl bg-white text-red-600 flex items-center justify-center shadow-xs ring-1 ring-red-100 shrink-0 relative">
              <BellRing className="w-5 h-5" />
              {(kpis.activeCallCount || 0) > 0 && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-red-500 bv-alert-dot" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#7A3E3E] truncate">Chuông gọi nhân viên</div>
              <div className="text-xl font-extrabold text-[#DC2626] whitespace-nowrap">{kpis.activeCallCount || 0} yêu cầu</div>
            </div>
          </div>

          <div className="bv-kpi bg-gradient-to-br from-[#EEF8F2] to-white border border-emerald-200/80 rounded-2xl p-3.5 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white text-[#0E6B3C] flex items-center justify-center shadow-xs ring-1 ring-emerald-100 shrink-0">
              <CreditCard className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#486353] truncate">Chờ thanh toán ({kpis.waitingPaymentCount || 0} đơn)</div>
              <div className="text-lg font-extrabold text-[#0B5B33] whitespace-nowrap tabular-nums">
                {formatVND(kpis.waitingPaymentAmount || 0)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MAIN OVERVIEW: Ergonomic 2-Zone POS Layout (7/12 Floor + Menu | 5/12 Sticky Order Panel) */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* LEFT 7/12: FLOOR PLAN + NON-CRUSHED QUICK MENU */}
            <div className="xl:col-span-7 space-y-5 min-w-0">
              {/* SƠ ĐỒ 20 BÀN */}
              <div className="bv-card rounded-3xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-3 flex-wrap">
                    <h2 className="font-extrabold text-sm text-[#123524] flex items-center gap-1.5">
                      <LayoutGrid className="w-4 h-4 text-[#0E6B3C]" />
                      Sơ đồ bàn
                    </h2>
                    <div className="flex flex-wrap gap-2.5 text-[11px] font-semibold text-gray-600">
                      <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500" /> Trống ({tableStats.empty})</span>
                      <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-500" /> Phục vụ ({tableStats.serving})</span>
                      <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-500" /> Khách gọi ({tableStats.waiting})</span>
                      <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-gray-400" /> Cần dọn ({tableStats.dirty})</span>
                    </div>
                  </div>

                  <select
                    value={zoneFilter}
                    onChange={(e) => setZoneFilter(e.target.value)}
                    className="px-2.5 py-1 rounded-xl border border-gray-200 text-xs font-semibold bg-[#FBF8F3]"
                  >
                    <option value="ALL">Tất cả khu vực</option>
                    <option value="Trong nhà">Trong nhà</option>
                    <option value="Ngoài trời">Ngoài trời</option>
                  </select>
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                  {filteredTables.map((tbl) => {
                    const isSelected = selectedTableId === tbl.id;
                    let style = 'bg-[#EDF9F2] border-emerald-300 text-[#0B5B33]';
                    if (tbl.occupancy_state === 'Đang phục vụ') style = 'bg-[#FFF6E5] border-amber-300 text-amber-900';
                    else if (tbl.occupancy_state === 'Chờ xác nhận') style = 'bg-[#FFF0EF] border-red-400 text-red-800';
                    else if (tbl.occupancy_state === 'Cần dọn') style = 'bg-gray-100 border-gray-300 text-gray-600';

                    return (
                      <button
                        key={tbl.id}
                        onClick={() => handleSelectTable(tbl)}
                        className={`relative p-2 rounded-2xl border text-center transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm active:scale-95 cursor-pointer flex flex-col items-center justify-center ${style} ${
                          isSelected ? 'ring-2 ring-[#0B5B33] shadow-sm -translate-y-0.5' : ''
                        }`}
                      >
                        {tbl.occupancy_state === 'Chờ xác nhận' && (
                          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-500 bv-alert-dot" />
                        )}
                        <span className="text-[11px] opacity-70">{tbl.capacity} chỗ</span>
                        <span className="font-extrabold text-sm leading-tight">{tbl.id}</span>
                        <span className="text-[11px] font-bold whitespace-nowrap mt-0.5">
                          {tbl.active_order ? `${minutesSince(tbl.active_order.created_at)}p` : tbl.occupancy_state}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {tables.find((t) => t.id === selectedTableId)?.occupancy_state === 'Cần dọn' && (
                  <button
                    onClick={() => handleCleanTable(selectedTableId)}
                    className="mt-3 w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    ✓ Đánh dấu đã dọn sạch bàn {selectedTableId}
                  </button>
                )}
              </div>

              {/* THỰC ĐƠN POS — Generous 3-col grid with ZERO card crushing */}
              <div className="bv-card rounded-3xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-extrabold text-sm text-[#123524]">Thực đơn POS nhanh</h2>
                  <button
                    onClick={() => setViewingOrder(null)}
                    className="text-xs font-bold text-[#0E6B3C] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <PlusSquare className="w-3.5 h-3.5" /> Tạo đơn mới
                  </button>
                </div>

                <div className="flex gap-1.5 flex-wrap">
                  {['ALL', 'Món chính', 'Món phụ/Khai vị', 'Nước uống', 'Tráng miệng'].map((c) => (
                    <button
                      key={c}
                      onClick={() => setMenuCategory(c)}
                      className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap transition-all active:scale-95 cursor-pointer ${
                        menuCategory === c
                          ? 'bg-gradient-to-r from-[#0E6B3C] to-[#0B5B33] text-white shadow-xs'
                          : 'bg-[#F6F4EE] text-gray-700 hover:bg-emerald-50'
                      }`}
                    >
                      {c === 'ALL' ? 'Tất cả (30)' : c}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[420px] overflow-y-auto pr-1">
                  {filteredMenu.map((dish) => (
                    <div
                      key={dish.id}
                      className="group rounded-2xl border border-[#EBE5D9] hover:border-emerald-300 hover:shadow-sm transition-all duration-200 overflow-hidden bg-[#FBF9F5] flex flex-col justify-between shrink-0"
                    >
                      <div className="h-24 w-full overflow-hidden shrink-0 bg-[#EFE9DC]">
                        <img src={dish.image_url} alt={dish.name} className="h-full w-full object-cover group-hover:scale-108 transition-transform duration-400" />
                      </div>
                      <div className="p-2.5 flex-1 flex flex-col justify-between gap-1.5">
                        <div className="font-bold text-xs text-[#143623] line-clamp-2 leading-snug">{dish.name}</div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-extrabold text-xs text-[#0B5B33] whitespace-nowrap tabular-nums">{formatVND(dish.price)}</span>
                          <button
                            onClick={() => addToPosCart(dish)}
                            className="px-2 py-1 rounded-lg bg-white hover:bg-[#0B5B33] hover:text-white border border-emerald-300 text-[#0B5B33] text-[11px] font-bold whitespace-nowrap transition-all active:scale-90 cursor-pointer"
                          >
                            + Thêm
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* RIGHT 5/12: SPACIOUS STICKY POS ORDER / ACTIVE ORDER PANEL */}
            <div className="xl:col-span-5 bv-card rounded-3xl p-4.5 sticky top-[106px] space-y-3">
              {viewingOrder ? (
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2 border-b border-gray-100 pb-2.5">
                    <div>
                      <div className="font-extrabold text-[15px] text-[#0B5B33]">
                        Đơn #{viewingOrder.id} {viewingOrder.table_id ? `– Bàn ${viewingOrder.table_id}` : `(${viewingOrder.channel})`}
                      </div>
                      <div className="text-xs text-gray-500">
                        {formatDateTime(viewingOrder.created_at)} • KH: {viewingOrder.customer_id || 'Khách lẻ'}
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 whitespace-nowrap">
                      {viewingOrder.order_status}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-[#F6FAF7] border border-emerald-100">
                      <span className="text-[11px] text-gray-500 block">Thanh toán (Thu ngân)</span>
                      <strong className={viewingOrder.payment_status === 'Đã thanh toán' ? 'text-emerald-700' : 'text-amber-700'}>
                        {viewingOrder.payment_status} {viewingOrder.payment_method ? `(${viewingOrder.payment_method})` : ''}
                      </strong>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#FFF9F0] border border-amber-100">
                      <span className="text-[11px] text-gray-500 block">Tiến độ Bếp KDS</span>
                      <strong className="text-[#123524]">{viewingOrder.kds_status}</strong>
                    </div>
                  </div>

                  <div className="max-h-56 overflow-y-auto divide-y divide-gray-100 border border-gray-100 rounded-2xl px-3">
                    {(viewingOrder.items || []).map((it) => (
                      <div key={it.id} className="py-2 flex items-center justify-between text-xs gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {it.image_url && <img src={it.image_url} alt="" className="w-9 h-9 rounded-lg object-cover shrink-0" />}
                          <div className="min-w-0">
                            <div className="font-bold text-[#143623] truncate">{it.menu_item_name}</div>
                            {it.item_note && <div className="text-[11px] text-red-600 font-semibold">Ghi chú: {it.item_note}</div>}
                          </div>
                        </div>
                        <div className="text-right shrink-0 whitespace-nowrap">
                          <span className="font-bold">x{it.qty}</span>
                          <div className="text-[#0B5B33] font-extrabold tabular-nums">{formatVND(it.line_total)}</div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="p-3 rounded-2xl bg-[#EEF8F2] text-xs space-y-1">
                    <div className="flex justify-between">
                      <span>Tạm tính (tiền món):</span>
                      <span className="whitespace-nowrap tabular-nums">{formatVND(viewingOrder.subtotal)}</span>
                    </div>
                    {(viewingOrder.voucher_discount > 0 || viewingOrder.points_discount > 0) && (
                      <div className="flex justify-between text-emerald-700">
                        <span>Giảm giá (Voucher + Điểm):</span>
                        <span className="whitespace-nowrap tabular-nums">-{formatVND(Number(viewingOrder.voucher_discount) + Number(viewingOrder.points_discount))}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-gray-700">
                      <span>Thuế GTGT (VAT {viewingOrder.vat_rate ?? storeInfo.vatRate}%):</span>
                      <span className="whitespace-nowrap tabular-nums font-medium">+{formatVND(viewingOrder.vat_amount || 0)}</span>
                    </div>
                    <div className="flex justify-between text-gray-700">
                      <span>Phí dịch vụ (DV {viewingOrder.service_fee_rate ?? storeInfo.serviceFeeRate}%):</span>
                      <span className="whitespace-nowrap tabular-nums font-medium">+{formatVND(viewingOrder.service_fee_amount || 0)}</span>
                    </div>
                    <div className="flex justify-between text-base font-extrabold text-[#0B5B33] pt-1 border-t border-emerald-200">
                      <span>Tổng tiền thanh toán:</span>
                      <span className="whitespace-nowrap tabular-nums">{formatVND(viewingOrder.payable_amount)}</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {viewingOrder.order_status === 'Chờ nhân viên xác nhận' && (
                      <div className="p-3 rounded-2xl bg-amber-50 border border-amber-300 space-y-2">
                        <div className="text-xs font-bold text-amber-950">Xác nhận món với khách & Nhập vào POS:</div>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            onClick={() => handleConfirmCustomerOrder(viewingOrder, true, 'QR')}
                            className="py-2 px-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
                          >
                            Thu tiền trước (Thu ngân)
                          </button>
                          <button
                            onClick={() => handleConfirmCustomerOrder(viewingOrder, false, 'Tiền mặt')}
                            className="bv-btn-primary py-2 px-2.5 rounded-xl text-white text-xs font-bold cursor-pointer"
                          >
                            Nhập POS & Gửi Bếp
                          </button>
                        </div>
                      </div>
                    )}

                    {viewingOrder.order_status !== 'Chờ nhân viên xác nhận' && viewingOrder.payment_status !== 'Đã thanh toán' && (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() => handleRequestCashierPayment(viewingOrder, 'Tiền mặt')}
                          className="py-2 px-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-[#0B5B33] text-xs font-bold cursor-pointer"
                        >
                          Báo Thu ngân: Tiền mặt
                        </button>
                        <button
                          onClick={() => handleRequestCashierPayment(viewingOrder, 'QR')}
                          className="py-2 px-2.5 rounded-xl bg-purple-50 hover:bg-purple-100 border border-purple-300 text-purple-800 text-xs font-bold cursor-pointer"
                        >
                          Báo Thu ngân: Mã QR
                        </button>
                      </div>
                    )}

                    {viewingOrder.kds_status === 'Chưa gửi bếp' && viewingOrder.order_status !== 'Chờ nhân viên xác nhận' && (
                      <button
                        onClick={() => handleSendToKitchen(viewingOrder)}
                        className="bv-btn-primary w-full py-2.5 rounded-xl text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <ChefHat className="w-4 h-4" /> Gửi đơn xuống Bếp KDS
                      </button>
                    )}

                    {viewingOrder.kds_status === 'Hoàn thành' && viewingOrder.order_status !== 'Hoàn thành' && (
                      <button
                        onClick={() => handleServeOrder(viewingOrder)}
                        className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" /> Phục vụ món cho khách
                      </button>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        onClick={() => setReceiptOrder(viewingOrder)}
                        className="flex-1 py-2 rounded-xl border border-gray-200 hover:bg-gray-50 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" /> Phiếu / QR
                      </button>
                      {viewingOrder.payment_status !== 'Đã thanh toán' && (
                        <button
                          onClick={() => handleCancelOrder(viewingOrder)}
                          className="py-2 px-3 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Hủy đơn
                        </button>
                      )}
                      <button
                        onClick={() => setViewingOrder(null)}
                        className="py-2 px-3 rounded-xl border border-gray-200 hover:bg-gray-50 text-xs font-semibold cursor-pointer"
                      >
                        + Đơn mới
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
                    <h2 className="font-extrabold text-[15px] text-[#123524]">
                      Tạo đơn POS – {posChannel === 'Tại quán' ? `Bàn ${selectedTableId}` : posChannel}
                    </h2>
                    <select
                      value={posChannel}
                      onChange={(e) => setPosChannel(e.target.value)}
                      className="px-2.5 py-1 rounded-lg border border-emerald-200 text-xs font-bold text-[#0B5B33] bg-emerald-50"
                    >
                      <option value="Tại quán">Tại quán</option>
                      <option value="Mang đi">Mang đi</option>
                      <option value="Giao hàng">Giao hàng</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    <input
                      type="text"
                      value={posCustomerId}
                      onChange={(e) => setPosCustomerId(e.target.value)}
                      placeholder="Mã KH (KH001)"
                      className="min-w-0 px-2.5 py-1.5 rounded-xl border border-gray-200"
                    />
                    <select
                      value={posVoucher}
                      onChange={(e) => setPosVoucher(e.target.value)}
                      className="min-w-0 px-2 py-1.5 rounded-xl border border-gray-200"
                    >
                      <option value="">Voucher</option>
                      {vouchers.map((v) => (
                        <option key={v.id} value={v.code}>
                          {v.code} (-{v.discount_value / 1000}k)
                        </option>
                      ))}
                    </select>
                    <FormattedNumberInput
                      value={posPoints}
                      onChange={(n) => setPosPoints(n)}
                      placeholder="Điểm cũ"
                      className="min-w-0 px-2.5 py-1.5 rounded-xl border border-gray-200 font-bold tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                    />
                  </div>

                  <div className="max-h-56 overflow-y-auto space-y-2">
                    {posCart.length === 0 ? (
                      <div className="py-10 text-center text-xs text-gray-400 bg-[#FBF9F5] rounded-2xl border border-dashed">
                        Nhấn <strong>+ Thêm</strong> ở Thực đơn POS bên trái để lên đơn cho khách.
                      </div>
                    ) : (
                      posCart.map((item) => (
                        <div key={item.menu_item_id} className="p-2.5 rounded-xl bg-[#FBF8F3] border border-[#EAE3D5] text-xs space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#143623] truncate">{item.name}</span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button onClick={() => updatePosCartQty(item.menu_item_id, -1)} className="w-5 h-5 rounded bg-white border flex items-center justify-center cursor-pointer">
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="font-extrabold w-4 text-center">{item.qty}</span>
                              <button onClick={() => updatePosCartQty(item.menu_item_id, 1)} className="w-5 h-5 rounded bg-[#0B5B33] text-white flex items-center justify-center cursor-pointer">
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                          <input
                            type="text"
                            value={item.item_note}
                            onChange={(e) =>
                              setPosCart((prev) =>
                                prev.map((x) => (x.menu_item_id === item.menu_item_id ? { ...x, item_note: e.target.value } : x))
                              )
                            }
                            placeholder="Ghi chú cho bếp (VD: ít hành, không cay...)"
                            className="w-full px-2 py-1 rounded bg-white border border-gray-200 text-[11px]"
                          />
                        </div>
                      ))
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <select
                      value={posPaymentTiming}
                      onChange={(e) => setPosPaymentTiming(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl border border-gray-200 font-medium"
                    >
                      <option value="Sau khi bếp hoàn thành">Thanh toán sau ăn</option>
                      <option value="Trước khi bếp chế biến">Thu tiền trước</option>
                    </select>
                    <select
                      value={posPaymentMethod}
                      onChange={(e) => setPosPaymentMethod(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl border border-gray-200 font-medium"
                    >
                      <option value="Tiền mặt">Tiền mặt</option>
                      <option value="QR">Chuyển khoản QR</option>
                    </select>
                  </div>

                  <div className="p-3 rounded-2xl bg-[#EEF8F2] space-y-1 text-xs">
                    <div className="flex justify-between text-gray-600">
                      <span>Tạm tính:</span>
                      <span className="whitespace-nowrap tabular-nums font-semibold">{formatVND(posSubtotal)}</span>
                    </div>
                    <div className="flex justify-between text-gray-600">
                      <span>Thuế GTGT (VAT {storeInfo.vatRate}%):</span>
                      <span className="whitespace-nowrap tabular-nums font-semibold">+{formatVND(posVatAmount)}</span>
                    </div>
                    <div className="flex justify-between text-gray-600">
                      <span>Phí dịch vụ (DV {storeInfo.serviceFeeRate}%):</span>
                      <span className="whitespace-nowrap tabular-nums font-semibold">+{formatVND(posServiceFee)}</span>
                    </div>
                    <div className="flex items-center justify-between pt-1.5 border-t border-emerald-200">
                      <span className="text-xs font-bold text-[#143623]">Tổng thanh toán:</span>
                      <span className="text-lg font-extrabold text-[#0B5B33] whitespace-nowrap tabular-nums">{formatVND(posPayable)}</span>
                    </div>
                  </div>

                  <button
                    onClick={() => handleCreatePosOrder(true)}
                    disabled={!posCart.length}
                    className="bv-btn-primary w-full py-2.5 rounded-xl disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {posPaymentTiming === 'Trước khi bếp chế biến'
                        ? 'Nhập POS & Chuyển Thu ngân thu tiền'
                        : 'Xác nhận với khách & Gửi Bếp'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* BOTTOM ROW: items-start (No empty stretching whitespace!) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <div className="xl:col-span-5 bv-card rounded-3xl p-4.5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-extrabold text-sm text-[#123524] flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-[#0E6B3C]" />
                  Lịch ca tuần ({session?.activeProfile?.name || activeStaffId})
                </h3>
                <button onClick={() => setActiveTab('schedule')} className="text-xs font-bold text-[#0E6B3C] hover:underline whitespace-nowrap cursor-pointer">
                  Đăng ký ca →
                </button>
              </div>
              <div className="overflow-x-auto pb-1">
              <div className="grid grid-cols-7 gap-1.5 text-center text-xs min-w-[390px]">
                {['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'].map((dt, idx) => {
                  const labels = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
                  const assigned = (data?.weekSchedule || []).filter((s) => s.date === dt);
                  return (
                    <div
                      key={dt}
                      className={`p-2 rounded-xl border ${
                        idx === 0 ? 'bg-emerald-50 border-emerald-300' : 'bg-[#FBF9F5] border-gray-200'
                      }`}
                    >
                      <div className="font-bold text-[11px] text-gray-700">{labels[idx]}</div>
                      <div className="text-[11px] text-gray-400 mb-1">{dt.slice(8, 10)}/12</div>
                      {assigned.length > 0 ? (
                        assigned.map((a) => (
                          <span key={a.id} className="block px-1 py-0.5 rounded bg-[#0B5B33] text-white text-[11px] font-bold mt-0.5">
                            {a.shift_name}
                          </span>
                        ))
                      ) : (
                        <span className="text-[11px] text-gray-400">Nghỉ</span>
                      )}
                    </div>
                  );
                })}
              </div>
              </div>
            </div>

            <div className="xl:col-span-7 bv-card rounded-3xl p-4.5">
              <div className="flex items-center justify-between mb-3 gap-2">
                <h3 className="font-extrabold text-sm text-[#123524] flex items-center gap-1.5">
                  <ChefHat className="w-4 h-4 text-[#0E6B3C]" />
                  Đơn đang chế biến / Chờ phục vụ ({kitchenWatchOrders.length})
                </h3>
                <button onClick={() => onQuickSwitchRole('Daubep', '123')} className="text-xs font-bold text-[#0E6B3C] hover:underline whitespace-nowrap cursor-pointer">
                  Mở Bếp KDS →
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-gray-500 border-b border-gray-100">
                      <th className="py-2 pr-3 whitespace-nowrap">Mã đơn</th>
                      <th className="py-2 pr-3">Món ăn</th>
                      <th className="py-2 pr-3 whitespace-nowrap">Bàn / Kênh</th>
                      <th className="py-2 pr-3 whitespace-nowrap">Bếp KDS</th>
                      <th className="py-2 text-right whitespace-nowrap">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {kitchenWatchOrders.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-gray-400">Chưa có đơn đang chờ từ Bếp</td>
                      </tr>
                    ) : (
                      kitchenWatchOrders.slice(0, 6).map((o) => (
                        <tr key={o.id}>
                          <td className="py-2.5 pr-3 font-bold text-[#0B5B33] whitespace-nowrap">#{o.id}</td>
                          <td className="py-2.5 pr-3 max-w-[210px] truncate">
                            {(o.items || []).map((i) => `${i.menu_item_name} (${i.qty})`).join(', ')}
                          </td>
                          <td className="py-2.5 pr-3 font-semibold whitespace-nowrap">{o.table_id || o.channel}</td>
                          <td className="py-2.5 pr-3 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                o.kds_status === 'Hoàn thành'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {o.kds_status}
                            </span>
                          </td>
                          <td className="py-2.5 text-right whitespace-nowrap">
                            {o.kds_status === 'Hoàn thành' ? (
                              <button
                                onClick={() => handleServeOrder(o)}
                                className="px-2.5 py-1 rounded-lg bg-[#0B5B33] text-white font-bold text-[11px] whitespace-nowrap cursor-pointer"
                              >
                                Phục vụ
                              </button>
                            ) : (
                              <button
                                onClick={() => setViewingOrder(o)}
                                className="text-[#0E6B3C] font-semibold hover:underline cursor-pointer"
                              >
                                Xem đơn
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: ORDERS LIST / KITCHEN TRACK / PAYMENTS */}
      {(activeTab === 'orders' || activeTab === 'kitchen_track' || activeTab === 'payments') && (
        <div className="bv-card rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setScope('active')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                  scope === 'active' ? 'bg-[#0B5B33] text-white' : 'bg-gray-100 text-gray-700'
                }`}
              >
                Phiên hiện tại ({scope === 'active' ? openOrders.length : 'Mới'})
              </button>
              <button
                onClick={() => setScope('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                  scope === 'all' ? 'bg-[#0B5B33] text-white' : 'bg-gray-100 text-gray-700'
                }`}
              >
                Tất cả tồn đọng 30 ngày (+{data?.backlogOpenCount || 0})
              </button>
            </div>
            <button
              onClick={() => onQuickSwitchRole('Thungan', '123')}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-[#0B5B33] whitespace-nowrap cursor-pointer"
            >
              Chuyển qua Thu ngân →
            </button>
          </div>

          <div className="overflow-x-auto max-h-[540px]">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-white">
                <tr className="text-left text-gray-500 border-b border-gray-200">
                  <th className="py-2 pr-2.5 whitespace-nowrap">Đơn / Giờ</th>
                  <th className="py-2 pr-2.5 whitespace-nowrap">Kênh / Bàn</th>
                  <th className="py-2 pr-2.5">Chi tiết món</th>
                  <th className="py-2 pr-2.5 whitespace-nowrap">Tổng thu</th>
                  <th className="py-2 pr-2.5 whitespace-nowrap">Trạng thái</th>
                  <th className="py-2 text-right whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {openOrders.slice(0, 50).map((o) => (
                  <tr key={o.id} className="transition-colors hover:bg-emerald-50/45">
                    <td className="py-2 pr-2.5 whitespace-nowrap">
                      <div className="font-extrabold text-[#0B5B33]">#{o.id}</div>
                      <div className="text-[10.5px] text-gray-400 tabular-nums">{formatDateTime(o.created_at)}</div>
                    </td>
                    <td className="py-2 pr-2.5 font-bold whitespace-nowrap">{o.table_id ? `Bàn ${o.table_id}` : o.channel}</td>
                    <td className="py-2 pr-2.5 max-w-[180px] truncate" title={(o.items || []).map((i) => `${i.menu_item_name} x${i.qty}`).join(', ')}>
                      {(o.items || []).map((i) => `${i.menu_item_name} x${i.qty}`).join(', ')}
                    </td>
                    <td className="py-2 pr-2.5 font-extrabold whitespace-nowrap tabular-nums">{formatVND(o.payable_amount)}</td>
                    <td className="py-2 pr-2.5 whitespace-nowrap">
                      <div className="flex flex-col gap-0.5 items-start">
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold text-[10.5px]">{o.order_status}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                            o.payment_status === 'Đã thanh toán' ? 'bg-emerald-100 text-emerald-800' : 'bg-orange-100 text-orange-800'
                          }`}
                        >
                          {o.payment_status}
                        </span>
                      </div>
                    </td>
                    <td className="py-2 text-right space-x-1 whitespace-nowrap">
                      {o.order_status === 'Chờ nhân viên xác nhận' && (
                        <button
                          onClick={() => handleConfirmCustomerOrder(o, false, 'Tiền mặt')}
                          className="px-2.5 py-1 rounded-lg bg-[#0B5B33] text-white font-bold cursor-pointer"
                        >
                          Xác nhận & Gửi Bếp
                        </button>
                      )}
                      {o.order_status !== 'Chờ nhân viên xác nhận' && o.payment_status !== 'Đã thanh toán' && (
                        <>
                          <button
                            onClick={() => handleRequestCashierPayment(o, 'Tiền mặt')}
                            className="px-2 py-1 rounded-lg bg-emerald-50 border border-emerald-300 text-[#0B5B33] font-bold cursor-pointer"
                          >
                            TT Tiền mặt
                          </button>
                          <button
                            onClick={() => handleRequestCashierPayment(o, 'QR')}
                            className="px-2 py-1 rounded-lg bg-purple-50 border border-purple-300 text-purple-800 font-bold cursor-pointer"
                          >
                            TT QR
                          </button>
                        </>
                      )}
                      {o.kds_status === 'Chưa gửi bếp' && o.order_status !== 'Chờ nhân viên xác nhận' && (
                        <button
                          onClick={() => handleSendToKitchen(o)}
                          className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold cursor-pointer"
                        >
                          Gửi Bếp
                        </button>
                      )}
                      {o.kds_status === 'Hoàn thành' && (
                        <button
                          onClick={() => handleServeOrder(o)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                        >
                          Phục vụ xong
                        </button>
                      )}
                      <button
                        onClick={() => setReceiptOrder(o)}
                        className="px-2 py-1 rounded-lg border border-gray-200 text-gray-600 cursor-pointer"
                      >
                        Phiếu
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: CALLS */}
      {activeTab === 'calls' && (
        <div className="bv-card rounded-3xl p-5 space-y-3">
          <div className="space-y-2.5">
            {calls.map((c) => (
              <div
                key={c.id}
                className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 text-xs ${
                  c.status === 'Đang xử lý' ? 'bg-[#FFF5F5] border-red-200' : 'bg-gray-50 border-gray-200'
                }`}
              >
                <div>
                  <div className="font-extrabold text-sm text-[#123524]">
                    {c.table_id ? `Bàn ${c.table_id}` : 'Khách trực tuyến'} • {c.content}
                  </div>
                  <div className="text-gray-500 mt-0.5">
                    {c.called_at} • Kết quả: <strong>{c.resolution || 'Đang chờ'}</strong>
                  </div>
                </div>
                {c.status === 'Đang xử lý' ? (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleResolveCall(c.id, 'Nhân viên đã hỗ trợ khách tại bàn')}
                      className="px-3 py-1.5 rounded-xl bg-[#0B5B33] text-white font-bold whitespace-nowrap cursor-pointer"
                    >
                      ✓ Đã hỗ trợ
                    </button>
                    <button
                      onClick={() => handleResolveCall(c.id, 'Đã chuyển Thu ngân hỗ trợ thanh toán')}
                      className="px-3 py-1.5 rounded-xl bg-white border border-gray-300 font-semibold whitespace-nowrap cursor-pointer"
                    >
                      Chuyển Thu ngân
                    </button>
                  </div>
                ) : (
                  <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold whitespace-nowrap">
                    Đã xử lý
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: SCHEDULE — Interactive 2-Shift Weekly Calendar with Live Slot Validation */}
      {activeTab === 'schedule' && (
        <WeeklyShiftCalendar
          employeeId={activeStaffId}
          employeeName={session?.activeProfile?.name || activeStaffId}
          employeeTitle={session?.activeProfile?.title || 'Nhân viên'}
          onRequestCreated={loadData}
          showToast={showToast}
        />
      )}

      {/* TAB: PERSONAL HISTORY */}
      {activeTab === 'history' && (
        <div className="bv-card rounded-3xl p-4 sm:p-5 min-w-0">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-gray-500 border-b">
                  <th className="py-2 pr-3 whitespace-nowrap">Mã đơn</th>
                  <th className="py-2 pr-3 whitespace-nowrap">Thời gian</th>
                  <th className="py-2 pr-3 whitespace-nowrap">Kênh / Bàn</th>
                  <th className="py-2 pr-3 whitespace-nowrap">Thực thu</th>
                  <th className="py-2 whitespace-nowrap">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(data?.personalHistory || []).map((o) => (
                  <tr key={o.id}>
                    <td className="py-2.5 pr-3 font-bold text-[#0B5B33] whitespace-nowrap">#{o.id}</td>
                    <td className="py-2.5 pr-3 text-gray-500 whitespace-nowrap">{o.created_at}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{o.table_id || o.channel}</td>
                    <td className="py-2.5 pr-3 font-bold whitespace-nowrap tabular-nums">{formatVND(o.payable_amount)}</td>
                    <td className="py-2.5 whitespace-nowrap">{o.order_status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: DUTY & ATTENDANCE */}
      {activeTab === 'duty' && (
        <ShiftDutyWorkspace
          employeeId={activeStaffId}
          employeeName={session?.activeProfile?.name || activeStaffId}
          employeeTitle={session?.activeProfile?.title || 'Nhân viên'}
          onOpenSchedule={() => setActiveTab('schedule')}
          onOpenFeedback={() => setActiveTab('feedback')}
          showToast={showToast}
        />
      )}

      {/* TAB: FEEDBACK TO OWNER */}
      {activeTab === 'feedback' && (
        <FeedbackWorkspace
          senderRole="STAFF"
          senderId={activeStaffId}
          senderName={
            session?.activeProfile?.name
              ? `${session.activeProfile.name} (${session.activeProfile.title || 'Nhân viên'})`
              : activeStaffId
          }
          showToast={showToast}
        />
      )}

      <ReceiptModal order={receiptOrder} onClose={() => setReceiptOrder(null)} />
    </RoleShell>
  );
}
