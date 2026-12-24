import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  Inbox,
  MessageSquarePlus,
  RefreshCw,
  Send,
  Shield,
  Star,
  UserPlus,
} from 'lucide-react';
import { RoleShell } from '../components/SharedUI';
import FeedbackWorkspace from '../components/FeedbackWorkspace';
import ShiftDutyWorkspace from '../components/ShiftDutyWorkspace';
import WeeklyShiftCalendar from '../components/WeeklyShiftCalendar';
import { apiGet, apiPatch, apiPost, formatShortDate, minutesSince } from '../lib/api';

export default function KitchenPortal({
  bootstrap,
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
  const [activeTab, setActiveTab] = useState('kds');
  const [scope, setScope] = useState('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [roleViewFilter, setRoleViewFilter] = useState('ALL'); // ALL | MINE | UNASSIGNED
  const [data, setData] = useState(null);
  const [shiftRequests, setShiftRequests] = useState([]);
  const [weekShifts, setWeekShifts] = useState([]);
  const [reqStatusFilter, setReqStatusFilter] = useState('ALL');
  const [submittingReq, setSubmittingReq] = useState(false);
  const [advancingAll, setAdvancingAll] = useState(false);

  const [reqDate, setReqDate] = useState('2026-12-11');
  const [reqShift, setReqShift] = useState('Sáng');
  const [reqNote, setReqNote] = useState('');

  const activeProfile = session?.activeProfile || {
    id: 'BP001',
    name: 'Nguyễn Văn Hùng',
    title: 'Bếp chính',
    shift_rule: 'Cố định ca Sáng',
  };
  const isHeadChef = activeProfile.title === 'Bếp chính';

  const loadData = async () => {
    try {
      const [res, reqRes, shRes] = await Promise.all([
        apiGet(`/api/kitchen/overview?scope=${scope}`),
        apiGet(`/api/shift-requests?employee_id=${activeProfile.id}`),
        apiGet('/api/shifts?from=2026-12-07&to=2026-12-13'),
      ]);
      setData(res);
      setShiftRequests(reqRes.requests || []);
      setWeekShifts(shRes.shifts || []);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  useEffect(() => {
    loadData();
    const timer = setInterval(loadData, 6000);
    return () => clearInterval(timer);
  }, [activeProfile.id, scope]);

  const asstChefs = useMemo(
    () => (bootstrap?.employees || []).filter((e) => e.title === 'Bếp phụ'),
    [bootstrap]
  );
  const chefNameById = useMemo(() => {
    const map = {};
    for (const e of bootstrap?.employees || []) {
      map[e.id] = e.name;
    }
    return map;
  }, [bootstrap]);

  const handleAdvanceKds = async (order, nextStatus, assignedAsstId = '', isReassignOnly = false) => {
    try {
      await apiPatch(`/api/kitchen/tickets/${order.id}`, {
        kds_status: nextStatus,
        chef_id: activeProfile.id,
        asst_chef_id: isReassignOnly ? assignedAsstId : assignedAsstId || order.asst_chef_id || '',
      });
      await loadData();
      if (isReassignOnly) {
        const chefObj = asstChefs.find((c) => c.id === assignedAsstId);
        showToast(
          assignedAsstId
            ? `Đã phân công Bếp phụ ${chefObj?.name || assignedAsstId} cho đơn #${order.id}`
            : `Đã bỏ phân công Bếp phụ cho đơn #${order.id}`
        );
      } else {
        showToast(
          nextStatus === 'Hoàn thành'
            ? `Đã hoàn thành chế biến đơn #${order.id} và báo Nhân viên phục vụ!`
            : `Đơn #${order.id} chuyển sang trạng thái "${nextStatus}"`
        );
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleAcceptAllNew = async (ordersList) => {
    if (!ordersList.length) return;
    setAdvancingAll(true);
    try {
      for (const ord of ordersList) {
        await apiPatch(`/api/kitchen/tickets/${ord.id}`, {
          kds_status: 'Đã nhận',
          chef_id: activeProfile.id,
          asst_chef_id: ord.asst_chef_id || '',
        });
      }
      await loadData();
      showToast(`Đã nhận toàn bộ ${ordersList.length} đơn mới vào hàng chờ Bếp!`);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setAdvancingAll(false);
    }
  };

  const handleSubmitKitchenScheduleRequest = async (e) => {
    e.preventDefault();
    setSubmittingReq(true);
    try {
      const type = isHeadChef ? 'Yêu cầu đổi lịch' : 'Đăng ký ca';
      const res = await apiPost('/api/shift-requests', {
        employee_id: activeProfile.id,
        target_date: reqDate,
        shift_name: reqShift,
        request_type: type,
        note:
          reqNote.trim() ||
          (isHeadChef
            ? `${activeProfile.name} (Bếp chính ca cố định) báo Quản lý xin đổi lịch Ca ${reqShift} ngày ${formatShortDate(reqDate)}`
            : `${activeProfile.name} (Bếp phụ) đăng ký làm Ca ${reqShift} ngày ${formatShortDate(reqDate)}`),
      });
      setReqNote('');
      await loadData();
      showToast(res.message || `Đã gửi "${type}" tới Quản lý!`);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmittingReq(false);
    }
  };

  const filterTicket = (o) => {
    if (roleViewFilter === 'MINE') {
      const assignedToMe = o.head_chef_id === activeProfile.id || o.asst_chef_id === activeProfile.id;
      if (!assignedToMe) return false;
    }
    if (roleViewFilter === 'UNASSIGNED') {
      if (o.asst_chef_id) return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchDish = (o.items || []).some((i) => i.menu_item_name.toLowerCase().includes(q));
      return (
        o.id.toLowerCase().includes(q) ||
        (o.table_id || '').toLowerCase().includes(q) ||
        (o.channel || '').toLowerCase().includes(q) ||
        matchDish
      );
    }
    return true;
  };

  const cols = data?.columns || { newOrders: [], acceptedOrders: [], cookingOrders: [], completedOrders: [] };
  const newOrders = cols.newOrders.filter(filterTicket);
  const acceptedOrders = cols.acceptedOrders.filter(filterTicket);
  const cookingOrders = cols.cookingOrders.filter(filterTicket);
  const completedOrders = cols.completedOrders.filter(filterTicket);

  const kpis = data?.kpis || {};
  const navItems = [
    { id: 'kds', label: 'Bảng KDS Bếp', icon: ChefHat },
    { id: 'duty', label: 'Chấm công & Trực ca', icon: Shield },
    { id: 'new', label: 'Đơn mới chờ nhận', icon: Inbox, badge: (kpis.newCount || 0) + (kpis.acceptedCount || 0) },
    { id: 'cooking', label: 'Đang chế biến', icon: Flame, badge: kpis.cookingCount || 0 },
    { id: 'done', label: 'Món hoàn thành', icon: CheckCircle2 },
    { id: 'schedule', label: 'Lịch ca Bếp hôm nay', icon: Calendar },
    {
      id: 'shift_req',
      label: isHeadChef ? 'Yêu cầu đổi lịch' : 'Đăng ký ca Bếp phụ',
      icon: isHeadChef ? RefreshCw : UserPlus,
      badge: shiftRequests.filter((r) => r.status === 'Chờ duyệt').length,
    },
    { id: 'feedback', label: 'Góp ý kiến', icon: MessageSquarePlus },
  ];

  const tabTitles = {
    kds: `Bảng KDS Bếp (${activeProfile.title}: ${activeProfile.name})`,
    duty: `${activeProfile.title} – Chấm công & Trực ca`,
    new: `Đơn mới chờ nhận & Đã nhận (${newOrders.length + acceptedOrders.length} đơn)`,
    cooking: `Đang chế biến tại Bếp (${cookingOrders.length} đơn)`,
    done: `Món hoàn thành (${completedOrders.length} đơn gần nhất)`,
    schedule: 'Lịch ca Bếp hôm nay & Phân ca tuần',
    shift_req: isHeadChef ? 'Yêu cầu đổi lịch Bếp chính' : 'Đăng ký ca làm Bếp phụ',
    feedback: 'Góp ý kiến từ Bếp gửi Chủ quán',
  };

  const tabSubtitles = {
    kds: 'Tổng quan 4 cột KDS (Đơn mới → Đã nhận → Đang chế biến → Hoàn thành), phân công Bếp phụ và theo dõi đơn ưu tiên.',
    duty: 'Check-in / Check-out ca làm, theo dõi lịch sử chấm công và hoàn thành checklist vệ sinh, chuẩn bị & bàn giao ca Bếp.',
    new: 'Tập trung xử lý các đơn mới từ POS gửi xuống: phân công Bếp phụ, bấm Nhận đơn và chuyển sang Đang chế biến.',
    cooking: 'Theo dõi các đơn đang nấu trên bếp cùng thời gian chờ, lưu ý đặc biệt và xác nhận Hoàn thành món để báo Nhân viên.',
    done: 'Danh sách các đơn đã hoàn thành chế biến và thông báo phục vụ gần nhất.',
    schedule: 'Xem danh sách Bếp chính & Bếp phụ trực Ca Sáng / Ca Tối hôm nay và toàn bộ lịch phân ca tuần.',
    shift_req: isHeadChef
      ? 'Bếp chính trực theo ca cố định; gửi yêu cầu đổi lịch lên Quản lý xét duyệt khi có việc đột xuất.'
      : 'Chọn ngày và ca còn trống slot để đăng ký ca làm Bếp phụ và theo dõi trạng thái duyệt từ Quản lý.',
    feedback: 'Gửi góp ý về chất lượng nguyên liệu, thiết bị bếp hoặc quy trình vận hành trực tiếp về Chủ quán.',
  };

  const renderTicketCard = (order, stage) => {
    const waitMins = minutesSince(order.created_at);
    const notes = (order.items || []).filter((i) => i.item_note).map((i) => `${i.menu_item_name}: ${i.item_note}`);
    if (order.note) notes.push(order.note);

    return (
      <div
        key={order.id}
        className="bv-card bv-card-hover rounded-2xl p-3.5 space-y-2 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="font-extrabold text-[12.5px] text-[#123524] whitespace-nowrap">#{order.id}</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold whitespace-nowrap shrink-0 ${
              stage === 'new'
                ? 'bg-blue-100 text-blue-800'
                : stage === 'accepted'
                ? 'bg-amber-100 text-amber-800'
                : stage === 'cooking'
                ? 'bg-orange-500 text-white'
                : 'bg-emerald-600 text-white'
            }`}
          >
            {order.kds_status}
          </span>
        </div>

        <div className="flex items-center justify-between text-[11px] text-gray-600 font-semibold">
          <span>{order.table_id ? `Bàn ${order.table_id}` : order.channel}</span>
          <span className="flex items-center gap-1 text-orange-700 whitespace-nowrap tabular-nums">
            <Clock className="w-3 h-3" /> {stage === 'done' && order.kds_completed_at ? order.kds_completed_at.slice(11, 16) : `${waitMins} phút`}
          </span>
        </div>

        <ul className="space-y-1 border-t border-b border-gray-100 py-1.5">
          {(order.items || []).map((it) => (
            <li key={it.id} className="flex items-start justify-between gap-1.5">
              <span className="font-semibold text-[#143623] leading-snug">• {it.menu_item_name}</span>
              <span className="font-extrabold text-[#0B5B33] shrink-0 whitespace-nowrap tabular-nums">×{it.qty}</span>
            </li>
          ))}
        </ul>

        {(order.head_chef_id || order.asst_chef_id) && (
          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-gray-500">
            {order.head_chef_id && (
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-[#0B5B33] font-semibold">
                Bếp chính: {chefNameById[order.head_chef_id] || order.head_chef_id}
              </span>
            )}
            {order.asst_chef_id && (
              <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 font-semibold">
                Bếp phụ: {chefNameById[order.asst_chef_id] || order.asst_chef_id}
              </span>
            )}
          </div>
        )}

        {notes.length > 0 && (
          <div className="px-2.5 py-1.5 rounded-xl bg-red-50 border border-red-200 text-[11px] text-red-700 font-semibold leading-snug">
            Lưu ý: {notes.join(' • ')}
          </div>
        )}

        {isHeadChef && (stage === 'new' || stage === 'accepted') && (
          <div className="space-y-1 bg-[#FBF9F5] p-2 rounded-xl border border-gray-100">
            <label className="block text-[11px] text-gray-500 font-semibold">Phân công Bếp phụ:</label>
            <select
              value={order.asst_chef_id || ''}
              onChange={(e) => handleAdvanceKds(order, order.kds_status, e.target.value, true)}
              className="w-full font-bold text-xs text-[#0B5B33] bg-white border border-gray-200 rounded-lg px-2 py-1 focus:outline-none focus:border-[#0E6B3C]"
            >
              <option value="">-- Chọn Bếp phụ hỗ trợ --</option>
              {asstChefs.map((ac) => (
                <option key={ac.id} value={ac.id}>
                  {ac.name} ({ac.id})
                </option>
              ))}
            </select>
          </div>
        )}

        {stage === 'new' && (
          <button
            type="button"
            onClick={() => handleAdvanceKds(order, 'Đã nhận')}
            className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-2xs transition-all active:scale-97 cursor-pointer"
          >
            Nhận đơn
          </button>
        )}
        {stage === 'accepted' && (
          <button
            type="button"
            onClick={() => handleAdvanceKds(order, 'Đang chế biến')}
            className="w-full py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold shadow-2xs transition-all active:scale-97 cursor-pointer"
          >
            Bắt đầu chế biến
          </button>
        )}
        {stage === 'cooking' && (
          <button
            type="button"
            onClick={() => handleAdvanceKds(order, 'Hoàn thành')}
            className="bv-btn-primary w-full py-2 rounded-xl text-white font-extrabold cursor-pointer"
          >
            ✓ Hoàn thành món
          </button>
        )}
        {stage === 'done' && (
          <div className="text-[11px] font-bold text-emerald-700 text-center bg-emerald-50/70 rounded-xl py-1">
            ✓ Đã báo Nhân viên phục vụ
          </div>
        )}
      </div>
    );
  };

  const renderKdsFilterBar = (titleText) => (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2 flex-wrap">
        <h2 className="font-extrabold text-[15px] text-[#123524]">{titleText}</h2>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[#0B5B33] text-[10.5px] font-bold">
          <span className="w-2 h-2 rounded-full bg-emerald-500 bv-live-dot" />
          KDS Trực tuyến
        </span>
        <button
          type="button"
          onClick={() => setScope(scope === 'active' ? 'all' : 'active')}
          className="px-2.5 py-0.5 rounded-full bg-white hover:bg-emerald-50 border border-emerald-200 text-[#0B5B33] text-[11px] font-bold transition-colors active:scale-95 cursor-pointer"
        >
          {scope === 'active'
            ? `Phiên hiện tại • Xem tồn đọng (+${data?.backlogKdsCount || 0})`
            : 'Tất cả 30 ngày • Về phiên hiện tại'}
        </button>
      </div>

      <div className="flex items-center gap-1.5">
        {[
          { id: 'ALL', label: 'Tất cả bếp' },
          { id: 'MINE', label: 'Phân công của tôi' },
          { id: 'UNASSIGNED', label: 'Chưa gán Bếp phụ' },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setRoleViewFilter(f.id)}
            className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap transition-all active:scale-95 cursor-pointer ${
              roleViewFilter === f.id
                ? 'bg-gradient-to-r from-[#0E6B3C] to-[#0B5B33] text-white shadow-xs'
                : 'bg-white border border-gray-200 text-gray-700 hover:bg-emerald-50'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>
    </div>
  );

  // Live slot check for the selected date & shift on the shift_req tab
  const selectedShiftObj = useMemo(
    () => weekShifts.find((s) => s.date === reqDate && s.shift_name === reqShift) || null,
    [weekShifts, reqDate, reqShift]
  );
  const openAsstShifts = useMemo(
    () =>
      weekShifts.filter((s) => {
        const alreadyIn = (s.members || []).some((m) => m.employee_id === activeProfile.id);
        const alreadyPending = shiftRequests.some(
          (r) => r.target_date === s.date && r.shift_name === s.shift_name && r.status === 'Chờ duyệt'
        );
        const rem = s.remaining?.asstChef ?? 0;
        return !alreadyIn && !alreadyPending && (isHeadChef || rem > 0);
      }),
    [weekShifts, shiftRequests, activeProfile.id, isHeadChef]
  );

  return (
    <RoleShell
      roleTitle={tabTitles[activeTab] || 'Bảng điều khiển Bếp'}
      roleSubtitle={tabSubtitles[activeTab] || tabSubtitles.kds}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      searchPlaceholder="Tìm mã đơn, tên món, số bàn..."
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
      {/* Clean Single-Row Kitchen Profile Switcher */}
      <div className="mb-4 px-3.5 py-2.5 rounded-2xl bv-card flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-1 rounded-full bg-gradient-to-r from-[#0E6B3C] to-[#0B5B33] text-white font-bold whitespace-nowrap shadow-2xs">
            {activeProfile.title}: {activeProfile.name}
          </span>
          <span className="text-gray-600">
            Quy tắc: <strong>{activeProfile.shift_rule}</strong>
          </span>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {(session?.profiles || []).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectProfile(p)}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold whitespace-nowrap transition-all active:scale-95 cursor-pointer ${
                p.id === activeProfile.id
                  ? 'bg-emerald-100 border-emerald-400 text-[#0B5B33] shadow-2xs'
                  : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-emerald-50/50 hover:border-emerald-200'
              }`}
            >
              {p.name.split(' ').slice(-2).join(' ')} ({p.title})
            </button>
          ))}
        </div>
      </div>

      {/* 4 Interactive KPI Cards on KDS tabs (click to jump directly to each focused tab) */}
      {['kds', 'new', 'cooking', 'done'].includes(activeTab) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 mb-5">
          <div
            onClick={() => setActiveTab('new')}
            className={`bv-kpi bg-gradient-to-br from-[#EEF8F2] to-white border rounded-2xl p-3.5 flex items-center gap-3 cursor-pointer transition-all ${
              activeTab === 'new' ? 'border-[#0B5B33] ring-2 ring-[#0E6B3C]/20' : 'border-emerald-200/80'
            }`}
          >
            <div className="w-10 h-10 rounded-xl bg-white text-[#0E6B3C] flex items-center justify-center shadow-xs ring-1 ring-emerald-100 shrink-0">
              <Inbox className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-semibold text-[#486353]">Đơn mới & Đã nhận</div>
              <div className="text-xl font-extrabold text-[#113522] whitespace-nowrap tabular-nums">
                {(kpis.newCount || 0) + (kpis.acceptedCount || 0)} đơn
              </div>
            </div>
          </div>

          <div
            onClick={() => setActiveTab('cooking')}
            className={`bv-kpi bg-gradient-to-br from-[#FFF7ED] to-white border rounded-2xl p-3.5 flex items-center gap-3 cursor-pointer transition-all ${
              activeTab === 'cooking' ? 'border-orange-500 ring-2 ring-orange-300/30' : 'border-orange-200/80'
            }`}
          >
            <div className="w-10 h-10 rounded-xl bg-white text-orange-600 flex items-center justify-center shadow-xs ring-1 ring-orange-100 shrink-0">
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-semibold text-[#7A4E2D]">Đang chế biến</div>
              <div className="text-xl font-extrabold text-[#113522] whitespace-nowrap tabular-nums">
                {kpis.cookingCount || 0} đơn
              </div>
            </div>
          </div>

          <div
            onClick={() => setActiveTab('done')}
            className={`bv-kpi bg-gradient-to-br from-[#EEF8F2] to-white border rounded-2xl p-3.5 flex items-center gap-3 cursor-pointer transition-all ${
              activeTab === 'done' ? 'border-[#0B5B33] ring-2 ring-[#0E6B3C]/20' : 'border-emerald-200/80'
            }`}
          >
            <div className="w-10 h-10 rounded-xl bg-white text-[#0E6B3C] flex items-center justify-center shadow-xs ring-1 ring-emerald-100 shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-semibold text-[#486353]">Món hoàn thành trong ngày</div>
              <div className="text-xl font-extrabold text-[#113522] whitespace-nowrap tabular-nums">
                {kpis.completedDishesToday || 0} món
              </div>
            </div>
          </div>

          <div
            onClick={() => setActiveTab('kds')}
            className={`bv-kpi bg-gradient-to-br from-[#FFF8F1] to-white border rounded-2xl p-3.5 flex items-center gap-3 cursor-pointer transition-all ${
              activeTab === 'kds' ? 'border-amber-500 ring-2 ring-amber-300/30' : 'border-amber-200/80'
            }`}
          >
            <div className="w-10 h-10 rounded-xl bg-white text-amber-600 flex items-center justify-center shadow-xs ring-1 ring-amber-100 shrink-0">
              <Star className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-semibold text-[#6E512B]">Ghi chú đặc biệt</div>
              <div className="text-xl font-extrabold text-[#113522] whitespace-nowrap tabular-nums">
                {kpis.specialNotesCount || 0} lưu ý
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: FULL 4-COLUMN KDS KANBAN */}
      {activeTab === 'kds' && (
        <div className="space-y-5">
          {renderKdsFilterBar('KDS – Luồng chế biến (Đơn mới → Đã nhận → Đang chế biến → Hoàn thành)')}

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5 items-start">
            <div className="rounded-3xl bg-gradient-to-b from-[#EBF5FF] to-[#F5FAFF] border border-blue-200/90 p-3 space-y-2.5 shadow-2xs">
              <div className="font-extrabold text-sm text-blue-900 flex items-center justify-between px-1">
                <span>Đơn mới ({newOrders.length})</span>
                <span className={`w-2.5 h-2.5 rounded-full bg-blue-600 ${newOrders.length > 0 ? 'bv-alert-dot' : ''}`} />
              </div>
              <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-0.5">
                {newOrders.length === 0 ? (
                  <div className="py-6 text-center text-xs text-blue-700/60">Không có đơn mới</div>
                ) : (
                  newOrders.map((o) => renderTicketCard(o, 'new'))
                )}
              </div>
            </div>

            <div className="rounded-3xl bg-gradient-to-b from-[#FFF9E6] to-[#FFFDF5] border border-amber-200/90 p-3 space-y-2.5 shadow-2xs">
              <div className="font-extrabold text-sm text-amber-900 flex items-center justify-between px-1">
                <span>Đã nhận ({acceptedOrders.length})</span>
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              </div>
              <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-0.5">
                {acceptedOrders.length === 0 ? (
                  <div className="py-6 text-center text-xs text-amber-800/60">Trống</div>
                ) : (
                  acceptedOrders.map((o) => renderTicketCard(o, 'accepted'))
                )}
              </div>
            </div>

            <div className="rounded-3xl bg-gradient-to-b from-[#FFF1E6] to-[#FFF9F4] border border-orange-200/90 p-3 space-y-2.5 shadow-2xs">
              <div className="font-extrabold text-sm text-orange-950 flex items-center justify-between px-1">
                <span className="flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-orange-600" /> Đang chế biến ({cookingOrders.length})
                </span>
                <span className={`w-2.5 h-2.5 rounded-full bg-orange-600 ${cookingOrders.length > 0 ? 'bv-alert-dot' : ''}`} />
              </div>
              <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-0.5">
                {cookingOrders.length === 0 ? (
                  <div className="py-6 text-center text-xs text-orange-800/60">Bếp đang trống</div>
                ) : (
                  cookingOrders.map((o) => renderTicketCard(o, 'cooking'))
                )}
              </div>
            </div>

            <div className="rounded-3xl bg-gradient-to-b from-[#EAF8EF] to-[#F5FCF7] border border-emerald-200/90 p-3 space-y-2.5 shadow-2xs">
              <div className="font-extrabold text-sm text-emerald-950 flex items-center justify-between px-1">
                <span>Hoàn thành ({completedOrders.length})</span>
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 bv-live-dot" />
              </div>
              <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-0.5">
                {completedOrders.length === 0 ? (
                  <div className="py-6 text-center text-xs text-emerald-800/60">Chưa có đơn hoàn thành</div>
                ) : (
                  completedOrders.map((o) => renderTicketCard(o, 'done'))
                )}
              </div>
            </div>
          </div>

          {/* Bottom Row */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <div className="xl:col-span-7 bv-card rounded-3xl p-4.5">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="font-extrabold text-sm text-[#123524]">
                  Lịch ca Bếp hôm nay (Bếp chính cố định • Bếp phụ đăng ký ca)
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('schedule')}
                  className="text-xs font-bold text-[#0E6B3C] hover:underline whitespace-nowrap cursor-pointer"
                >
                  Xem lịch tuần →
                </button>
              </div>
              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                {['Sáng', 'Tối'].map((sName) => {
                  const members = (data?.todayShifts || []).filter((m) => m.shift_name === sName);
                  const head = members.filter((m) => m.position === 'Bếp chính');
                  const assts = members.filter((m) => m.position === 'Bếp phụ');
                  return (
                    <div key={sName} className="p-3.5 rounded-2xl bg-[#FBF9F5] border border-[#E8E2D5] space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-[#0B5B33] whitespace-nowrap">
                          Ca {sName} ({sName === 'Sáng' ? '07:00–15:00' : '15:00–23:00'})
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold whitespace-nowrap">
                          {head.length > 0 ? 'Đủ định biên' : 'Thiếu Bếp chính'}
                        </span>
                      </div>
                      <div>
                        <span className="text-gray-500">Bếp chính: </span>
                        <strong>{head.map((h) => h.employee_name).join(', ') || 'Chưa phân công'}</strong>
                      </div>
                      <div>
                        <span className="text-gray-500">Bếp phụ: </span>
                        <strong>{assts.map((a) => a.employee_name).join(', ') || 'Chưa phân công'}</strong>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="xl:col-span-5 bv-card rounded-3xl p-4.5">
              <h3 className="font-extrabold text-sm text-[#123524] flex items-center gap-1.5 mb-3">
                <AlertTriangle className="w-4 h-4 text-orange-600" />
                Đơn ưu tiên cần chế biến sớm
              </h3>
              <div className="space-y-2 text-xs">
                {[...cookingOrders, ...newOrders].length === 0 ? (
                  <div className="py-5 text-center text-gray-400">Hiện không có đơn chờ xử lý.</div>
                ) : (
                  [...cookingOrders, ...newOrders].slice(0, 3).map((o) => (
                    <div key={o.id} className="p-2.5 rounded-xl bg-[#FFF6F2] border border-orange-200 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-[#143623] truncate">
                          #{o.id} – {o.table_id ? `Bàn ${o.table_id}` : o.channel}
                        </div>
                        <div className="text-[11px] text-gray-600 truncate">
                          {(o.items || []).map((i) => i.menu_item_name).join(', ')}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-bold text-[11px] whitespace-nowrap shrink-0 tabular-nums">
                        {minutesSince(o.created_at)}p
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FOCUSED NEW & ACCEPTED ORDERS VIEW */}
      {activeTab === 'new' && (
        <div className="space-y-5">
          {renderKdsFilterBar('Hàng chờ tiếp nhận đơn từ POS')}

          <div className="grid lg:grid-cols-2 gap-5 items-start">
            {/* Column A: Brand New Orders */}
            <div className="rounded-3xl bg-gradient-to-b from-[#EBF5FF] to-[#F7FBFF] border border-blue-200/90 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="font-extrabold text-[15px] text-blue-950 flex items-center gap-2">
                  <Inbox className="w-4 h-4 text-blue-600" />
                  <span>Đơn mới chờ nhận ({newOrders.length})</span>
                </div>
                {newOrders.length > 0 && (
                  <button
                    type="button"
                    disabled={advancingAll}
                    onClick={() => handleAcceptAllNew(newOrders)}
                    className="px-3 py-1 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {advancingAll ? 'Đang nhận...' : `Nhận tất cả (${newOrders.length})`}
                  </button>
                )}
              </div>

              {newOrders.length === 0 ? (
                <div className="py-12 text-center text-xs text-blue-800/60 bg-white/70 rounded-2xl border border-blue-100">
                  Không có đơn mới chờ nhận.
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 gap-3">
                  {newOrders.map((o) => renderTicketCard(o, 'new'))}
                </div>
              )}
            </div>

            {/* Column B: Accepted & Ready to Cook */}
            <div className="rounded-3xl bg-gradient-to-b from-[#FFF9E6] to-[#FFFDF7] border border-amber-200/90 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="font-extrabold text-[15px] text-amber-950 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-600" />
                  <span>Đã nhận – Chờ bắt đầu chế biến ({acceptedOrders.length})</span>
                </div>
              </div>

              {acceptedOrders.length === 0 ? (
                <div className="py-12 text-center text-xs text-amber-800/60 bg-white/70 rounded-2xl border border-amber-100">
                  Chưa có đơn nào ở trạng thái Đã nhận.
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 gap-3">
                  {acceptedOrders.map((o) => renderTicketCard(o, 'accepted'))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: FOCUSED COOKING STATION VIEW */}
      {activeTab === 'cooking' && (
        <div className="space-y-4">
          {renderKdsFilterBar(`Trạm chế biến – Đơn đang nấu (${cookingOrders.length} đơn)`)}

          {cookingOrders.length === 0 ? (
            <div className="bv-card rounded-3xl p-12 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-orange-50 text-orange-500 flex items-center justify-center mx-auto">
                <Flame className="w-6 h-6" />
              </div>
              <div className="font-extrabold text-sm text-[#123524]">Hiện không có đơn nào đang chế biến</div>
              <p className="text-xs text-gray-500">
                Kiểm tra mục Đơn mới chờ nhận hoặc chuyển sang xem toàn bộ Bảng KDS Bếp.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('new')}
                className="bv-btn-primary px-4 py-2 rounded-xl text-white text-xs font-extrabold cursor-pointer"
              >
                Xem Đơn mới chờ nhận ({newOrders.length + acceptedOrders.length})
              </button>
            </div>
          ) : (
            <div className="rounded-3xl bg-gradient-to-b from-[#FFF1E6] to-[#FFFBF7] border border-orange-200/90 p-4">
              <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
                {cookingOrders.map((o) => renderTicketCard(o, 'cooking'))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: FOCUSED COMPLETED DISHES VIEW */}
      {activeTab === 'done' && (
        <div className="space-y-4">
          {renderKdsFilterBar(`Món đã hoàn thành & báo phục vụ (${completedOrders.length} đơn gần nhất)`)}

          {completedOrders.length === 0 ? (
            <div className="bv-card rounded-3xl p-12 text-center text-xs text-gray-400">
              Chưa có đơn hoàn thành nào phù hợp bộ lọc hiện tại.
            </div>
          ) : (
            <div className="rounded-3xl bg-gradient-to-b from-[#EAF8EF] to-[#F7FDF9] border border-emerald-200/90 p-4">
              <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
                {completedOrders.map((o) => renderTicketCard(o, 'done'))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: TODAY'S KITCHEN SHIFTS + WEEKLY SCHEDULE */}
      {activeTab === 'schedule' && (
        <div className="space-y-5">
          {/* Today's Kitchen Shift Roster */}
          <div className="bv-card rounded-3xl p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-extrabold text-[15px] text-[#123524]">
                  Lịch trực Bếp hôm nay (07/12/2026)
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Quy định bắt buộc: tối thiểu 1 Bếp chính/ca • Tối đa 4 Bếp phụ/ca.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('shift_req')}
                className="bv-btn-primary px-3.5 py-2 rounded-xl text-white text-xs font-extrabold cursor-pointer whitespace-nowrap"
              >
                {isHeadChef ? 'Gửi yêu cầu đổi lịch →' : 'Đăng ký ca Bếp phụ →'}
              </button>
            </div>

            <div className="grid md:grid-cols-2 gap-4 text-xs">
              {['Sáng', 'Tối'].map((sName) => {
                const members = (data?.todayShifts || []).filter((m) => m.shift_name === sName);
                const head = members.filter((m) => m.position === 'Bếp chính');
                const assts = members.filter((m) => m.position === 'Bếp phụ');
                const isMeInShift = members.some((m) => m.employee_id === activeProfile.id);
                return (
                  <div
                    key={sName}
                    className={`p-4 rounded-2xl border space-y-2.5 ${
                      isMeInShift
                        ? 'bg-[#EEF8F2] border-emerald-300 shadow-2xs'
                        : 'bg-[#FBF9F5] border-[#E8E2D5]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-extrabold text-sm text-[#0B5B33]">
                        Ca {sName} ({sName === 'Sáng' ? '07:00 – 15:00' : '15:00 – 23:00'})
                      </span>
                      <div className="flex items-center gap-1.5">
                        {isMeInShift && (
                          <span className="px-2 py-0.5 rounded-full bg-[#0B5B33] text-white text-[11px] font-extrabold">
                            Bạn trực ca này
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            head.length > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {head.length > 0 ? '✓ Đủ định biên' : 'Thiếu Bếp chính'}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-1 border-t border-black/5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-gray-500 font-semibold w-20 shrink-0">Bếp chính:</span>
                        {head.length === 0 ? (
                          <span className="text-rose-600 font-bold">Chưa có</span>
                        ) : (
                          head.map((h) => (
                            <span
                              key={h.employee_id}
                              className={`px-2 py-0.5 rounded-lg font-bold ${
                                h.employee_id === activeProfile.id
                                  ? 'bg-[#0B5B33] text-white'
                                  : 'bg-white border border-emerald-200 text-[#123524]'
                              }`}
                            >
                              {h.employee_name}
                            </span>
                          ))
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-gray-500 font-semibold w-20 shrink-0">Bếp phụ:</span>
                        {assts.length === 0 ? (
                          <span className="text-gray-400">Chưa có</span>
                        ) : (
                          assts.map((a) => (
                            <span
                              key={a.employee_id}
                              className={`px-2 py-0.5 rounded-lg font-bold ${
                                a.employee_id === activeProfile.id
                                  ? 'bg-[#0B5B33] text-white'
                                  : 'bg-white border border-[#E4DDD0] text-[#143623]'
                              }`}
                            >
                              {a.employee_name}
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Full Weekly Kitchen Calendar */}
          <WeeklyShiftCalendar
            employeeId={activeProfile.id}
            employeeName={activeProfile.name}
            employeeTitle={activeProfile.title || 'Bếp phụ'}
            onRequestCreated={loadData}
            showToast={showToast}
          />
        </div>
      )}

      {/* TAB 6: DEDICATED SHIFT REGISTRATION (BẾP PHỤ) / SCHEDULE SWAP REQUEST (BẾP CHÍNH) */}
      {activeTab === 'shift_req' && (() => {
        const alreadyAssignedSel = (selectedShiftObj?.members || []).some((m) => m.employee_id === activeProfile.id);
        const alreadyPendingSel = shiftRequests.some(
          (r) => r.target_date === reqDate && r.shift_name === reqShift && r.status === 'Chờ duyệt'
        );
        const remAsstSlot = selectedShiftObj?.remaining?.asstChef ?? 4;
        const maxAsstSlot = selectedShiftObj?.max_asst_chef ?? 4;
        const usedAsstSlot = selectedShiftObj?.counts?.asstChefCount ?? 0;

        const reqCounts = {
          ALL: shiftRequests.length,
          'Chờ duyệt': shiftRequests.filter((r) => r.status === 'Chờ duyệt').length,
          'Đã duyệt': shiftRequests.filter((r) => r.status === 'Đã duyệt').length,
          'Từ chối': shiftRequests.filter((r) => r.status === 'Từ chối').length,
        };
        const visibleReqs = shiftRequests.filter((r) => reqStatusFilter === 'ALL' || r.status === reqStatusFilter);

        return (
          <div className="grid lg:grid-cols-12 gap-5 items-start">
            {/* Left: Registration / Swap Request Form */}
            <form
              onSubmit={handleSubmitKitchenScheduleRequest}
              className="lg:col-span-5 bv-card rounded-3xl p-5 space-y-3.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-extrabold text-[15px] text-[#123524] flex items-center gap-1.5">
                  {isHeadChef ? (
                    <RefreshCw className="w-4 h-4 text-[#0E6B3C]" />
                  ) : (
                    <UserPlus className="w-4 h-4 text-[#0E6B3C]" />
                  )}
                  <span>{isHeadChef ? 'Gửi yêu cầu đổi lịch Bếp chính' : 'Đăng ký ca làm Bếp phụ'}</span>
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[#0B5B33] font-bold text-[10.5px]">
                  {activeProfile.title}
                </span>
              </div>

              <div className="p-3 rounded-2xl bg-[#F6FBF8] border border-emerald-200/80 text-[11.5px] text-[#143623] space-y-1">
                <div>
                  Nhân sự gửi yêu cầu: <strong className="text-[#0B5B33]">{activeProfile.name}</strong> ({activeProfile.id})
                </div>
                <div className="text-gray-600">
                  {isHeadChef
                    ? 'Bếp chính có lịch trực cố định. Yêu cầu đổi lịch sẽ được gửi trực tiếp sang mục Duyệt đăng ký ca của Quản lý.'
                    : 'Chọn ngày & ca còn slot bên dưới để đăng ký. Quản lý duyệt xong hệ thống tự động xếp bạn vào lịch Bếp.'}
                </div>
              </div>

              {/* Quick-pick open shifts in the current week */}
              {openAsstShifts.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-[#486353]">
                    {isHeadChef ? 'Chọn nhanh ca trong tuần:' : 'Ca Bếp phụ còn trống slot (nhấn chọn nhanh):'}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {openAsstShifts.slice(0, 6).map((sh) => {
                      const active = sh.date === reqDate && sh.shift_name === reqShift;
                      return (
                        <button
                          key={sh.id}
                          type="button"
                          onClick={() => {
                            setReqDate(sh.date);
                            setReqShift(sh.shift_name);
                          }}
                          className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold transition-all cursor-pointer tabular-nums ${
                            active
                              ? 'bg-[#0B5B33] text-white border-[#0B5B33]'
                              : 'bg-[#FBF9F5] text-[#284534] border-[#E4DDD0] hover:bg-emerald-50 hover:border-emerald-300'
                          }`}
                        >
                          {formatShortDate(sh.date).slice(0, 5)} • Ca {sh.shift_name}
                          {!isHeadChef && ` (${sh.remaining?.asstChef ?? 0} slot)`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-[#486353] mb-1">Ngày làm việc *</label>
                  <input
                    type="date"
                    value={reqDate}
                    onChange={(e) => setReqDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-bold text-[#143623] tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#486353] mb-1">Ca làm *</label>
                  <select
                    value={reqShift}
                    onChange={(e) => setReqShift(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-bold text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
                  >
                    <option value="Sáng">Ca Sáng (07:00–15:00)</option>
                    <option value="Tối">Ca Tối (15:00–23:00)</option>
                  </select>
                </div>
              </div>

              {/* Live slot status banner for chosen date + shift */}
              {selectedShiftObj && (
                <div
                  className={`p-2.5 rounded-xl border text-[11.5px] font-semibold ${
                    alreadyAssignedSel && !isHeadChef
                      ? 'bg-emerald-50 border-emerald-200 text-[#0B5B33]'
                      : alreadyPendingSel
                      ? 'bg-amber-50 border-amber-200 text-amber-800'
                      : !isHeadChef && remAsstSlot <= 0
                      ? 'bg-rose-50 border-rose-200 text-rose-700'
                      : 'bg-[#FBF9F5] border-[#E6E0D3] text-[#284534]'
                  }`}
                >
                  {alreadyAssignedSel && !isHeadChef
                    ? `✓ Bạn đã được phân công trong Ca ${reqShift} ngày ${formatShortDate(reqDate)}.`
                    : alreadyPendingSel
                    ? `⏳ Bạn đã gửi yêu cầu Ca ${reqShift} ngày ${formatShortDate(reqDate)} và đang chờ Quản lý duyệt.`
                    : !isHeadChef
                    ? remAsstSlot > 0
                      ? `Ca ${reqShift} (${formatShortDate(reqDate)}): Hiện có ${usedAsstSlot}/${maxAsstSlot} Bếp phụ • Còn trống ${remAsstSlot} slot.`
                      : `Hết slot Bếp phụ (${usedAsstSlot}/${maxAsstSlot}) cho Ca ${reqShift} ngày ${formatShortDate(reqDate)}. Vui lòng chọn ca khác.`
                    : `Ca ${reqShift} (${formatShortDate(reqDate)}): Có thể gửi yêu cầu đổi lịch tới Quản lý.`}
                </div>
              )}

              <div>
                <label className="block font-bold text-[#486353] mb-1">Ghi chú gửi Quản lý</label>
                <textarea
                  rows={3}
                  value={reqNote}
                  onChange={(e) => setReqNote(e.target.value)}
                  placeholder={
                    isHeadChef
                      ? 'VD: Xin đổi sang Ca Tối do có việc gia đình buổi sáng...'
                      : 'VD: Xin đăng ký tăng cường phụ bếp ca cao điểm cuối tuần...'
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
                />
              </div>

              <button
                type="submit"
                disabled={submittingReq || (!isHeadChef && (alreadyAssignedSel || alreadyPendingSel || remAsstSlot <= 0))}
                className="bv-btn-primary w-full py-2.5 rounded-xl text-white font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>
                  {submittingReq
                    ? 'Đang gửi yêu cầu...'
                    : isHeadChef
                    ? 'Gửi yêu cầu đổi lịch tới Quản lý'
                    : 'Gửi đăng ký ca Bếp phụ'}
                </span>
              </button>
            </form>

            {/* Right: My Shift Requests History */}
            <div className="lg:col-span-7 bv-card rounded-3xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-extrabold text-[15px] text-[#123524]">
                  Lịch sử yêu cầu của {activeProfile.name}
                </h2>
                <div className="flex flex-wrap items-center gap-1 bg-[#F5F2EB] p-1 rounded-2xl border border-[#E6E0D3] text-xs">
                  {['ALL', 'Chờ duyệt', 'Đã duyệt', 'Từ chối'].map((st) => {
                    const active = reqStatusFilter === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setReqStatusFilter(st)}
                        className={`inline-flex items-center px-3 py-1 rounded-xl font-bold transition-all cursor-pointer whitespace-nowrap ${
                          active ? 'bg-[#0B5B33] text-white shadow-2xs' : 'text-[#3B5244] hover:bg-white'
                        }`}
                      >
                        <span>{st === 'ALL' ? 'Tất cả' : st}</span>
                        <sup
                          className={`ml-[2px] -top-[0.55em] text-[11px] font-extrabold leading-none tabular-nums ${
                            active ? 'text-[#FDE047]' : 'text-[#0E6B3C]'
                          }`}
                        >
                          {reqCounts[st]}
                        </sup>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5 text-xs">
                {visibleReqs.length === 0 ? (
                  <div className="py-10 text-center text-gray-400">
                    Chưa có yêu cầu đăng ký / đổi ca nào cho hồ sơ này.
                  </div>
                ) : (
                  visibleReqs.map((r) => {
                    const isPending = r.status === 'Chờ duyệt';
                    const isApproved = r.status === 'Đã duyệt';
                    return (
                      <div
                        key={r.id}
                        className={`p-3.5 rounded-2xl border space-y-1.5 ${
                          isPending
                            ? 'bg-[#FFFDF8] border-amber-200'
                            : isApproved
                            ? 'bg-[#F6FBF8] border-emerald-200'
                            : 'bg-rose-50/40 border-rose-200'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md bg-[#123524] text-white font-mono font-bold text-[10.5px]">
                              {r.id}
                            </span>
                            <span className="font-extrabold text-[#123524] tabular-nums">
                              {formatShortDate(r.target_date)} • Ca {r.shift_name} ({r.shift_name === 'Sáng' ? '07:00–15:00' : '15:00–23:00'})
                            </span>
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${
                              isPending
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : isApproved
                                ? 'bg-emerald-100 text-[#0B5B33] border-emerald-200'
                                : 'bg-rose-100 text-rose-700 border-rose-200'
                            }`}
                          >
                            {r.status}
                          </span>
                        </div>
                        <div className="text-[#3C5345]">{r.note || r.request_type}</div>
                        <div className="flex items-center justify-between text-[10.5px] text-gray-400 pt-1 border-t border-black/5">
                          <span>Loại: <strong className="text-gray-600">{r.request_type}</strong></span>
                          <span className="tabular-nums">Gửi lúc: {r.created_at}</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* TAB: DUTY & ATTENDANCE */}
      {activeTab === 'duty' && (
        <ShiftDutyWorkspace
          employeeId={activeProfile.id}
          employeeName={activeProfile.name}
          employeeTitle={activeProfile.title}
          onOpenSchedule={() => setActiveTab('schedule')}
          onOpenFeedback={() => setActiveTab('feedback')}
          showToast={showToast}
        />
      )}

      {/* TAB 7: FEEDBACK TO OWNER */}
      {activeTab === 'feedback' && (
        <FeedbackWorkspace
          senderRole="KITCHEN"
          senderId={activeProfile.id}
          senderName={`${activeProfile.name} (${activeProfile.title})`}
          showToast={showToast}
        />
      )}
    </RoleShell>
  );
}
