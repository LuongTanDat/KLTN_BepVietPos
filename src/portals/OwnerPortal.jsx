import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  CheckCircle2,
  Clock,
  Coins,
  Gift,
  Globe,
  Home,
  LayoutGrid,
  Lightbulb,
  MessageSquare,
  Plus,
  RefreshCcw,
  Send,
  Settings,
  Star,
  Target,
  TrendingUp,
  UserCheck,
  Users,
  UtensilsCrossed,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { AreaLineChart, DishImageUploader, DonutChart, FormattedNumberInput, InfoHelpTip, RoleShell, useStoreInfo } from '../components/SharedUI';
import AttendanceBoard from '../components/AttendanceBoard';
import {
  apiDelete,
  apiGet,
  apiPatch,
  apiPost,
  apiPut,
  formatCompactVND,
  formatNumber,
  formatShortDate,
  formatVND,
} from '../lib/api';

export default function OwnerPortal({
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
  onToggleLang,
  showToast,
}) {
  const storeInfo = useStoreInfo();
  const [activeTab, setActiveTab] = useState('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [chartMode, setChartMode] = useState('30D');
  const [periodRange, setPeriodRange] = useState({ from: '', to: '' });
  const [data, setData] = useState(null);
  const [customers, setCustomers] = useState([]);

  const [targetInput, setTargetInput] = useState(360000000);
  const [targetOrdersInput, setTargetOrdersInput] = useState(3500);
  const [targetProfitInput, setTargetProfitInput] = useState(35000000);
  const [targetAovInput, setTargetAovInput] = useState(115000);
  const [targetNote, setTargetNote] = useState('Mục tiêu doanh thu tháng Thương hiệu Bếp Việt');
  const [dishTargetForm, setDishTargetForm] = useState({ menu_item_id: 'MC01', target_qty: 600, note: '' });
  const [savingDishTarget, setSavingDishTarget] = useState(false);
  const [staffKpiRoleFilter, setStaffKpiRoleFilter] = useState('ALL');
  const [editingStaffKpi, setEditingStaffKpi] = useState(null);
  const [savingStaffKpi, setSavingStaffKpi] = useState(false);
  const [applyingKpiBonusId, setApplyingKpiBonusId] = useState(null);

  const [editingEmp, setEditingEmp] = useState(null);
  const [empForm, setEmpForm] = useState({
    name: '',
    title: 'Nhân viên',
    shift_rule: 'Đăng ký ca',
    wage_per_shift: 200000,
    status: 'Đang làm',
    note: '',
  });

  const [newTableZone, setNewTableZone] = useState('Trong nhà');
  const [newTableCap, setNewTableCap] = useState(4);
  const [tableCapFilter, setTableCapFilter] = useState('ALL');
  const [tableStatusFilter, setTableStatusFilter] = useState('ALL');
  const [confirmDeleteTable, setConfirmDeleteTable] = useState(null);
  const [deletingTable, setDeletingTable] = useState(false);

  const [payrollFrom, setPayrollFrom] = useState('2026-11-07');
  const [payrollTo, setPayrollTo] = useState('2026-12-06');
  const [payrollRows, setPayrollRows] = useState(null);
  const [payrollLoading, setPayrollLoading] = useState(false);
  const [editingBonus, setEditingBonus] = useState(null);
  const [savingBonus, setSavingBonus] = useState(false);

  const [newVoucherCode, setNewVoucherCode] = useState('');
  const [newVoucherVal, setNewVoucherVal] = useState(15000);
  const [newVoucherMin, setNewVoucherMin] = useState(120000);
  const [newVoucherLimitMode, setNewVoucherLimitMode] = useState('date'); // date | quantity | both
  const [newVoucherEndDate, setNewVoucherEndDate] = useState('2026-12-31');
  const [newVoucherMaxUses, setNewVoucherMaxUses] = useState(100);
  const [confirmVoucher, setConfirmVoucher] = useState(null);
  const [togglingVoucher, setTogglingVoucher] = useState(false);
  const [storeForm, setStoreForm] = useState(null);
  const [savingSettings, setSavingSettings] = useState(false);

  const [editingDish, setEditingDish] = useState(null);
  const [menuCatFilter, setMenuCatFilter] = useState('ALL');
  const [rfmFilter, setRfmFilter] = useState('ALL');
  const [menuSort, setMenuSort] = useState({ key: null, dir: null });
  const [payrollSort, setPayrollSort] = useState({ key: null, dir: null });
  const [customerSort, setCustomerSort] = useState({ key: null, dir: null });
  const [financeSubTab, setFinanceSubTab] = useState('summary'); // summary | expenses
  const [expenseMethodFilter, setExpenseMethodFilter] = useState('ALL');
  const [expenseSort, setExpenseSort] = useState({ key: null, dir: null });
  const [ownerPropFilter, setOwnerPropFilter] = useState('ALL');
  const [ownerPropNotes, setOwnerPropNotes] = useState({});
  const [reviewingPropId, setReviewingPropId] = useState(null);

  const [feedbackList, setFeedbackList] = useState([]);
  const [pendingFeedbackCount, setPendingFeedbackCount] = useState(0);
  const [fbRoleFilter, setFbRoleFilter] = useState('ALL');
  const [fbStatusFilter, setFbStatusFilter] = useState('ALL');
  const [fbReplyDrafts, setFbReplyDrafts] = useState({});
  const [replyingFbId, setReplyingFbId] = useState(null);

  const toggleSort = (setter, key) => {
    setter((prev) => {
      if (prev.key !== key) return { key, dir: 'desc' };
      if (prev.dir === 'desc') return { key, dir: 'asc' };
      return { key: null, dir: null };
    });
  };

  const sortNumericList = (arr, sortState) => {
    if (!sortState?.key || !sortState?.dir) return arr;
    return [...arr].sort((a, b) => {
      const va = Number(a[sortState.key] || 0);
      const vb = Number(b[sortState.key] || 0);
      return sortState.dir === 'desc' ? vb - va : va - vb;
    });
  };

  const renderSortTh = (label, sortKey, state, setter, extraClass = '') => {
    const active = state.key === sortKey;
    const isDesc = active && state.dir === 'desc';
    const isAsc = active && state.dir === 'asc';
    return (
      <th className={`py-2 pr-3 whitespace-nowrap ${extraClass}`}>
        <button
          type="button"
          onClick={() => toggleSort(setter, sortKey)}
          title={
            isDesc
              ? `${label}: Đang xếp Lớn → Nhỏ (nhấn để đổi Nhỏ → Lớn)`
              : isAsc
              ? `${label}: Đang xếp Nhỏ → Lớn (nhấn để về mặc định)`
              : `Nhấn để sắp xếp ${label} từ Lớn → Nhỏ`
          }
          className={`inline-flex items-center gap-1 font-bold transition-colors cursor-pointer select-none ${
            active ? 'text-[#0B5B33]' : 'text-gray-500 hover:text-[#0B5B33]'
          }`}
        >
          <span>{label}</span>
          <span
            className={`inline-flex items-center justify-center w-4 h-4 rounded ${
              active ? 'bg-emerald-100 text-[#0B5B33]' : 'text-gray-400'
            }`}
          >
            {isDesc ? (
              <ArrowDown className="w-3 h-3" />
            ) : isAsc ? (
              <ArrowUp className="w-3 h-3" />
            ) : (
              <ArrowUpDown className="w-3 h-3" />
            )}
          </span>
        </button>
      </th>
    );
  };

  const loadFeedback = async () => {
    try {
      const fbRes = await apiGet('/api/feedback');
      setFeedbackList(fbRes.feedback || []);
      setPendingFeedbackCount(Number(fbRes.pendingCount || 0));
    } catch {
      // ignore initial feedback fetch errors
    }
  };

  const loadData = async (overrideRange = null) => {
    try {
      const range = overrideRange || periodRange;
      const qs =
        range?.from && range?.to
          ? `?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`
          : '';
      const [res] = await Promise.all([apiGet(`/api/owner/overview${qs}`), loadFeedback()]);
      setData(res);
      if (res.dateRange && (!range?.from || !range?.to)) {
        setPeriodRange({ from: res.dateRange.from, to: res.dateRange.to });
      }
      if (res.target?.target_amount) {
        setTargetInput(res.target.target_amount);
      }
      if (res.target?.target_orders) {
        setTargetOrdersInput(Number(res.target.target_orders));
      }
      if (res.target?.target_profit !== undefined && res.target?.target_profit !== null) {
        setTargetProfitInput(Number(res.target.target_profit));
      }
      if (res.target?.target_aov) {
        setTargetAovInput(Number(res.target.target_aov));
      }
      if (res.target?.note) {
        setTargetNote(res.target.note);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDateRangeChange = async (nextRange) => {
    setPeriodRange(nextRange);
    await loadData(nextRange);
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (activeTab === 'customers' && customers.length === 0) {
      apiGet('/api/customers')
        .then((d) => setCustomers(d.customers || []))
        .catch(() => {});
    }
    if (activeTab === 'feedback') {
      loadFeedback();
    }
  }, [activeTab]);

  useEffect(() => {
    const onEsc = (e) => {
      if (e.key === 'Escape') {
        if (editingEmp) setEditingEmp(null);
        else if (editingDish) setEditingDish(null);
        else if (editingBonus) setEditingBonus(null);
        else if (confirmVoucher) setConfirmVoucher(null);
        else if (confirmDeleteTable) setConfirmDeleteTable(null);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [editingEmp, editingDish, editingBonus, confirmVoucher, confirmDeleteTable]);

  const handleUpdateTarget = async (e) => {
    e.preventDefault();
    if (!targetInput || Number(targetInput) <= 0 || !targetOrdersInput || Number(targetOrdersInput) <= 0 || !targetAovInput || Number(targetAovInput) <= 0) {
      showToast('Vui lòng nhập các chỉ tiêu là số dương lớn hơn 0.', 'error');
      return;
    }
    try {
      await apiPut('/api/owner/target', {
        target_amount: Math.max(1, Math.round(Number(targetInput))),
        target_orders: Math.max(1, Math.round(Number(targetOrdersInput))),
        target_profit: Math.max(0, Math.round(Number(targetProfitInput))),
        target_aov: Math.max(1, Math.round(Number(targetAovInput))),
        note: targetNote,
      });
      await loadData();
      showToast(`Đã lưu bộ Mục tiêu tháng (Doanh thu ${formatVND(targetInput)} • ${formatNumber(targetOrdersInput)} đơn)!`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSaveDishTarget = async (e) => {
    e.preventDefault();
    if (!dishTargetForm.menu_item_id) return;
    setSavingDishTarget(true);
    try {
      await apiPost('/api/owner/dish-targets', {
        menu_item_id: dishTargetForm.menu_item_id,
        target_qty: Math.max(1, Number(dishTargetForm.target_qty || 1)),
        note: dishTargetForm.note || '',
      });
      setDishTargetForm((prev) => ({ ...prev, note: '' }));
      await loadData();
      showToast('Đã lưu mục tiêu bán hàng cho món ăn!');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSavingDishTarget(false);
    }
  };

  const handleDeleteDishTarget = async (menuItemId, dishName) => {
    try {
      await apiDelete(`/api/owner/dish-targets/${menuItemId}`);
      await loadData();
      showToast(`Đã gỡ mục tiêu món ${dishName}.`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSaveStaffKpi = async (e) => {
    e.preventDefault();
    if (!editingStaffKpi) return;
    setSavingStaffKpi(true);
    try {
      await apiPut(`/api/owner/staff-kpi/${editingStaffKpi.employee_id}`, {
        metric_type: editingStaffKpi.metric_type,
        target_value: Math.max(1, Number(editingStaffKpi.target_value || 1)),
        bonus_amount: Math.max(0, Number(editingStaffKpi.bonus_amount || 0)),
        note: editingStaffKpi.note || '',
      });
      setEditingStaffKpi(null);
      await loadData();
      showToast(`Đã cập nhật KPI cho ${editingStaffKpi.name}!`);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSavingStaffKpi(false);
    }
  };

  const handleApplyKpiBonus = async (sk) => {
    setApplyingKpiBonusId(sk.employee_id);
    try {
      const res = await apiPost(`/api/owner/staff-kpi/${sk.employee_id}/apply-bonus`, {
        bonus_amount: sk.bonus_amount,
      });
      await Promise.all([loadData(), loadPayrollRange(payrollFrom, payrollTo)]);
      showToast(
        `Đã cộng +${formatVND(sk.bonus_amount)} thưởng KPI cho ${sk.name} (Tổng thưởng Bảng lương: ${formatVND(res.payroll?.bonus || 0)})!`
      );
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setApplyingKpiBonusId(null);
    }
  };

  const openEmpEditor = (emp = null) => {
    if (emp) {
      setEditingEmp(emp);
      setEmpForm({
        name: emp.name,
        title: emp.title,
        shift_rule: emp.shift_rule || 'Đăng ký ca',
        wage_per_shift: emp.wage_per_shift,
        status: emp.status || 'Đang làm',
        note: emp.note || '',
      });
    } else {
      setEditingEmp({ isNew: true });
      setEmpForm({
        name: '',
        title: 'Nhân viên',
        shift_rule: 'Đăng ký ca',
        wage_per_shift: 200000,
        status: 'Đang làm',
        note: '',
      });
    }
  };

  const handleSaveEmployee = async (e) => {
    e.preventDefault();
    try {
      if (editingEmp?.isNew) {
        await apiPost('/api/employees', empForm);
        showToast(`Đã thêm nhân sự mới: ${empForm.name}!`);
      } else {
        await apiPut(`/api/employees/${editingEmp.id}`, empForm);
        showToast(`Đã cập nhật thông tin & lương của ${empForm.name} (đồng bộ bảng lương)!`);
      }
      setEditingEmp(null);
      await loadData();
      onRefreshBootstrap && onRefreshBootstrap();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleAddTable = async (e) => {
    e.preventDefault();
    try {
      const res = await apiPost('/api/tables', { zone: newTableZone, capacity: Number(newTableCap) });
      onRefreshBootstrap && onRefreshBootstrap();
      showToast(`Đã thêm ${res.table.name} (${newTableZone}, ${newTableCap} người)!`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleUpdateTable = async (tbl, updates) => {
    try {
      await apiPut(`/api/tables/${tbl.id}`, updates);
      onRefreshBootstrap && onRefreshBootstrap();
      showToast(`Đã cập nhật ${tbl.name}!`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteTable = async (tbl) => {
    if (!tbl) return;
    setDeletingTable(true);
    try {
      await apiDelete(`/api/tables/${tbl.id}`);
      setConfirmDeleteTable(null);
      onRefreshBootstrap && onRefreshBootstrap();
      showToast(`Đã xóa ${tbl.name} (${tbl.id})!`);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setDeletingTable(false);
    }
  };

  const handleCreateVoucher = async (e) => {
    e.preventDefault();
    try {
      await apiPost('/api/vouchers', {
        code: newVoucherCode,
        discount_value: Number(newVoucherVal),
        min_order_value: Number(newVoucherMin),
        limit_mode: newVoucherLimitMode,
        end_date: newVoucherEndDate,
        max_uses: Number(newVoucherMaxUses),
      });
      setNewVoucherCode('');
      await loadData();
      onRefreshBootstrap && onRefreshBootstrap();
      showToast(`Đã phát hành mã Voucher ${newVoucherCode.toUpperCase()}!`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleToggleVoucherStatus = async (voucher) => {
    if (!voucher) return;
    setTogglingVoucher(true);
    try {
      const nextStatus = voucher.status === 'Đang hoạt động' ? 'Ngưng phát hành' : 'Đang hoạt động';
      await apiPut(`/api/vouchers/${voucher.id}`, { status: nextStatus });
      setConfirmVoucher(null);
      await loadData();
      onRefreshBootstrap && onRefreshBootstrap();
      showToast(
        nextStatus === 'Ngưng phát hành'
          ? `Đã dừng phát hành Voucher ${voucher.code}!`
          : `Đã mở phát hành lại Voucher ${voucher.code}!`
      );
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setTogglingVoucher(false);
    }
  };

  const openAddNewDish = () => {
    setEditingDish({
      isNew: true,
      name: '',
      category: 'Món chính',
      region: 'Miền Nam',
      price: 55000,
      cost: 24000,
      status: 'Đang bán',
      image_url: '/images/dishes/MC01.png',
      description: '',
    });
  };

  const handleSaveDishPrice = async (e) => {
    e.preventDefault();
    if (!editingDish) return;
    try {
      if (editingDish.isNew) {
        await apiPost('/api/menu', editingDish);
        showToast(`Đã thêm món "${editingDish.name}" vào thực đơn!`);
      } else {
        await apiPut(`/api/menu/${editingDish.id}`, editingDish);
        showToast('Đã cập nhật món ăn thành công!');
      }
      setEditingDish(null);
      await loadData();
      onRefreshBootstrap && onRefreshBootstrap();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  useEffect(() => {
    if (bootstrap?.settings && !storeForm) {
      const st = bootstrap.settings;
      setStoreForm({
        'Tên thương hiệu': st['Tên thương hiệu'] || 'Thương hiệu Bếp Việt',
        'Địa chỉ quán': st['Địa chỉ quán'] || '128 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh',
        Hotline: st['Hotline'] || '1900 6886 – 0909 128 888',
        'Giờ mở cửa': st['Giờ mở cửa'] || '07:00 – 23:00 (Ca Sáng 07:00–15:00 | Ca Tối 15:00–23:00)',
      });
    }
  }, [activeTab, bootstrap, storeForm]);

  const handleSaveStoreSettings = async (e) => {
    e.preventDefault();
    const current = storeForm || {
      'Tên thương hiệu': storeInfo.brandName,
      'Địa chỉ quán': storeInfo.address,
      Hotline: storeInfo.hotline,
      'Giờ mở cửa': storeInfo.hours,
      'Thuế VAT (%)': String(storeInfo.vatRate ?? 8),
      'Phí dịch vụ (%)': String(storeInfo.serviceFeeRate ?? 2),
    };
    const svcRateVal = Math.max(0, Math.min(20, Math.round(Number(current['Phí dịch vụ (%)'] ?? storeInfo.serviceFeeRate ?? 2))));
    const vatRateVal = Math.max(0, Math.min(20, Math.round(Number(current['Thuế VAT (%)'] ?? storeInfo.vatRate ?? 8))));
    const cleaned = {
      'Tên thương hiệu': String(current['Tên thương hiệu'] || '').trim() || 'Thương hiệu Bếp Việt',
      'Địa chỉ quán': String(current['Địa chỉ quán'] || '').trim(),
      Hotline: String(current['Hotline'] || '').trim(),
      'Giờ mở cửa': String(current['Giờ mở cửa'] || '').trim(),
      'Phí dịch vụ (%)': String(svcRateVal),
      'Thuế VAT (%)': String(vatRateVal),
    };
    setSavingSettings(true);
    try {
      await apiPut('/api/settings', { updates: cleaned });
      setStoreForm(cleaned);
      if (onRefreshBootstrap) await onRefreshBootstrap();
      await loadData();
      showToast('Đã lưu và đồng bộ thông tin thương hiệu & quán ăn trên toàn hệ thống!');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleResetDataset = async () => {
    try {
      await apiPost('/api/admin/reset-demo', {});
      setStoreForm(null);
      await loadData();
      if (onRefreshBootstrap) await onRefreshBootstrap();
      showToast('Đã khôi phục toàn bộ dữ liệu gốc từ bộ Excel chuẩn hóa!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const kpis = data?.kpis || {};
  const tables = bootstrap?.tables || [];
  const menu = bootstrap?.menu || [];
  const vouchers = data?.vouchers || bootstrap?.vouchers || [];

  // Crisp minimal sidebar titles (no count/period clutter)
  const navItems = [
    { id: 'overview', label: 'Tổng quan', icon: Home },
    { id: 'finance', label: 'Tài chính', icon: BarChart3 },
    { id: 'target', label: 'Mục tiêu tháng', icon: Target },
    { id: 'employees', label: 'Nhân sự & Lương', icon: Users },
    { id: 'attendance', label: 'Chấm công nhân sự', icon: Clock },
    { id: 'payroll', label: 'Bảng lương', icon: Coins },
    { id: 'menu', label: 'Thực đơn', icon: UtensilsCrossed },
    { id: 'tables', label: 'Bàn ăn', icon: LayoutGrid },
    { id: 'customers', label: 'Khách hàng RFM', icon: UserCheck },
    { id: 'vouchers', label: 'Voucher & Tích điểm', icon: Gift },
    { id: 'proposals', label: 'Đề xuất Quản lý', icon: Lightbulb, badge: data?.pendingProposalsCount || 0 },
    { id: 'feedback', label: 'Hộp thư Góp ý', icon: MessageSquare, badge: pendingFeedbackCount || 0 },
    { id: 'settings', label: 'Cài đặt hệ thống', icon: Settings },
  ];

  const handleReplyFeedback = async (fb, statusOverride = null) => {
    const draft = (fbReplyDrafts[fb.id] !== undefined ? fbReplyDrafts[fb.id] : fb.owner_reply || '').trim();
    const targetStatus = statusOverride || (draft ? 'Đã phản hồi' : 'Đã tiếp nhận');
    if (targetStatus === 'Đã phản hồi' && !draft) {
      showToast('Vui lòng nhập nội dung phản hồi trước khi gửi.', 'error');
      return;
    }
    setReplyingFbId(fb.id);
    try {
      await apiPatch(`/api/feedback/${fb.id}`, {
        status: targetStatus,
        owner_reply: draft,
      });
      await loadFeedback();
      setFbReplyDrafts((prev) => {
        const next = { ...prev };
        delete next[fb.id];
        return next;
      });
      showToast(
        targetStatus === 'Đã phản hồi'
          ? `Đã gửi phản hồi góp ý #${fb.id} tới ${fb.sender_role_label}!`
          : `Đã đánh dấu tiếp nhận góp ý #${fb.id}.`
      );
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setReplyingFbId(null);
    }
  };

  const handleReviewProposal = async (propId, status) => {
    setReviewingPropId(propId);
    try {
      await apiPatch(`/api/proposals/${propId}`, {
        status,
        owner_note: ownerPropNotes[propId] || '',
      });
      await loadData();
      showToast(
        status === 'Đã duyệt'
          ? `Đã duyệt đề xuất #${propId} và gửi thông báo cho Quản lý!`
          : `Đã cập nhật trạng thái "${status}" cho đề xuất #${propId}.`
      );
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setReviewingPropId(null);
    }
  };

  const loadPayrollRange = async (fromDate, toDate) => {
    setPayrollLoading(true);
    try {
      const res = await apiGet(`/api/owner/payroll?from=${fromDate}&to=${toDate}`);
      setPayrollRows(res.payroll || []);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setPayrollLoading(false);
    }
  };

  const handleSaveBonus = async (e) => {
    e.preventDefault();
    if (!editingBonus) return;
    setSavingBonus(true);
    try {
      const bonusVal = Math.max(0, Math.round(Number(editingBonus.bonus || 0)));
      await apiPut(`/api/owner/payroll/${editingBonus.employee_id}/bonus`, {
        bonus: bonusVal,
        note: editingBonus.note || '',
      });
      await Promise.all([loadPayrollRange(payrollFrom, payrollTo), loadData()]);
      showToast(`Đã cập nhật thưởng cho ${editingBonus.employee_name}: ${formatVND(bonusVal)}!`);
      setEditingBonus(null);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSavingBonus(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'payroll') {
      loadPayrollRange(payrollFrom, payrollTo);
    }
  }, [activeTab, payrollFrom, payrollTo]);

  const tabTitles = {
    overview: `Tổng quan kinh doanh – ${storeInfo.brandName}`,
    finance: 'Báo cáo Kết quả Kinh doanh',
    target: 'Thiết lập Mục tiêu & KPI tháng',
    employees: 'Quản lý Nhân sự & Định mức lương',
    attendance: 'Giám sát Chấm công nhân sự (Check-in / Check-out)',
    payroll: `Bảng lương nhân sự (${formatShortDate(payrollFrom)} – ${formatShortDate(payrollTo)})`,
    menu: 'Thực đơn, Giá bán & Biên lãi gộp',
    tables: 'Cấu hình Bàn ăn & Sức chứa',
    customers: 'Khách hàng thành viên & Phân khúc RFM',
    vouchers: 'Quản lý Voucher & Tích điểm',
    proposals: 'Duyệt đề xuất từ Quản lý',
    feedback: 'Hộp thư Góp ý từ Nhân sự & Khách hàng',
    settings: 'Cài đặt ngôn ngữ & Cấu hình hệ thống',
  };

  const tabSubtitles = {
    overview:
      'Tổng hợp nhanh doanh thu thuần, số đơn, mục tiêu tháng, tổng chi, biểu đồ 30 ngày / dự báo 7 ngày và top món bán chạy.',
    finance:
      'Theo dõi kết quả kinh doanh 30 ngày, bảng chi tiết Thu nhập − Chi tiêu = Lợi nhuận, danh sách phiếu chi và dự báo 7 ngày tới.',
    target:
      'Thiết lập mục tiêu toàn quán (Doanh thu, Số đơn, Lợi nhuận, AOV), đặt chỉ tiêu số phần cho món ăn trọng tâm và theo dõi KPI từng nhân sự gắn trực tiếp với Bảng lương.',
    employees:
      'Quản lý danh sách nhân sự, chức danh, quy tắc nhận ca và định mức lương theo ca của từng vị trí.',
    attendance:
      'Theo dõi nhật ký Check-in / Check-out trực tiếp của toàn bộ nhân sự theo từng ca Sáng / Tối và từng vị trí.',
    payroll:
      'Tính lương theo khoảng ngày (Từ ngày – Đến ngày), phụ cấp 3%, cập nhật tiền thưởng nhân sự và bảng tổng hợp theo chức danh.',
    menu:
      'Quản lý danh sách món ăn, thêm món kèm hình ảnh, điều chỉnh giá bán / giá vốn và theo dõi biên lãi gộp từng món.',
    tables:
      'Quản lý sơ đồ bàn theo khu vực (Trong nhà / Ngoài trời), sức chứa (2–12 người) và trạng thái phục vụ trực tiếp của từng bàn.',
    customers: (
      <span className="block space-y-1.5">
        <span className="block font-extrabold text-[#FDE047]">Phân tích phân khúc RFM:</span>
        <span className="block">
          • <strong className="text-white">R (Độ mới):</strong> Lần ghé quán gần nhất.
        </span>
        <span className="block">
          • <strong className="text-white">F (Tần suất):</strong> Tổng số đơn đã đặt.
        </span>
        <span className="block">
          • <strong className="text-white">M (Chi tiêu):</strong> Tổng số tiền đã mua.
        </span>
        <span className="block pt-1 border-t border-emerald-400/20 text-[11px] text-emerald-200/90">
          Phân loại nhóm VIP, Trung thành để chăm sóc đúng đối tượng.
        </span>
      </span>
    ),
    vouchers:
      'Phát hành mã giảm giá theo thời hạn hoặc giới hạn số lượng lượt dùng, theo dõi lượt sử dụng và dừng/mở lại mã linh hoạt.',
    proposals:
      'Xem xét, phản hồi và duyệt hoặc từ chối các đề xuất tuyển dụng, tăng lương/thưởng, sự kiện khuyến mãi và vận hành do Quản lý gửi lên.',
    feedback:
      'Tiếp nhận và phản hồi trực tiếp mọi góp ý từ Khách hàng, Quản lý, Nhân viên, Đầu bếp, Thu ngân và Bảo vệ & Tạp vụ gửi về Chủ quán.',
    settings:
      'Chuyển đổi ngôn ngữ giao diện (Việt / Anh), chỉnh sửa thông tin thương hiệu – quán ăn và xem các thông số vận hành chuẩn hóa.',
  };

  const forecastTotalOrders = (data?.forecast7d || []).reduce((s, f) => s + Number(f.predicted_orders || 0), 0);

  const chartPoints =
    chartMode === '30D'
      ? (data?.dailyMetrics || []).map((d) => ({
          label: `${d.date.slice(8, 10)}/${d.date.slice(5, 7)}`,
          value: d.daily_revenue,
          subLabel: `${formatNumber(d.total_orders || d.completed_orders || 0)} đơn`,
        }))
      : (data?.forecast7d || []).map((f) => ({
          label: `${f.date.slice(8, 10)}/${f.date.slice(5, 7)}`,
          value: f.predicted_revenue,
          subLabel: `${formatNumber(f.predicted_orders || 0)} đơn`,
          pointTag: `${formatNumber(f.predicted_orders || 0)} đơn`,
        }));

  const statusColors = {
    'Hoàn thành': '#16A34A',
    'Đang chế biến': '#F59E0B',
    'Chờ thanh toán': '#EF4444',
    'Chờ nhân viên xác nhận': '#3B82F6',
    'Đã hủy': '#9CA3AF',
  };

  const groupColors = ['#16A34A', '#F59E0B', '#3B82F6', '#8B5CF6', '#EC4899', '#9CA3AF'];

  const activeDateRange = data?.dateRange || {
    from: '2026-11-07',
    to: '2026-12-06',
    minDate: '2026-11-07',
    maxDate: '2026-12-06',
    daysCount: 30,
    isFullPeriod: true,
  };
  const fmtDDMM = (iso) => (iso && iso.length >= 10 ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : iso || '');
  const fmtDDMMYYYY = (iso) =>
    iso && iso.length >= 10 ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : iso || '';
  const periodDaysLabel = `${activeDateRange.daysCount} ngày`;
  const periodSpanLabel =
    activeDateRange.from === activeDateRange.to
      ? fmtDDMMYYYY(activeDateRange.from)
      : `${fmtDDMM(activeDateRange.from)} – ${fmtDDMMYYYY(activeDateRange.to)}`;

  return (
    <RoleShell
      roleTitle={tabTitles[activeTab] || 'Tổng quan kinh doanh'}
      roleSubtitle={tabSubtitles[activeTab] || tabSubtitles.overview}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      searchPlaceholder="Tìm món ăn, nhân viên, khách hàng..."
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      session={session}
      onQuickSwitchRole={onQuickSwitchRole}
      onSelectProfile={onSelectProfile}
      onOpenLogin={onOpenLogin}
      onLogout={onLogout}
      notifications={notifications}
      onMarkNotificationsRead={onMarkNotificationsRead}
      dateRange={activeDateRange}
      onDateRangeChange={handleDateRangeChange}
      lang={lang}
    >
      {/* TAB 1: OVERVIEW — Auto-fills Viewport Cleanly to Bottom Margin (Zero Dead Void!) */}
      {activeTab === 'overview' && (
        <div className="xl:min-h-[calc(100vh-158px)] flex flex-col gap-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 shrink-0">
          {(() => {
            const revVal = Number(kpis.totalNetRevenue || 0);
            const tgtVal = Number(kpis.targetAmount || 0);
            const diffTarget = revVal - tgtVal;
            const diffPct = tgtVal > 0 ? Math.abs((diffTarget / tgtVal) * 100).toFixed(1) : '0.0';
            const isUp = diffTarget >= 0;
            return (
              <div className="bv-kpi bg-gradient-to-br from-[#EEF8F2] to-white border border-emerald-200/80 rounded-2xl px-3.5 py-2.5 flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-white text-[#0E6B3C] flex items-center justify-center shadow-xs ring-1 ring-emerald-100 shrink-0">
                  <Coins className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11.5px] font-semibold text-[#486353] truncate">Doanh thu thuần ({periodDaysLabel})</div>
                  <div className="text-lg font-extrabold text-[#113522] whitespace-nowrap tabular-nums leading-tight">
                    {formatVND(revVal)}
                  </div>
                  <div
                    title={`${isUp ? 'Tăng' : 'Giảm'} ${formatVND(Math.abs(diffTarget))} (${isUp ? '+' : '-'}${diffPct}%) so với Target ${formatVND(tgtVal)}`}
                    className={`text-[11px] font-bold whitespace-nowrap tabular-nums ${
                      isUp ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    {diffTarget === 0
                      ? '✓ Đạt đúng 100% Target'
                      : isUp
                      ? `▲ ${diffPct}% so với Target`
                      : `▼ ${diffPct}% so với Target`}
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="bv-kpi bg-gradient-to-br from-[#FFF8F3] to-white border border-orange-200/80 rounded-2xl px-3.5 py-2.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white text-orange-600 flex items-center justify-center shadow-xs ring-1 ring-orange-100 shrink-0">
              <TrendingUp className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11.5px] font-semibold text-[#6E4D3B] truncate">Đơn hoàn thành ({periodDaysLabel})</div>
              <div className="text-lg font-extrabold text-[#113522] whitespace-nowrap leading-tight">
                {formatNumber(kpis.totalCompletedOrders)} đơn
              </div>
              <div className="text-[11px] text-gray-600 whitespace-nowrap">
                Ngày cuối: <strong>{kpis.latestDayOrders || 0} đơn</strong>
              </div>
            </div>
          </div>

          <div
            onClick={() => setActiveTab('target')}
            className="bv-kpi bg-gradient-to-br from-[#FFF9ED] to-white border border-amber-200/80 rounded-2xl px-3.5 py-2.5 flex items-center gap-3 cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-white text-amber-600 flex items-center justify-center shadow-xs ring-1 ring-amber-100 shrink-0">
              <Target className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11.5px] font-semibold text-[#69563A] truncate">Mục tiêu tháng (Target)</div>
              <div className="text-lg font-extrabold text-[#113522] whitespace-nowrap tabular-nums leading-tight">
                {formatVND(kpis.targetAmount)}
              </div>
              <div className="text-[11px] text-amber-800 font-semibold whitespace-nowrap">
                Đạt {kpis.targetPct || 0}% • Điều chỉnh →
              </div>
            </div>
          </div>

          <div
            onClick={() => {
              setFinanceSubTab('expenses');
              setActiveTab('finance');
            }}
            className="bv-kpi bg-gradient-to-br from-[#FFF5F5] to-white border border-rose-200/80 rounded-2xl px-3.5 py-2.5 flex items-center gap-3 cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-white text-rose-600 flex items-center justify-center shadow-xs ring-1 ring-rose-100 shrink-0">
              <Wallet className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11.5px] font-semibold text-[#734141] truncate">Tổng chi</div>
              <div className="text-lg font-extrabold text-[#113522] whitespace-nowrap tabular-nums leading-tight">
                {formatVND(kpis.totalExpense)}
              </div>
              <div className="text-[11px] text-rose-700 font-semibold whitespace-nowrap">
                {kpis.expenseCount || 0} phiếu chi • Xem chi tiết →
              </div>
            </div>
          </div>
        </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-stretch xl:flex-1">
            {/* Revenue Line Chart (8/12) */}
            <div className="xl:col-span-8 bv-card rounded-3xl px-4.5 py-4 flex flex-col justify-between gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-extrabold text-[14.5px] text-[#123524]">
                    {chartMode === '30D'
                      ? `Biểu đồ doanh thu ${periodDaysLabel} (${periodSpanLabel})`
                      : 'Dự báo 7 ngày tới (07/12 – 13/12/2026)'}
                  </h2>
                  {chartMode === '7D' && forecastTotalOrders > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[#0B5B33] text-[11px] font-extrabold whitespace-nowrap tabular-nums">
                      Dự kiến: {formatNumber(forecastTotalOrders)} đơn
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setChartMode('30D')}
                    className={`px-3 py-1 rounded-xl text-xs font-bold whitespace-nowrap transition-all active:scale-95 cursor-pointer ${
                      chartMode === '30D'
                        ? 'bg-gradient-to-r from-[#0E6B3C] to-[#0B5B33] text-white shadow-xs'
                        : 'bg-[#F5F2EB] text-gray-700 hover:bg-emerald-50'
                    }`}
                  >
                    {activeDateRange.isFullPeriod ? '30 ngày qua' : `${activeDateRange.daysCount} ngày chọn`}
                  </button>
                  <button
                    onClick={() => setChartMode('7D')}
                    className={`px-3 py-1 rounded-xl text-xs font-bold whitespace-nowrap transition-all active:scale-95 cursor-pointer ${
                      chartMode === '7D'
                        ? 'bg-gradient-to-r from-[#0E6B3C] to-[#0B5B33] text-white shadow-xs'
                        : 'bg-[#F5F2EB] text-gray-700 hover:bg-emerald-50'
                    }`}
                  >
                    Dự báo 7 ngày
                  </button>
                </div>
              </div>

              <div className="flex-1 flex items-center">
                <AreaLineChart
                  data={chartPoints}
                  xKey="label"
                  yKey="value"
                  height={185}
                  showPointTags={chartMode === '7D'}
                />
              </div>
            </div>

            {/* Order Status Breakdown Donut (4/12) — Stretched to Exact Same Height */}
            <div className="xl:col-span-4 bv-card rounded-3xl px-4.5 py-4 flex flex-col justify-between gap-2.5">
              <h2 className="font-extrabold text-[14.5px] text-[#123524]">Trạng thái đơn hàng toàn kỳ</h2>

              <div className="flex items-center gap-3.5 my-auto">
                <DonutChart
                  size={124}
                  centerTop={formatNumber(
                    (data?.statusBreakdown || []).reduce((s, r) => s + Number(r.cnt || 0), 0)
                  )}
                  centerBottom="tổng đơn"
                  segments={(data?.statusBreakdown || []).map((s) => ({
                    value: s.cnt,
                    color: statusColors[s.order_status] || '#10B981',
                    label: s.order_status === 'Chờ nhân viên xác nhận' ? 'Chờ NV xác nhận' : s.order_status,
                  }))}
                />
                <div className="space-y-1 text-[11.5px] flex-1 min-w-0">
                  {(data?.statusBreakdown || []).map((s) => (
                    <div key={s.order_status} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 truncate">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: statusColors[s.order_status] || '#10B981' }}
                        />
                        <span className="truncate">
                          {s.order_status === 'Chờ nhân viên xác nhận' ? 'Chờ NV xác nhận' : s.order_status}
                        </span>
                      </span>
                      <strong className="whitespace-nowrap tabular-nums">{formatNumber(s.cnt)}</strong>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-gray-100">
                <div className="grid grid-cols-3 gap-1.5 text-center text-[10.5px]">
                  {(data?.channelBreakdown || []).map((c) => (
                    <div key={c.channel} className="py-1.5 px-1 rounded-xl bg-[#FBF9F5] border border-[#EFEAE0]">
                      <div className="text-gray-500 leading-tight">{c.channel}</div>
                      <div className="font-extrabold text-[#0B5B33] whitespace-nowrap tabular-nums">{formatCompactVND(c.rev)}</div>
                    </div>
                  ))}
                </div>
                {(data?.paymentBreakdown || []).length > 0 && (
                  <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
                    {(data?.paymentBreakdown || []).slice(0, 2).map((pm) => (
                      <div key={pm.method} className="px-2 py-1 rounded-xl bg-[#F5FAF7] border border-emerald-100 flex items-center justify-between gap-1">
                        <span className="text-[#4B6154] font-semibold truncate">{pm.method}</span>
                        <strong className="text-[#0B5B33] whitespace-nowrap tabular-nums">{formatCompactVND(pm.rev)}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* BOTTOM ROW: 3 Perfectly Equal-Height Cards Filling Remaining Viewport */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-stretch xl:flex-[1.1]">
            <div className="xl:col-span-4 bv-card rounded-3xl px-4 py-4 flex flex-col justify-between gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-extrabold text-[13.5px] text-[#123524] whitespace-nowrap">🔥 Top 5 Món bán chạy</h3>
                <button onClick={() => setActiveTab('menu')} className="text-[11.5px] font-bold text-[#0E6B3C] hover:underline whitespace-nowrap cursor-pointer">
                  Xem {menu.length} món →
                </button>
              </div>
              <div className="flex-1 flex flex-col justify-between gap-1.5 text-xs">
                {(data?.topDishes || []).slice(0, 5).map((dish, idx) => (
                  <div key={dish.id} className="group flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-[#FBF9F5] hover:bg-emerald-50/55 border border-transparent hover:border-emerald-200/80 transition-all duration-200 hover:translate-x-0.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded-full bg-gradient-to-br from-[#0F7340] to-[#084426] text-white text-[11px] font-extrabold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <img src={dish.image_url} alt={dish.name} className="w-8 h-8 rounded-lg object-cover shrink-0 group-hover:scale-105 transition-transform duration-300" />
                      <div className="min-w-0 leading-tight">
                        <div className="font-bold text-[12px] text-[#143623] truncate">{dish.name}</div>
                        <div className="text-[10.5px] text-gray-500">Đã bán: {formatNumber(dish.sold_30d)}</div>
                      </div>
                    </div>
                    <span className="font-extrabold text-[12px] text-[#0B5B33] whitespace-nowrap tabular-nums shrink-0">{formatVND(dish.revenue_30d)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="xl:col-span-4 bv-card rounded-3xl px-4 py-4 flex flex-col justify-between gap-2.5">
              <h3 className="font-extrabold text-[13.5px] text-[#123524]">Chi phí nhập nguyên liệu theo nhóm</h3>
              <div className="flex items-center gap-3.5 my-auto">
                <DonutChart
                  size={128}
                  centerTop={formatCompactVND(
                    (data?.ingredientCostByGroup || []).reduce((s, r) => s + Number(r.total_spend || 0), 0)
                  )}
                  centerBottom="nhập kho"
                  segments={(data?.ingredientCostByGroup || []).map((g, i) => ({
                    value: g.total_spend,
                    color: groupColors[i % groupColors.length],
                    label: g.group_name,
                  }))}
                />
                <div className="space-y-1.5 text-[11.5px] flex-1 min-w-0">
                  {(data?.ingredientCostByGroup || []).slice(0, 6).map((g, i) => (
                    <div key={g.group_name} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 truncate">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: groupColors[i % groupColors.length] }} />
                        <span className="truncate">{g.group_name}</span>
                      </span>
                      <strong className="whitespace-nowrap tabular-nums">{formatCompactVND(g.total_spend)}</strong>
                    </div>
                  ))}
                </div>
              </div>
              <div className="px-3 py-2 rounded-xl bg-[#EEF8F2] border border-emerald-200/70 text-[11.5px] space-y-1">
                <div className="flex items-center justify-between text-gray-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span>Giá vốn định lượng (COGS)</span>
                    <InfoHelpTip
                      placement="top"
                      text={
                        <span className="block space-y-1">
                          <span className="block font-extrabold text-[#FDE047]">COGS (Cost of Goods Sold — Giá vốn hàng bán):</span>
                          <span className="block">Tổng chi phí nguyên liệu trực tiếp theo công thức định lượng để chế biến các món đã bán.</span>
                          <span className="block pt-1 border-t border-emerald-400/20 text-[11px] text-emerald-200/90">
                            Không bao gồm lương nhân viên, tiền thuê mặt bằng, điện nước hay chi phí vận hành khác.
                          </span>
                        </span>
                      }
                    />
                    <span>:</span>
                  </span>
                  <strong className="whitespace-nowrap tabular-nums">{formatVND(kpis.totalCogs30d)}</strong>
                </div>
                <div className="flex items-center justify-between font-extrabold text-[#0B5B33]">
                  <span className="inline-flex items-center gap-1.5">
                    <span>Lãi gộp (Doanh thu − COGS)</span>
                    <InfoHelpTip
                      placement="top"
                      text="Lãi gộp = Doanh thu món thuần + Phí DV trừ đi Giá vốn nguyên liệu (COGS), chưa trừ chi phí lương, mặt bằng và vận hành."
                    />
                    <span>:</span>
                  </span>
                  <span className="whitespace-nowrap tabular-nums">{formatVND(kpis.grossProfit30d)}</span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-emerald-700 font-bold pt-0.5 border-t border-emerald-200/70">
                  <span>Biên lãi gộp ước tính:</span>
                  <span className="tabular-nums">
                    {kpis.totalNetRevenue > 0
                      ? `${((Number(kpis.grossProfit30d || 0) / Number(kpis.totalNetRevenue)) * 100).toFixed(1)}%`
                      : '0%'}
                  </span>
                </div>
              </div>
            </div>

            <div className="xl:col-span-4 bv-card rounded-3xl px-4 py-4 flex flex-col justify-between gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-extrabold text-[13.5px] text-[#123524]">Nhật ký hoạt động hệ thống</h3>
                <span className="text-[11px] font-bold text-[#0E6B3C] whitespace-nowrap">Gần nhất</span>
              </div>
              <div className="flex-1 flex flex-col justify-between gap-1.5 text-xs">
                {(data?.recentLogs || []).slice(0, 5).map((l) => (
                  <div key={l.id} className="px-2.5 py-2 rounded-xl bg-[#FBF9F5] border border-gray-100 flex items-center justify-between gap-2">
                    <div className="min-w-0 leading-tight">
                      <div className="font-bold text-[12px] text-[#143623] truncate">{l.action}</div>
                      <div className="text-[11px] text-gray-500 mt-0.5">{l.role_code} • {l.log_time}</div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold whitespace-nowrap shrink-0">
                      {l.result}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FULL FINANCIAL SUMMARY, 7-DAY FORECAST & EXPENSE VOUCHERS */}
      {activeTab === 'finance' && (() => {
        const allExpenses = data?.expenses || [];
        const expenseMethods = data?.expenseByMethod || [];
        const filteredExpenses = sortNumericList(
          allExpenses.filter((ex) => {
            if (expenseMethodFilter !== 'ALL' && (ex.method || '') !== expenseMethodFilter) return false;
            if (searchQuery.trim()) {
              const q = searchQuery.toLowerCase();
              return (
                (ex.id || '').toLowerCase().includes(q) ||
                (ex.description || '').toLowerCase().includes(q) ||
                (ex.ref_id || '').toLowerCase().includes(q) ||
                (ex.actor || '').toLowerCase().includes(q) ||
                (ex.method || '').toLowerCase().includes(q)
              );
            }
            return true;
          }),
          expenseSort
        );
        const filteredExpenseSum = filteredExpenses.reduce((s, r) => s + Number(r.amount || 0), 0);

        // Compute exact Revenue - Operating Expenses = Net Profit breakdown
        const totalIncomeVal = Number(kpis.totalNetRevenue || 0);
        const totalExpenseVal = Number(kpis.totalExpense || allExpenses.reduce((s, r) => s + Number(r.amount || 0), 0));
        const netProfitVal = totalIncomeVal - totalExpenseVal;
        const netProfitPct = totalIncomeVal > 0 ? ((netProfitVal / totalIncomeVal) * 100).toFixed(1) : '0.0';

        let expIngredients = 0;
        let expIngredientsCnt = 0;
        let expPayroll = 0;
        let expPayrollCnt = 0;
        let expRent = 0;
        let expRentCnt = 0;
        let expOtherOp = 0;
        let expOtherOpCnt = 0;
        for (const ex of allExpenses) {
          const amt = Number(ex.amount || 0);
          const desc = (ex.description || '').toLowerCase();
          if (desc.includes('nguyên liệu')) {
            expIngredients += amt;
            expIngredientsCnt += 1;
          } else if (desc.includes('lương')) {
            expPayroll += amt;
            expPayrollCnt += 1;
          } else if (desc.includes('mặt bằng') || desc.includes('thuê')) {
            expRent += amt;
            expRentCnt += 1;
          } else {
            expOtherOp += amt;
            expOtherOpCnt += 1;
          }
        }
        const expenseBreakdownRows = [
          { label: 'Chi mua nguyên liệu (nhập kho)', count: expIngredientsCnt, amount: expIngredients },
          { label: 'Chi lương & phụ cấp nhân sự', count: expPayrollCnt, amount: expPayroll },
          { label: 'Chi phí thuê mặt bằng', count: expRentCnt, amount: expRent },
          { label: 'Chi phí vận hành khác (điện, nước, gas, bao bì, marketing...)', count: expOtherOpCnt, amount: expOtherOp },
        ].filter((r) => r.amount > 0);

        return (
          <div className="space-y-4">
            {/* Sub-tab Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1 bg-[#F5F2EB] p-1 rounded-2xl border border-[#E6E0D3] text-xs">
                <button
                  type="button"
                  onClick={() => setFinanceSubTab('summary')}
                  className={`inline-flex items-center px-3.5 py-1.5 rounded-xl font-bold transition-colors duration-75 cursor-pointer whitespace-nowrap ${
                    financeSubTab === 'summary'
                      ? 'bg-[#0B5B33] text-white shadow-2xs'
                      : 'text-[#284534] hover:bg-white'
                  }`}
                >
                  Báo cáo Kết quả
                </button>
                <button
                  type="button"
                  onClick={() => setFinanceSubTab('expenses')}
                  className={`inline-flex items-center px-3.5 py-1.5 rounded-xl font-bold transition-colors duration-75 cursor-pointer whitespace-nowrap ${
                    financeSubTab === 'expenses'
                      ? 'bg-[#0B5B33] text-white shadow-2xs'
                      : 'text-[#284534] hover:bg-white'
                  }`}
                >
                  <span>Chi tiết phiếu chi</span>
                  <sup
                    className={`ml-[3px] -top-[0.45em] text-[11px] font-extrabold leading-none tabular-nums ${
                      financeSubTab === 'expenses' ? 'text-[#FDE047]' : 'text-rose-600'
                    }`}
                  >
                    {allExpenses.length}
                  </sup>
                </button>
              </div>
            </div>

            {financeSubTab === 'summary' ? (
              <div className="space-y-4">
                <div className="grid lg:grid-cols-12 gap-5 items-stretch">
                  <div className="lg:col-span-6 bv-card rounded-3xl p-5 flex flex-col h-full">
                    <div className="flex items-center justify-between gap-2 min-h-[28px] mb-3.5">
                      <h2 className="font-extrabold text-[15px] xl:text-base text-[#123524]">
                        Báo cáo Kết quả Kinh doanh & Dòng tiền {periodDaysLabel} ({periodSpanLabel})
                      </h2>
                    </div>
                    <div className="overflow-x-auto flex-1 flex flex-col">
                      <table className="w-full h-full text-[13px] xl:text-[13.5px]">
                        <thead>
                          <tr className="text-left text-gray-500 border-b">
                            <th className="py-2.5 pr-3">Khoản mục tài chính</th>
                            <th className="py-2.5 px-3 text-right whitespace-nowrap">Giá trị</th>
                            <th className="py-2.5 pl-3">Diễn giải</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {(data?.financial30d || []).map((f) => {
                            const isBold = f.item_name === f.item_name.toUpperCase();
                            const isPct = f.item_name.includes('(%)');
                            const cleanExp = String(f.explanation || '').replace(/\s*P&L/gi, '');
                            return (
                              <tr key={f.id} className={isBold ? 'bg-emerald-50/70 font-extrabold text-[#0B5B33]' : ''}>
                                <td className={`py-2.5 pr-3 ${isBold ? 'pl-2' : ''}`}>{f.item_name}</td>
                                <td className="py-2.5 px-3 text-right font-bold whitespace-nowrap tabular-nums">
                                  {isPct ? `${f.amount}%` : formatVND(f.amount)}
                                </td>
                                <td className="py-2.5 pl-3 pr-2 text-gray-500 font-normal">{cleanExp}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Bảng chi tiết Tổng Thu nhập − Tổng Chi tiêu (Chi phí vận hành) = Lợi nhuận */}
                  <div className="lg:col-span-6 bv-card rounded-3xl p-5 flex flex-col h-full">
                    <div className="flex items-center justify-between gap-2 min-h-[28px] mb-3.5">
                      <h2 className="font-extrabold text-[15px] xl:text-base text-[#123524]">
                        Bảng chi tiết Thu nhập − Chi tiêu = Lợi nhuận
                      </h2>
                      <button
                        type="button"
                        onClick={() => setFinanceSubTab('expenses')}
                        className="text-xs xl:text-[13px] font-bold text-rose-700 hover:underline whitespace-nowrap cursor-pointer"
                      >
                        Xem {allExpenses.length} phiếu chi →
                      </button>
                    </div>

                    <div className="overflow-x-auto flex-1 flex flex-col">
                      <table className="w-full h-full text-[13px] xl:text-[13.5px]">
                        <thead>
                          <tr className="text-left text-gray-500 border-b">
                            <th className="py-2.5 pr-2">Hạng mục Thu / Chi</th>
                            <th className="py-2.5 px-3 text-right whitespace-nowrap">Tỷ trọng</th>
                            <th className="py-2.5 pl-2 text-right whitespace-nowrap">Số tiền</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          <tr className="bg-emerald-50/70 font-extrabold text-[#0B5B33]">
                            <td className="py-2.5 pl-2 pr-2">A. Tổng Thu nhập của quán (gồm VAT + DV)</td>
                            <td className="py-2.5 px-3 text-right tabular-nums">100%</td>
                            <td className="py-2.5 pl-2 pr-2 text-right whitespace-nowrap tabular-nums">
                              +{formatVND(totalIncomeVal)}
                            </td>
                          </tr>
                          <tr className="text-gray-700 bg-[#FAFBF9]">
                            <td className="py-2.5 pl-4 pr-2 font-semibold">• Doanh thu món thuần (trước VAT & DV)</td>
                            <td className="py-2.5 px-3 text-right tabular-nums">
                              {totalIncomeVal > 0 ? `${((Number(kpis.foodRevenueExTax || 0) / totalIncomeVal) * 100).toFixed(1)}%` : '0.0%'}
                            </td>
                            <td className="py-2.5 pl-2 pr-2 text-right font-bold text-[#143623] whitespace-nowrap tabular-nums">
                              {formatVND(kpis.foodRevenueExTax || 0)}
                            </td>
                          </tr>
                          <tr className="text-indigo-800 bg-indigo-50/35">
                            <td className="py-2.5 pl-4 pr-2 font-semibold">• Thuế GTGT (VAT {kpis.vatRate ?? storeInfo.vatRate}%) thu hộ</td>
                            <td className="py-2.5 px-3 text-right tabular-nums">
                              {totalIncomeVal > 0 ? `${((Number(kpis.totalVat || 0) / totalIncomeVal) * 100).toFixed(1)}%` : '0.0%'}
                            </td>
                            <td className="py-2.5 pl-2 pr-2 text-right font-bold whitespace-nowrap tabular-nums">
                              +{formatVND(kpis.totalVat || 0)}
                            </td>
                          </tr>
                          <tr className="text-amber-800 bg-amber-50/35">
                            <td className="py-2.5 pl-4 pr-2 font-semibold">• Phí dịch vụ (DV {kpis.serviceFeeRate ?? storeInfo.serviceFeeRate}%)</td>
                            <td className="py-2.5 px-3 text-right tabular-nums">
                              {totalIncomeVal > 0 ? `${((Number(kpis.totalServiceFee || 0) / totalIncomeVal) * 100).toFixed(1)}%` : '0.0%'}
                            </td>
                            <td className="py-2.5 pl-2 pr-2 text-right font-bold whitespace-nowrap tabular-nums">
                              +{formatVND(kpis.totalServiceFee || 0)}
                            </td>
                          </tr>
                          {(data?.channelBreakdown || []).map((c) => {
                            const pct = totalIncomeVal > 0 ? ((Number(c.rev || 0) / totalIncomeVal) * 100).toFixed(1) : '0.0';
                            return (
                              <tr key={c.channel} className="text-gray-600">
                                <td className="py-2 pl-6 pr-2 text-[12.5px] xl:text-[13px]">↳ Kênh {c.channel}</td>
                                <td className="py-2 px-3 text-right tabular-nums text-[12.5px] xl:text-[13px]">{pct}%</td>
                                <td className="py-2 pl-2 pr-2 text-right font-semibold text-gray-800 whitespace-nowrap tabular-nums text-[12.5px] xl:text-[13px]">
                                  {formatVND(c.rev)}
                                </td>
                              </tr>
                            );
                          })}

                          <tr className="bg-rose-50/70 font-extrabold text-rose-700">
                            <td className="py-2.5 pl-2 pr-2">B. Tổng Chi tiêu (Chi phí vận hành)</td>
                            <td className="py-2.5 px-3 text-right tabular-nums">
                              {totalIncomeVal > 0 ? `${((totalExpenseVal / totalIncomeVal) * 100).toFixed(1)}%` : '0%'}
                            </td>
                            <td className="py-2.5 pl-2 pr-2 text-right whitespace-nowrap tabular-nums">
                              −{formatVND(totalExpenseVal)}
                            </td>
                          </tr>
                          {expenseBreakdownRows.map((row) => {
                            const pct = totalExpenseVal > 0 ? ((row.amount / totalExpenseVal) * 100).toFixed(1) : '0.0';
                            return (
                              <tr key={row.label} className="text-gray-700">
                                <td className="py-2.5 pl-4 pr-2">
                                  • {row.label}{' '}
                                  <span className="text-xs text-gray-500">({row.count} phiếu)</span>
                                </td>
                                <td className="py-2.5 px-3 text-right tabular-nums">{pct}%</td>
                                <td className="py-2.5 pl-2 pr-2 text-right font-semibold text-rose-700 whitespace-nowrap tabular-nums">
                                  −{formatVND(row.amount)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          <tr
                            className={`border-t-2 font-extrabold text-[13.5px] xl:text-[14px] ${
                              netProfitVal >= 0
                                ? 'bg-[#E6F6EC] border-emerald-300 text-[#0B5B33]'
                                : 'bg-rose-100/80 border-rose-300 text-rose-800'
                            }`}
                          >
                            <td className="py-3 pl-2 pr-2">C. LỢI NHUẬN (= A − B)</td>
                            <td className="py-3 px-3 text-right tabular-nums">{netProfitPct}%</td>
                            <td className="py-3 pl-2 pr-2 text-right whitespace-nowrap tabular-nums">
                              {netProfitVal >= 0 ? '+' : ''}
                              {formatVND(netProfitVal)}
                            </td>
                          </tr>
                          <tr className="bg-indigo-50/75 border-t border-indigo-200 text-indigo-900 font-extrabold text-[13px] xl:text-[13.5px]">
                            <td className="py-2.5 pl-2 pr-2 rounded-bl-xl">D. Lợi nhuận ròng sau trừ VAT thu hộ</td>
                            <td className="py-2.5 px-3 text-right tabular-nums">
                              {totalIncomeVal > 0
                                ? `${(((netProfitVal - Number(kpis.totalVat || 0)) / totalIncomeVal) * 100).toFixed(1)}%`
                                : '0.0%'}
                            </td>
                            <td className="py-2.5 pl-2 pr-2 text-right whitespace-nowrap rounded-br-xl tabular-nums">
                              {netProfitVal - Number(kpis.totalVat || 0) >= 0 ? '+' : ''}
                              {formatVND(netProfitVal - Number(kpis.totalVat || 0))}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bv-card rounded-3xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1 bg-[#F5F2EB] p-1 rounded-2xl border border-[#E6E0D3] text-xs">
                    <button
                      type="button"
                      onClick={() => setExpenseMethodFilter('ALL')}
                      className={`inline-flex items-center px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer whitespace-nowrap ${
                        expenseMethodFilter === 'ALL'
                          ? 'bg-[#0B5B33] text-white shadow-2xs'
                          : 'text-[#3B5244] hover:bg-white'
                      }`}
                    >
                      <span>Tất cả</span>
                      <sup
                        className={`ml-[2px] -top-[0.55em] text-[11px] font-extrabold leading-none tabular-nums ${
                          expenseMethodFilter === 'ALL' ? 'text-[#FDE047]' : 'text-[#0E6B3C]'
                        }`}
                      >
                        {allExpenses.length}
                      </sup>
                    </button>
                    {expenseMethods.map((m) => {
                      const active = expenseMethodFilter === m.method;
                      return (
                        <button
                          key={m.method}
                          type="button"
                          onClick={() => setExpenseMethodFilter(m.method)}
                          className={`inline-flex items-center px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-[#0B5B33] text-white shadow-2xs'
                              : 'text-[#3B5244] hover:bg-white'
                          }`}
                        >
                          <span>{m.method || 'Khác'}</span>
                          <sup
                            className={`ml-[2px] -top-[0.55em] text-[11px] font-extrabold leading-none tabular-nums ${
                              active ? 'text-[#FDE047]' : 'text-[#0E6B3C]'
                            }`}
                          >
                            {m.cnt}
                          </sup>
                        </button>
                      );
                    })}
                  </div>

                  <div className="text-xs font-bold text-[#4B6154] whitespace-nowrap tabular-nums">
                    Đang hiển thị <strong className="text-[#143623]">{filteredExpenses.length}</strong> phiếu •{' '}
                    <strong className="text-rose-700">{formatVND(filteredExpenseSum)}</strong>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-gray-500 border-b">
                        <th className="py-2 pr-2.5 whitespace-nowrap">Mã phiếu</th>
                        <th className="py-2 pr-2.5 whitespace-nowrap">Thời gian</th>
                        <th className="py-2 pr-2.5">Nội dung khoản chi</th>
                        <th className="py-2 pr-2.5 whitespace-nowrap">Chứng từ</th>
                        <th className="py-2 pr-2.5 whitespace-nowrap">Hình thức</th>
                        <th className="py-2 pr-2.5 whitespace-nowrap">Người chi</th>
                        {renderSortTh('Số tiền chi', 'amount', expenseSort, setExpenseSort)}
                        <th className="py-2 whitespace-nowrap">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {filteredExpenses.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-gray-400">
                            Không tìm thấy phiếu chi phù hợp.
                          </td>
                        </tr>
                      ) : (
                        filteredExpenses.map((ex) => (
                          <tr key={ex.id} className="transition-colors hover:bg-rose-50/35">
                            <td className="py-2.5 pr-2.5 font-mono text-[11px] font-bold text-[#143623] whitespace-nowrap">
                              {ex.id}
                            </td>
                            <td className="py-2.5 pr-2.5 text-gray-600 whitespace-nowrap tabular-nums">
                              {ex.tx_time}
                            </td>
                            <td className="py-2.5 pr-2.5 font-semibold text-[#143623]">
                              {ex.description}
                            </td>
                            <td className="py-2.5 pr-2.5 font-mono text-[11px] text-gray-500 whitespace-nowrap">
                              {ex.ref_id || '—'}
                            </td>
                            <td className="py-2.5 pr-2.5 whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded-lg bg-[#F5F2EB] border border-[#E6E0D3] text-[#3B5244] font-semibold text-[11px]">
                                {ex.method}
                              </span>
                            </td>
                            <td className="py-2.5 pr-2.5 whitespace-nowrap text-gray-600">
                              {ex.actor || '—'}
                            </td>
                            <td className="py-2.5 pr-2.5 font-extrabold text-rose-700 whitespace-nowrap tabular-nums">
                              -{formatVND(ex.amount)}
                            </td>
                            <td className="py-2.5 whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                                {ex.status || 'Đã thanh toán'}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* TAB 3: TARGET & KPI HUB (Store Goals + Dish Goals + Staff KPIs synced to Payroll) */}
      {activeTab === 'target' && (() => {
        const revActual = Number(kpis.totalNetRevenue || 0);
        const ordActual = Number(kpis.totalCompletedOrders || 0);
        const expActual = Number(kpis.totalExpense || 0);
        const profitActual = revActual - expActual;
        const aovActual = ordActual > 0 ? Math.round(revActual / ordActual) : 0;

        const revPct = targetInput > 0 ? +((revActual / targetInput) * 100).toFixed(1) : 100;
        const ordPct = targetOrdersInput > 0 ? +((ordActual / targetOrdersInput) * 100).toFixed(1) : 100;
        const profitPct = targetProfitInput > 0 ? +((profitActual / targetProfitInput) * 100).toFixed(1) : 100;
        const aovPct = targetAovInput > 0 ? +((aovActual / targetAovInput) * 100).toFixed(1) : 100;

        const dailyList = data?.dailyMetrics || [];
        const dailyTargetAvg = Math.round(Number(targetInput || 0) / Math.max(1, activeDateRange.daysCount || 30));
        const daysHit = dailyList.filter((d) => Number(d.daily_revenue || 0) >= dailyTargetAvg).length;
        const bestDay = dailyList.reduce(
          (best, d) => (!best || Number(d.daily_revenue || 0) > Number(best.daily_revenue || 0) ? d : best),
          null
        );

        const dishTargets = data?.dishTargets || [];
        const staffKpis = data?.staffKpis || [];
        const staffRoles = ['ALL', 'Quản lý', 'Bếp chính', 'Bếp phụ', 'Nhân viên', 'Thu ngân', 'Bảo vệ', 'Tạp vụ'];
        const roleCounts = Object.fromEntries(
          staffRoles.map((r) => [r, r === 'ALL' ? staffKpis.length : staffKpis.filter((s) => s.title === r).length])
        );
        const q = searchQuery.trim().toLowerCase();
        const filteredStaffKpis = staffKpis.filter((s) => {
          if (staffKpiRoleFilter !== 'ALL' && s.title !== staffKpiRoleFilter) return false;
          if (q && !`${s.employee_id} ${s.name} ${s.title}`.toLowerCase().includes(q)) return false;
          return true;
        });
        const staffHitCount = staffKpis.filter((s) => Number(s.completion_pct || 0) >= 100).length;

        const storeGoalCards = [
          {
            label: `Doanh thu thuần (${periodDaysLabel})`,
            actualText: formatVND(revActual),
            targetText: formatVND(targetInput),
            pct: revPct,
          },
          {
            label: `Số đơn hoàn thành (${periodDaysLabel})`,
            actualText: `${formatNumber(ordActual)} đơn`,
            targetText: `${formatNumber(targetOrdersInput)} đơn`,
            pct: ordPct,
          },
          {
            label: 'Lợi nhuận ròng (Thu − Chi)',
            actualText: `${profitActual >= 0 ? '+' : ''}${formatVND(profitActual)}`,
            targetText: formatVND(targetProfitInput),
            pct: profitPct,
          },
          {
            label: 'Giá trị đơn trung bình (AOV)',
            actualText: formatVND(aovActual),
            targetText: formatVND(targetAovInput),
            pct: aovPct,
          },
        ];

        return (
          <div className="space-y-5">
            {/* SECTION 1: STORE-WIDE GOALS + LIVE PROGRESS & 3-CHANNEL BREAKDOWN */}
            <div className="grid lg:grid-cols-12 gap-5 items-stretch">
              <form
                onSubmit={handleUpdateTarget}
                className="lg:col-span-5 bv-card rounded-3xl p-5 flex flex-col justify-between gap-3.5 text-xs"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-extrabold text-[15px] text-[#123524]">1. Thiết lập Mục tiêu Toàn quán</h2>
                    <div className="flex items-center gap-1">
                      {[5, 10, 15].map((pctInc) => (
                        <button
                          key={pctInc}
                          type="button"
                          onClick={() =>
                            setTargetInput(Math.round((revActual * (1 + pctInc / 100)) / 1000000) * 1000000)
                          }
                          title={`Đặt mục tiêu tăng +${pctInc}% so với thực tế hiện tại`}
                          className="px-2 py-0.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[10.5px] font-bold text-[#0B5B33] cursor-pointer"
                        >
                          +{pctInc}%
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-[#486353] mb-1">Mục tiêu doanh thu tháng (VNĐ)</label>
                    <FormattedNumberInput
                      value={targetInput}
                      onChange={setTargetInput}
                      placeholder="360.000.000"
                      className="w-full px-3.5 py-2 rounded-xl border border-[#D4DDD7] bg-white text-base font-extrabold text-[#0B5B33] tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block font-bold text-[#486353] mb-1 text-[11px]">Số đơn mục tiêu</label>
                      <FormattedNumberInput
                        value={targetOrdersInput}
                        onChange={setTargetOrdersInput}
                        placeholder="3.500"
                        className="w-full px-2.5 py-2 rounded-xl border border-[#D4DDD7] bg-white font-extrabold text-[#143623] tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                        required
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-[#486353] mb-1 text-[11px]">Lợi nhuận (VNĐ)</label>
                      <FormattedNumberInput
                        value={targetProfitInput}
                        onChange={setTargetProfitInput}
                        placeholder="35.000.000"
                        className="w-full px-2.5 py-2 rounded-xl border border-[#D4DDD7] bg-white font-extrabold text-[#143623] tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-[#486353] mb-1 text-[11px]">Đơn TB / AOV</label>
                      <FormattedNumberInput
                        value={targetAovInput}
                        onChange={setTargetAovInput}
                        placeholder="115.000"
                        className="w-full px-2.5 py-2 rounded-xl border border-[#D4DDD7] bg-white font-extrabold text-[#143623] tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-[#486353] mb-1">Ghi chú kỳ mục tiêu</label>
                    <input
                      type="text"
                      value={targetNote}
                      onChange={(e) => setTargetNote(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="bv-btn-primary w-full py-2.5 rounded-xl text-white font-extrabold cursor-pointer"
                >
                  Lưu bộ Mục tiêu tháng
                </button>
              </form>

              <div className="lg:col-span-7 bv-card rounded-3xl p-5 flex flex-col justify-between gap-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-extrabold text-[15px] text-[#123524]">
                    Tiến độ thực tế & Phân bổ 3 kênh ({periodSpanLabel})
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[#0B5B33] text-[11px] font-extrabold tabular-nums">
                    Chỉ tiêu TB/ngày: {formatVND(dailyTargetAvg)}
                  </span>
                </div>

                {/* 4 Store KPI Progress Cards */}
                <div className="grid sm:grid-cols-2 gap-3">
                  {storeGoalCards.map((card) => {
                    const hit = card.pct >= 100;
                    const barW = Math.max(0, Math.min(100, card.pct));
                    return (
                      <div
                        key={card.label}
                        className="p-3 rounded-2xl bg-[#FBF9F5] border border-[#E7E1D5] space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#3B5244] truncate">{card.label}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10.5px] font-extrabold tabular-nums shrink-0 ${
                              hit
                                ? 'bg-emerald-100 text-[#0B5B33]'
                                : card.pct >= 85
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {card.pct}%
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-2 tabular-nums">
                          <span className="text-sm font-extrabold text-[#123524]">{card.actualText}</span>
                          <span className="text-[11px] text-gray-500">/ {card.targetText}</span>
                        </div>
                        <div className="h-2 rounded-full bg-[#E8E3D8] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              hit ? 'bg-[#0E6B3C]' : card.pct >= 85 ? 'bg-amber-500' : 'bg-rose-500'
                            }`}
                            style={{ width: `${barW}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* 3 Channels + Daily Pace Strip */}
                <div className="space-y-2.5 pt-2 border-t border-[#EAE4D7]">
                  <div className="grid grid-cols-3 gap-2.5">
                    {(data?.channelBreakdown || []).map((c) => {
                      const share = revActual > 0 ? ((Number(c.rev || 0) / revActual) * 100).toFixed(1) : '0.0';
                      return (
                        <div
                          key={c.channel}
                          className="px-3 py-2 rounded-2xl bg-[#F6FAF7] border border-emerald-100 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-[#486353] truncate">{c.channel}</div>
                            <div className="font-extrabold text-[#0B5B33] whitespace-nowrap tabular-nums">
                              {formatCompactVND(c.rev)}
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded-lg bg-white border border-emerald-200 text-[10.5px] font-extrabold text-[#0B5B33] tabular-nums shrink-0">
                            {share}%
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#EEF8F2] border border-emerald-200/80 text-[11.5px] text-[#143623]">
                    <span>
                      Số ngày đạt / vượt chỉ tiêu TB ngày:{' '}
                      <strong className="text-[#0B5B33] tabular-nums">
                        {daysHit}/{dailyList.length} ngày
                      </strong>
                    </span>
                    {bestDay && (
                      <span className="tabular-nums">
                        Ngày cao nhất:{' '}
                        <strong className="text-[#0B5B33]">
                          {formatShortDate(bestDay.date)} ({formatCompactVND(bestDay.daily_revenue)})
                        </strong>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* SECTION 2: FOCUS DISH SALES TARGETS */}
            <div className="bv-card rounded-3xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-extrabold text-[15px] text-[#123524]">
                    2. Mục tiêu Món ăn trọng tâm ({dishTargets.length} món)
                  </h2>
                  <p className="text-[11.5px] text-gray-500 mt-0.5">
                    Đặt chỉ tiêu số phần bán cho món chủ lực hoặc món biên lãi cao để thúc đẩy upsell tại quán.
                  </p>
                </div>

                <form onSubmit={handleSaveDishTarget} className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    value={dishTargetForm.menu_item_id}
                    onChange={(e) => setDishTargetForm({ ...dishTargetForm, menu_item_id: e.target.value })}
                    className="px-3 py-1.5 rounded-xl border border-[#D4DDD7] bg-white font-semibold text-[#143623] max-w-[200px]"
                  >
                    {menu.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} (Lãi {Number(m.margin_pct || 0).toFixed(0)}%)
                      </option>
                    ))}
                  </select>
                  <FormattedNumberInput
                    value={dishTargetForm.target_qty}
                    onChange={(val) => setDishTargetForm({ ...dishTargetForm, target_qty: val })}
                    placeholder="Số phần"
                    className="w-24 px-2.5 py-1.5 rounded-xl border border-[#D4DDD7] bg-white font-extrabold text-[#0B5B33] tabular-nums"
                    required
                  />
                  <input
                    type="text"
                    value={dishTargetForm.note}
                    onChange={(e) => setDishTargetForm({ ...dishTargetForm, note: e.target.value })}
                    placeholder="Ghi chú (tùy chọn)..."
                    className="w-40 px-2.5 py-1.5 rounded-xl border border-[#D4DDD7] bg-white text-[#143623]"
                  />
                  <button
                    type="submit"
                    disabled={savingDishTarget}
                    className="bv-btn-primary px-3.5 py-1.5 rounded-xl text-white font-extrabold whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    + Lưu mục tiêu món
                  </button>
                </form>
              </div>

              <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3.5 text-xs">
                {dishTargets.map((dt) => {
                  const hit = dt.completion_pct >= 100;
                  const near = dt.completion_pct >= 85 && !hit;
                  const barW = Math.max(0, Math.min(100, dt.completion_pct));
                  return (
                    <div
                      key={dt.menu_item_id}
                      className="p-3.5 rounded-2xl bg-[#FBF9F5] border border-[#E6E0D3] hover:border-emerald-300 transition-colors space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={dt.image_url}
                            alt={dt.name}
                            className="w-11 h-11 rounded-xl object-cover shrink-0 border border-[#E4DDD0]"
                          />
                          <div className="min-w-0">
                            <div className="font-extrabold text-[13px] text-[#123524] truncate">{dt.name}</div>
                            <div className="flex items-center gap-1.5 mt-0.5 text-[10.5px]">
                              <span className="text-gray-500 truncate">{dt.category}</span>
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-[#0B5B33] font-bold tabular-nums">
                                Lãi {dt.margin_pct.toFixed(0)}%
                              </span>
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteDishTarget(dt.menu_item_id, dt.name)}
                          title="Gỡ khỏi danh sách mục tiêu"
                          className="p-1 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 tabular-nums">
                          <span>
                            Thực bán: <strong className="text-[#123524]">{formatNumber(dt.actual_qty)}</strong> /{' '}
                            <strong>{formatNumber(dt.target_qty)} phần</strong>
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10.5px] font-extrabold ${
                              hit
                                ? 'bg-emerald-100 text-[#0B5B33]'
                                : near
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {dt.completion_pct}% • {hit ? 'Vượt chỉ tiêu' : near ? 'Gần đạt' : 'Cần đẩy bán'}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#E8E3D8] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              hit ? 'bg-[#0E6B3C]' : near ? 'bg-amber-500' : 'bg-rose-500'
                            }`}
                            style={{ width: `${barW}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#ECE6DA] text-[11px]">
                        <span className="text-gray-500 truncate">{dt.note || 'Món trọng tâm trong kỳ'}</span>
                        <strong className="text-[#0B5B33] whitespace-nowrap tabular-nums">
                          {formatVND(dt.actual_rev)}
                        </strong>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* SECTION 3: PER-STAFF KPI & DIRECT PAYROLL BONUS SYNC */}
            <div className="bv-card rounded-3xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-extrabold text-[15px] text-[#123524]">
                      3. KPI từng Nhân sự & Thưởng Bảng lương
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[#0B5B33] text-[11px] font-extrabold tabular-nums">
                      Đạt ≥ 100% KPI: {staffHitCount}/{staffKpis.length} nhân sự
                    </span>
                  </div>
                  <p className="text-[11.5px] text-gray-500 mt-0.5">
                    Đo hiệu suất thực tế từng vị trí (Quản lý, Đầu bếp, Bếp phụ, Nhân viên, Thu ngân, Bảo vệ, Tạp vụ) và cộng thưởng trực tiếp vào Bảng lương.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1 bg-[#F5F2EB] p-1 rounded-2xl border border-[#E6E0D3] text-xs">
                  {staffRoles.map((r) => {
                    const active = staffKpiRoleFilter === r;
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setStaffKpiRoleFilter(r)}
                        className={`inline-flex items-center px-3 py-1 rounded-xl font-bold transition-all cursor-pointer whitespace-nowrap ${
                          active ? 'bg-[#0B5B33] text-white shadow-2xs' : 'text-[#3B5244] hover:bg-white'
                        }`}
                      >
                        <span>{r === 'ALL' ? 'Tất cả' : r}</span>
                        <sup
                          className={`ml-[2px] -top-[0.55em] text-[11px] font-extrabold leading-none tabular-nums ${
                            active ? 'text-[#FDE047]' : 'text-[#0E6B3C]'
                          }`}
                        >
                          {roleCounts[r]}
                        </sup>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-gray-500 border-b">
                      <th className="py-2 pr-3 whitespace-nowrap">Nhân sự</th>
                      <th className="py-2 pr-3 whitespace-nowrap">Chức danh</th>
                      <th className="py-2 pr-3 whitespace-nowrap">Chỉ tiêu KPI</th>
                      <th className="py-2 pr-3 whitespace-nowrap">Thực đạt</th>
                      <th className="py-2 pr-3 whitespace-nowrap min-w-[165px]">Tiến độ KPI</th>
                      <th className="py-2 pr-3 whitespace-nowrap">Thưởng KPI</th>
                      <th className="py-2 pr-3 whitespace-nowrap">Thưởng Bảng lương</th>
                      <th className="py-2 whitespace-nowrap text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredStaffKpis.map((sk) => {
                      const hit = sk.completion_pct >= 100;
                      const isRev = sk.metric_type === 'revenue';
                      const isShifts = sk.metric_type === 'shifts';
                      const barW = Math.max(0, Math.min(100, sk.completion_pct));
                      return (
                        <tr key={sk.employee_id} className="hover:bg-[#FBF9F5] transition-colors">
                          <td className="py-2.5 pr-3 whitespace-nowrap">
                            <div className="font-bold text-[#143623]">{sk.name}</div>
                            <div className="text-[10.5px] text-gray-400 font-mono">{sk.employee_id}</div>
                          </td>
                          <td className="py-2.5 pr-3 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded-lg bg-[#F5F2EB] border border-[#E6E0D3] text-[#2B4334] font-semibold text-[11px]">
                              {sk.title}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 whitespace-nowrap tabular-nums font-semibold text-[#143623]">
                            {isRev
                              ? formatVND(sk.target_value)
                              : isShifts
                              ? `${formatNumber(sk.target_value)} ca`
                              : `${formatNumber(sk.target_value)} đơn`}
                            <div className="text-[11px] text-gray-400 font-normal">
                              {isRev ? 'Doanh số phục vụ' : isShifts ? 'Số ca trực hoàn thành' : 'Số đơn hoàn thành'}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 whitespace-nowrap tabular-nums font-extrabold text-[#0B5B33]">
                            {isRev
                              ? formatVND(sk.actual_value)
                              : isShifts
                              ? `${formatNumber(sk.actual_value)} ca`
                              : `${formatNumber(sk.actual_value)} đơn`}
                            <div className="text-[11px] text-gray-400 font-normal">
                              {isRev
                                ? `${formatNumber(sk.actual_orders)} đơn`
                                : isShifts
                                ? 'Chấm công đúng giờ'
                                : sk.actual_revenue > 0
                                ? formatCompactVND(sk.actual_revenue)
                                : 'Hỗ trợ bếp'}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="flex items-center justify-between gap-2 mb-1 tabular-nums">
                              <span className={`font-extrabold ${hit ? 'text-[#0B5B33]' : 'text-amber-700'}`}>
                                {sk.completion_pct}%
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold ${
                                  hit ? 'bg-emerald-100 text-[#0B5B33]' : 'bg-amber-50 text-amber-800'
                                }`}
                              >
                                {hit ? '✓ Đạt KPI' : 'Chưa đạt'}
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-[#E8E3D8] overflow-hidden">
                              <div
                                className={`h-full rounded-full ${hit ? 'bg-[#0E6B3C]' : 'bg-amber-500'}`}
                                style={{ width: `${barW}%` }}
                              />
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 whitespace-nowrap font-bold text-amber-800 tabular-nums">
                            +{formatVND(sk.bonus_amount)}
                          </td>
                          <td className="py-2.5 pr-3 whitespace-nowrap tabular-nums">
                            <span
                              onClick={() => setActiveTab('payroll')}
                              title="Nhấn để xem bên Bảng lương"
                              className="px-2 py-0.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 font-extrabold cursor-pointer"
                            >
                              {sk.current_payroll_bonus > 0 ? `+${formatVND(sk.current_payroll_bonus)}` : '0 đ'}
                            </span>
                          </td>
                          <td className="py-2.5 whitespace-nowrap text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingStaffKpi({ ...sk })}
                                className="px-2.5 py-1 rounded-lg bg-white hover:bg-[#F5F2EB] border border-[#D4DDD7] text-[#143623] font-bold cursor-pointer"
                              >
                                Sửa KPI
                              </button>
                              <button
                                type="button"
                                disabled={applyingKpiBonusId === sk.employee_id || sk.bonus_amount <= 0}
                                onClick={() => handleApplyKpiBonus(sk)}
                                title={`Cộng +${formatVND(sk.bonus_amount)} vào cột Thưởng của ${sk.name} bên Bảng lương`}
                                className={`px-2.5 py-1 rounded-lg font-extrabold cursor-pointer transition-all disabled:opacity-50 ${
                                  hit
                                    ? 'bg-[#0B5B33] hover:brightness-110 text-white shadow-2xs'
                                    : 'bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#0B5B33]'
                                }`}
                              >
                                {applyingKpiBonusId === sk.employee_id ? '...' : '+ Thưởng lương'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      })()}

      {/* TAB 4: EMPLOYEES — Spacious non-wrapping columns */}
      {activeTab === 'employees' && (
        <div className="bv-card rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-gray-500">
              Chỉnh thông tin nhân viên, quy tắc ca và mức lương/ca (tự động đồng bộ sang Bảng lương).
            </p>
            <button
              onClick={() => openEmpEditor(null)}
              className="bv-btn-primary px-4 py-2 rounded-xl text-white text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Thêm nhân viên mới
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-gray-500 border-b">
                  <th className="py-2 pr-3 whitespace-nowrap">Mã NV</th>
                  <th className="py-2 pr-3 whitespace-nowrap">Họ tên</th>
                  <th className="py-2 pr-3 whitespace-nowrap">Chức danh</th>
                  <th className="py-2 pr-3 whitespace-nowrap">Tài khoản</th>
                  <th className="py-2 pr-3 whitespace-nowrap">Quy tắc ca</th>
                  <th className="py-2 pr-3 whitespace-nowrap">Lương / ca</th>
                  <th className="py-2 pr-3 whitespace-nowrap">Hiệu suất 30 ngày</th>
                  <th className="py-2 text-right whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(data?.employees || []).map((e) => (
                  <tr key={e.id} className="transition-colors hover:bg-emerald-50/40">
                    <td className="py-2.5 pr-3 font-mono font-bold whitespace-nowrap">{e.id}</td>
                    <td className="py-2.5 pr-3 font-extrabold text-[#143623] whitespace-nowrap">{e.name}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{e.title}</td>
                    <td className="py-2.5 pr-3 font-mono text-[#0B5B33] whitespace-nowrap">{e.account_username}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{e.shift_rule}</td>
                    <td className="py-2.5 pr-3 font-extrabold text-[#0B5B33] whitespace-nowrap tabular-nums">{formatVND(e.wage_per_shift)}</td>
                    <td className="py-2.5 pr-3 text-gray-600 whitespace-nowrap">
                      {e.orders_handled_30d > 0
                        ? `${e.orders_handled_30d} đơn (${formatCompactVND(e.revenue_linked_30d)})`
                        : e.kds_tickets_30d > 0
                        ? `${e.kds_tickets_30d} phiếu Bếp`
                        : `${e.work_days_30d} công`}
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <button
                        onClick={() => openEmpEditor(e)}
                        className="px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[#0B5B33] font-bold whitespace-nowrap cursor-pointer"
                      >
                        Sửa lương / hồ sơ
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: PAYROLL */}
      {activeTab === 'payroll' && (() => {
        const list = sortNumericList(payrollRows ?? data?.payroll ?? [], payrollSort);
        const totalShifts = list.reduce((s, p) => s + Number(p.work_shifts || 0), 0);
        const totalBase = list.reduce((s, p) => s + Number(p.base_total || 0), 0);
        const totalAllowance = list.reduce((s, p) => s + Number(p.allowance || 0), 0);
        const totalBonus = list.reduce((s, p) => s + Number(p.bonus || 0), 0);
        const totalFund = list.reduce((s, p) => s + Number(p.net_pay || 0), 0);
        const avgPerShift = totalShifts > 0 ? Math.round(totalBase / totalShifts) : 0;
        const paidCount = list.filter((p) => p.status !== 'Tạm tính').length;

        const roleOrder = ['Quản lý', 'Bếp chính', 'Bếp phụ', 'Thu ngân', 'Nhân viên', 'Bảo vệ', 'Tạp vụ'];
        const byRoleMap = {};
        for (const p of list) {
          const rName = p.title || 'Khác';
          if (!byRoleMap[rName]) {
            byRoleMap[rName] = { title: rName, count: 0, shifts: 0, base: 0, allowance: 0, bonus: 0, net: 0 };
          }
          byRoleMap[rName].count += 1;
          byRoleMap[rName].shifts += Number(p.work_shifts || 0);
          byRoleMap[rName].base += Number(p.base_total || 0);
          byRoleMap[rName].allowance += Number(p.allowance || 0);
          byRoleMap[rName].bonus += Number(p.bonus || 0);
          byRoleMap[rName].net += Number(p.net_pay || 0);
        }
        const roleSummary = Object.values(byRoleMap).sort((a, b) => {
          const ia = roleOrder.indexOf(a.title);
          const ib = roleOrder.indexOf(b.title);
          return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
        });

        return (
          <div className="space-y-4">
            <div className="bv-card rounded-3xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <h2 className="font-extrabold text-sm text-[#123524]">
                    Chi tiết bảng lương từ {formatShortDate(payrollFrom)} đến {formatShortDate(payrollTo)}
                  </h2>
                  <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[#0B5B33] text-xs font-extrabold whitespace-nowrap tabular-nums">
                    Tổng quỹ lương: {formatVND(totalFund)}
                  </span>
                  {totalBonus > 0 && (
                    <span className="px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-extrabold whitespace-nowrap tabular-nums">
                      Tổng thưởng: +{formatVND(totalBonus)}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <label className="flex items-center gap-1.5 font-semibold text-[#4B6154]">
                    <span>Từ ngày</span>
                    <input
                      type="date"
                      value={payrollFrom}
                      onChange={(e) => e.target.value && setPayrollFrom(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl border border-[#D4DDD7] bg-white font-bold text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 font-semibold text-[#4B6154]">
                    <span>Đến ngày</span>
                    <input
                      type="date"
                      value={payrollTo}
                      onChange={(e) => e.target.value && setPayrollTo(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl border border-[#D4DDD7] bg-white font-bold text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setPayrollFrom('2026-11-07');
                      setPayrollTo('2026-12-06');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#0B5B33] font-bold whitespace-nowrap cursor-pointer"
                  >
                    Kỳ mặc định
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-gray-500 border-b">
                      <th className="py-2 pr-2 whitespace-nowrap">Mã BL</th>
                      <th className="py-2 pr-2 whitespace-nowrap">Nhân viên</th>
                      <th className="py-2 pr-2 whitespace-nowrap">Chức danh</th>
                      {renderSortTh('Ca công', 'work_shifts', payrollSort, setPayrollSort)}
                      {renderSortTh('Lương/ca', 'base_per_shift', payrollSort, setPayrollSort)}
                      {renderSortTh('Lương cơ bản', 'base_total', payrollSort, setPayrollSort)}
                      {renderSortTh('Phụ cấp (3%)', 'allowance', payrollSort, setPayrollSort)}
                      {renderSortTh('Thưởng', 'bonus', payrollSort, setPayrollSort)}
                      {renderSortTh('Thực nhận', 'net_pay', payrollSort, setPayrollSort)}
                      <th className="py-2 whitespace-nowrap">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {payrollLoading ? (
                      <tr>
                        <td colSpan={10} className="py-6 text-center text-gray-400">
                          Đang tính bảng lương theo khoảng ngày đã chọn...
                        </td>
                      </tr>
                    ) : (
                      list.map((p) => {
                        const bonusVal = Number(p.bonus || 0);
                        return (
                          <tr key={p.id} className="transition-colors hover:bg-emerald-50/40">
                            <td className="py-2 pr-2 font-mono text-[11px] text-gray-600 whitespace-nowrap">{p.id}</td>
                            <td className="py-2 pr-2 font-bold text-[#143623] whitespace-nowrap">{p.employee_name}</td>
                            <td className="py-2 pr-2 whitespace-nowrap">{p.title}</td>
                            <td className="py-2 pr-2 font-bold whitespace-nowrap">{p.work_shifts} ca</td>
                            <td className="py-2 pr-2 whitespace-nowrap tabular-nums">{formatVND(p.base_per_shift)}</td>
                            <td className="py-2 pr-2 whitespace-nowrap tabular-nums">{formatVND(p.base_total)}</td>
                            <td className="py-2 pr-2 text-emerald-700 whitespace-nowrap tabular-nums">+{formatVND(p.allowance)}</td>
                            <td className="py-2 pr-2 whitespace-nowrap tabular-nums">
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingBonus({
                                    employee_id: p.employee_id,
                                    employee_name: p.employee_name,
                                    title: p.title,
                                    base_total: Number(p.base_total || 0),
                                    allowance: Number(p.allowance || 0),
                                    deduction: Number(p.deduction || 0),
                                    bonus: bonusVal,
                                    note: p.note || '',
                                  })
                                }
                                title="Nhấn để nhập hoặc chỉnh tiền thưởng"
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border font-bold transition-all cursor-pointer ${
                                  bonusVal > 0
                                    ? 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-800'
                                    : 'bg-[#F8F6F0] hover:bg-amber-50 border-[#E5DFD2] hover:border-amber-300 text-gray-500 hover:text-amber-800'
                                }`}
                              >
                                <span>{bonusVal > 0 ? `+${formatVND(bonusVal)}` : '+ Thưởng'}</span>
                              </button>
                            </td>
                            <td className="py-2 pr-2 font-extrabold text-[#0B5B33] whitespace-nowrap tabular-nums">{formatVND(p.net_pay)}</td>
                            <td className="py-2 whitespace-nowrap">
                              <span
                                className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                                  p.status === 'Tạm tính'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-emerald-100 text-emerald-800'
                                }`}
                              >
                                {p.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                  {!payrollLoading && list.length > 0 && (
                    <tfoot>
                      <tr className="bg-[#EEF8F2] border-t-2 border-emerald-200 font-extrabold text-[#123524]">
                        <td colSpan={3} className="py-2.5 pl-2.5 pr-2 rounded-bl-xl whitespace-nowrap">
                          TỔNG CỘNG ({list.length} nhân sự)
                        </td>
                        <td className="py-2.5 pr-2 whitespace-nowrap tabular-nums">{formatNumber(totalShifts)} ca</td>
                        <td className="py-2.5 pr-2 text-gray-600 font-bold whitespace-nowrap tabular-nums">
                          TB {formatVND(avgPerShift)}
                        </td>
                        <td className="py-2.5 pr-2 whitespace-nowrap tabular-nums">{formatVND(totalBase)}</td>
                        <td className="py-2.5 pr-2 text-emerald-700 whitespace-nowrap tabular-nums">+{formatVND(totalAllowance)}</td>
                        <td className="py-2.5 pr-2 text-amber-800 whitespace-nowrap tabular-nums">+{formatVND(totalBonus)}</td>
                        <td className="py-2.5 pr-2 text-[#0B5B33] text-[13px] whitespace-nowrap tabular-nums">{formatVND(totalFund)}</td>
                        <td className="py-2.5 pr-2 rounded-br-xl whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-[#0B5B33] text-[10.5px] font-extrabold">
                            {paidCount}/{list.length} đã trả
                          </span>
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>

            {/* Bảng tổng hợp quỹ lương theo chức danh */}
            {!payrollLoading && roleSummary.length > 0 && (
              <div className="bv-card rounded-3xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-extrabold text-sm text-[#123524]">
                    Bảng tổng hợp quỹ lương theo chức danh
                  </h3>
                  <span className="text-xs font-semibold text-gray-500 tabular-nums">
                    Kỳ {formatShortDate(payrollFrom)} – {formatShortDate(payrollTo)}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-gray-500 border-b">
                        <th className="py-2 pr-3 whitespace-nowrap">Chức danh</th>
                        <th className="py-2 pr-3 whitespace-nowrap">Số nhân sự</th>
                        <th className="py-2 pr-3 whitespace-nowrap">Tổng ca công</th>
                        <th className="py-2 pr-3 whitespace-nowrap">Tổng lương cơ bản</th>
                        <th className="py-2 pr-3 whitespace-nowrap">Tổng phụ cấp (3%)</th>
                        <th className="py-2 pr-3 whitespace-nowrap">Tổng thưởng</th>
                        <th className="py-2 pr-3 whitespace-nowrap">Tổng thực nhận</th>
                        <th className="py-2 text-right whitespace-nowrap">Tỷ trọng</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {roleSummary.map((r) => {
                        const pct = totalFund > 0 ? ((r.net / totalFund) * 100).toFixed(1) : '0.0';
                        return (
                          <tr key={r.title} className="hover:bg-emerald-50/40 transition-colors">
                            <td className="py-2 pr-3 font-bold text-[#143623] whitespace-nowrap">{r.title}</td>
                            <td className="py-2 pr-3 whitespace-nowrap tabular-nums">{r.count} người</td>
                            <td className="py-2 pr-3 font-semibold whitespace-nowrap tabular-nums">{formatNumber(r.shifts)} ca</td>
                            <td className="py-2 pr-3 whitespace-nowrap tabular-nums">{formatVND(r.base)}</td>
                            <td className="py-2 pr-3 text-emerald-700 whitespace-nowrap tabular-nums">+{formatVND(r.allowance)}</td>
                            <td className="py-2 pr-3 text-amber-800 font-bold whitespace-nowrap tabular-nums">
                              {r.bonus > 0 ? `+${formatVND(r.bonus)}` : '0 đ'}
                            </td>
                            <td className="py-2 pr-3 font-extrabold text-[#0B5B33] whitespace-nowrap tabular-nums">{formatVND(r.net)}</td>
                            <td className="py-2 text-right font-bold text-[#4B6154] whitespace-nowrap tabular-nums">{pct}%</td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-[#EEF8F2] border-t-2 border-emerald-200 font-extrabold text-[#123524]">
                        <td className="py-2.5 pl-2.5 pr-3 rounded-bl-xl whitespace-nowrap">TỔNG TOÀN QUÁN</td>
                        <td className="py-2.5 pr-3 whitespace-nowrap tabular-nums">{list.length} người</td>
                        <td className="py-2.5 pr-3 whitespace-nowrap tabular-nums">{formatNumber(totalShifts)} ca</td>
                        <td className="py-2.5 pr-3 whitespace-nowrap tabular-nums">{formatVND(totalBase)}</td>
                        <td className="py-2.5 pr-3 text-emerald-700 whitespace-nowrap tabular-nums">+{formatVND(totalAllowance)}</td>
                        <td className="py-2.5 pr-3 text-amber-800 whitespace-nowrap tabular-nums">+{formatVND(totalBonus)}</td>
                        <td className="py-2.5 pr-3 text-[#0B5B33] text-[13px] whitespace-nowrap tabular-nums">{formatVND(totalFund)}</td>
                        <td className="py-2.5 pr-2.5 text-right text-[#0B5B33] rounded-br-xl whitespace-nowrap tabular-nums">100%</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* TAB 6: MENU PRICING */}
      {activeTab === 'menu' && (() => {
        const filteredMenu = sortNumericList(
          menu.filter((m) => {
            if (menuCatFilter !== 'ALL' && m.category !== menuCatFilter) return false;
            if (searchQuery.trim()) {
              const q = searchQuery.toLowerCase();
              return (
                m.name.toLowerCase().includes(q) ||
                (m.category || '').toLowerCase().includes(q) ||
                (m.region || '').toLowerCase().includes(q)
              );
            }
            return true;
          }),
          menuSort
        );

        return (
          <div className="bv-card rounded-3xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 bg-[#F5F2EB] p-1 rounded-2xl border border-[#E6E0D3] text-xs">
                {[
                  { id: 'ALL', label: 'Tất cả', count: menu.length },
                  { id: 'Món chính', label: 'Món chính', count: menu.filter((m) => m.category === 'Món chính').length },
                  { id: 'Món phụ/Khai vị', label: 'Khai vị', count: menu.filter((m) => m.category === 'Món phụ/Khai vị').length },
                  { id: 'Nước uống', label: 'Nước uống', count: menu.filter((m) => m.category === 'Nước uống').length },
                  { id: 'Tráng miệng', label: 'Tráng miệng', count: menu.filter((m) => m.category === 'Tráng miệng').length },
                ].map((c) => {
                  const active = menuCatFilter === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setMenuCatFilter(c.id)}
                      className={`inline-flex items-center px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#0B5B33] text-white shadow-2xs'
                          : 'text-[#3B5244] hover:bg-white'
                      }`}
                    >
                      <span>{c.label}</span>
                      <sup
                        className={`ml-[2px] -top-[0.55em] text-[11px] font-extrabold leading-none tabular-nums ${
                          active
                            ? 'text-[#FDE047]'
                            : c.count > 0
                            ? 'text-[#0E6B3C]'
                            : 'text-[#6B7B72]'
                        }`}
                      >
                        {c.count}
                      </sup>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={openAddNewDish}
                className="bv-btn-primary px-4 py-2 rounded-xl text-white text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm món</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-gray-500 border-b">
                    <th className="py-2 pr-3">Món ăn</th>
                    <th className="py-2 pr-3 whitespace-nowrap">Danh mục / Vùng</th>
                    {renderSortTh('Giá bán', 'price', menuSort, setMenuSort)}
                    {renderSortTh('Giá vốn/phần', 'cost', menuSort, setMenuSort)}
                    {renderSortTh('Biên lãi gộp', 'margin_pct', menuSort, setMenuSort)}
                    {renderSortTh('SL bán', 'sold_30d', menuSort, setMenuSort)}
                    {renderSortTh('Doanh thu', 'revenue_30d', menuSort, setMenuSort)}
                    <th className="py-2 text-right whitespace-nowrap">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredMenu.map((m) => (
                    <tr key={m.id} className="transition-colors hover:bg-emerald-50/40">
                      <td className="py-2 pr-3 flex items-center gap-2.5 font-bold text-[#143623]">
                        <img src={m.image_url} alt="" className="w-9 h-9 rounded-lg object-cover shrink-0" />
                        <span className="whitespace-nowrap">{m.name}</span>
                      </td>
                      <td className="py-2 pr-3 whitespace-nowrap">{m.category} • {m.region}</td>
                      <td className="py-2 pr-3 font-extrabold text-[#0B5B33] whitespace-nowrap tabular-nums">{formatVND(m.price)}</td>
                      <td className="py-2 pr-3 text-gray-600 whitespace-nowrap tabular-nums">{formatVND(m.cost)}</td>
                      <td className="py-2 pr-3 font-bold text-emerald-700 whitespace-nowrap">{m.margin_pct}%</td>
                      <td className="py-2 pr-3 whitespace-nowrap">{formatNumber(m.sold_30d)} phần</td>
                      <td className="py-2 pr-3 font-bold whitespace-nowrap tabular-nums">{formatVND(m.revenue_30d)}</td>
                      <td className="py-2 text-right whitespace-nowrap">
                        <button
                          onClick={() => setEditingDish({ ...m })}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#0B5B33] font-bold cursor-pointer"
                        >
                          Chỉnh giá
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {/* TAB 7: DINING TABLES CONFIG — Compact 5-col grid with Live Occupancy Status + Unified Single-Row Toolbar */}
      {activeTab === 'tables' && (() => {
        const capacityOptions = [12, 10, 8, 6, 4, 2];
        const activeCapacityPills = capacityOptions
          .map((cap) => ({
            id: cap,
            label: `${cap} người`,
            count: tables.filter((t) => Number(t.capacity) === cap).length,
          }))
          .filter((item) => item.count > 0 || tableCapFilter === item.id);

        const statusSummary = [
          { id: 'Trống', label: 'Trống', dot: 'bg-emerald-500', pill: 'bg-emerald-50 text-[#0B5B33] border-emerald-200' },
          { id: 'Đang phục vụ', label: 'Đang phục vụ', dot: 'bg-amber-500', pill: 'bg-amber-50 text-amber-800 border-amber-200' },
          { id: 'Chờ xác nhận', label: 'Chờ xác nhận', dot: 'bg-rose-500', pill: 'bg-rose-50 text-rose-700 border-rose-200' },
          { id: 'Cần dọn', label: 'Cần dọn', dot: 'bg-slate-400', pill: 'bg-slate-100 text-slate-700 border-slate-200' },
        ]
          .map((st) => ({
            ...st,
            count: tables.filter((t) => (t.occupancy_state || 'Trống') === st.id).length,
          }))
          .filter((st) => st.count > 0 || tableStatusFilter === st.id);

        const filteredTables = tables.filter((t) => {
          if (tableCapFilter !== 'ALL' && Number(t.capacity) !== Number(tableCapFilter)) return false;
          if (tableStatusFilter !== 'ALL' && (t.occupancy_state || 'Trống') !== tableStatusFilter) return false;
          if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            return (
              t.name.toLowerCase().includes(q) ||
              t.id.toLowerCase().includes(q) ||
              (t.zone || '').toLowerCase().includes(q) ||
              (t.occupancy_state || '').toLowerCase().includes(q)
            );
          }
          return true;
        });

        const getTableStyle = (state) => {
          if (state === 'Đang phục vụ') {
            return {
              card: 'bg-[#FFFBF2] border-amber-300/90 hover:border-amber-400',
              badge: 'bg-amber-100 text-amber-900 border-amber-200',
              dot: 'bg-amber-500',
            };
          }
          if (state === 'Chờ xác nhận') {
            return {
              card: 'bg-[#FFF5F5] border-rose-300/90 hover:border-rose-400',
              badge: 'bg-rose-100 text-rose-800 border-rose-200',
              dot: 'bg-rose-500 bv-alert-dot',
            };
          }
          if (state === 'Cần dọn') {
            return {
              card: 'bg-[#F8FAFC] border-slate-300/90 hover:border-slate-400',
              badge: 'bg-slate-200/80 text-slate-700 border-slate-300',
              dot: 'bg-slate-400',
            };
          }
          return {
            card: 'bg-[#F7FCF9] border-emerald-200/90 hover:border-emerald-400',
            badge: 'bg-emerald-100/90 text-[#0B5B33] border-emerald-200',
            dot: 'bg-emerald-500',
          };
        };

        return (
          <div className="bv-card rounded-3xl p-4.5 space-y-3.5">
            {/* Unified Single-Row Toolbar: Capacity Filter (only configured capacities) + Status Filter + Add Table */}
            <div className="flex flex-wrap xl:flex-nowrap items-center justify-between gap-2 pb-2.5 border-b border-[#EFEAE0]">
              <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 min-w-0">
                {/* Capacity Filter Pills (auto-hides unconfigured 0-count capacities) */}
                <div className="flex flex-wrap xl:flex-nowrap items-center gap-0.5 bg-[#F5F2EB] p-1 rounded-2xl border border-[#E6E0D3] text-[11.5px]">
                  {[
                    { id: 'ALL', label: 'Tất cả', count: tables.length },
                    ...activeCapacityPills,
                  ].map((item) => {
                    const active =
                      item.id === 'ALL'
                        ? tableCapFilter === 'ALL' && tableStatusFilter === 'ALL'
                        : tableCapFilter === item.id;
                    return (
                      <button
                        key={String(item.id)}
                        type="button"
                        onClick={() => {
                          if (item.id === 'ALL') {
                            setTableCapFilter('ALL');
                            setTableStatusFilter('ALL');
                          } else {
                            setTableCapFilter(item.id);
                          }
                        }}
                        className={`inline-flex items-center px-2.5 py-1 rounded-xl font-bold transition-all cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-[#0B5B33] text-white shadow-2xs'
                            : 'text-[#3B5244] hover:bg-white'
                        }`}
                      >
                        <span>{item.label}</span>
                        <sup
                          className={`ml-[2px] -top-[0.55em] text-[11px] font-extrabold leading-none tabular-nums ${
                            active ? 'text-[#FDE047]' : 'text-[#0E6B3C]'
                          }`}
                        >
                          {item.count}
                        </sup>
                      </button>
                    );
                  })}
                </div>

                {/* Live Status Filter Pills on the exact same row (no redundant "Trạng thái:" label) */}
                <div className="flex flex-wrap xl:flex-nowrap items-center gap-1 text-[11px]">
                  {statusSummary.map((st) => {
                    const active = tableStatusFilter === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setTableStatusFilter(active ? 'ALL' : st.id)}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-full border font-bold transition cursor-pointer whitespace-nowrap ${
                          active
                            ? 'ring-2 ring-[#0E6B3C]/35 border-[#0E6B3C] ' + st.pill
                            : st.pill + ' hover:brightness-97'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${st.dot}`} />
                        <span>{st.label}</span>
                        <sup className="ml-[1px] -top-[0.5em] text-[11px] font-extrabold leading-none tabular-nums opacity-85">
                          {st.count}
                        </sup>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Compact Single-Row Add New Table Form */}
              <form onSubmit={handleAddTable} className="flex items-center gap-1.5 text-[11.5px] shrink-0 flex-nowrap">
                <select
                  value={newTableZone}
                  onChange={(e) => setNewTableZone(e.target.value)}
                  className="px-2 py-1.5 rounded-xl border border-[#D4DDD7] bg-white font-semibold text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
                >
                  <option value="Trong nhà">Trong nhà</option>
                  <option value="Ngoài trời">Ngoài trời</option>
                </select>
                <select
                  value={newTableCap}
                  onChange={(e) => setNewTableCap(Number(e.target.value))}
                  className="px-2 py-1.5 rounded-xl border border-[#D4DDD7] bg-white font-semibold text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
                >
                  {[2, 4, 6, 8, 10, 12].map((n) => (
                    <option key={n} value={n}>{n} người</option>
                  ))}
                </select>
                <button type="submit" className="bv-btn-primary px-3 py-1.5 rounded-xl text-white font-extrabold whitespace-nowrap cursor-pointer">
                  + Thêm bàn
                </button>
              </form>
            </div>

            {filteredTables.length === 0 ? (
              <div className="py-10 px-4 text-center rounded-2xl bg-[#FBF9F5] border border-dashed border-[#DCD5C7] text-xs space-y-2.5">
                <div className="font-bold text-[#3B5244]">
                  Không có bàn nào phù hợp với bộ lọc đang chọn.
                </div>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTableCapFilter('ALL');
                      setTableStatusFilter('ALL');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white border border-[#D4DDD7] hover:bg-emerald-50 font-bold text-[#0B5B33] cursor-pointer"
                  >
                    Xem tất cả bàn
                  </button>
                  {typeof tableCapFilter === 'number' && (
                    <button
                      type="button"
                      onClick={() => setNewTableCap(tableCapFilter)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 font-bold text-[#0B5B33] cursor-pointer"
                    >
                      Chọn sẵn loại {tableCapFilter} người để thêm
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 text-xs">
                {filteredTables.map((t) => {
                  const state = t.occupancy_state || 'Trống';
                  const st = getTableStyle(state);
                  return (
                    <div
                      key={t.id}
                      className={`group rounded-2xl border p-2.5 transition-all duration-150 hover:shadow-sm space-y-2 ${st.card}`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${st.dot}`} />
                          <span className="font-extrabold text-[13px] text-[#123524] truncate">
                            {t.name}
                          </span>
                          <span className="text-[11px] font-mono text-gray-400 shrink-0">{t.id}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTable(t)}
                          title={`Xóa ${t.name}`}
                          className="px-1.5 py-0.5 rounded-md text-[10.5px] font-bold text-rose-600 hover:bg-rose-50 hover:text-rose-700 border border-transparent hover:border-rose-200 transition cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          Xóa
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10.5px] font-extrabold whitespace-nowrap ${st.badge}`}
                        >
                          {state}
                        </span>
                        {t.active_order && (
                          <span
                            className="text-[11px] font-bold text-[#0B5B33] truncate tabular-nums"
                            title={`Đơn #${t.active_order.id}`}
                          >
                            {formatVND(t.active_order.payable_amount || t.active_order.subtotal || 0)}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-[1.28fr_1fr] gap-1 pt-1 border-t border-black/5">
                        <select
                          aria-label={`Khu vực ${t.name}`}
                          value={t.zone}
                          onChange={(e) => handleUpdateTable(t, { zone: e.target.value })}
                          className="w-full px-1 py-1 rounded-lg border border-[#D4DDD7] bg-white text-[10.5px] font-semibold text-[#143623] whitespace-nowrap focus:outline-none focus:border-[#0E6B3C] cursor-pointer"
                        >
                          <option value="Trong nhà">Trong nhà</option>
                          <option value="Ngoài trời">Ngoài trời</option>
                        </select>
                        <select
                          aria-label={`Sức chứa ${t.name}`}
                          value={t.capacity}
                          onChange={(e) => handleUpdateTable(t, { capacity: Number(e.target.value) })}
                          className="w-full px-1 py-1 rounded-lg border border-[#D4DDD7] bg-white text-[10.5px] font-bold text-[#0B5B33] whitespace-nowrap focus:outline-none focus:border-[#0E6B3C] cursor-pointer"
                        >
                          {[2, 4, 6, 8, 10, 12].map((n) => (
                            <option key={n} value={n}>{n} người</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* TAB 8: CUSTOMERS & RFM */}
      {activeTab === 'customers' && (() => {
        const totalOrdersAll = customers.reduce((s, c) => s + Number(c.frequency_orders || 0), 0);
        const totalSpendAll = customers.reduce((s, c) => s + Number(c.monetary_vnd || 0), 0);
        const totalPointsAll = customers.reduce((s, c) => s + Number(c.points_available || 0), 0);
        const custCount = customers.length || 1;
        const avgOrders = (totalOrdersAll / custCount).toFixed(1).replace('.', ',');
        const avgSpend = Math.round(totalSpendAll / custCount);

        const filteredCustomers = sortNumericList(
          customers.filter((c) => {
            if (rfmFilter !== 'ALL' && c.rfm_segment !== rfmFilter) return false;
            if (searchQuery.trim()) {
              const q = searchQuery.toLowerCase();
              return (
                (c.name || '').toLowerCase().includes(q) ||
                (c.id || '').toLowerCase().includes(q) ||
                (c.phone || '').toLowerCase().includes(q) ||
                (c.tier || '').toLowerCase().includes(q)
              );
            }
            return true;
          }),
          customerSort
        );

        return (
          <div className="space-y-4">
            {/* 5 Balanced KPI Summary Cards: RFM Segments + Tổng số đơn + Tổng chi tiêu + Tổng điểm thưởng */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
              {(data?.rfmSummary || []).map((seg) => {
                const active = rfmFilter === seg.rfm_segment;
                return (
                  <button
                    key={seg.rfm_segment}
                    type="button"
                    onClick={() => setRfmFilter(active ? 'ALL' : seg.rfm_segment)}
                    className={`bv-kpi text-left bg-white rounded-2xl border p-4 transition-all cursor-pointer ${
                      active
                        ? 'border-[#0E6B3C] ring-2 ring-emerald-200 bg-emerald-50/40'
                        : 'border-[#E6E0D3] hover:border-emerald-300'
                    }`}
                  >
                    <div className="text-xs text-gray-500 font-semibold truncate">Phân khúc {seg.rfm_segment}</div>
                    <div className="text-lg xl:text-xl font-extrabold text-[#0B5B33] whitespace-nowrap mt-0.5 tabular-nums">
                      {seg.cnt} thành viên
                    </div>
                    <div className="text-[11.5px] text-gray-600 mt-0.5 whitespace-nowrap tabular-nums">
                      Chi tiêu: {formatVND(seg.total_spend)}
                    </div>
                  </button>
                );
              })}

              <div className="bv-kpi bg-gradient-to-br from-[#F0F7FF] to-white rounded-2xl border border-blue-200/80 p-4">
                <div className="text-xs text-blue-900/80 font-semibold truncate">Tổng số đơn</div>
                <div className="text-lg xl:text-xl font-extrabold text-[#123524] whitespace-nowrap mt-0.5 tabular-nums">
                  {formatNumber(totalOrdersAll)} đơn
                </div>
                <div className="text-[11.5px] text-gray-600 mt-0.5 whitespace-nowrap tabular-nums">
                  TB {avgOrders} đơn / khách
                </div>
              </div>

              <div className="bv-kpi bg-gradient-to-br from-[#EEF8F2] to-white rounded-2xl border border-emerald-200/80 p-4">
                <div className="text-xs text-[#486353] font-semibold truncate">Tổng chi tiêu</div>
                <div className="text-lg xl:text-xl font-extrabold text-[#0B5B33] whitespace-nowrap mt-0.5 tabular-nums">
                  {formatVND(totalSpendAll)}
                </div>
                <div className="text-[11.5px] text-gray-600 mt-0.5 whitespace-nowrap tabular-nums">
                  TB {formatVND(avgSpend)} / khách
                </div>
              </div>

              <div className="bv-kpi bg-gradient-to-br from-[#FFF9ED] to-white rounded-2xl border border-amber-200/80 p-4">
                <div className="text-xs text-amber-900/80 font-semibold truncate">Tổng điểm thưởng</div>
                <div className="text-lg xl:text-xl font-extrabold text-amber-700 whitespace-nowrap mt-0.5 tabular-nums">
                  {formatNumber(totalPointsAll)} điểm
                </div>
                <div className="text-[11.5px] text-gray-600 mt-0.5 whitespace-nowrap tabular-nums">
                  {customers.length} thành viên tích điểm
                </div>
              </div>
            </div>

            <div className="bv-card rounded-3xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1 bg-[#F5F2EB] p-1 rounded-xl border border-[#E6E0D3]">
                  <button
                    type="button"
                    onClick={() => setRfmFilter('ALL')}
                    className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer whitespace-nowrap ${
                      rfmFilter === 'ALL' ? 'bg-[#0B5B33] text-white shadow-2xs' : 'text-[#3B5244] hover:bg-white'
                    }`}
                  >
                    Tất cả ({customers.length})
                  </button>
                  {(data?.rfmSummary || []).map((seg) => (
                    <button
                      key={seg.rfm_segment}
                      type="button"
                      onClick={() => setRfmFilter(seg.rfm_segment)}
                      className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer whitespace-nowrap ${
                        rfmFilter === seg.rfm_segment
                          ? 'bg-[#0B5B33] text-white shadow-2xs'
                          : 'text-[#3B5244] hover:bg-white'
                      }`}
                    >
                      {seg.rfm_segment} ({seg.cnt})
                    </button>
                  ))}
                </div>
                <span className="text-gray-500 font-semibold">
                  Đang hiển thị <strong className="text-[#0B5B33]">{filteredCustomers.length}</strong> / {customers.length} thành viên
                </span>
              </div>

              <div className="overflow-x-auto max-h-[480px]">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-gray-500 border-b sticky top-0 bg-white">
                      <th className="py-2 pr-3 whitespace-nowrap">Mã KH</th>
                      <th className="py-2 pr-3 whitespace-nowrap">Tên thành viên</th>
                      <th className="py-2 pr-3 whitespace-nowrap">Điện thoại</th>
                      <th className="py-2 pr-3 whitespace-nowrap">Hạng</th>
                      <th className="py-2 pr-3 whitespace-nowrap">Phân khúc RFM</th>
                      {renderSortTh('Số đơn', 'frequency_orders', customerSort, setCustomerSort)}
                      {renderSortTh('Tổng chi tiêu', 'monetary_vnd', customerSort, setCustomerSort)}
                      {renderSortTh('Điểm khả dụng', 'points_available', customerSort, setCustomerSort, 'pr-0')}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredCustomers.map((c) => (
                      <tr key={c.id} className="transition-colors hover:bg-emerald-50/40">
                        <td className="py-2 pr-3 font-mono font-bold text-[#0B5B33] whitespace-nowrap">{c.id}</td>
                        <td className="py-2 pr-3 font-bold whitespace-nowrap">{c.name}</td>
                        <td className="py-2 pr-3 whitespace-nowrap">{c.phone}</td>
                        <td className="py-2 pr-3 font-semibold whitespace-nowrap">{c.tier}</td>
                        <td className="py-2 pr-3 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-[#0B5B33] font-bold">{c.rfm_segment}</span>
                        </td>
                        <td className="py-2 pr-3 whitespace-nowrap">{c.frequency_orders} đơn</td>
                        <td className="py-2 pr-3 font-bold whitespace-nowrap tabular-nums">{formatVND(c.monetary_vnd)}</td>
                        <td className="py-2 font-extrabold text-amber-700 whitespace-nowrap tabular-nums">{formatNumber(c.points_available)} điểm</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      })()}

      {/* TAB 9: VOUCHERS */}
      {activeTab === 'vouchers' && (
        <div className="grid md:grid-cols-12 gap-5 items-start">
          <div className="md:col-span-5 bv-card rounded-3xl p-5 space-y-3.5">
            <h2 className="font-extrabold text-base text-[#123524]">Phát hành Mã Voucher mới</h2>
            <form onSubmit={handleCreateVoucher} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-[#4B6154] mb-1">Mã Code (VD: BV20K)</label>
                <input
                  type="text"
                  value={newVoucherCode}
                  onChange={(e) => setNewVoucherCode(e.target.value)}
                  placeholder="BV20K"
                  className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-mono font-bold uppercase focus:outline-none focus:border-[#0E6B3C]"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-[#4B6154] mb-1">Số tiền giảm (VNĐ)</label>
                  <FormattedNumberInput
                    min={1000}
                    value={newVoucherVal}
                    onChange={(n) => setNewVoucherVal(n)}
                    placeholder="10.000"
                    className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-extrabold text-[#0B5B33] tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#4B6154] mb-1">Đơn tối thiểu (VNĐ)</label>
                  <FormattedNumberInput
                    value={newVoucherMin}
                    onChange={(n) => setNewVoucherMin(n)}
                    placeholder="100.000"
                    className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-semibold tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                  />
                </div>
              </div>

              {/* Voucher Limit Mode Toggle: By Expiry Date / By Quantity / Both */}
              <div className="p-3 rounded-2xl bg-[#FBF9F5] border border-[#E6E0D3] space-y-2.5">
                <label className="block font-bold text-[#143623]">Hình thức giới hạn Voucher</label>
                <div className="flex flex-wrap sm:grid sm:grid-cols-3 gap-1 bg-white p-1 rounded-xl border border-[#E4DDD0]">
                  {[
                    { id: 'date', label: 'Theo ngày hết hạn' },
                    { id: 'quantity', label: 'Theo số lượng' },
                    { id: 'both', label: 'Cả hai' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setNewVoucherLimitMode(opt.id)}
                      className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold transition-colors duration-75 cursor-pointer whitespace-nowrap ${
                        newVoucherLimitMode === opt.id
                          ? 'bg-[#0B5B33] text-white shadow-2xs'
                          : 'text-[#4B6154] hover:bg-emerald-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {(newVoucherLimitMode === 'date' || newVoucherLimitMode === 'both') && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="font-semibold text-[#4B6154]">Thời gian hết hạn</label>
                      <div className="flex items-center gap-1">
                        {[
                          { label: '+7 ngày', date: '2026-12-14' },
                          { label: '+30 ngày', date: '2027-01-06' },
                          { label: '+90 ngày', date: '2027-03-07' },
                        ].map((q) => (
                          <button
                            key={q.label}
                            type="button"
                            onClick={() => setNewVoucherEndDate(q.date)}
                            className="px-2 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[11px] font-bold text-[#0B5B33] cursor-pointer"
                          >
                            {q.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="date"
                      value={newVoucherEndDate}
                      onChange={(e) => setNewVoucherEndDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-bold text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
                      required
                    />
                  </div>
                )}

                {(newVoucherLimitMode === 'quantity' || newVoucherLimitMode === 'both') && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="font-semibold text-[#4B6154] whitespace-nowrap">Số lượng tối đa</label>
                      <div className="flex items-center gap-1 shrink-0">
                        {[50, 100, 500].map((qty) => (
                          <button
                            key={qty}
                            type="button"
                            onClick={() => setNewVoucherMaxUses(qty)}
                            className="px-2 py-0.5 rounded-md bg-amber-50 hover:bg-amber-100 border border-amber-200 text-[11px] font-bold text-amber-900 whitespace-nowrap cursor-pointer"
                          >
                            {qty} mã
                          </button>
                        ))}
                      </div>
                    </div>
                    <FormattedNumberInput
                      min={1}
                      max={100000}
                      value={newVoucherMaxUses}
                      onChange={(n) => setNewVoucherMaxUses(n)}
                      placeholder="100"
                      className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-extrabold text-[#0B5B33] tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                      required
                    />
                  </div>
                )}
              </div>

              <button type="submit" className="bv-btn-primary w-full py-2.5 rounded-xl text-white font-extrabold cursor-pointer">
                + Phát hành Voucher
              </button>
            </form>
          </div>

          <div className="md:col-span-7 bv-card rounded-3xl p-5 space-y-3">
            <h2 className="font-extrabold text-base text-[#123524]">Voucher đang hoạt động & Quy tắc tích điểm</h2>
            <div className="p-3.5 rounded-2xl bg-[#EEF8F2] border border-emerald-200 text-xs space-y-1">
              <div className="font-extrabold text-[#0B5B33]">Quy tắc thành viên chuẩn hóa {storeInfo.brandName} POS:</div>
              <div>• Tích điểm: <strong>50 VNĐ = 1 điểm</strong> • Quy đổi: <strong>1 điểm = 1 VNĐ</strong></div>
              <div>• Điểm mới mở khóa sau đúng <strong>60 phút</strong> kể từ thời điểm Thu ngân xác nhận thanh toán.</div>
              <div>• Cho phép áp dụng đồng thời <strong>Voucher + Điểm tích lũy cũ</strong> trên cùng một đơn hàng.</div>
            </div>
            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              {vouchers.map((v) => {
                const unlimitedQty = Number(v.max_uses) >= 999999;
                const unlimitedDate = String(v.end_date || '') >= '2090-01-01';
                const isActive = v.status === 'Đang hoạt động';
                const remQty = Math.max(0, Number(v.max_uses || 0) - Number(v.used_count || 0));
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setConfirmVoucher(v)}
                    className={`group text-left p-3.5 rounded-2xl border transition-all duration-150 cursor-pointer hover:shadow-sm active:scale-[0.99] space-y-2 ${
                      isActive
                        ? 'bg-[#FBF9F5] border-[#E4DDD0] hover:border-[#0E6B3C]'
                        : 'bg-gray-50/90 border-gray-200 hover:border-gray-400 opacity-85'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`px-2 py-0.5 rounded-md font-mono font-extrabold text-[11px] shrink-0 ${
                            isActive ? 'bg-[#0B5B33] text-white' : 'bg-gray-400 text-white'
                          }`}
                        >
                          {v.code}
                        </span>
                        <span className="font-extrabold text-[#143623] whitespace-nowrap">
                          Giảm {formatVND(v.discount_value)}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-extrabold whitespace-nowrap shrink-0 border ${
                          isActive
                            ? 'bg-emerald-50 text-[#0B5B33] border-emerald-200 group-hover:bg-rose-50 group-hover:text-rose-700 group-hover:border-rose-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200 group-hover:bg-emerald-50 group-hover:text-[#0B5B33] group-hover:border-emerald-200'
                        }`}
                      >
                        {isActive ? 'Đang hoạt động' : 'Đã dừng'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px] text-gray-600 pt-0.5 border-t border-[#ECE6DA]">
                      <span className="whitespace-nowrap">Đơn từ {formatVND(v.min_order_value)}</span>
                      <span className="font-bold text-[#0B5B33] whitespace-nowrap tabular-nums">
                        {unlimitedQty ? `Đã dùng: ${v.used_count}` : `Còn ${remQty}/${v.max_uses} mã`}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[10.5px] text-gray-500">
                      <span>
                        {unlimitedDate
                          ? 'Hạn dùng: Không giới hạn ngày'
                          : `HSD: ${formatShortDate(v.end_date)}`}
                      </span>
                      <span className="font-semibold text-[#0E6B3C] group-hover:underline whitespace-nowrap">
                        {isActive ? 'Nhấn để dừng →' : 'Nhấn mở lại →'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 9B: MANAGER PROPOSALS REVIEW */}
      {activeTab === 'proposals' && (() => {
        const allProps = data?.proposals || [];
        const q = searchQuery.trim().toLowerCase();
        const filtered = allProps.filter((p) => {
          if (ownerPropFilter !== 'ALL' && p.status !== ownerPropFilter) return false;
          if (q && !`${p.id} ${p.category} ${p.title} ${p.details} ${p.target_employee}`.toLowerCase().includes(q)) {
            return false;
          }
          return true;
        });
        const counts = {
          ALL: allProps.length,
          'Chờ duyệt': allProps.filter((p) => p.status === 'Chờ duyệt').length,
          'Đã duyệt': allProps.filter((p) => p.status === 'Đã duyệt').length,
          'Từ chối': allProps.filter((p) => p.status === 'Từ chối').length,
        };

        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 bg-[#F5F2EB] p-1 rounded-2xl border border-[#E6E0D3] text-xs">
                {['ALL', 'Chờ duyệt', 'Đã duyệt', 'Từ chối'].map((st) => {
                  const active = ownerPropFilter === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setOwnerPropFilter(st)}
                      className={`inline-flex items-center px-3.5 py-1.5 rounded-xl font-bold transition-all cursor-pointer whitespace-nowrap ${
                        active ? 'bg-[#0B5B33] text-white shadow-2xs' : 'text-[#3B5244] hover:bg-white'
                      }`}
                    >
                      <span>{st === 'ALL' ? 'Tất cả đề xuất' : st}</span>
                      <sup
                        className={`ml-[2px] -top-[0.55em] text-[11px] font-extrabold leading-none tabular-nums ${
                          active ? 'text-[#FDE047]' : 'text-[#0E6B3C]'
                        }`}
                      >
                        {counts[st]}
                      </sup>
                    </button>
                  );
                })}
              </div>
              <div className="text-xs font-semibold text-[#4B6154]">
                Hiển thị <strong className="text-[#143623]">{filtered.length}</strong> đề xuất từ Quản lý
              </div>
            </div>

            {filtered.length === 0 ? (
              <div className="bv-card rounded-3xl p-10 text-center text-xs text-gray-400">
                Chưa có đề xuất nào trong mục này.
              </div>
            ) : (
              <div className="grid lg:grid-cols-2 gap-4 text-xs">
                {filtered.map((p) => {
                  const isPending = p.status === 'Chờ duyệt';
                  const isApproved = p.status === 'Đã duyệt';
                  const noteVal = ownerPropNotes[p.id] ?? p.owner_note ?? '';
                  return (
                    <div
                      key={p.id}
                      className={`bv-card rounded-3xl p-5 flex flex-col justify-between gap-3 border ${
                        isPending
                          ? 'border-amber-200/90'
                          : isApproved
                          ? 'border-emerald-200/80'
                          : 'border-rose-200/80'
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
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
                        </div>

                        <div className="text-[15px] font-extrabold text-[#123524] leading-snug">
                          {p.title}
                        </div>

                        <p className="text-[#3C5345] leading-relaxed whitespace-pre-line">
                          {p.details}
                        </p>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-2 border-t border-gray-100 text-[11px] text-gray-600">
                          <span>
                            Người gửi: <strong className="text-[#143623]">{p.created_by}</strong>
                          </span>
                          {Number(p.estimated_budget) > 0 && (
                            <span className="tabular-nums">
                              Dự kiến: <strong className="text-[#0B5B33]">{formatVND(p.estimated_budget)}</strong>
                            </span>
                          )}
                          {p.target_employee && (
                            <span>
                              Nhân sự: <strong className="text-[#143623]">{p.target_employee}</strong>
                            </span>
                          )}
                          {p.expected_date && (
                            <span className="tabular-nums">
                              Áp dụng: <strong className="text-[#143623]">{formatShortDate(p.expected_date)}</strong>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="pt-2.5 border-t border-gray-100 space-y-2.5">
                        <input
                          type="text"
                          value={noteVal}
                          onChange={(e) => setOwnerPropNotes((prev) => ({ ...prev, [p.id]: e.target.value }))}
                          placeholder="Nhập ghi chú phản hồi cho Quản lý (VD: Đồng ý triển khai tuần tới...)"
                          className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-[#FBF9F5] focus:bg-white text-xs text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10.5px] text-gray-400 tabular-nums">
                            {p.reviewed_at ? `Đã xử lý: ${p.reviewed_at}` : `Gửi lúc: ${p.created_at}`}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={reviewingPropId === p.id}
                              onClick={() => handleReviewProposal(p.id, 'Từ chối')}
                              className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Từ chối</span>
                            </button>
                            <button
                              type="button"
                              disabled={reviewingPropId === p.id}
                              onClick={() => handleReviewProposal(p.id, 'Đã duyệt')}
                              className="bv-btn-primary px-3.5 py-1.5 rounded-xl text-white font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Duyệt đề xuất</span>
                            </button>
                          </div>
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

      {/* TAB: OWNER ATTENDANCE OVERSIGHT */}
      {activeTab === 'attendance' && (
        <AttendanceBoard
          mode="all"
          allowSelfClock={false}
          showToast={showToast}
        />
      )}

      {/* TAB 10: OWNER FEEDBACK INBOX */}
      {activeTab === 'feedback' && (() => {
        const allFb = feedbackList || [];
        const q = searchQuery.trim().toLowerCase();
        const roleMeta = {
          CUSTOMER: { label: 'Khách hàng', pill: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
          MANAGER: { label: 'Quản lý', pill: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
          STAFF: { label: 'Nhân viên', pill: 'bg-sky-50 text-sky-800 border-sky-200' },
          KITCHEN: { label: 'Đầu bếp', pill: 'bg-orange-50 text-orange-800 border-orange-200' },
          CASHIER: { label: 'Thu ngân', pill: 'bg-violet-50 text-violet-800 border-violet-200' },
          SUPPORT: { label: 'Bảo vệ & Tạp vụ', pill: 'bg-teal-50 text-teal-800 border-teal-200' },
        };
        const statusMeta = {
          'Chờ Chủ quán xem': 'bg-amber-50 text-amber-800 border-amber-200',
          'Đã tiếp nhận': 'bg-blue-50 text-blue-700 border-blue-200',
          'Đã phản hồi': 'bg-emerald-50 text-emerald-700 border-emerald-200',
        };

        const filteredFb = allFb.filter((fb) => {
          if (fbRoleFilter !== 'ALL' && fb.sender_role !== fbRoleFilter) return false;
          if (fbStatusFilter !== 'ALL' && fb.status !== fbStatusFilter) return false;
          if (q) {
            const hay = `${fb.id} ${fb.title} ${fb.content} ${fb.sender_name} ${fb.sender_role_label} ${fb.category} ${fb.owner_reply || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        const totalCount = allFb.length;
        const waitingCount = allFb.filter((f) => f.status === 'Chờ Chủ quán xem').length;
        const repliedCount = allFb.filter((f) => f.status === 'Đã phản hồi').length;
        const avgRating = totalCount > 0
          ? (allFb.reduce((s, f) => s + Number(f.rating || 5), 0) / totalCount).toFixed(1)
          : '5.0';

        return (
          <div className="space-y-4">
            {/* 4 KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
              <div className="bv-kpi bg-gradient-to-br from-[#EEF8F2] to-white border border-emerald-200/80 rounded-2xl px-4 py-3 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white text-[#0E6B3C] flex items-center justify-center shadow-xs ring-1 ring-emerald-100 shrink-0">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[11.5px] font-semibold text-[#486353]">Tổng góp ý nhận được</div>
                  <div className="text-xl font-extrabold text-[#113522] tabular-nums">{totalCount} góp ý</div>
                  <div className="text-[11px] text-gray-500">Từ cả 6 đối tượng hệ thống</div>
                </div>
              </div>

              <div className="bv-kpi bg-gradient-to-br from-[#FFF9ED] to-white border border-amber-200/80 rounded-2xl px-4 py-3 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white text-amber-600 flex items-center justify-center shadow-xs ring-1 ring-amber-100 shrink-0">
                  <Lightbulb className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[11.5px] font-semibold text-[#7A5416]">Chờ Chủ quán xem</div>
                  <div className="text-xl font-extrabold text-amber-700 tabular-nums">{waitingCount} mục mới</div>
                  <div className="text-[11px] text-amber-700/80">Cần tiếp nhận / phản hồi</div>
                </div>
              </div>

              <div className="bv-kpi bg-gradient-to-br from-[#F0FDF4] to-white border border-emerald-200/80 rounded-2xl px-4 py-3 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white text-emerald-600 flex items-center justify-center shadow-xs ring-1 ring-emerald-100 shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[11.5px] font-semibold text-[#3C6650]">Đã phản hồi</div>
                  <div className="text-xl font-extrabold text-emerald-700 tabular-nums">{repliedCount} mục</div>
                  <div className="text-[11px] text-gray-500">
                    Tỷ lệ xử lý {totalCount > 0 ? Math.round(((totalCount - waitingCount) / totalCount) * 100) : 100}%
                  </div>
                </div>
              </div>

              <div className="bv-kpi bg-gradient-to-br from-[#FEFCE8] to-white border border-yellow-200/80 rounded-2xl px-4 py-3 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white text-amber-500 flex items-center justify-center shadow-xs ring-1 ring-amber-100 shrink-0">
                  <Star className="w-5 h-5 fill-amber-400" />
                </div>
                <div>
                  <div className="text-[11.5px] font-semibold text-[#6F5A1A]">Mức hài lòng trung bình</div>
                  <div className="text-xl font-extrabold text-[#113522] tabular-nums">{avgRating} / 5.0 ★</div>
                  <div className="text-[11px] text-gray-500">Tổng hợp đánh giá đi kèm</div>
                </div>
              </div>
            </div>

            {/* Filter Toolbar */}
            <div className="bg-white border border-gray-200 rounded-2xl p-3.5 shadow-xs space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-bold text-gray-500 mr-1">Người gửi:</span>
                  {[
                    { id: 'ALL', label: 'Tất cả' },
                    { id: 'CUSTOMER', label: 'Khách hàng' },
                    { id: 'MANAGER', label: 'Quản lý' },
                    { id: 'STAFF', label: 'Nhân viên' },
                    { id: 'KITCHEN', label: 'Đầu bếp' },
                    { id: 'CASHIER', label: 'Thu ngân' },
                    { id: 'SUPPORT', label: 'Bảo vệ & Tạp vụ' },
                  ].map((r) => {
                    const cnt = r.id === 'ALL' ? allFb.length : allFb.filter((f) => f.sender_role === r.id).length;
                    const active = fbRoleFilter === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setFbRoleFilter(r.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#0E6B3C] text-white border-[#0E6B3C] shadow-xs'
                            : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-emerald-50 hover:text-[#0E6B3C]'
                        }`}
                      >
                        {r.label} ({cnt})
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={loadFeedback}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCcw className="w-3.5 h-3.5 text-[#0E6B3C]" />
                  <span>Làm mới</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-gray-100">
                <span className="text-xs font-bold text-gray-500 mr-1">Trạng thái:</span>
                {['ALL', 'Chờ Chủ quán xem', 'Đã tiếp nhận', 'Đã phản hồi'].map((st) => {
                  const cnt = st === 'ALL' ? allFb.length : allFb.filter((f) => f.status === st).length;
                  const active = fbStatusFilter === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setFbStatusFilter(st)}
                      className={`px-2.5 py-1 rounded-lg text-[11.5px] font-bold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#113522] text-white border-[#113522]'
                          : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                      }`}
                    >
                      {st === 'ALL' ? 'Tất cả trạng thái' : st} ({cnt})
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Feedback Cards List */}
            {filteredFb.length === 0 ? (
              <div className="bg-white border border-gray-200 rounded-2xl p-10 text-center text-gray-500">
                <MessageSquare className="w-9 h-9 mx-auto mb-2 text-emerald-300" />
                <div className="text-sm font-bold text-gray-700">Chưa có góp ý nào khớp bộ lọc hiện tại</div>
                <div className="text-xs mt-1">Thử chọn "Tất cả" để xem toàn bộ góp ý từ Nhân sự và Khách hàng.</div>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredFb.map((fb) => {
                  const rStyle = roleMeta[fb.sender_role] || {
                    label: fb.sender_role_label || 'Khách hàng',
                    pill: 'bg-gray-100 text-gray-700 border-gray-200',
                  };
                  const stStyle = statusMeta[fb.status] || 'bg-gray-100 text-gray-700 border-gray-200';
                  const draftVal = fbReplyDrafts[fb.id] !== undefined ? fbReplyDrafts[fb.id] : fb.owner_reply || '';
                  const stars = Math.max(1, Math.min(5, Number(fb.rating || 5)));

                  return (
                    <div
                      key={fb.id}
                      className={`bg-white border rounded-2xl p-4 shadow-xs transition-all ${
                        fb.status === 'Chờ Chủ quán xem'
                          ? 'border-amber-300 ring-1 ring-amber-100'
                          : 'border-gray-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${rStyle.pill}`}>
                            {fb.sender_role_label || rStyle.label}
                          </span>
                          <span className="text-xs font-extrabold text-[#113522]">{fb.sender_name}</span>
                          {Number(fb.is_anonymous) === 1 && (
                            <span className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-600 text-[10.5px] font-bold">
                              Gửi ẩn danh
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50/70 text-[#0E6B3C] text-[11px] font-bold border border-emerald-100">
                            {fb.category}
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-amber-500 text-xs font-bold" title={`${stars}/5 sao`}>
                            {Array.from({ length: 5 }).map((_, idx) => (
                              <Star
                                key={idx}
                                className={`w-3.5 h-3.5 ${idx < stars ? 'fill-amber-400 text-amber-500' : 'text-gray-200'}`}
                              />
                            ))}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 text-xs">
                          <span className="text-[11px] font-mono text-gray-400">#{fb.id}</span>
                          <span className="text-[11px] text-gray-500">{fb.created_at}</span>
                          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${stStyle}`}>
                            {fb.status}
                          </span>
                        </div>
                      </div>

                      <h4 className="mt-2.5 text-[15px] font-extrabold text-[#113522]">{fb.title}</h4>
                      <p className="mt-1 text-[13px] text-gray-700 leading-relaxed whitespace-pre-line">{fb.content}</p>

                      {fb.owner_reply && (
                        <div className="mt-3 rounded-xl bg-emerald-50/80 border border-emerald-200 px-3.5 py-2.5">
                          <div className="flex items-center justify-between gap-2 text-[11.5px] font-extrabold text-[#0B5B33]">
                            <span>Phản hồi của Chủ quán</span>
                            {fb.replied_at && <span className="font-medium text-emerald-700/80">{fb.replied_at}</span>}
                          </div>
                          <p className="mt-1 text-[12.5px] text-emerald-950 leading-relaxed">{fb.owner_reply}</p>
                        </div>
                      )}

                      <div className="mt-3 pt-3 border-t border-gray-100 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input
                          type="text"
                          value={draftVal}
                          onChange={(e) =>
                            setFbReplyDrafts((prev) => ({ ...prev, [fb.id]: e.target.value }))
                          }
                          placeholder={`Nhập phản hồi của Chủ quán gửi lại cho ${fb.sender_role_label || 'người gửi'}...`}
                          className="flex-1 min-w-0 rounded-xl border border-gray-200 bg-[#FAFBF9] focus:bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#0E6B3C]"
                        />
                        <div className="flex items-center gap-2 shrink-0">
                          {fb.status === 'Chờ Chủ quán xem' && (
                            <button
                              type="button"
                              disabled={replyingFbId === fb.id}
                              onClick={() => handleReplyFeedback(fb, 'Đã tiếp nhận')}
                              className="px-3 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Đã tiếp nhận</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={replyingFbId === fb.id}
                            onClick={() => handleReplyFeedback(fb, 'Đã phản hồi')}
                            className="bv-btn-primary px-3.5 py-2 rounded-xl text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>{fb.owner_reply ? 'Cập nhật phản hồi' : 'Gửi phản hồi'}</span>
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

      {/* TAB 11: SYSTEM SETTINGS — Compact, Balanced, Editable & Zero-Scrollbar Full Grid */}
      {activeTab === 'settings' && (() => {
        const allSettings = bootstrap?.settingsRows || [];
        const coreKeys = new Set([
          'Tên thương hiệu',
          'Địa chỉ quán',
          'Hotline',
          'Giờ mở cửa',
          'Phí dịch vụ (%)',
          'Thuế VAT (%)',
        ]);
        const hiddenSettingKeys = new Set([
          'Số đơn mục tiêu kiểm thử',
          'Tài khoản Bếp demo',
          'Phân biệt dữ liệu',
          'Quy mô đơn/ngày sau mở rộng',
          'Tối thiểu Thu ngân/ca',
          'Tối thiểu Bếp chính/ca',
          'Tối đa phụ bếp/ca',
          'Tối đa nhân viên/ca',
        ]);
        const technicalSettings = allSettings.filter(
          (r) =>
            !coreKeys.has(r.key) &&
            !hiddenSettingKeys.has(r.key) &&
            !/kiểm\s*thử|demo|mô\s*phỏng|sau\s*mở\s*rộng/i.test(`${r.key} ${r.value}`)
        );
        const st = storeForm || {
          'Tên thương hiệu': bootstrap?.settings?.['Tên thương hiệu'] || 'Bếp Việt',
          'Địa chỉ quán': bootstrap?.settings?.['Địa chỉ quán'] || '',
          Hotline: bootstrap?.settings?.['Hotline'] || '',
          'Giờ mở cửa': bootstrap?.settings?.['Giờ mở cửa'] || '',
          'Thuế VAT (%)': bootstrap?.settings?.['Thuế VAT (%)'] ?? String(storeInfo.vatRate ?? 8),
          'Phí dịch vụ (%)': bootstrap?.settings?.['Phí dịch vụ (%)'] ?? String(storeInfo.serviceFeeRate ?? 2),
        };

        return (
          <div className="space-y-5">
            {/* Top Row: Balanced 2-Card Executive Settings */}
            <div className="grid lg:grid-cols-12 gap-5 items-stretch">
              {/* Left Card: Language, System Health & Demo Reset */}
              <div className="lg:col-span-5 bv-card rounded-3xl p-5 flex flex-col justify-between gap-3.5">
                <div className="space-y-3">
                  <h2 className="font-extrabold text-[15px] text-[#123524]">Ngôn ngữ & Quản trị dữ liệu</h2>

                  <div className="p-3.5 rounded-2xl bg-[#FBF9F5] border border-[#E6E0D3] flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-[#123524] flex items-center gap-1.5">
                        <Globe className="w-4 h-4 text-[#0E6B3C] shrink-0" />
                        <span>Ngôn ngữ giao diện</span>
                      </div>
                      <div className="text-[11.5px] text-gray-500 mt-0.5">
                        Hiện tại: <strong className="text-[#0B5B33]">{lang === 'vi' ? 'Tiếng Việt (vi-VN)' : 'English (en-US)'}</strong>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onToggleLang}
                      className="bv-btn-primary px-3.5 py-2 rounded-xl text-white text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Đổi {lang === 'vi' ? 'English' : 'Tiếng Việt'}
                    </button>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200 flex items-center justify-between gap-3">
                    <div className="text-xs min-w-0">
                      <div className="font-extrabold text-amber-950">Khôi phục dữ liệu Excel gốc</div>
                      <div className="text-[11px] text-amber-800 mt-0.5">
                        Nạp lại nguyên trạng dữ liệu chuẩn hóa {storeInfo.brandName} POS.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleResetDataset}
                      className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all active:scale-95 cursor-pointer"
                    >
                      <RefreshCcw className="w-3.5 h-3.5" /> Nạp lại
                    </button>
                  </div>
                </div>

                {/* Live System Status Strip */}
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#EAE4D7] text-center text-xs">
                  <div className="p-2 rounded-xl bg-[#F6FAF7] border border-emerald-100">
                    <div className="font-extrabold text-[#0B5B33] text-sm tabular-nums">{menu.length}</div>
                    <div className="text-[10.5px] text-gray-500 font-semibold">Món ăn</div>
                  </div>
                  <div className="p-2 rounded-xl bg-[#F6FAF7] border border-emerald-100">
                    <div className="font-extrabold text-[#0B5B33] text-sm tabular-nums">{tables.length}</div>
                    <div className="text-[10.5px] text-gray-500 font-semibold">Bàn ăn</div>
                  </div>
                  <div className="p-2 rounded-xl bg-[#F6FAF7] border border-emerald-100">
                    <div className="font-extrabold text-[#0B5B33] text-sm tabular-nums">{(data?.employees || []).length}</div>
                    <div className="text-[10.5px] text-gray-500 font-semibold">Nhân sự</div>
                  </div>
                </div>
              </div>

              {/* Right Card: Editable Brand & Store Information */}
              <form
                onSubmit={handleSaveStoreSettings}
                className="lg:col-span-7 min-w-0 bv-card rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-3.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-extrabold text-[15px] text-[#123524]">Thông tin Thương hiệu & Quán ăn</h2>
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="bv-btn-primary px-4 py-1.5 rounded-xl text-white font-extrabold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    {savingSettings ? 'Đang lưu...' : 'Lưu thông tin'}
                  </button>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-[#4B6154] mb-1">Tên thương hiệu</label>
                    <input
                      type="text"
                      value={st['Tên thương hiệu']}
                      onChange={(e) => setStoreForm({ ...st, 'Tên thương hiệu': e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-bold text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#4B6154] mb-1">Hotline liên hệ</label>
                    <input
                      type="text"
                      value={st['Hotline']}
                      onChange={(e) => setStoreForm({ ...st, Hotline: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-semibold text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-[#4B6154] mb-1">Địa chỉ quán</label>
                    <input
                      type="text"
                      value={st['Địa chỉ quán']}
                      onChange={(e) => setStoreForm({ ...st, 'Địa chỉ quán': e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-semibold text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-[#4B6154] mb-1">Giờ mở cửa & Khung ca</label>
                    <input
                      type="text"
                      value={st['Giờ mở cửa']}
                      onChange={(e) => setStoreForm({ ...st, 'Giờ mở cửa': e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-semibold text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#4B6154] mb-1">Thuế GTGT (VAT %) — 0 đến 20%</label>
                    <FormattedNumberInput
                      value={Number(st['Thuế VAT (%)'] ?? 8)}
                      max={20}
                      onChange={(n) => setStoreForm({ ...st, 'Thuế VAT (%)': String(Math.min(20, n)) })}
                      placeholder="8"
                      className="w-full px-3 py-2 rounded-xl border border-indigo-300 bg-indigo-50/40 font-extrabold text-indigo-800 tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#4B6154] mb-1">Phí dịch vụ (DV %) — 0 đến 20%</label>
                    <FormattedNumberInput
                      value={Number(st['Phí dịch vụ (%)'] ?? 2)}
                      max={20}
                      onChange={(n) => setStoreForm({ ...st, 'Phí dịch vụ (%)': String(Math.min(20, n)) })}
                      placeholder="2"
                      className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-amber-50/40 font-extrabold text-amber-800 tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                    />
                  </div>
                </div>
              </form>
            </div>

            {/* Bottom Full-Width Card: All System Configuration Parameters (Zero Scrollbar, Zero Clipping!) */}
            <div className="bv-card rounded-3xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-extrabold text-[15px] text-[#123524]">
                  Thông số vận hành, Thanh toán & Tích điểm {storeInfo.brandName} POS
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-[#0B5B33] whitespace-nowrap">
                  {technicalSettings.length} thông số chuẩn hóa
                </span>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                {technicalSettings.map((r) => (
                  <div
                    key={r.key}
                    className="px-3.5 py-2.5 rounded-2xl bg-[#FBF9F5] border border-[#E6E0D3] flex flex-col justify-between gap-1"
                  >
                    <span className="text-[11px] text-gray-500 font-semibold">{r.key}</span>
                    <strong className="text-[12.5px] text-[#0B5B33] font-extrabold leading-snug">{r.value}</strong>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL: EDIT EMPLOYEE */}
      {editingEmp && (
        <div
          onClick={() => setEditingEmp(null)}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bv-scale-in bg-white rounded-3xl max-w-md w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-2xl border border-[#E6E0D3] space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base text-[#123524]">
                {editingEmp.isNew ? 'Thêm nhân viên mới' : `Chỉnh sửa nhân sự: ${editingEmp.name}`}
              </h3>
              <button onClick={() => setEditingEmp(null)} className="text-gray-400 hover:text-black cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEmployee} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">Họ và tên</label>
                <input type="text" value={empForm.name} onChange={(e) => setEmpForm({ ...empForm, name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-gray-300 font-bold" required />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">Chức danh</label>
                  <select value={empForm.title} onChange={(e) => setEmpForm({ ...empForm, title: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-gray-300">
                    <option value="Quản lý">Quản lý</option>
                    <option value="Nhân viên">Nhân viên</option>
                    <option value="Bếp chính">Bếp chính</option>
                    <option value="Bếp phụ">Bếp phụ</option>
                    <option value="Thu ngân">Thu ngân</option>
                    <option value="Bảo vệ">Bảo vệ</option>
                    <option value="Tạp vụ">Tạp vụ (Dọn vệ sinh & Rửa chén)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Quy tắc ca</label>
                  <select value={empForm.shift_rule} onChange={(e) => setEmpForm({ ...empForm, shift_rule: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-gray-300">
                    <option value="Đăng ký ca">Đăng ký ca</option>
                    <option value="Cố định ca Sáng">Cố định ca Sáng</option>
                    <option value="Cố định ca Tối">Cố định ca Tối</option>
                    <option value="Hành chính">Hành chính</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Mức lương / ca (VNĐ)</label>
                <FormattedNumberInput
                  value={empForm.wage_per_shift}
                  onChange={(n) => setEmpForm({ ...empForm, wage_per_shift: n })}
                  placeholder="250.000"
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 font-extrabold tabular-nums text-[#0B5B33] focus:outline-none focus:border-[#0E6B3C]"
                  required
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Ghi chú</label>
                <input type="text" value={empForm.note} onChange={(e) => setEmpForm({ ...empForm, note: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-gray-300" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingEmp(null)} className="px-4 py-2 rounded-xl border hover:bg-gray-50 transition cursor-pointer">Hủy</button>
                <button type="submit" className="bv-btn-primary px-5 py-2 rounded-xl text-white font-extrabold cursor-pointer">Lưu thông tin</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CONFIRM STOP / RESUME VOUCHER */}
      {confirmVoucher && (() => {
        const isActive = confirmVoucher.status === 'Đang hoạt động';
        const unlimitedQty = Number(confirmVoucher.max_uses) >= 999999;
        const unlimitedDate = String(confirmVoucher.end_date || '') >= '2090-01-01';
        const remQty = Math.max(0, Number(confirmVoucher.max_uses || 0) - Number(confirmVoucher.used_count || 0));
        const daysLeft = (() => {
          if (unlimitedDate || !confirmVoucher.end_date) return null;
          const endMs = Date.parse(`${confirmVoucher.end_date}T23:59:59+07:00`);
          const nowMs = Date.parse('2026-12-07T12:00:00+07:00');
          return Math.max(0, Math.ceil((endMs - nowMs) / 86400000));
        })();

        return (
          <div
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 bv-fade-in"
            onClick={() => setConfirmVoucher(null)}
          >
            <div
              className="bv-scale-in bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-[#E6E0D3] space-y-4 text-xs"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-[#EAE4D7] pb-3">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-[#0B5B33] text-white font-mono font-extrabold text-xs">
                    {confirmVoucher.code}
                  </span>
                  <h3 className="font-extrabold text-base text-[#123524]">
                    {isActive ? 'Dừng phát hành Voucher?' : 'Mở phát hành lại Voucher?'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmVoucher(null)}
                  aria-label="Đóng"
                  className="w-8 h-8 rounded-full hover:bg-gray-100 text-gray-500 hover:text-gray-900 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#FBF9F5] border border-[#E6E0D3] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-gray-500 font-semibold">Mức ưu đãi:</span>
                  <strong className="text-[#0B5B33]">
                    Giảm {formatVND(confirmVoucher.discount_value)} (Đơn từ {formatVND(confirmVoucher.min_order_value)})
                  </strong>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-500 font-semibold">Số lượng voucher còn lại:</span>
                  <strong className="text-[#143623] tabular-nums">
                    {unlimitedQty
                      ? `Không giới hạn (đã dùng ${confirmVoucher.used_count} lượt)`
                      : `Còn ${formatNumber(remQty)} / ${formatNumber(confirmVoucher.max_uses)} mã`}
                  </strong>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-500 font-semibold">Thời hạn còn lại:</span>
                  <strong className="text-[#143623] tabular-nums">
                    {unlimitedDate
                      ? 'Không giới hạn ngày'
                      : `HSD ${formatShortDate(confirmVoucher.end_date)} (còn ${daysLeft} ngày)`}
                  </strong>
                </div>
              </div>

              <p className="text-[12.5px] text-[#3B5244] leading-relaxed">
                {isActive ? (
                  <>
                    Mã <strong>{confirmVoucher.code}</strong> vẫn đang còn{' '}
                    <strong>
                      {unlimitedQty ? `thời hạn đến ${formatShortDate(confirmVoucher.end_date)}` : `${formatNumber(remQty)} voucher`}
                      {!unlimitedQty && !unlimitedDate ? ` và ${daysLeft} ngày sử dụng` : ''}
                    </strong>
                    . Bạn có chắc chắn muốn <strong>dừng phát hành</strong> mã này không?
                  </>
                ) : (
                  <>
                    Mã <strong>{confirmVoucher.code}</strong> hiện đang tạm dừng phát hành. Bạn có muốn{' '}
                    <strong>mở hoạt động trở lại</strong> cho khách hàng sử dụng không?
                  </>
                )}
              </p>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EAE4D7]">
                <button
                  type="button"
                  onClick={() => setConfirmVoucher(null)}
                  className="px-4 py-2 rounded-xl border border-[#D4DDD7] bg-white hover:bg-gray-50 font-bold text-gray-700 cursor-pointer"
                >
                  {isActive ? 'Giữ đang hoạt động' : 'Hủy'}
                </button>
                <button
                  type="button"
                  disabled={togglingVoucher}
                  onClick={() => handleToggleVoucherStatus(confirmVoucher)}
                  className={`px-4 py-2 rounded-xl font-extrabold text-white cursor-pointer transition-all active:scale-97 disabled:opacity-60 ${
                    isActive ? 'bg-rose-600 hover:bg-rose-700 shadow-xs' : 'bv-btn-primary'
                  }`}
                >
                  {togglingVoucher
                    ? 'Đang cập nhật...'
                    : isActive
                    ? 'Xác nhận dừng phát hành'
                    : 'Mở phát hành lại'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL: ADD / EDIT MENU DISH */}
      {editingDish && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 bv-fade-in"
          onClick={() => setEditingDish(null)}
        >
          <div
            className="bv-scale-in bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-[#E6E0D3] space-y-4 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#EAE4D7] pb-3">
              <h3 className="font-extrabold text-base text-[#123524]">
                {editingDish.isNew ? 'Thêm món ăn / nước uống mới' : `Chỉnh sửa món: ${editingDish.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingDish(null)}
                aria-label="Đóng"
                className="w-8 h-8 rounded-full hover:bg-gray-100 text-gray-500 hover:text-gray-900 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveDishPrice} className="space-y-3">
              <div>
                <label className="block font-bold text-[#4B6154] mb-1">Tên món</label>
                <input
                  type="text"
                  value={editingDish.name}
                  onChange={(e) => setEditingDish({ ...editingDish, name: e.target.value })}
                  placeholder="Ví dụ: Bún bò đặc biệt, Trà đào cam sả..."
                  className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-bold text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
                  required
                />
              </div>
              <DishImageUploader
                value={editingDish.image_url}
                onChange={(url) => setEditingDish({ ...editingDish, image_url: url })}
                showToast={showToast}
              />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#4B6154] mb-1">Danh mục</label>
                  <select
                    value={editingDish.category || 'Món chính'}
                    onChange={(e) => setEditingDish({ ...editingDish, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-semibold text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
                  >
                    <option value="Món chính">Món chính</option>
                    <option value="Món phụ/Khai vị">Món phụ/Khai vị</option>
                    <option value="Nước uống">Nước uống</option>
                    <option value="Tráng miệng">Tráng miệng</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[#4B6154] mb-1">Vùng miền</label>
                  <select
                    value={editingDish.region || 'Miền Nam'}
                    onChange={(e) => setEditingDish({ ...editingDish, region: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-semibold text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
                  >
                    <option value="Miền Bắc">Miền Bắc</option>
                    <option value="Miền Trung">Miền Trung</option>
                    <option value="Miền Nam">Miền Nam</option>
                    <option value="Toàn quốc">Toàn quốc</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#4B6154] mb-1">Giá bán (VNĐ)</label>
                  <FormattedNumberInput
                    min={1000}
                    value={editingDish.price}
                    onChange={(n) => setEditingDish({ ...editingDish, price: n })}
                    placeholder="50.000"
                    className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-extrabold text-[#0B5B33] tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#4B6154] mb-1">Giá vốn/phần (VNĐ)</label>
                  <FormattedNumberInput
                    value={editingDish.cost}
                    onChange={(n) => setEditingDish({ ...editingDish, cost: n })}
                    placeholder="20.000"
                    className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-semibold text-[#143623] tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-[#4B6154] mb-1">Mô tả món</label>
                <textarea
                  rows={2}
                  value={editingDish.description || ''}
                  onChange={(e) => setEditingDish({ ...editingDish, description: e.target.value })}
                  placeholder="Mô tả ngắn gọn về hương vị, thành phần..."
                  className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#EAE4D7]">
                <button
                  type="button"
                  onClick={() => setEditingDish(null)}
                  className="px-4 py-2 rounded-xl border border-[#D4DDD7] bg-white hover:bg-gray-50 font-bold text-gray-700 transition cursor-pointer"
                >
                  Hủy
                </button>
                <button type="submit" className="bv-btn-primary px-5 py-2 rounded-xl text-white font-extrabold cursor-pointer">
                  {editingDish.isNew ? 'Thêm vào thực đơn' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Cập nhật Thưởng Nhân sự */}
      {editingBonus && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bv-scale-in bg-white rounded-3xl max-w-md w-full p-5 shadow-2xl border border-[#E6E0D3] space-y-4">
            <div className="flex items-center justify-between pb-2.5 border-b border-[#EAE4D7]">
              <div>
                <h3 className="font-extrabold text-[#123524] text-base">Cập nhật thưởng nhân sự</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  <strong className="text-[#0B5B33]">{editingBonus.employee_name}</strong> • {editingBonus.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingBonus(null)}
                className="p-1 rounded-lg hover:bg-gray-100 text-gray-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBonus} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-[#4B6154] mb-1">Số tiền thưởng (VNĐ)</label>
                <FormattedNumberInput
                  value={editingBonus.bonus}
                  onChange={(n) => setEditingBonus({ ...editingBonus, bonus: n })}
                  placeholder="0"
                  className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-extrabold text-amber-800 text-sm tabular-nums focus:outline-none focus:border-[#0E6B3C]"
                />
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  {[
                    { label: '0 đ', val: 0 },
                    { label: '+100k', val: 100000 },
                    { label: '+200k', val: 200000 },
                    { label: '+500k', val: 500000 },
                    { label: '+1Tr', val: 1000000 },
                  ].map((preset) => (
                    <button
                      key={preset.val}
                      type="button"
                      onClick={() => setEditingBonus({ ...editingBonus, bonus: preset.val })}
                      className={`px-2.5 py-1 rounded-lg border font-bold whitespace-nowrap transition cursor-pointer ${
                        Number(editingBonus.bonus) === preset.val
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-[#FBF9F5] hover:bg-amber-50 border-[#E5DFD2] text-[#4B6154]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#4B6154] mb-1">Lý do thưởng (tùy chọn)</label>
                <input
                  type="text"
                  value={editingBonus.note}
                  onChange={(e) => setEditingBonus({ ...editingBonus, note: e.target.value })}
                  placeholder="VD: Thưởng chuyên cần, vượt chỉ tiêu phục vụ..."
                  className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
                />
              </div>

              <div className="p-3 rounded-2xl bg-[#EEF8F2] border border-emerald-200/80 space-y-1">
                <div className="flex items-center justify-between text-[#4B6154]">
                  <span>Lương cơ bản + Phụ cấp (3%):</span>
                  <strong className="tabular-nums">{formatVND(editingBonus.base_total + editingBonus.allowance)}</strong>
                </div>
                <div className="flex items-center justify-between text-amber-800">
                  <span>Tiền thưởng:</span>
                  <strong className="tabular-nums">+{formatVND(editingBonus.bonus || 0)}</strong>
                </div>
                <div className="flex items-center justify-between font-extrabold text-[#0B5B33] text-sm pt-1 border-t border-emerald-200/80">
                  <span>Thực nhận mới:</span>
                  <span className="tabular-nums">
                    {formatVND(editingBonus.base_total + editingBonus.allowance + Number(editingBonus.bonus || 0) - editingBonus.deduction)}
                  </span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#EAE4D7]">
                <button
                  type="button"
                  onClick={() => setEditingBonus(null)}
                  className="px-4 py-2 rounded-xl border border-[#D4DDD7] bg-white hover:bg-gray-50 font-bold text-gray-700 transition cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingBonus}
                  className="bv-btn-primary px-5 py-2 rounded-xl text-white font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {savingBonus ? 'Đang lưu...' : 'Lưu tiền thưởng'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Xác nhận Xóa Bàn */}
      {confirmDeleteTable && (() => {
        const tblState = confirmDeleteTable.occupancy_state || 'Trống';
        const isBusy = tblState === 'Đang phục vụ' || tblState === 'Chờ xác nhận';
        return (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bv-scale-in bg-white rounded-3xl max-w-md w-full p-5 shadow-2xl border border-[#E6E0D3] space-y-4">
              <div className="flex items-center justify-between pb-2.5 border-b border-[#EAE4D7]">
                <h3 className="font-extrabold text-[#123524] text-base">Xác nhận xóa bàn</h3>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteTable(null)}
                  className="p-1 rounded-lg hover:bg-gray-100 text-gray-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <p className="text-[#2C4235] leading-relaxed">
                  Bạn có chắc chắn muốn xóa{' '}
                  <strong className="text-[#0B5B33]">
                    {confirmDeleteTable.name} ({confirmDeleteTable.id})
                  </strong>{' '}
                  khỏi sơ đồ bàn ăn của quán không?
                </p>

                <div className="p-3 rounded-2xl bg-[#FBF9F5] border border-[#E6E0D3] grid grid-cols-3 gap-2 text-center">
                  <div>
                    <div className="text-[10.5px] text-gray-500">Khu vực</div>
                    <div className="font-bold text-[#143623] mt-0.5">{confirmDeleteTable.zone}</div>
                  </div>
                  <div>
                    <div className="text-[10.5px] text-gray-500">Sức chứa</div>
                    <div className="font-bold text-[#0B5B33] mt-0.5">{confirmDeleteTable.capacity} người</div>
                  </div>
                  <div>
                    <div className="text-[10.5px] text-gray-500">Trạng thái</div>
                    <div className={`font-bold mt-0.5 ${isBusy ? 'text-rose-600' : 'text-[#0B5B33]'}`}>
                      {tblState}
                    </div>
                  </div>
                </div>

                {isBusy && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold leading-snug">
                    Lưu ý: Bàn này hiện đang ở trạng thái <strong>{tblState}</strong>
                    {confirmDeleteTable.active_order
                      ? ` (đơn #${confirmDeleteTable.active_order.id} • ${formatVND(
                          confirmDeleteTable.active_order.payable_amount || confirmDeleteTable.active_order.subtotal || 0
                        )})`
                      : ''}
                    . Vui lòng cân nhắc trước khi xóa!
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#EAE4D7] text-xs">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteTable(null)}
                  className="px-4 py-2 rounded-xl border border-[#D4DDD7] bg-white hover:bg-gray-50 font-bold text-gray-700 transition cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={deletingTable}
                  onClick={() => handleDeleteTable(confirmDeleteTable)}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold transition cursor-pointer disabled:opacity-60"
                >
                  {deletingTable ? 'Đang xóa...' : 'Xác nhận xóa bàn'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL: EDIT STAFF KPI TARGET */}
      {editingStaffKpi && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 bv-fade-in"
          onClick={() => setEditingStaffKpi(null)}
        >
          <form
            onSubmit={handleSaveStaffKpi}
            onClick={(e) => e.stopPropagation()}
            className="bv-scale-in bg-white rounded-3xl max-w-md w-full p-5 shadow-2xl border border-[#E6E0D3] space-y-3.5 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#EAE4D7] pb-3">
              <div>
                <h3 className="font-extrabold text-base text-[#123524]">
                  Chỉnh KPI – {editingStaffKpi.name}
                </h3>
                <div className="text-[11px] text-gray-500">
                  {editingStaffKpi.title} ({editingStaffKpi.employee_id})
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingStaffKpi(null)}
                className="p-1.5 rounded-full hover:bg-gray-100 text-gray-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block font-bold text-[#486353] mb-1">Loại chỉ tiêu KPI</label>
              <select
                value={editingStaffKpi.metric_type}
                onChange={(e) => setEditingStaffKpi({ ...editingStaffKpi, metric_type: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-bold text-[#143623]"
              >
                <option value="orders">Số đơn hoàn thành</option>
                <option value="revenue">Doanh số phục vụ (VNĐ)</option>
                <option value="shifts">Số ca trực hoàn thành</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-bold text-[#486353] mb-1">
                  {editingStaffKpi.metric_type === 'revenue'
                    ? 'Mục tiêu doanh số (VNĐ)'
                    : editingStaffKpi.metric_type === 'shifts'
                    ? 'Mục tiêu số ca trực'
                    : 'Mục tiêu số đơn'}
                </label>
                <FormattedNumberInput
                  value={editingStaffKpi.target_value}
                  onChange={(val) => setEditingStaffKpi({ ...editingStaffKpi, target_value: val })}
                  placeholder={editingStaffKpi.metric_type === 'revenue' ? '60.000.000' : editingStaffKpi.metric_type === 'shifts' ? '26' : '1.500'}
                  className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-extrabold text-[#0B5B33] tabular-nums"
                  required
                />
              </div>
              <div>
                <label className="block font-bold text-[#486353] mb-1">Thưởng đạt KPI (VNĐ)</label>
                <FormattedNumberInput
                  value={editingStaffKpi.bonus_amount}
                  onChange={(val) => setEditingStaffKpi({ ...editingStaffKpi, bonus_amount: val })}
                  placeholder="200.000"
                  className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-extrabold text-amber-800 tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-[#486353] mb-1">Ghi chú KPI</label>
              <input
                type="text"
                value={editingStaffKpi.note || ''}
                onChange={(e) => setEditingStaffKpi({ ...editingStaffKpi, note: e.target.value })}
                placeholder="VD: Chỉ tiêu đánh giá thưởng tháng..."
                className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white text-[#143623]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#EAE4D7]">
              <button
                type="button"
                onClick={() => setEditingStaffKpi(null)}
                className="px-4 py-2 rounded-xl border border-[#D4DDD7] bg-white hover:bg-gray-50 font-bold text-gray-700 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={savingStaffKpi}
                className="bv-btn-primary px-4 py-2 rounded-xl text-white font-extrabold cursor-pointer disabled:opacity-60"
              >
                {savingStaffKpi ? 'Đang lưu...' : 'Lưu KPI nhân sự'}
              </button>
            </div>
          </form>
        </div>
      )}
    </RoleShell>
  );
}
