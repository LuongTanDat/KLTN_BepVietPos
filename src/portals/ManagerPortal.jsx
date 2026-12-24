import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Home,
  Layers,
  LayoutGrid,
  Lightbulb,
  MessageSquarePlus,
  Moon,
  Package,
  Plus,
  Printer,
  RotateCcw,
  Send,
  Shield,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Sun,
  Trash2,
  Truck,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { DishImageUploader, DonutChart, FormattedNumberInput, InfoHelpTip, RoleShell } from '../components/SharedUI';
import FeedbackWorkspace from '../components/FeedbackWorkspace';
import AttendanceBoard from '../components/AttendanceBoard';
import ShiftDutyWorkspace from '../components/ShiftDutyWorkspace';
import WeeklyShiftCalendar from '../components/WeeklyShiftCalendar';
import {
  apiDelete,
  apiGet,
  apiPatch,
  apiPost,
  apiPut,
  formatNumber,
  formatShortDate,
  formatVND,
  minutesSince,
} from '../lib/api';

const TODAY_DEMO_DATE = '2026-12-07';
const WEEKDAY_FULL = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

function parseIsoUtc(dateStr) {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return new Date(Date.UTC(2026, 11, 7));
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}
function toIsoUtc(d) {
  return d.toISOString().slice(0, 10);
}
function getMondayIso(dateStr) {
  const d = parseIsoUtc(dateStr);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return toIsoUtc(d);
}
function addDaysIso(dateStr, days) {
  const d = parseIsoUtc(dateStr);
  d.setUTCDate(d.getUTCDate() + days);
  return toIsoUtc(d);
}
function weekdayFull(dateStr) {
  return WEEKDAY_FULL[parseIsoUtc(dateStr).getUTCDay()] || '';
}

export default function ManagerPortal({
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
  const [activeTab, setActiveTab] = useState('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [data, setData] = useState(null);
  const [anchorDate, setAnchorDate] = useState(TODAY_DEMO_DATE);
  const [shiftFilter, setShiftFilter] = useState('ALL'); // ALL | OPEN | PENDING
  const weekStart = useMemo(() => getMondayIso(anchorDate), [anchorDate]);
  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysIso(weekStart, i)),
    [weekStart]
  );
  const weekRange = useMemo(() => ({ from: weekDates[0], to: weekDates[6] }), [weekDates]);
  const [shifts, setShifts] = useState([]);
  const [editingShift, setEditingShift] = useState(null);
  const [assignEmpId, setAssignEmpId] = useState('NV003');

  const [editingDish, setEditingDish] = useState(null);
  const [menuCatFilter, setMenuCatFilter] = useState('ALL');
  const [dishForm, setDishForm] = useState({
    name: '',
    category: 'Món chính',
    region: 'Miền Nam',
    price: 55000,
    cost: 24000,
    status: 'Đang bán',
    description: '',
    image_url: '/images/dishes/MC01.png',
  });

  const [poSupplierId, setPoSupplierId] = useState('NCC001');
  const [poMethod, setPoMethod] = useState('Chuyển khoản');
  const [poNote, setPoNote] = useState('Đặt mua thực phẩm bổ sung theo dự báo tiêu thụ 7 ngày');
  const [poItems, setPoItems] = useState([]);

  const [propForm, setPropForm] = useState({
    category: 'Tuyển thêm nhân sự',
    title: '',
    details: '',
    priority: 'Bình thường',
    estimated_budget: '',
    target_employee: '',
    expected_date: '2026-12-15',
  });
  const [submittingProp, setSubmittingProp] = useState(false);
  const [propStatusFilter, setPropStatusFilter] = useState('ALL');
  const [floorZoneFilter, setFloorZoneFilter] = useState('ALL');

  const loadData = async () => {
    try {
      const [ov, shRes] = await Promise.all([
        apiGet('/api/manager/overview'),
        apiGet(`/api/shifts?from=${weekRange.from}&to=${weekRange.to}`),
      ]);
      setData(ov);
      setShifts(shRes.shifts || []);
      if (onRefreshBootstrap) onRefreshBootstrap();
      if (editingShift) {
        const updatedShift = (shRes.shifts || []).find((s) => s.id === editingShift.id);
        if (updatedShift) setEditingShift(updatedShift);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  useEffect(() => {
    loadData();
  }, [weekRange.from, weekRange.to]);

  const employees = useMemo(
    () => (bootstrap?.employees || []).filter((e) => e.role_code !== 'OWNER'),
    [bootstrap]
  );
  const menu = bootstrap?.menu || [];
  const suppliers = bootstrap?.suppliers || [];
  const ingredients = data?.ingredients || [];

  const handleApproveRejectRequest = async (reqId, status) => {
    try {
      const res = await apiPatch(`/api/shift-requests/${reqId}`, { status, approver_id: 'NV002' });
      await loadData();
      showToast(res.message || (status === 'Đã duyệt' ? 'Đăng Ký Thành Công!' : `Đã cập nhật trạng thái "${status}" cho yêu cầu ${reqId}!`));
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSaveShiftLimits = async (e) => {
    e.preventDefault();
    if (!editingShift) return;
    try {
      await apiPatch(`/api/shifts/${editingShift.id}`, {
        max_staff: editingShift.max_staff,
        max_head_chef: editingShift.max_head_chef,
        max_asst_chef: editingShift.max_asst_chef,
        max_cashier: editingShift.max_cashier,
        max_manager: editingShift.max_manager,
        max_security: editingShift.max_security,
        max_janitor: editingShift.max_janitor,
      });
      await loadData();
      showToast(`Đã lưu cấu hình giới hạn slot cho ca ${editingShift.id}!`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleAssignToShift = async () => {
    if (!editingShift || !assignEmpId) return;
    try {
      await apiPost(`/api/shifts/${editingShift.id}/assign`, { employee_id: assignEmpId });
      await loadData();
      showToast('Đã thêm nhân sự vào ca làm!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRemoveFromShift = async (empId) => {
    if (!editingShift) return;
    try {
      await apiDelete(`/api/shifts/${editingShift.id}/assign/${empId}`);
      await loadData();
      showToast('Đã gỡ nhân sự khỏi ca làm!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  useEffect(() => {
    const onEsc = (e) => {
      if (e.key === 'Escape') {
        if (editingShift) setEditingShift(null);
        else if (editingDish) setEditingDish(null);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [editingShift, editingDish]);

  const openEditDish = (dish = null) => {
    if (dish) {
      setEditingDish(dish);
      setDishForm({
        name: dish.name,
        category: dish.category,
        region: dish.region,
        price: dish.price,
        cost: dish.cost,
        status: dish.status,
        description: dish.description || '',
        image_url: dish.image_url || '/images/dishes/MC01.png',
      });
    } else {
      setEditingDish({ isNew: true });
      setDishForm({
        name: '',
        category: 'Món chính',
        region: 'Miền Nam',
        price: 50000,
        cost: 22000,
        status: 'Đang bán',
        description: '',
        image_url: '/images/dishes/MC01.png',
      });
    }
  };

  const handleSaveDish = async (e) => {
    e.preventDefault();
    try {
      if (editingDish?.isNew) {
        await apiPost('/api/menu', dishForm);
        showToast(`Đã thêm món "${dishForm.name}" vào thực đơn Bếp Việt!`);
      } else {
        await apiPut(`/api/menu/${editingDish.id}`, dishForm);
        showToast(`Đã cập nhật món "${dishForm.name}"!`);
      }
      setEditingDish(null);
      onRefreshBootstrap && onRefreshBootstrap();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const autoFillForecastPO = () => {
    const candidates = ingredients
      .filter((i) => i.supplier_id === poSupplierId && i.forecast_7d_need > i.current_stock)
      .slice(0, 8)
      .map((i) => ({
        ingredient_id: i.id,
        name: i.name,
        unit: i.unit,
        unit_cost: i.unit_cost,
        qty: Math.max(100, Math.ceil(i.forecast_7d_need - i.current_stock)),
      }));
    if (candidates.length === 0) {
      const fallback = ingredients
        .filter((i) => i.supplier_id === poSupplierId)
        .slice(0, 5)
        .map((i) => ({
          ingredient_id: i.id,
          name: i.name,
          unit: i.unit,
          unit_cost: i.unit_cost,
          qty: Math.max(500, Math.round(i.min_stock || 500)),
        }));
      setPoItems(fallback);
    } else {
      setPoItems(candidates);
    }
    showToast('Đã tự động tính lượng đặt mua theo dự báo tiêu thụ 7 ngày!');
  };

  const handleSubmitPO = async (e) => {
    e.preventDefault();
    if (!poItems.length) {
      showToast('Hãy thêm nguyên liệu vào phiếu đặt hàng!', 'error');
      return;
    }
    try {
      const res = await apiPost('/api/purchase-orders', {
        supplier_id: poSupplierId,
        payment_method: poMethod,
        created_by: 'Quản lý',
        receive_immediately: true,
        note: poNote,
        items: poItems,
      });
      setPoItems([]);
      await loadData();
      showToast(`Đã tạo phiếu đặt & nhập kho #${res.purchaseOrder.id} (${formatVND(res.purchaseOrder.total_amount)})!`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSubmitProposal = async (e) => {
    e.preventDefault();
    if (!propForm.title.trim() || !propForm.details.trim()) {
      showToast('Vui lòng nhập đầy đủ tiêu đề và nội dung đề xuất.', 'error');
      return;
    }
    setSubmittingProp(true);
    try {
      const creator = session?.activeProfile
        ? `${session.activeProfile.name} (${session.activeProfile.title})`
        : 'Trần Thu Hà (Quản lý)';
      const res = await apiPost('/api/proposals', {
        ...propForm,
        estimated_budget: Number(propForm.estimated_budget || 0),
        created_by: creator,
      });
      setPropForm({
        category: propForm.category,
        title: '',
        details: '',
        priority: 'Bình thường',
        estimated_budget: '',
        target_employee: '',
        expected_date: '2026-12-15',
      });
      await loadData();
      showToast(`Đã gửi đề xuất #${res.proposal.id} lên Chủ quán!`);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmittingProp(false);
    }
  };

  const handleWithdrawProposal = async (propId) => {
    try {
      await apiDelete(`/api/proposals/${propId}`);
      await loadData();
      showToast(`Đã thu hồi đề xuất #${propId}.`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const kpis = data?.kpis || {};
  const proposals = data?.proposals || [];
  const navItems = [
    { id: 'overview', label: 'Tổng quan vận hành', icon: Home },
    { id: 'duty', label: 'Chấm công & Trực ca', icon: Shield },
    { id: 'shifts', label: 'Lịch & Phân ca tuần', icon: Calendar },
    { id: 'my-shifts', label: 'Đăng ký ca của tôi', icon: CalendarPlus },
    { id: 'requests', label: 'Duyệt đăng ký ca', icon: ClipboardCheck, badge: kpis.pendingRequestsCount || 0 },
    { id: 'attendance', label: 'Chấm công toàn quán', icon: Clock },
    { id: 'menu', label: 'Quản lý thực đơn', icon: UtensilsCrossed },
    { id: 'inventory', label: 'Nguyên liệu & Kho', icon: Package },
    { id: 'purchasing', label: 'Đặt mua thực phẩm', icon: ShoppingBag },
    { id: 'suppliers', label: 'Nhà cung cấp', icon: Truck },
    { id: 'proposals', label: 'Đề xuất', icon: Lightbulb, badge: kpis.pendingProposalsCount || 0 },
    { id: 'feedback', label: 'Góp ý kiến', icon: MessageSquarePlus },
  ];

  const tabTitles = {
    overview: 'Dashboard Quản lý vận hành',
    duty: 'Quản lý – Chấm công & Trực ca',
    shifts: 'Lịch phân ca nhân sự hàng tuần',
    'my-shifts': 'Lịch trực & Đăng ký đổi ca của Quản lý',
    requests: 'Duyệt yêu cầu đăng ký & đổi ca',
    attendance: 'Theo dõi Chấm công toàn quán (Check-in / Check-out)',
    menu: 'Quản lý Thực đơn',
    inventory: 'Quản lý Tồn kho nguyên liệu',
    purchasing: 'Đặt mua thực phẩm & Nhập kho',
    suppliers: 'Danh sách Nhà cung cấp',
    proposals: 'Đề xuất gửi Chủ quán',
    feedback: 'Góp ý kiến gửi Chủ quán',
  };

  const tabSubtitles = {
    overview: 'Theo dõi ca làm hôm nay, đơn phiên đang xử lý, yêu cầu ca chờ duyệt và cảnh báo tồn kho nguyên liệu.',
    duty: 'Check-in / Check-out ca trực cá nhân, theo dõi lịch sử chấm công và hoàn thành checklist điều hành & bàn giao ca Quản lý.',
    shifts: 'Quy tắc cứng mỗi ca: Tối thiểu 1 QL, 1 Thu ngân, 1 Đầu bếp, 2 Bếp phụ, 3 Nhân viên, 1 Bảo vệ, 1 Tạp vụ (10 người/ca) • Tối đa 1 QL, 1 Thu ngân, 2 Đầu bếp, 4 Bếp phụ, 6 Nhân viên, 2 Bảo vệ, 2 Tạp vụ (18 người/ca).',
    'my-shifts': 'Xem lịch ca cá nhân theo tuần, đăng ký nhận ca trống hoặc gửi yêu cầu đổi ca Sáng ↔ Tối giữa các Quản lý.',
    requests: 'Duyệt hoặc từ chối yêu cầu đăng ký ca, đổi lịch làm của nhân viên và tự động xếp lịch vào ca.',
    attendance: 'Quản lý chấm công Check-in / Check-out trực tiếp của bản thân và toàn bộ nhân sự theo từng ca Sáng / Tối.',
    menu: 'Thêm món mới kèm hình ảnh, cập nhật giá bán, giá vốn và trạng thái phục vụ của thực đơn.',
    inventory: 'Theo dõi tồn kho thực tế, định mức cảnh báo sắp hết và dự báo nhu cầu nguyên liệu 7 ngày tới.',
    purchasing: 'Tạo phiếu đặt mua nguyên liệu từ nhà cung cấp, tự động nhập kho và ghi nhận chi phí vào sổ thu chi.',
    suppliers: 'Danh sách các nhà cung cấp nguyên liệu chính thức kèm nhóm hàng và thông tin liên hệ.',
    proposals: 'Gửi đề xuất tuyển thêm nhân sự, tăng lương/thưởng, tổ chức sự kiện, bổ sung thiết bị hoặc món mới lên Chủ quán xét duyệt.',
    feedback: 'Chia sẻ ý kiến đóng góp, phản ánh vận hành hoặc đề xuất cải thiện trực tiếp đến Chủ quán.',
  };

  const shiftDates = weekDates;
  // Exact mutually exclusive buckets summing to 100% = ingredients.length (89)
  const invHealthy = ingredients.filter((i) => i.alert_status === 'Đủ hàng').length;
  const invRestock7d = ingredients.filter((i) => i.alert_status === 'Cần nhập tuần tới').length;
  const invLow = ingredients.filter((i) => i.alert_status === 'Sắp hết' || i.alert_status === 'Hết hàng').length;
  const invInactive = ingredients.filter((i) => i.alert_status === 'Không phát sinh').length;

  return (
    <RoleShell
      roleTitle={tabTitles[activeTab] || 'Dashboard Quản lý'}
      roleSubtitle={tabSubtitles[activeTab] || tabSubtitles.overview}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      searchPlaceholder="Tìm nhân viên, ca làm, món, kho..."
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
      {/* TAB 1: OPERATIONS COMMAND CENTER (TỔNG QUAN VẬN HÀNH) */}
      {activeTab === 'overview' && (() => {
        const tables = bootstrap?.tables || [];
        const totalTables = tables.length || 20;
        const servingTables = tables.filter((t) => t.occupancy_state === 'Đang phục vụ').length;
        const waitingCallTables = tables.filter((t) => t.occupancy_state === 'Chờ xác nhận').length;
        const dirtyTables = tables.filter((t) => t.occupancy_state === 'Cần dọn').length;
        const freeTables = tables.filter((t) => t.occupancy_state === 'Trống' || !t.occupancy_state).length;
        const busyTables = servingTables + waitingCallTables;
        const occupancyPct = totalTables > 0 ? Math.round((busyTables / totalTables) * 100) : 0;

        const sellingDishes = menu.filter((m) => m.status === 'Đang bán').length;
        const todayShifts = shifts.filter((s) => s.date === TODAY_DEMO_DATE);
        const todayStaffTotal = todayShifts.reduce((sum, s) => sum + Number(s.counts?.total || 0), 0);
        const allTodayRulesOk = todayShifts.length > 0 && todayShifts.every((s) => s.ruleOk);

        const urgentIngredients = ingredients
          .filter((i) => ['Hết hàng', 'Sắp hết', 'Cần nhập tuần tới'].includes(i.alert_status))
          .slice(0, 4);

        const filteredTables = tables.filter((t) =>
          floorZoneFilter === 'ALL' ? true : t.zone === floorZoneFilter
        );

        const managerName = session?.activeProfile?.name || 'Trần Thu Hà';
        const recentLogs = (data?.recentLogs || []).slice(0, 6);
        const logRoleBadge = {
          OWNER: 'bg-amber-100 text-amber-800',
          MANAGER: 'bg-indigo-100 text-indigo-800',
          STAFF: 'bg-sky-100 text-sky-800',
          KITCHEN: 'bg-orange-100 text-orange-800',
          CASHIER: 'bg-violet-100 text-violet-800',
          SUPPORT: 'bg-teal-100 text-teal-800',
          CUSTOMER: 'bg-emerald-100 text-emerald-800',
        };
        const logRoleName = {
          OWNER: 'Chủ quán',
          MANAGER: 'Quản lý',
          STAFF: 'Nhân viên',
          KITCHEN: 'Bếp',
          CASHIER: 'Thu ngân',
          SUPPORT: 'Bảo vệ & TV',
          CUSTOMER: 'Khách',
        };

        return (
          <div className="space-y-4">
            {/* EXECUTIVE OPERATIONS PULSE BANNER */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#0B5B33] via-[#0E6B3C] to-[#137C47] text-white p-4 sm:p-5 shadow-[0_14px_32px_-12px_rgba(11,91,51,0.45)] border border-emerald-400/20">
              <div className="pointer-events-none absolute -right-12 -top-12 w-56 h-56 rounded-full bg-amber-300/15 blur-2xl" />
              <div className="pointer-events-none absolute right-24 -bottom-16 w-48 h-48 rounded-full bg-emerald-300/15 blur-2xl" />

              <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 backdrop-blur-xs border border-white/20 text-[11px] font-bold text-amber-200">
                      <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
                      Trung tâm điều hành trực tiếp
                    </span>
                    <span className="text-[11.5px] font-semibold text-emerald-100/90 tabular-nums">
                      {weekdayFull(TODAY_DEMO_DATE)}, {formatShortDate(TODAY_DEMO_DATE)}
                    </span>
                  </div>
                  <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
                    Xin chào, {managerName} — Bức tranh vận hành hôm nay
                  </h2>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-emerald-50/95">
                    <span className="inline-flex items-center gap-1.5">
                      <LayoutGrid className="w-3.5 h-3.5 text-amber-300" />
                      <strong>{busyTables}/{totalTables}</strong> bàn có khách ({freeTables} bàn trống)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <UtensilsCrossed className="w-3.5 h-3.5 text-amber-300" />
                      <strong>{sellingDishes}/{menu.length || 30}</strong> món đang phục vụ
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-amber-300" />
                      <strong>{todayStaffTotal}</strong> lượt nhân sự trực hôm nay
                    </span>
                  </div>
                </div>

                {/* Quick Operational Actions */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab('shifts')}
                    className="px-3 py-2 rounded-xl bg-white text-[#0B5B33] hover:bg-emerald-50 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition-all active:scale-97 cursor-pointer"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Phân ca tuần</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('purchasing')}
                    className="px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#113522] text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition-all active:scale-97 cursor-pointer"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>Đặt nhập kho</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('proposals')}
                    className="px-3 py-2 rounded-xl bg-white/22 hover:bg-white/30 border border-white/35 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs transition-all active:scale-97 cursor-pointer"
                  >
                    <Lightbulb className="w-3.5 h-3.5 text-amber-300" />
                    <span>Gửi đề xuất</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('feedback')}
                    className="px-3 py-2 rounded-xl bg-white/22 hover:bg-white/30 border border-white/35 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs transition-all active:scale-97 cursor-pointer"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5 text-amber-300" />
                    <span>Góp ý kiến</span>
                  </button>
                </div>
              </div>
            </div>

            {/* 4 BALANCED INTERACTIVE KPI CARDS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
              {/* KPI 1: Today Shifts */}
              <button
                type="button"
                onClick={() => setActiveTab('shifts')}
                className="text-left bv-kpi bg-gradient-to-br from-[#EEF8F2] to-white border border-emerald-200/80 rounded-2xl p-3.5 flex flex-col justify-between gap-2.5 cursor-pointer group"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-white text-[#0E6B3C] flex items-center justify-center shadow-xs ring-1 ring-emerald-100 shrink-0">
                      <Calendar className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-semibold text-[#486353] truncate">Ca làm hôm nay</div>
                      <div className="text-xl font-extrabold text-[#113522] leading-tight tabular-nums">
                        {kpis.shiftsTodayCount || 2} ca <span className="text-xs font-bold text-[#486353]">• {todayStaffTotal} người</span>
                      </div>
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-emerald-500 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0" />
                </div>
                <div className="flex items-center justify-between text-[11px] pt-1.5 border-t border-emerald-100/80">
                  <span className={`font-bold ${allTodayRulesOk ? 'text-emerald-700' : 'text-rose-600'}`}>
                    {allTodayRulesOk ? '✓ Đạt đủ 7 vị trí quy tắc cứng' : '⚠ Thiếu định biên quy tắc cứng'}
                  </span>
                  <span className="text-gray-400 font-semibold">07:00–23:00</span>
                </div>
              </button>

              {/* KPI 2: Floor & Active Orders */}
              <div className="bv-kpi bg-gradient-to-br from-[#FFF9ED] to-white border border-amber-200/80 rounded-2xl p-3.5 flex flex-col justify-between gap-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-white text-amber-600 flex items-center justify-center shadow-xs ring-1 ring-amber-100 shrink-0">
                      <Layers className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-semibold text-[#69563A] truncate">Đơn phiên & Mặt bằng</div>
                      <div className="text-xl font-extrabold text-[#113522] leading-tight tabular-nums">
                        {kpis.openOrdersCount || 0} đơn <span className="text-xs font-bold text-amber-700">• {occupancyPct}% bàn</span>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="space-y-1 pt-1 border-t border-amber-100/80">
                  <div className="h-1.5 w-full rounded-full bg-amber-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#0E6B3C] to-amber-500 transition-all duration-500"
                      style={{ width: `${Math.max(6, occupancyPct)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10.5px] font-semibold text-[#69563A]">
                    <span>{servingTables} phục vụ • {waitingCallTables} khách gọi • {dirtyTables} cần dọn</span>
                    <span className="text-emerald-700 font-bold">{freeTables} trống</span>
                  </div>
                </div>
              </div>

              {/* KPI 3: Pending Shift Requests */}
              <button
                type="button"
                onClick={() => setActiveTab('requests')}
                className="text-left bv-kpi bg-gradient-to-br from-[#F4F3FF] to-white border border-indigo-200/80 rounded-2xl p-3.5 flex flex-col justify-between gap-2.5 cursor-pointer group"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-white text-indigo-600 flex items-center justify-center shadow-xs ring-1 ring-indigo-100 shrink-0">
                      <ClipboardCheck className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-semibold text-indigo-900 truncate">Đăng ký / Đổi ca</div>
                      <div className="text-xl font-extrabold text-indigo-950 leading-tight tabular-nums">
                        {kpis.pendingRequestsCount || 0} chờ duyệt
                      </div>
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-indigo-500 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0" />
                </div>
                <div className="flex items-center justify-between text-[11px] pt-1.5 border-t border-indigo-100/80">
                  <span className={kpis.pendingRequestsCount > 0 ? 'font-bold text-indigo-700' : 'font-bold text-emerald-700'}>
                    {kpis.pendingRequestsCount > 0 ? 'Cần Quản lý phê duyệt' : '✓ Không có yêu cầu tồn'}
                  </span>
                  <span className="text-indigo-500 font-semibold">Xử lý →</span>
                </div>
              </button>

              {/* KPI 4: Inventory Alerts */}
              <button
                type="button"
                onClick={() => setActiveTab('inventory')}
                className="text-left bv-kpi bg-gradient-to-br from-[#FFF4F1] to-white border border-orange-200/80 rounded-2xl p-3.5 flex flex-col justify-between gap-2.5 cursor-pointer group"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-white text-orange-600 flex items-center justify-center shadow-xs ring-1 ring-orange-100 shrink-0">
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-semibold text-orange-900 truncate">Cảnh báo kho (7 ngày)</div>
                      <div className="text-xl font-extrabold text-orange-950 leading-tight tabular-nums">
                        {kpis.restockAlertCount || 0} loại <span className="text-xs font-bold text-rose-600">({kpis.lowStockStrictCount || 0} gấp)</span>
                      </div>
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-orange-500 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0" />
                </div>
                <div className="flex items-center justify-between text-[11px] pt-1.5 border-t border-orange-100/80">
                  <span className="font-bold text-orange-800">
                    Đủ hàng: {invHealthy}/{ingredients.length || 89} mục
                  </span>
                  <span className="text-orange-600 font-semibold">Xem kho →</span>
                </div>
              </button>
            </div>

            {/* ROW 1: TODAY SHIFTS (7 COLS) + INSTANT APPROVAL QUEUE (5 COLS) — FLUSH BASELINES */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
              {/* 1. TODAY'S SHIFT DISPATCH (CA SÁNG & CA TỐI) */}
              <div className="xl:col-span-7 bv-card rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-3.5 h-full">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-8 h-8 rounded-xl bg-emerald-50 text-[#0E6B3C] flex items-center justify-center border border-emerald-200">
                      <Clock className="w-4 h-4" />
                    </span>
                    <div>
                      <h3 className="font-extrabold text-sm text-[#113522]">Điều phối Ca trực hôm nay</h3>
                      <p className="text-[11px] text-gray-500">
                        Nhấn vào từng ca để thêm/gỡ nhân sự hoặc chỉnh định mức slot trực tiếp
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('shifts')}
                    className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#0B5B33] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <span>Mở lịch cả tuần</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 flex-1">
                  {[
                    { name: 'Sáng', hours: '07:00 – 15:00', icon: Sun, tone: 'from-amber-50/80 to-white border-amber-200/80', iconBg: 'bg-amber-100 text-amber-700' },
                    { name: 'Tối', hours: '15:00 – 23:00', icon: Moon, tone: 'from-indigo-50/70 to-white border-indigo-200/80', iconBg: 'bg-indigo-100 text-indigo-700' },
                  ].map((cfg) => {
                    const sh = todayShifts.find((x) => x.shift_name === cfg.name);
                    const IconComp = cfg.icon;
                    const counts = sh?.counts || {};
                    const members = sh?.members || [];
                    const leadManager = members.find((m) => m.position === 'Quản lý')?.employee_name || 'Chưa xếp';
                    const leadChef = members.find((m) => m.position === 'Bếp chính')?.employee_name || 'Chưa xếp';
                    const posStats = [
                      { label: 'Quản lý', used: counts.managerCount || 0, min: sh?.min_manager || 1 },
                      { label: 'Đầu bếp', used: counts.headChefCount || 0, min: sh?.min_head_chef || 1 },
                      { label: 'Bếp phụ', used: counts.asstChefCount || 0, min: sh?.min_asst_chef || 2 },
                      { label: 'Nhân viên', used: counts.staffCount || 0, min: sh?.min_staff || 3 },
                      { label: 'Thu ngân', used: counts.cashierCount || 0, min: sh?.min_cashier || 1 },
                      { label: 'Bảo vệ', used: counts.securityCount || 0, min: sh?.min_security || 1 },
                      { label: 'Tạp vụ', used: counts.janitorCount || 0, min: sh?.min_janitor || 1 },
                    ];

                    return (
                      <div
                        key={cfg.name}
                        className={`rounded-2xl border bg-gradient-to-br ${cfg.tone} p-3.5 flex flex-col justify-between gap-2.5 transition-all hover:shadow-sm`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className={`w-9 h-9 rounded-xl ${cfg.iconBg} flex items-center justify-center shrink-0`}>
                              <IconComp className="w-4.5 h-4.5" />
                            </span>
                            <div>
                              <div className="font-extrabold text-sm text-[#113522]">Ca {cfg.name}</div>
                              <div className="text-[11px] font-semibold text-gray-500 tabular-nums">{cfg.hours}</div>
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10.5px] font-extrabold border whitespace-nowrap ${
                              sh?.ruleOk
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            {sh?.ruleOk ? `✓ Đạt • ${counts.total || 0} người` : '⚠ Thiếu trực'}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                          <div className="rounded-xl bg-white/90 border border-gray-200/70 px-2.5 py-1.5">
                            <div className="text-[11px] font-semibold text-gray-500">Quản lý trực ca</div>
                            <div className="font-bold text-[#143623] truncate">{leadManager}</div>
                          </div>
                          <div className="rounded-xl bg-white/90 border border-gray-200/70 px-2.5 py-1.5">
                            <div className="text-[11px] font-semibold text-gray-500">Đầu bếp chính</div>
                            <div className="font-bold text-[#143623] truncate">{leadChef}</div>
                          </div>
                        </div>

                        <div className="grid grid-cols-4 gap-1 text-center">
                          {posStats.map((ps) => {
                            const ok = ps.used >= ps.min;
                            return (
                              <div key={ps.label} className={`rounded-lg border py-1 px-1 ${ok ? 'bg-white border-gray-200/70' : 'bg-rose-50 border-rose-300'}`}>
                                <div className="text-[11px] font-semibold text-gray-500 truncate">{ps.label}</div>
                                <div className={`text-[11px] font-extrabold tabular-nums ${ok ? 'text-[#0E6B3C]' : 'text-rose-600'}`}>
                                  {ps.used}/{ps.min}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-black/5">
                          <div className="flex items-center gap-1 min-w-0 overflow-hidden">
                            {members.slice(0, 2).map((m) => (
                              <span
                                key={m.id || m.employee_id}
                                className="px-2 py-0.5 rounded-md bg-white border border-gray-200/80 text-[11px] font-bold text-[#284534] truncate max-w-[82px]"
                                title={`${m.employee_name} (${m.position})`}
                              >
                                {m.employee_name?.split(' ').slice(-2).join(' ')}
                              </span>
                            ))}
                            {members.length > 2 && (
                              <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 text-[#0B5B33] text-[11px] font-extrabold shrink-0">
                                +{members.length - 2}
                              </span>
                            )}
                          </div>
                          {sh && (
                            <button
                              type="button"
                              onClick={() => setEditingShift(sh)}
                              className="px-2.5 py-1 rounded-lg bg-[#0E6B3C] hover:bg-[#0B5B33] text-white text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors shrink-0"
                            >
                              Điều chỉnh
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 2. INSTANT SHIFT APPROVAL QUEUE */}
              <div className="xl:col-span-5 bv-card rounded-3xl p-4 sm:p-5 flex flex-col gap-3 h-full">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-200">
                      <ClipboardCheck className="w-4 h-4" />
                    </span>
                    <div>
                      <h3 className="font-extrabold text-sm text-[#113522]">Yêu cầu ca chờ duyệt</h3>
                      <p className="text-[11px] text-gray-500">Phê duyệt trực tiếp & tự xếp vào lịch</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('requests')}
                    className="text-xs font-bold text-[#0E6B3C] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    Xem tất cả →
                  </button>
                </div>

                <div className="space-y-2.5 text-xs flex-1 max-h-[275px] overflow-y-auto pr-0.5">
                  {(data?.pendingRequests || []).length === 0 ? (
                    <div className="h-full min-h-[180px] flex flex-col items-center justify-center py-6 px-4 rounded-2xl bg-emerald-50/60 border border-emerald-100 text-center">
                      <CheckCircle2 className="w-7 h-7 text-emerald-500 mb-1.5" />
                      <div className="font-bold text-[#143623]">Đã xử lý hết yêu cầu ca!</div>
                      <div className="text-[11px] text-gray-500 mt-0.5">Không có đơn đăng ký hoặc đổi ca tồn đọng.</div>
                    </div>
                  ) : (
                    (data?.pendingRequests || []).slice(0, 4).map((r) => (
                      <div key={r.id} className="p-3 rounded-2xl bg-[#FBF9F5] border border-[#EAE4D8] space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-extrabold text-[#143623] truncate">{r.employee_name}</div>
                            <div className="text-[11px] text-gray-600 tabular-nums">
                              {formatShortDate(r.target_date)} • Ca {r.shift_name} ({r.title})
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-extrabold whitespace-nowrap shrink-0">
                            {r.request_type}
                          </span>
                        </div>
                        {r.note && (
                          <div className="text-[11px] text-gray-600 bg-white rounded-lg px-2.5 py-1.5 border border-gray-100">
                            “{r.note}”
                          </div>
                        )}
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleApproveRejectRequest(r.id, 'Đã duyệt')}
                            className="flex-1 py-1.5 rounded-xl bg-[#0B5B33] hover:bg-[#084426] text-white font-bold cursor-pointer transition-colors"
                          >
                            ✓ Duyệt ngay
                          </button>
                          <button
                            type="button"
                            onClick={() => handleApproveRejectRequest(r.id, 'Từ chối')}
                            className="py-1.5 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold cursor-pointer transition-colors"
                          >
                            Từ chối
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* ROW 2: LIVE FLOOR PULSE (7 COLS) + INVENTORY HEALTH RADAR (5 COLS) — FLUSH BASELINES */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
              {/* 3. LIVE FLOOR TABLE PULSE (20 BÀN TRỰC TIẾP) */}
              <div className="xl:col-span-7 bv-card rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-3.5 h-full">
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-200">
                        <LayoutGrid className="w-4 h-4" />
                      </span>
                      <div>
                        <h3 className="font-extrabold text-sm text-[#113522]">Sơ đồ mặt bằng bàn trực tiếp</h3>
                        <p className="text-[11px] text-gray-500">
                          Theo dõi nhanh công suất phục vụ theo khu vực Trong nhà & Ngoài trời
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 bg-[#F5F2EB] p-1 rounded-xl border border-[#E6E0D3] text-[11px]">
                      {[
                        { id: 'ALL', label: `Tất cả (${totalTables})` },
                        { id: 'Trong nhà', label: 'Trong nhà' },
                        { id: 'Ngoài trời', label: 'Ngoài trời' },
                      ].map((z) => (
                        <button
                          key={z.id}
                          type="button"
                          onClick={() => setFloorZoneFilter(z.id)}
                          className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                            floorZoneFilter === z.id
                              ? 'bg-[#0B5B33] text-white shadow-2xs'
                              : 'text-[#3B5244] hover:bg-white'
                          }`}
                        >
                          {z.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-4 sm:grid-cols-5 gap-2.5">
                    {filteredTables.map((tb) => {
                      const state = tb.occupancy_state || 'Trống';
                      const isServing = state === 'Đang phục vụ';
                      const isCalling = state === 'Chờ xác nhận';
                      const isDirty = state === 'Cần dọn';
                      const cardCls = isCalling
                        ? 'bg-[#FFF0EF] border-red-400 text-red-800'
                        : isServing
                        ? 'bg-[#FFF6E5] border-amber-300 text-amber-900'
                        : isDirty
                        ? 'bg-gray-100 border-gray-300 text-gray-600'
                        : 'bg-[#EDF9F2] border-emerald-300/80 text-[#0B5B33]';
                      const dotCls = isCalling
                        ? 'bg-red-500 bv-alert-dot'
                        : isServing
                        ? 'bg-amber-500'
                        : isDirty
                        ? 'bg-gray-400'
                        : 'bg-emerald-500';
                      const statusShort = tb.active_order
                        ? `${minutesSince(tb.active_order.created_at)}p`
                        : isDirty
                        ? 'Cần dọn'
                        : 'Trống';

                      return (
                        <div
                          key={tb.id}
                          title={`Bàn ${tb.id} • ${tb.zone} • ${tb.capacity} chỗ • ${state}`}
                          className={`rounded-xl border px-2.5 py-2.5 transition-all hover:shadow-xs ${cardCls}`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-extrabold text-xs">{tb.id}</span>
                            <span className={`w-2 h-2 rounded-full ${dotCls}`} />
                          </div>
                          <div className="mt-1.5 flex items-center justify-between text-[11px] font-semibold opacity-85">
                            <span>{tb.capacity} chỗ</span>
                            <span className="font-bold whitespace-nowrap">{statusShort}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 text-[11px] text-gray-600 border-t border-gray-100">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                      Trống ({freeTables})
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                      Phục vụ ({servingTables})
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
                      Khách gọi ({waitingCallTables})
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <span className="w-2.5 h-2.5 rounded-full bg-gray-400" />
                      Cần dọn ({dirtyTables})
                    </span>
                  </div>
                  <span className="text-[11px] font-bold text-[#0E6B3C]">
                    Công suất hiện tại: {occupancyPct}%
                  </span>
                </div>
              </div>

              {/* 4. INVENTORY HEALTH + URGENT RESTOCK RADAR */}
              <div className="xl:col-span-5 bv-card rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-3.5 h-full">
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-8 h-8 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center border border-orange-200">
                        <Package className="w-4 h-4" />
                      </span>
                      <div>
                        <h3 className="font-extrabold text-sm text-[#113522]">Sức khỏe kho & Ưu tiên nhập</h3>
                        <p className="text-[11px] text-gray-500">Dự báo nhu cầu tiêu thụ 7 ngày tới</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('inventory')}
                      className="text-xs font-bold text-[#0E6B3C] hover:underline whitespace-nowrap cursor-pointer"
                    >
                      Chi tiết kho →
                    </button>
                  </div>

                  <div className="flex items-center gap-4">
                    <DonutChart
                      size={110}
                      centerTop={String(ingredients.length)}
                      centerBottom="nguyên liệu"
                      segments={[
                        { value: invHealthy, color: '#16A34A', label: 'Đủ >7 ngày' },
                        { value: invRestock7d, color: '#F59E0B', label: 'Cần nhập tuần tới' },
                        { value: invLow, color: '#DC2626', label: 'Sắp hết / Hết' },
                        { value: invInactive, color: '#9CA3AF', label: 'Không phát sinh' },
                      ]}
                    />
                    <div className="space-y-1.5 text-xs flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 truncate"><span className="w-2.5 h-2.5 rounded-full bg-emerald-600 shrink-0" /> Đủ &gt;7 ngày</span>
                        <strong className="tabular-nums">{invHealthy}</strong>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 truncate"><span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" /> Cần nhập tuần tới</span>
                        <strong className="tabular-nums text-amber-700">{invRestock7d}</strong>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 truncate"><span className="w-2.5 h-2.5 rounded-full bg-red-600 shrink-0" /> Sắp hết / Hết</span>
                        <strong className="tabular-nums text-rose-600">{invLow}</strong>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 truncate"><span className="w-2.5 h-2.5 rounded-full bg-gray-400 shrink-0" /> Không phát sinh</span>
                        <strong className="tabular-nums text-gray-500">{invInactive}</strong>
                      </div>
                    </div>
                  </div>

                  {urgentIngredients.length > 0 && (
                    <div className="pt-2.5 border-t border-gray-100 space-y-1.5">
                      <div className="text-[11px] font-extrabold text-[#486353] uppercase tracking-wide">
                        Nguyên liệu cần chú ý nhất
                      </div>
                      {urgentIngredients.slice(0, 3).map((ing) => {
                        const isCritical = ['Hết hàng', 'Sắp hết'].includes(ing.alert_status);
                        return (
                          <div
                            key={ing.id}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#FAFBF9] border border-gray-200/70 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-[#143623] truncate">{ing.name}</div>
                              <div className="text-[10.5px] text-gray-500 tabular-nums">
                                Tồn: <strong>{formatNumber(ing.current_stock)} {ing.unit}</strong> • Dự báo 7N: {formatNumber(ing.forecast_7d_need)} {ing.unit}
                              </div>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold whitespace-nowrap shrink-0 border ${
                                isCritical
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}
                            >
                              {ing.alert_status}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('purchasing')}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 text-[#113522] text-xs font-extrabold shadow-xs transition-all active:scale-98 cursor-pointer"
                >
                  Đặt mua thực phẩm theo dự báo 7 ngày →
                </button>
              </div>
            </div>

            {/* BOTTOM TRIO: PROCUREMENT + PROPOSALS + LIVE OPERATIONS FEED — FLUSH EQUAL HEIGHTS */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
              {/* Recent Purchase Orders */}
              <div className="xl:col-span-5 bv-card rounded-3xl p-4 sm:p-5 flex flex-col gap-3 h-full">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-emerald-50 text-[#0E6B3C] flex items-center justify-center border border-emerald-200">
                      <Truck className="w-3.5 h-3.5" />
                    </span>
                    <h3 className="font-extrabold text-sm text-[#123524]">Phiếu nhập thực phẩm gần đây</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('purchasing')}
                    className="text-xs font-bold text-[#0E6B3C] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    + Tạo phiếu
                  </button>
                </div>
                <div className="space-y-2 text-xs flex-1">
                  {(data?.purchaseOrders || []).slice(0, 4).map((po) => (
                    <div
                      key={po.id}
                      className="p-2.5 rounded-xl bg-[#FBF9F5] border border-[#ECE6DA] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#143623] truncate">#{po.id} • {po.supplier_name}</div>
                        <div className="text-[11px] text-gray-500 tabular-nums">{po.created_at?.slice(0, 16)}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-extrabold text-[#0B5B33] whitespace-nowrap tabular-nums">{formatVND(po.total_amount)}</div>
                        <span className="text-[11px] font-bold text-emerald-700 whitespace-nowrap">{po.status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Proposals to Owner */}
              <div className="xl:col-span-3 bv-card rounded-3xl p-4 sm:p-5 flex flex-col gap-3 h-full">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-200">
                      <Lightbulb className="w-3.5 h-3.5" />
                    </span>
                    <h3 className="font-extrabold text-sm text-[#123524]">Đề xuất Chủ quán</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('proposals')}
                    className="text-xs font-bold text-[#0E6B3C] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    Mở →
                  </button>
                </div>
                <div className="space-y-2 text-xs flex-1">
                  {proposals.length === 0 ? (
                    <div className="py-6 text-center text-gray-400">Chưa có đề xuất nào</div>
                  ) : (
                    proposals.slice(0, 3).map((p) => (
                      <div key={p.id} className="p-2.5 rounded-xl bg-[#FBF9F5] border border-[#ECE6DA] space-y-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-[11px] font-bold text-gray-500 truncate">{p.category}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold whitespace-nowrap ${
                              p.status === 'Đã duyệt'
                                ? 'bg-emerald-100 text-emerald-800'
                                : p.status === 'Từ chối'
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {p.status}
                          </span>
                        </div>
                        <div className="font-bold text-[#143623] line-clamp-2 leading-snug">{p.title}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Live Operations Activity Feed */}
              <div className="xl:col-span-4 bv-card rounded-3xl p-4 sm:p-5 flex flex-col gap-3 h-full">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center border border-sky-200">
                      <Activity className="w-3.5 h-3.5" />
                    </span>
                    <h3 className="font-extrabold text-sm text-[#123524]">Nhật ký vận hành mới nhất</h3>
                  </div>
                  <span className="text-[10.5px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                    Trực tiếp
                  </span>
                </div>
                <div className="space-y-2 text-xs flex-1 max-h-[268px] overflow-y-auto pr-0.5">
                  {recentLogs.length === 0 ? (
                    <div className="py-6 text-center text-gray-400">Chưa có hoạt động mới</div>
                  ) : (
                    recentLogs.map((lg) => (
                      <div
                        key={lg.id}
                        className="flex items-start gap-2.5 p-2 rounded-xl bg-[#FAFBF9] border border-gray-100"
                      >
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[11px] font-extrabold whitespace-nowrap shrink-0 mt-0.5 ${
                            logRoleBadge[lg.role_code] || 'bg-gray-100 text-gray-700'
                          }`}
                        >
                          {logRoleName[lg.role_code] || lg.role_code || 'Hệ thống'}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-[#183927] font-medium leading-snug line-clamp-2">{lg.action}</div>
                          <div className="text-[11px] text-gray-400 tabular-nums mt-0.5">{lg.log_time}</div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* TAB 2: SHIFTS MATRIX (LỊCH & PHÂN CA TUẦN) */}
      {activeTab === 'shifts' && (
        <div className="space-y-5">
          {/* ZERO-OVERFLOW 7-DAY SHIFT MATRIX — Unified Design with WeeklyShiftCalendar */}
          <div className="bv-card rounded-3xl p-4 sm:p-5 space-y-3.5">
            {/* Top Control Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-extrabold text-base text-[#0B5B33] flex items-center gap-2">
                    <Calendar className="w-4.5 h-4.5 text-[#0E6B3C]" />
                    <span>Lịch phân ca tuần</span>
                  </h2>
                  <InfoHelpTip text="Nhấn vào từng ô ngày & ca để chỉnh giới hạn slot tối đa hoặc thêm/gỡ nhân sự trực ca." />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="flex items-center gap-1 bg-[#F5F2EB] p-1 rounded-xl border border-[#E6E0D3]">
                  {[
                    { id: 'ALL', label: 'Tất cả' },
                    { id: 'OPEN', label: 'Còn slot' },
                    { id: 'PENDING', label: 'Chờ duyệt' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setShiftFilter(f.id)}
                      className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer whitespace-nowrap ${
                        shiftFilter === f.id
                          ? 'bg-[#0B5B33] text-white shadow-2xs'
                          : 'text-[#3B5244] hover:bg-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <input
                  type="date"
                  value={anchorDate}
                  onChange={(e) => e.target.value && setAnchorDate(e.target.value)}
                  aria-label="Chọn ngày xem tuần"
                  className="px-2.5 py-1.5 rounded-xl border border-[#DCD5C7] bg-white font-semibold text-[#1A2E22] focus:outline-none focus:border-[#0E6B3C]"
                />

                <button
                  type="button"
                  onClick={() => setAnchorDate(TODAY_DEMO_DATE)}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#0E6B3C] hover:bg-[#0B5B33] text-white font-bold whitespace-nowrap cursor-pointer transition-all active:scale-95"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Hiện tại</span>
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-emerald-50 border border-[#DCD5C7] text-[#0B5B33] font-bold whitespace-nowrap cursor-pointer transition-all active:scale-95"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>In lịch</span>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setAnchorDate((d) => addDaysIso(d, -7))}
                    className="flex items-center gap-0.5 px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#0B5B33] font-bold whitespace-nowrap cursor-pointer transition-all active:scale-95"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Trở về</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnchorDate((d) => addDaysIso(d, 7))}
                    className="flex items-center gap-0.5 px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#0B5B33] font-bold whitespace-nowrap cursor-pointer transition-all active:scale-95"
                  >
                    <span>Tiếp</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* 7-Day x 2-Shift Unified Weekly Timetable */}
            <div className="lg:hidden text-[11px] font-semibold text-[#5C7365]">
              ← Vuốt ngang bảng để xem đủ 7 ngày trong tuần →
            </div>
            <div className="overflow-x-auto rounded-2xl border border-[#D8E2DC]">
              <table className="w-full min-w-[940px] table-fixed text-xs border-collapse">
                <thead>
                  <tr className="bg-gradient-to-r from-[#0E6B3C] via-[#0C6136] to-[#0B5B33] text-white">
                    <th className="w-[78px] p-2 text-center border-r border-white/20 font-extrabold text-[11.5px]">
                      Ca làm
                    </th>
                    {shiftDates.map((dt) => {
                      const isToday = dt === TODAY_DEMO_DATE;
                      return (
                        <th
                          key={dt}
                          className={`p-2 text-center border-r last:border-r-0 border-white/20 ${
                            isToday ? 'bg-white/12' : ''
                          }`}
                        >
                          <div className="font-extrabold text-[11.5px] flex items-center justify-center gap-1">
                            <span>{weekdayFull(dt)}</span>
                            {isToday && (
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-300 inline-block" title="Hôm nay" />
                            )}
                          </div>
                          <div className="text-[10.5px] font-semibold text-emerald-100/95 tabular-nums">
                            {formatShortDate(dt)}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {[
                    { name: 'Sáng', hours: '07:00–15:00', icon: Sun, iconCls: 'text-amber-600' },
                    { name: 'Tối', hours: '15:00–23:00', icon: Moon, iconCls: 'text-indigo-600' },
                  ].map((shiftRow) => {
                    const ShiftIcon = shiftRow.icon;
                    return (
                      <tr key={shiftRow.name} className="border-t border-[#D8E2DC]">
                        <td className="bg-[#FFFCE8] border-r border-[#D8E2DC] p-1.5 text-center align-middle">
                          <div className="inline-flex flex-col items-center justify-center gap-0.5 font-extrabold text-[12px] text-[#143623]">
                            <ShiftIcon className={`w-4 h-4 ${shiftRow.iconCls}`} />
                            <span>Ca {shiftRow.name}</span>
                          </div>
                          <div className="text-[11px] font-semibold text-[#5E6D64] mt-0.5 whitespace-nowrap tabular-nums">
                            {shiftRow.hours}
                          </div>
                        </td>

                        {shiftDates.map((dt) => {
                          const sh = shifts.find((x) => x.date === dt && x.shift_name === shiftRow.name);
                          if (!sh) {
                            return (
                              <td
                                key={dt}
                                className="p-1.5 border-r last:border-r-0 border-[#E3EAE5] bg-[#FAFCFA]"
                              />
                            );
                          }

                          const counts = sh.counts || {};
                          const rem = sh.remaining || {};
                          const pendingCount = sh.pendingCounts?.total || 0;
                          const mgrRem = rem.manager ?? Math.max(0, Number(sh.max_manager || 1) - Number(counts.managerCount || 0));
                          const headRem = rem.headChef ?? Math.max(0, Number(sh.max_head_chef || 2) - Number(counts.headChefCount || 0));
                          const staffRem = rem.staff ?? Math.max(0, Number(sh.max_staff || 6) - Number(counts.staffCount || 0));
                          const cashRem = rem.cashier ?? Math.max(0, Number(sh.max_cashier || 1) - Number(counts.cashierCount || 0));
                          const asstRem = rem.asstChef ?? Math.max(0, Number(sh.max_asst_chef || 4) - Number(counts.asstChefCount || 0));
                          const secRem = rem.security ?? Math.max(0, Number(sh.max_security || 2) - Number(counts.securityCount || 0));
                          const janRem = rem.janitor ?? Math.max(0, Number(sh.max_janitor || 2) - Number(counts.janitorCount || 0));
                          const hasOpenSlot = staffRem > 0 || headRem > 0 || asstRem > 0 || secRem > 0 || janRem > 0;
                          const anyFull = staffRem <= 0 || asstRem <= 0 || secRem <= 0 || janRem <= 0;

                          const managers = (sh.members || []).filter((m) => m.position === 'Quản lý');
                          const headChefs = (sh.members || []).filter((m) => m.position === 'Bếp chính');
                          const leadMgr = managers[0]?.employee_name?.split(' ').pop() || 'Thiếu';
                          const leadChef = headChefs[0]?.employee_name?.split(' ').pop() || 'Thiếu';

                          const matchesFilter =
                            shiftFilter === 'ALL' ||
                            (shiftFilter === 'OPEN' && hasOpenSlot) ||
                            (shiftFilter === 'PENDING' && pendingCount > 0);

                          const cardTone = !sh.ruleOk
                            ? 'bg-rose-50/90 border-rose-300 hover:border-rose-500'
                            : pendingCount > 0
                            ? 'bg-amber-50/90 border-amber-400 hover:border-amber-600'
                            : anyFull
                            ? 'bg-white border-rose-200 hover:border-[#0E6B3C]'
                            : 'bg-white border-[#DDE7E1] hover:border-[#0E6B3C] hover:bg-emerald-50/35';

                          const rows = [
                            { key: 'Quản lý', used: counts.managerCount || 0, min: sh.min_manager || 1, max: sh.max_manager || 1, rem: mgrRem, fixed: (sh.max_manager || 1) === 1 },
                            { key: 'Thu ngân', used: counts.cashierCount || 0, min: sh.min_cashier || 1, max: sh.max_cashier || 1, rem: cashRem, fixed: (sh.max_cashier || 1) === 1 },
                            { key: 'Đầu bếp', used: counts.headChefCount || 0, min: sh.min_head_chef || 1, max: sh.max_head_chef || 2, rem: headRem },
                            { key: 'Bếp phụ', used: counts.asstChefCount || 0, min: sh.min_asst_chef || 2, max: sh.max_asst_chef || 4, rem: asstRem },
                            { key: 'Nhân viên', used: counts.staffCount || 0, min: sh.min_staff || 3, max: sh.max_staff || 6, rem: staffRem },
                            { key: 'Bảo vệ', used: counts.securityCount || 0, min: sh.min_security || 1, max: sh.max_security || 2, rem: secRem },
                            { key: 'Tạp vụ', used: counts.janitorCount || 0, min: sh.min_janitor || 1, max: sh.max_janitor || 2, rem: janRem },
                          ];

                          return (
                            <td
                              key={dt}
                              className="p-1.5 border-r last:border-r-0 border-[#E3EAE5] align-top bg-[#FAFCFA]"
                            >
                              <button
                                type="button"
                                onClick={() => setEditingShift(sh)}
                                className={`w-full overflow-hidden text-left rounded-xl border p-1.5 transition-all duration-150 cursor-pointer hover:shadow-sm active:scale-[0.99] flex flex-col gap-1 ${cardTone} ${
                                  matchesFilter ? 'opacity-100' : 'opacity-30'
                                }`}
                              >
                                {/* Full-Width Status Header Banner */}
                                {!sh.ruleOk ? (
                                  <div className="w-full py-0.5 px-1 rounded-md bg-rose-600 text-white text-[11px] font-extrabold text-center whitespace-nowrap">
                                    ⚠ Thiếu trực
                                  </div>
                                ) : pendingCount > 0 ? (
                                  <div className="w-full py-0.5 px-1 rounded-md bg-amber-500 text-white text-[11px] font-extrabold text-center whitespace-nowrap">
                                    ⏳ {pendingCount} chờ duyệt
                                  </div>
                                ) : (
                                  <div className="w-full py-0.5 px-1 rounded-md bg-[#0E6B3C] text-white text-[11px] font-extrabold text-center whitespace-nowrap">
                                    ✓ Đạt • {counts.total || 0} người
                                  </div>
                                )}

                                {/* Lead Manager & Head Chef Quick Line */}
                                <div className="text-[11px] font-bold text-[#425B4D] bg-[#F5F8F6] rounded px-1 py-0.5 text-center truncate">
                                  QL: {leadMgr} • Bếp: {leadChef}
                                </div>

                                {/* Slot Usage per Position */}
                                <div className="space-y-0.5">
                                  {rows.map((r) => {
                                    const belowMin = r.used < (r.min || 1);
                                    const isFull = !r.fixed && r.rem <= 0;
                                    return (
                                      <div
                                        key={r.key}
                                        className="flex items-center justify-between gap-1 px-1 py-0.5 rounded text-[11px] leading-tight text-[#4B5E53] font-medium"
                                      >
                                        <span className="whitespace-nowrap">{r.key}</span>
                                        <span
                                          className={`whitespace-nowrap tabular-nums font-extrabold ${
                                            belowMin
                                              ? 'text-rose-600'
                                              : isFull && !r.fixed
                                              ? 'text-amber-700'
                                              : 'text-[#0E6B3C]'
                                          }`}
                                        >
                                          {belowMin ? `Thiếu ${r.used}/${r.min}` : `${r.used}/${r.max}`}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Bottom Color Legend Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#3B5244]">
              <div className="flex flex-wrap items-center gap-3.5">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <span className="w-3.5 h-3.5 rounded bg-[#0E6B3C] border border-[#084426] inline-block" />
                  Đạt quy tắc cứng (1 QL, 1 Thu ngân, 1 Đầu bếp, 2 Bếp phụ, 3 NV, 1 Bảo vệ, 1 Tạp vụ — tối đa 18 người/ca)
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <span className="w-3.5 h-3.5 rounded bg-amber-400 border border-amber-600 inline-block" />
                  Có đơn đăng ký ca chờ Quản lý duyệt
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <span className="w-3.5 h-3.5 rounded bg-rose-500 border border-rose-700 inline-block" />
                  Vị trí đã hết slot / Thiếu trực
                </span>
              </div>
              <span className="text-[10.5px] font-bold text-[#0E6B3C]">
                Tuần: {formatShortDate(weekRange.from)} – {formatShortDate(weekRange.to)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* TAB: MANAGER PERSONAL SHIFT SCHEDULE & SWAP REGISTRATION */}
      {activeTab === 'my-shifts' && (
        <WeeklyShiftCalendar
          employeeId={session?.activeProfile?.id || 'NV002'}
          employeeName={session?.activeProfile?.name || 'Trần Thu Hà'}
          employeeTitle={session?.activeProfile?.title || 'Quản lý'}
          todayDate={TODAY_DEMO_DATE}
          onRequestCreated={loadData}
          showToast={showToast}
        />
      )}

      {/* TAB: APPROVE SHIFT REQUESTS */}
      {activeTab === 'requests' && (
        <div className="bv-card rounded-3xl p-5">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-gray-500 border-b">
                  <th className="py-2 pr-3 whitespace-nowrap">Mã YC</th>
                  <th className="py-2 pr-3 whitespace-nowrap">Nhân sự & Vị trí</th>
                  <th className="py-2 pr-3 whitespace-nowrap">Ngày & Ca</th>
                  <th className="py-2 pr-3 whitespace-nowrap">Loại</th>
                  <th className="py-2 pr-3">Ghi chú</th>
                  <th className="py-2 pr-3 whitespace-nowrap">Trạng thái</th>
                  <th className="py-2 text-right whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(data?.recentRequests || []).map((r) => (
                  <tr key={r.id} className="transition-colors hover:bg-emerald-50/40">
                    <td className="py-2.5 pr-3 font-mono font-bold whitespace-nowrap">{r.id}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <div className="font-bold text-[#143623]">{r.employee_name}</div>
                      <div className="text-[10.5px] text-gray-500">{r.title === 'Thu ngân' ? 'Thu ngân / Kế toán' : r.title}</div>
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <span className="font-bold text-[#143623]">{formatShortDate(r.target_date)}</span>
                      <span className="text-gray-500"> • Ca {r.shift_name}</span>
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{r.request_type}</td>
                    <td className="py-2.5 pr-3 text-gray-500 max-w-[180px] truncate" title={r.note}>{r.note}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                          r.status === 'Đã duyệt'
                            ? 'bg-emerald-100 text-emerald-800'
                            : r.status === 'Chờ duyệt'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {r.status === 'Đã duyệt'
                          ? 'Đăng ký thành công'
                          : r.status === 'Chờ duyệt'
                          ? 'Đã đăng ký • Chờ duyệt'
                          : 'Từ chối'}
                      </span>
                    </td>
                    <td className="py-2.5 text-right space-x-1.5 whitespace-nowrap">
                      {r.status === 'Chờ duyệt' && (
                        <>
                          <button
                            onClick={() => handleApproveRejectRequest(r.id, 'Đã duyệt')}
                            className="px-2.5 py-1 rounded-lg bg-[#0B5B33] hover:bg-[#084426] text-white font-bold cursor-pointer"
                          >
                            Duyệt
                          </button>
                          <button
                            onClick={() => handleApproveRejectRequest(r.id, 'Từ chối')}
                            className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 font-bold cursor-pointer"
                          >
                            Từ chối
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: MENU MANAGEMENT — Compact 5-Column Visual Card Grid */}
      {activeTab === 'menu' && (() => {
        const categories = ['ALL', ...Array.from(new Set(menu.map((m) => m.category).filter(Boolean)))];
        const catCounts = Object.fromEntries(
          categories.map((c) => [c, c === 'ALL' ? menu.length : menu.filter((m) => m.category === c).length])
        );
        const q = searchQuery.trim().toLowerCase();
        const filteredMenu = menu.filter((m) => {
          if (menuCatFilter !== 'ALL' && m.category !== menuCatFilter) return false;
          if (q && !`${m.id} ${m.name} ${m.category} ${m.region}`.toLowerCase().includes(q)) return false;
          return true;
        });

        return (
          <div className="bv-card rounded-3xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1 bg-[#F5F2EB] p-1 rounded-2xl border border-[#E6E0D3] text-xs">
                {categories.map((cat) => {
                  const active = menuCatFilter === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setMenuCatFilter(cat)}
                      className={`inline-flex items-center px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer whitespace-nowrap ${
                        active ? 'bg-[#0B5B33] text-white shadow-2xs' : 'text-[#3B5244] hover:bg-white'
                      }`}
                    >
                      <span>{cat === 'ALL' ? 'Tất cả món' : cat}</span>
                      <sup
                        className={`ml-[2px] -top-[0.55em] text-[11px] font-extrabold leading-none tabular-nums ${
                          active ? 'text-[#FDE047]' : 'text-[#0E6B3C]'
                        }`}
                      >
                        {catCounts[cat]}
                      </sup>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => openEditDish(null)}
                className="bv-btn-primary px-3.5 py-2 rounded-xl text-white text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Thêm món mới
              </button>
            </div>

            {filteredMenu.length === 0 ? (
              <div className="py-12 text-center text-xs text-gray-400">
                Không tìm thấy món ăn nào phù hợp.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
                {filteredMenu.map((dish) => {
                  const isSelling = dish.status !== 'Tạm hết' && dish.status !== 'Ngưng bán';
                  const marginVal = Number(dish.margin_pct || 0);
                  return (
                    <div
                      key={dish.id}
                      className="group rounded-2xl border border-[#E6E0D3] bg-[#FBF9F5] hover:bg-white hover:border-emerald-400 hover:shadow-[0_10px_24px_-12px_rgba(11,91,51,0.28)] transition-all duration-200 overflow-hidden flex flex-col"
                    >
                      <div className="relative h-[94px] overflow-hidden bg-[#EDE8DD]">
                        <img
                          src={dish.image_url}
                          alt={dish.name}
                          className="w-full h-full object-cover group-hover:scale-106 transition-transform duration-300"
                        />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/55 to-transparent" />
                        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-black/55 backdrop-blur-xs text-white text-[11px] font-bold leading-none">
                          {dish.region}
                        </span>
                        <span
                          className={`absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md text-[11px] font-extrabold leading-none backdrop-blur-xs ${
                            isSelling
                              ? 'bg-emerald-600/90 text-white'
                              : 'bg-rose-600/90 text-white'
                          }`}
                        >
                          {isSelling ? 'Đang bán' : dish.status}
                        </span>
                        <span className="absolute bottom-1.5 left-1.5 font-mono text-[11px] font-extrabold text-white/95 tracking-wide">
                          {dish.id}
                        </span>
                        {marginVal > 0 && (
                          <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-white/90 text-[#0B5B33] text-[11px] font-extrabold leading-none tabular-nums">
                            Lãi {marginVal.toFixed(0)}%
                          </span>
                        )}
                      </div>

                      <div className="p-2.5 flex-1 flex flex-col justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-extrabold text-[12.5px] text-[#123524] truncate leading-snug" title={dish.name}>
                            {dish.name}
                          </div>
                          <div className="text-[10.5px] text-gray-500 truncate mt-0.5">{dish.category}</div>
                        </div>

                        <div className="pt-1.5 border-t border-[#ECE6DA] flex items-center justify-between gap-1.5">
                          <span
                            title={`Giá vốn: ${formatVND(dish.cost || 0)}`}
                            className="font-extrabold text-[13px] text-[#0B5B33] whitespace-nowrap tabular-nums"
                          >
                            {formatVND(dish.price)}
                          </span>
                          <button
                            type="button"
                            onClick={() => openEditDish(dish)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-[#0B5B33] border border-emerald-200/80 hover:border-[#0B5B33] text-[#0B5B33] hover:text-white font-bold text-[11px] whitespace-nowrap transition-colors cursor-pointer"
                          >
                            Chỉnh sửa
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* TAB: INVENTORY */}
      {activeTab === 'inventory' && (
        <div className="bv-card rounded-3xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="font-extrabold text-sm text-[#123524]">
              Tồn kho nguyên liệu & Dự báo nhu cầu
            </h2>
            <button
              onClick={() => setActiveTab('purchasing')}
              className="bv-btn-primary px-3.5 py-1.5 rounded-xl text-white text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              + Đặt mua nguyên liệu
            </button>
          </div>
          <div className="overflow-x-auto max-h-[540px]">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-gray-500 border-b sticky top-0 bg-white">
                  <th className="py-2 pr-3 whitespace-nowrap">Mã NL</th>
                  <th className="py-2 pr-3">Tên nguyên liệu</th>
                  <th className="py-2 pr-3 whitespace-nowrap">Nhóm</th>
                  <th className="py-2 pr-3 whitespace-nowrap">Tồn hiện tại</th>
                  <th className="py-2 pr-3 whitespace-nowrap">Tồn tối thiểu</th>
                  <th className="py-2 pr-3 whitespace-nowrap">Nhu cầu 7 ngày</th>
                  <th className="py-2 pr-3 whitespace-nowrap">Giá nhập</th>
                  <th className="py-2 whitespace-nowrap">Cảnh báo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {ingredients
                  .filter((i) => !searchQuery || i.name.toLowerCase().includes(searchQuery.toLowerCase()))
                  .map((ing) => (
                    <tr key={ing.id} className="transition-colors hover:bg-emerald-50/40">
                      <td className="py-2 pr-3 font-mono font-bold whitespace-nowrap">{ing.id}</td>
                      <td className="py-2 pr-3 font-bold text-[#143623]">{ing.name}</td>
                      <td className="py-2 pr-3 whitespace-nowrap">{ing.group_name}</td>
                      <td className="py-2 pr-3 font-extrabold text-[#0B5B33] whitespace-nowrap tabular-nums">
                        {formatNumber(ing.current_stock)} {ing.unit}
                      </td>
                      <td className="py-2 pr-3 text-gray-500 whitespace-nowrap tabular-nums">
                        {formatNumber(ing.min_stock)} {ing.unit}
                      </td>
                      <td className="py-2 pr-3 font-semibold text-amber-800 whitespace-nowrap tabular-nums">
                        {formatNumber(ing.forecast_7d_need)} {ing.unit}
                      </td>
                      <td className="py-2 pr-3 whitespace-nowrap tabular-nums">{formatVND(ing.unit_cost)}/{ing.unit}</td>
                      <td className="py-2 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                            ing.alert_status === 'Đủ hàng'
                              ? 'bg-emerald-100 text-emerald-800'
                              : ing.alert_status === 'Không phát sinh'
                              ? 'bg-gray-100 text-gray-600'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {ing.alert_status}
                        </span>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: PURCHASING */}
      {activeTab === 'purchasing' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-6 min-w-0 bv-card rounded-3xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-extrabold text-sm text-[#123524]">Tạo phiếu đặt thực phẩm / Nhập kho</h2>
              <button
                type="button"
                onClick={autoFillForecastPO}
                className="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                ⚡ Gợi ý theo dự báo 7 ngày
              </button>
            </div>

            <form onSubmit={handleSubmitPO} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="min-w-0">
                  <label className="block font-semibold mb-1">Nhà cung cấp</label>
                  <select
                    value={poSupplierId}
                    onChange={(e) => {
                      setPoSupplierId(e.target.value);
                      setPoItems([]);
                    }}
                    className="w-full max-w-full px-3 py-2 rounded-xl border border-gray-300 font-bold"
                  >
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="min-w-0">
                  <label className="block font-semibold mb-1">Thanh toán</label>
                  <select value={poMethod} onChange={(e) => setPoMethod(e.target.value)} className="w-full max-w-full px-3 py-2 rounded-xl border border-gray-300">
                    <option value="Chuyển khoản">Chuyển khoản</option>
                    <option value="Tiền mặt">Tiền mặt</option>
                  </select>
                </div>
              </div>

              <div className="min-w-0">
                <label className="block font-semibold mb-1">Chọn thêm nguyên liệu</label>
                <select
                  onChange={(e) => {
                    const ing = ingredients.find((x) => x.id === e.target.value);
                    if (!ing) return;
                    setPoItems((prev) =>
                      prev.some((p) => p.ingredient_id === ing.id)
                        ? prev
                        : [...prev, { ingredient_id: ing.id, name: ing.name, unit: ing.unit, unit_cost: ing.unit_cost, qty: 1000 }]
                    );
                    e.target.value = '';
                  }}
                  defaultValue=""
                  className="w-full max-w-full px-3 py-2 rounded-xl border border-gray-300"
                >
                  <option value="">-- Nhấn để chọn thêm nguyên liệu --</option>
                  {ingredients
                    .filter((i) => i.supplier_id === poSupplierId)
                    .map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} (Tồn: {i.current_stock} {i.unit} • {formatVND(i.unit_cost)}/{i.unit})
                      </option>
                    ))}
                </select>
              </div>

              <div className="space-y-2 max-h-60 overflow-y-auto">
                {poItems.length === 0 ? (
                  <div className="py-6 text-center text-gray-400 bg-[#FBF9F5] rounded-2xl border border-dashed">
                    Nhấn "Gợi ý theo dự báo 7 ngày" hoặc chọn nguyên liệu ở trên
                  </div>
                ) : (
                  poItems.map((it, idx) => (
                    <div key={it.ingredient_id} className="p-2.5 rounded-xl bg-[#FBF9F5] border flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-[#143623] truncate">{it.name}</div>
                        <div className="text-[11px] text-gray-500">{formatVND(it.unit_cost)}/{it.unit}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <FormattedNumberInput
                          min={1}
                          value={it.qty}
                          onChange={(n) => {
                            setPoItems((prev) => prev.map((p, i) => (i === idx ? { ...p, qty: n } : p)));
                          }}
                          placeholder="1"
                          className="w-24 px-2 py-1 rounded border bg-white text-right font-bold tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                        />
                        <span>{it.unit}</span>
                        <button type="button" onClick={() => setPoItems((prev) => prev.filter((_, i) => i !== idx))} className="text-red-500 font-bold cursor-pointer">
                          ✕
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="p-3 rounded-2xl bg-[#EEF8F2] flex items-center justify-between font-extrabold text-sm text-[#0B5B33]">
                <span>Tổng giá trị phiếu đặt:</span>
                <span className="whitespace-nowrap tabular-nums">{formatVND(poItems.reduce((s, i) => s + i.qty * i.unit_cost, 0))}</span>
              </div>

              <button type="submit" className="bv-btn-primary w-full py-2.5 rounded-xl text-white font-extrabold cursor-pointer">
                Xác nhận Đặt hàng & Nhập kho ngay
              </button>
            </form>
          </div>

          <div className="lg:col-span-6 min-w-0 bv-card rounded-3xl p-4 sm:p-5">
            <h2 className="font-extrabold text-sm text-[#123524] mb-3">Lịch sử Phiếu nhập kho</h2>
            <div className="space-y-2.5 max-h-[460px] overflow-y-auto text-xs">
              {(data?.purchaseOrders || []).map((po) => (
                <div key={po.id} className="p-3 rounded-2xl bg-[#FBF9F5] border border-gray-100 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-extrabold text-[#143623] truncate">#{po.id} – {po.supplier_name}</div>
                    <div className="text-[11px] text-gray-500 truncate">{po.created_at} • {po.payment_method}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-extrabold text-sm text-[#0B5B33] whitespace-nowrap tabular-nums">{formatVND(po.total_amount)}</div>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold whitespace-nowrap">{po.status}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB: SUPPLIERS */}
      {activeTab === 'suppliers' && (
        <div className="bv-card rounded-3xl p-5">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            {suppliers.map((s) => (
              <div key={s.id} className="bv-card-hover p-4 rounded-2xl bg-[#FBF9F5] border border-[#E6E0D3] space-y-1.5">
                <span className="px-2 py-0.5 rounded bg-emerald-100 text-[#0B5B33] font-mono font-bold">{s.id}</span>
                <div className="text-base font-extrabold text-[#123524]">{s.name}</div>
                <div className="text-gray-600">Nhóm hàng: <strong>{s.category_desc}</strong></div>
                <div className="text-gray-600">Điện thoại: <strong>{s.phone}</strong></div>
                <div className="text-emerald-700 font-bold pt-1">● {s.status}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: PROPOSALS TO OWNER */}
      {activeTab === 'proposals' && (() => {
        const categories = [
          'Tuyển thêm nhân sự',
          'Tăng lương / Thưởng',
          'Sự kiện / Khuyến mãi',
          'Thiết bị & Vận hành',
          'Thực đơn mới',
          'Đề xuất khác',
        ];
        const quickTemplates = [
          {
            label: '+ Tuyển thêm người',
            data: {
              category: 'Tuyển thêm nhân sự',
              priority: 'Cao',
              title: 'Tuyển thêm 1 phụ bếp & 1 phục vụ ca tối cuối tuần',
              estimated_budget: 5500000,
              target_employee: '',
              expected_date: '2026-12-15',
              details: 'Khung giờ cao điểm 18:00–21:00 Thứ 6 đến Chủ nhật lượng đơn tăng mạnh, cần bổ sung nhân sự hỗ trợ ra món nhanh và giảm thời gian chờ bàn.',
            },
          },
          {
            label: '+ Tăng lương / Thưởng',
            data: {
              category: 'Tăng lương / Thưởng',
              priority: 'Bình thường',
              title: 'Đề xuất thưởng nóng / điều chỉnh lương cho nhân sự xuất sắc',
              estimated_budget: 500000,
              target_employee: employees[0] ? `${employees[0].name} (${employees[0].title})` : '',
              expected_date: '2026-12-15',
              details: 'Nhân sự đi làm đầy đủ, hỗ trợ đồng đội tốt trong giờ cao điểm và nhận được đánh giá tích cực từ khách hàng.',
            },
          },
          {
            label: '+ Event sự kiện quán',
            data: {
              category: 'Sự kiện / Khuyến mãi',
              priority: 'Bình thường',
              title: 'Tổ chức sự kiện Giờ Vàng Ẩm Thực & ưu đãi nhóm 4 người',
              estimated_budget: 3000000,
              target_employee: '',
              expected_date: '2026-12-20',
              details: 'Tổ chức mini-event cuối tuần tặng nước mát hoặc món tráng miệng cho nhóm từ 4 khách, kèm trang trí góc check-in thu hút khách mới.',
            },
          },
        ];

        const q = searchQuery.trim().toLowerCase();
        const filteredProps = proposals.filter((p) => {
          if (propStatusFilter !== 'ALL' && p.status !== propStatusFilter) return false;
          if (q && !`${p.id} ${p.category} ${p.title} ${p.details} ${p.target_employee}`.toLowerCase().includes(q)) {
            return false;
          }
          return true;
        });

        const statusCounts = {
          ALL: proposals.length,
          'Chờ duyệt': proposals.filter((p) => p.status === 'Chờ duyệt').length,
          'Đã duyệt': proposals.filter((p) => p.status === 'Đã duyệt').length,
          'Từ chối': proposals.filter((p) => p.status === 'Từ chối').length,
        };

        return (
          <div className="grid lg:grid-cols-12 gap-5 items-start">
            {/* Left: Create Proposal Form */}
            <form
              onSubmit={handleSubmitProposal}
              className="lg:col-span-5 bv-card rounded-3xl p-5 space-y-3.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-extrabold text-[15px] text-[#123524] flex items-center gap-1.5">
                  <Lightbulb className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>Tạo đề xuất mới</span>
                </h2>
                <span className="text-[11px] font-semibold text-[#5C7365]">Gửi trực tiếp Chủ quán</span>
              </div>

              {/* Quick Templates */}
              <div className="p-2.5 rounded-2xl bg-[#F6FBF8] border border-emerald-200/70 space-y-1.5">
                <div className="text-[10.5px] font-bold text-[#0B5B33] flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-amber-500" />
                  <span>Mẫu điền nhanh:</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {quickTemplates.map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => setPropForm((prev) => ({ ...prev, ...tpl.data }))}
                      className="px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-[#0B5B33] transition-colors cursor-pointer"
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Category Pills */}
              <div>
                <label className="block font-bold text-[#486353] mb-1.5">Loại đề xuất</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {categories.map((cat) => {
                    const active = propForm.category === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setPropForm({ ...propForm, category: cat })}
                        className={`px-2.5 py-1.5 rounded-xl font-bold text-[11.5px] border text-left transition-all cursor-pointer truncate ${
                          active
                            ? 'bg-[#0B5B33] text-white border-[#0B5B33] shadow-2xs'
                            : 'bg-[#FBF9F5] text-[#284534] border-[#E4DDD0] hover:bg-emerald-50 hover:border-emerald-300'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Priority */}
              <div>
                <label className="block font-bold text-[#486353] mb-1.5">Mức độ ưu tiên</label>
                <div className="grid grid-cols-3 gap-1.5 bg-[#F5F2EB] p-1 rounded-xl border border-[#E6E0D3]">
                  {['Bình thường', 'Cao', 'Khẩn cấp'].map((prio) => {
                    const active = propForm.priority === prio;
                    return (
                      <button
                        key={prio}
                        type="button"
                        onClick={() => setPropForm({ ...propForm, priority: prio })}
                        className={`py-1.5 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${
                          active
                            ? prio === 'Khẩn cấp'
                              ? 'bg-rose-600 text-white shadow-2xs'
                              : prio === 'Cao'
                              ? 'bg-amber-600 text-white shadow-2xs'
                              : 'bg-[#0B5B33] text-white shadow-2xs'
                            : 'text-[#486353] hover:bg-white'
                        }`}
                      >
                        {prio}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Title */}
              <div>
                <label className="block font-bold text-[#486353] mb-1">Tiêu đề đề xuất *</label>
                <input
                  type="text"
                  value={propForm.title}
                  onChange={(e) => setPropForm({ ...propForm, title: e.target.value })}
                  placeholder="VD: Tuyển thêm 2 phục vụ ca tối cuối tuần..."
                  className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-bold text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
                  required
                />
              </div>

              {/* Target Employee when Salary/Bonus */}
              {propForm.category === 'Tăng lương / Thưởng' && (
                <div>
                  <label className="block font-bold text-[#486353] mb-1">Nhân sự được đề xuất</label>
                  <select
                    value={propForm.target_employee}
                    onChange={(e) => setPropForm({ ...propForm, target_employee: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-semibold text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
                  >
                    <option value="">-- Chọn nhân sự (tùy chọn) --</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={`${emp.name} (${emp.title})`}>
                        {emp.name} ({emp.title} – {formatVND(emp.wage_per_shift)}/ca)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Budget + Expected Date */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-[#486353] mb-1">Ngân sách dự kiến (VNĐ)</label>
                  <FormattedNumberInput
                    value={propForm.estimated_budget === '' ? 0 : Number(propForm.estimated_budget)}
                    onChange={(n) => setPropForm((prev) => ({ ...prev, estimated_budget: n > 0 ? String(n) : '' }))}
                    placeholder="VD: 3.000.000"
                    className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-bold text-[#0B5B33] tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#486353] mb-1">Ngày dự kiến triển khai</label>
                  <input
                    type="date"
                    value={propForm.expected_date}
                    onChange={(e) => setPropForm({ ...propForm, expected_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-semibold text-[#143623] tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                  />
                </div>
              </div>

              {/* Details */}
              <div>
                <label className="block font-bold text-[#486353] mb-1">Nội dung chi tiết & Lý do đề xuất *</label>
                <textarea
                  rows={4}
                  value={propForm.details}
                  onChange={(e) => setPropForm({ ...propForm, details: e.target.value })}
                  placeholder="Mô tả rõ tình hình thực tế, lý do cần triển khai và hiệu quả dự kiến cho quán..."
                  className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white text-[#143623] leading-relaxed focus:outline-none focus:border-[#0E6B3C]"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={submittingProp}
                className="bv-btn-primary w-full py-2.5 rounded-xl text-white font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                <span>{submittingProp ? 'Đang gửi đề xuất...' : 'Gửi đề xuất lên Chủ quán'}</span>
              </button>
            </form>

            {/* Right: Submitted Proposals List */}
            <div className="lg:col-span-7 bv-card rounded-3xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-extrabold text-[15px] text-[#123524]">
                  Danh sách đề xuất đã gửi
                </h2>
                <div className="flex flex-wrap items-center gap-1 bg-[#F5F2EB] p-1 rounded-2xl border border-[#E6E0D3] text-xs">
                  {['ALL', 'Chờ duyệt', 'Đã duyệt', 'Từ chối'].map((st) => {
                    const active = propStatusFilter === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setPropStatusFilter(st)}
                        className={`inline-flex items-center px-3 py-1 rounded-xl font-bold transition-all cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-[#0B5B33] text-white shadow-2xs'
                            : 'text-[#3B5244] hover:bg-white'
                        }`}
                      >
                        <span>{st === 'ALL' ? 'Tất cả' : st}</span>
                        <sup
                          className={`ml-[2px] -top-[0.55em] text-[11px] font-extrabold leading-none tabular-nums ${
                            active ? 'text-[#FDE047]' : 'text-[#0E6B3C]'
                          }`}
                        >
                          {statusCounts[st]}
                        </sup>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3 text-xs">
                {filteredProps.length === 0 ? (
                  <div className="py-10 text-center text-gray-400">
                    Chưa có đề xuất nào phù hợp với bộ lọc hiện tại.
                  </div>
                ) : (
                  filteredProps.map((p) => {
                    const isPending = p.status === 'Chờ duyệt';
                    const isApproved = p.status === 'Đã duyệt';
                    return (
                      <div
                        key={p.id}
                        className={`p-4 rounded-2xl border space-y-2.5 transition-colors ${
                          isPending
                            ? 'bg-[#FFFDF8] border-amber-200/90'
                            : isApproved
                            ? 'bg-[#F6FBF8] border-emerald-200/80'
                            : 'bg-rose-50/40 border-rose-200/80'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-md bg-[#123524] text-white font-mono font-extrabold text-[10.5px]">
                              {p.id}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-100/80 text-[#0B5B33] font-bold text-[11px]">
                              {p.category}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                                p.priority === 'Khẩn cấp'
                                  ? 'bg-rose-100 text-rose-700'
                                  : p.priority === 'Cao'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-gray-100 text-gray-600'
                              }`}
                            >
                              Ưu tiên: {p.priority}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${
                                isPending
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : isApproved
                                  ? 'bg-emerald-100 text-[#0B5B33] border-emerald-200'
                                  : 'bg-rose-100 text-rose-700 border-rose-200'
                              }`}
                            >
                              {p.status}
                            </span>
                            {isPending && (
                              <button
                                type="button"
                                onClick={() => handleWithdrawProposal(p.id)}
                                title="Thu hồi đề xuất này"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white hover:bg-rose-50 border border-gray-200 hover:border-rose-200 text-gray-500 hover:text-rose-700 text-[10.5px] font-bold cursor-pointer transition-colors"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Thu hồi</span>
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="text-sm font-extrabold text-[#123524] leading-snug">
                          {p.title}
                        </div>

                        <p className="text-[#3C5345] leading-relaxed whitespace-pre-line">
                          {p.details}
                        </p>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1.5 border-t border-black/5 text-[11px] text-gray-600">
                          {Number(p.estimated_budget) > 0 && (
                            <span className="tabular-nums">
                              Dự kiến ngân sách: <strong className="text-[#0B5B33]">{formatVND(p.estimated_budget)}</strong>
                            </span>
                          )}
                          {p.target_employee && (
                            <span>
                              Nhân sự: <strong className="text-[#143623]">{p.target_employee}</strong>
                            </span>
                          )}
                          {p.expected_date && (
                            <span className="tabular-nums">
                              Dự kiến áp dụng: <strong className="text-[#143623]">{formatShortDate(p.expected_date)}</strong>
                            </span>
                          )}
                          <span className="ml-auto text-gray-400 tabular-nums">
                            Gửi lúc: {p.created_at}
                          </span>
                        </div>

                        {p.owner_note && (
                          <div
                            className={`p-2.5 rounded-xl border text-[11.5px] ${
                              isApproved
                                ? 'bg-emerald-50/90 border-emerald-200 text-[#0B5B33]'
                                : 'bg-rose-50/90 border-rose-200 text-rose-800'
                            }`}
                          >
                            <span className="font-extrabold">Phản hồi từ Chủ quán:</span> {p.owner_note}
                            {p.reviewed_at && (
                              <span className="ml-2 text-[10.5px] opacity-70 tabular-nums">({p.reviewed_at})</span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* TAB: PERSONAL DUTY & CHECK-IN (CHẤM CÔNG & TRỰC CA) */}
      {activeTab === 'duty' && (
        <ShiftDutyWorkspace
          employeeId={session?.activeProfile?.id || 'NV002'}
          employeeName={session?.activeProfile?.name || 'Trần Thu Hà'}
          employeeTitle={session?.activeProfile?.title || 'Quản lý'}
          onOpenSchedule={() => setActiveTab('my-shifts')}
          onOpenFeedback={() => setActiveTab('feedback')}
          showToast={showToast}
        />
      )}

      {/* TAB: SHIFT ATTENDANCE OVERSIGHT (CHẤM CÔNG CA) */}
      {activeTab === 'attendance' && (
        <AttendanceBoard
          mode="all"
          employeeId={session?.activeProfile?.id || 'NV002'}
          employeeName={session?.activeProfile?.name || 'Trần Thu Hà'}
          employeeTitle={session?.activeProfile?.title || 'Quản lý'}
          allowSelfClock
          showToast={showToast}
        />
      )}

      {/* TAB: FEEDBACK TO OWNER */}
      {activeTab === 'feedback' && (
        <FeedbackWorkspace
          senderRole="MANAGER"
          senderId={session?.activeProfile?.id || 'NV002'}
          senderName={
            session?.activeProfile?.name
              ? `${session.activeProfile.name} (${session.activeProfile.title || 'Quản lý'})`
              : 'Trần Thu Hà (Quản lý)'
          }
          showToast={showToast}
        />
      )}

      {/* MODAL: EDIT SHIFT */}
      {editingShift && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 bv-fade-in"
          onClick={() => setEditingShift(null)}
        >
          <div
            className="bv-scale-in bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-[#E6E0D3] space-y-4 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#EAE4D7] pb-3.5">
              <div>
                <h3 className="font-extrabold text-base text-[#123524]">
                  Phân ca & Giới hạn Slot – {editingShift.id}
                </h3>
                <div className="text-gray-500 mt-0.5">
                  Ngày {formatShortDate(editingShift.date)} • Ca {editingShift.shift_name} ({editingShift.start_time} – {editingShift.end_time})
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingShift(null)}
                aria-label="Đóng"
                className="w-8 h-8 rounded-full hover:bg-gray-100 text-gray-500 hover:text-gray-900 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-emerald-50/90 border border-emerald-200 text-[#0B5B33] font-semibold flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 shrink-0 text-[#0E6B3C] mt-0.5" />
              <span>
                <strong>Quy tắc cứng mỗi ca:</strong> Tối thiểu <strong>1 Quản lý</strong>, <strong>1 Thu ngân</strong>,{' '}
                <strong>1 Đầu bếp</strong>, <strong>2 Bếp phụ</strong>, <strong>3 Nhân viên</strong>, <strong>1 Bảo vệ</strong>,{' '}
                <strong>1 Tạp vụ</strong> (10 người/ca). Tối đa <strong>1 QL, 1 Thu ngân, 2 Đầu bếp, 4 Bếp phụ, 6 NV, 2 Bảo vệ, 2 Tạp vụ</strong> (18 người/ca).
              </span>
            </div>

            <form
              onSubmit={handleSaveShiftLimits}
              className="bg-[#FBF9F5] p-4 rounded-2xl border border-[#E6E0D3] space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-extrabold text-[13px] text-[#143623]">
                  Giới hạn số lượng Slot tối đa / vị trí
                </span>
                <button
                  type="submit"
                  className="bv-btn-primary px-3.5 py-1.5 rounded-xl text-white font-bold whitespace-nowrap cursor-pointer"
                >
                  Lưu giới hạn Slot
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
                <div className="min-w-0">
                  <label className="flex items-baseline justify-between gap-1 text-[11.5px] font-bold text-[#4B6154] mb-1.5 leading-snug">
                    <span>Quản lý</span>
                    <span className="text-[10.5px] font-semibold text-gray-400 shrink-0">(1)</span>
                  </label>
                  <FormattedNumberInput
                    min={1}
                    max={2}
                    value={editingShift.max_manager ?? 1}
                    onChange={(n) => setEditingShift({ ...editingShift, max_manager: n })}
                    placeholder="1"
                    className="w-full px-3 py-1.5 rounded-xl border border-[#D4DDD7] bg-white font-extrabold text-[#123524] tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                  />
                </div>
                <div className="min-w-0">
                  <label className="flex items-baseline justify-between gap-1 text-[11.5px] font-bold text-[#4B6154] mb-1.5 leading-snug">
                    <span>Thu ngân</span>
                    <span className="text-[10.5px] font-semibold text-gray-400 shrink-0">(1)</span>
                  </label>
                  <FormattedNumberInput
                    min={1}
                    max={2}
                    value={editingShift.max_cashier ?? 1}
                    onChange={(n) => setEditingShift({ ...editingShift, max_cashier: n })}
                    placeholder="1"
                    className="w-full px-3 py-1.5 rounded-xl border border-[#D4DDD7] bg-white font-extrabold text-[#123524] tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                  />
                </div>
                <div className="min-w-0">
                  <label className="flex items-baseline justify-between gap-1 text-[11.5px] font-bold text-[#4B6154] mb-1.5 leading-snug">
                    <span>Đầu bếp</span>
                    <span className="text-[10.5px] font-semibold text-gray-400 shrink-0">(1–2)</span>
                  </label>
                  <FormattedNumberInput
                    min={1}
                    max={4}
                    value={editingShift.max_head_chef ?? 2}
                    onChange={(n) => setEditingShift({ ...editingShift, max_head_chef: n })}
                    placeholder="2"
                    className="w-full px-3 py-1.5 rounded-xl border border-[#D4DDD7] bg-white font-extrabold text-[#123524] tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                  />
                </div>
                <div className="min-w-0">
                  <label className="flex items-baseline justify-between gap-1 text-[11.5px] font-bold text-[#4B6154] mb-1.5 leading-snug">
                    <span>Bếp phụ</span>
                    <span className="text-[10.5px] font-semibold text-gray-400 shrink-0">(2–4)</span>
                  </label>
                  <FormattedNumberInput
                    min={2}
                    max={10}
                    value={editingShift.max_asst_chef ?? 4}
                    onChange={(n) => setEditingShift({ ...editingShift, max_asst_chef: n })}
                    placeholder="4"
                    className="w-full px-3 py-1.5 rounded-xl border border-[#D4DDD7] bg-white font-extrabold text-[#123524] tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                  />
                </div>
                <div className="min-w-0">
                  <label className="flex items-baseline justify-between gap-1 text-[11.5px] font-bold text-[#4B6154] mb-1.5 leading-snug">
                    <span>Nhân viên</span>
                    <span className="text-[10.5px] font-semibold text-gray-400 shrink-0">(3–6)</span>
                  </label>
                  <FormattedNumberInput
                    min={3}
                    max={10}
                    value={editingShift.max_staff ?? 6}
                    onChange={(n) => setEditingShift({ ...editingShift, max_staff: n })}
                    placeholder="6"
                    className="w-full px-3 py-1.5 rounded-xl border border-[#D4DDD7] bg-white font-extrabold text-[#123524] tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                  />
                </div>
                <div className="min-w-0">
                  <label className="flex items-baseline justify-between gap-1 text-[11.5px] font-bold text-[#4B6154] mb-1.5 leading-snug">
                    <span>Bảo vệ</span>
                    <span className="text-[10.5px] font-semibold text-gray-400 shrink-0">(1–2)</span>
                  </label>
                  <FormattedNumberInput
                    min={1}
                    max={5}
                    value={editingShift.max_security ?? 2}
                    onChange={(n) => setEditingShift({ ...editingShift, max_security: n })}
                    placeholder="2"
                    className="w-full px-3 py-1.5 rounded-xl border border-[#D4DDD7] bg-white font-extrabold text-[#123524] tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                  />
                </div>
                <div className="min-w-0">
                  <label className="flex items-baseline justify-between gap-1 text-[11.5px] font-bold text-[#4B6154] mb-1.5 leading-snug">
                    <span>Tạp vụ</span>
                    <span className="text-[10.5px] font-semibold text-gray-400 shrink-0">(1–2)</span>
                  </label>
                  <FormattedNumberInput
                    min={1}
                    max={5}
                    value={editingShift.max_janitor ?? 2}
                    onChange={(n) => setEditingShift({ ...editingShift, max_janitor: n })}
                    placeholder="2"
                    className="w-full px-3 py-1.5 rounded-xl border border-[#D4DDD7] bg-white font-extrabold text-[#123524] tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-baseline justify-between gap-1 text-[11.5px] font-bold text-[#0B5B33] mb-1.5 leading-snug">
                    <span>Tổng tối đa</span>
                    <span className="text-[10.5px] font-semibold text-emerald-700/70 shrink-0">(10–18)</span>
                  </div>
                  <div className="w-full px-3 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50/80 font-extrabold text-[#0B5B33] tabular-nums text-center">
                    {Number(editingShift.max_manager ?? 1) +
                      Number(editingShift.max_cashier ?? 1) +
                      Number(editingShift.max_head_chef ?? 2) +
                      Number(editingShift.max_asst_chef ?? 4) +
                      Number(editingShift.max_staff ?? 6) +
                      Number(editingShift.max_security ?? 2) +
                      Number(editingShift.max_janitor ?? 2)}{' '}
                    người/ca
                  </div>
                </div>
              </div>
            </form>

            <div className="space-y-1.5">
              <div className="font-extrabold text-[#143623]">
                Nhân sự đang trực trong ca ({editingShift.members?.length || 0}):
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {(editingShift.members || []).map((m) => (
                  <div
                    key={m.employee_id}
                    className="px-3 py-2 rounded-xl border border-[#EAE4D7] bg-[#FBF9F5]/65 hover:bg-white transition-colors flex items-center justify-between gap-2"
                  >
                    <span className="truncate">
                      <strong className="text-[#143623]">{m.employee_name}</strong>{' '}
                      <span className="text-gray-500">({m.position} – {m.employee_id})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveFromShift(m.employee_id)}
                      className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    >
                      Gỡ khỏi ca
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex gap-2.5 pt-3 border-t border-[#EAE4D7]">
              <select
                value={assignEmpId}
                onChange={(e) => setAssignEmpId(e.target.value)}
                className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-semibold text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
              >
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>{e.name} ({e.title} – {e.id})</option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAssignToShift}
                className="bv-btn-primary px-4 py-2 rounded-xl text-white font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
              >
                + Phân công
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT MENU DISH */}
      {editingDish && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bv-scale-in bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-[#E6E0D3] space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base text-[#123524]">
                {editingDish.isNew ? 'Thêm món ăn / nước uống mới' : `Chỉnh sửa món ${editingDish.name}`}
              </h3>
              <button onClick={() => setEditingDish(null)} className="text-gray-400 hover:text-black cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveDish} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">Tên món</label>
                <input type="text" value={dishForm.name} onChange={(e) => setDishForm({ ...dishForm, name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-bold" required />
              </div>
              <DishImageUploader
                value={dishForm.image_url}
                onChange={(url) => setDishForm({ ...dishForm, image_url: url })}
                showToast={showToast}
              />
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">Danh mục</label>
                  <select value={dishForm.category} onChange={(e) => setDishForm({ ...dishForm, category: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-gray-300">
                    <option value="Món chính">Món chính</option>
                    <option value="Món phụ/Khai vị">Món phụ/Khai vị</option>
                    <option value="Nước uống">Nước uống</option>
                    <option value="Tráng miệng">Tráng miệng</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Vùng miền</label>
                  <select value={dishForm.region} onChange={(e) => setDishForm({ ...dishForm, region: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-gray-300">
                    <option value="Miền Bắc">Miền Bắc</option>
                    <option value="Miền Trung">Miền Trung</option>
                    <option value="Miền Nam">Miền Nam</option>
                    <option value="Toàn quốc">Toàn quốc</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">Giá bán (VNĐ)</label>
                  <FormattedNumberInput
                    min={1000}
                    value={dishForm.price}
                    onChange={(n) => setDishForm({ ...dishForm, price: n })}
                    placeholder="50.000"
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 font-bold tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Giá vốn ước tính (VNĐ)</label>
                  <FormattedNumberInput
                    value={dishForm.cost}
                    onChange={(n) => setDishForm({ ...dishForm, cost: n })}
                    placeholder="20.000"
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 font-semibold tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Trạng thái</label>
                <select value={dishForm.status} onChange={(e) => setDishForm({ ...dishForm, status: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-gray-300">
                  <option value="Đang bán">Đang bán</option>
                  <option value="Tạm hết">Tạm hết</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Mô tả ẩm thực</label>
                <textarea rows={2} value={dishForm.description} onChange={(e) => setDishForm({ ...dishForm, description: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-gray-300" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingDish(null)} className="px-4 py-2 rounded-xl border hover:bg-gray-50 transition cursor-pointer">Hủy</button>
                <button type="submit" className="bv-btn-primary px-5 py-2 rounded-xl text-white font-extrabold cursor-pointer">Lưu thực đơn</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </RoleShell>
  );
}
