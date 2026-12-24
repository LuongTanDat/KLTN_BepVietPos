import React, { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Bell,
  Briefcase,
  Calendar,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  Crown,
  ImagePlus,
  KeyRound,
  LogOut,
  Menu,
  Printer,
  QrCode,
  Search,
  Shield,
  ShieldCheck,
  Upload,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { apiPost, formatCompactVND, formatDateTime, formatVND } from '../lib/api';
import { ROLE_EN, tKey } from '../lib/i18n';
import { HeaderAttendancePill } from './AttendanceBoard';

export const DEFAULT_STORE_INFO = {
  brandName: 'Thương hiệu Bếp Việt',
  address: '128 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh',
  hotline: '1900 6886 – 0909 128 888',
  hours: '07:00 – 23:00 (Ca Sáng 07:00–15:00 | Ca Tối 15:00–23:00)',
};

export function parseStoreInfo(settings) {
  const s = settings || {};
  const brandName = String(s['Tên thương hiệu'] || '').trim() || DEFAULT_STORE_INFO.brandName;
  const address = String(s['Địa chỉ quán'] || '').trim() || DEFAULT_STORE_INFO.address;
  const hotline = String(s['Hotline'] || '').trim() || DEFAULT_STORE_INFO.hotline;
  const hours = String(s['Giờ mở cửa'] || '').trim() || DEFAULT_STORE_INFO.hours;

  const mainMatch = hours.match(/^([^(]+)/);
  const shortHours = mainMatch ? mainMatch[1].trim() : hours;
  const morningMatch = hours.match(/(?:Ca\s*)?Sáng\s*([0-9:–\- ]+)/i);
  const eveningMatch = hours.match(/(?:Ca\s*)?Tối\s*([0-9:–\- ]+)/i);
  const morningHours = morningMatch ? morningMatch[1].trim() : '';
  const eveningHours = eveningMatch ? eveningMatch[1].trim() : '';

  const rawVat = s['Thuế VAT (%)'] !== undefined ? Number(s['Thuế VAT (%)']) : 8;
  const rawSvc = s['Phí dịch vụ (%)'] !== undefined ? Number(s['Phí dịch vụ (%)']) : 2;
  const vatRate = Number.isFinite(rawVat) ? Math.max(0, Math.min(20, rawVat)) : 8;
  const serviceFeeRate = Number.isFinite(rawSvc) ? Math.max(0, Math.min(20, rawSvc)) : 2;

  return {
    brandName,
    address,
    hotline,
    hours,
    shortHours,
    morningHours,
    eveningHours,
    serviceFeeRate,
    vatRate,
  };
}

export function computeOrderTaxBreakdown(subtotal, discountTotal = 0, serviceFeeRate = 2, vatRate = 8) {
  const cleanSub = Math.max(0, Math.round(Number(subtotal || 0)));
  const cleanDisc = Math.max(0, Math.min(cleanSub, Math.round(Number(discountTotal || 0))));
  const taxableBase = Math.max(0, cleanSub - cleanDisc);
  const vRate = Math.max(0, Math.min(20, Number(vatRate ?? 8)));
  const svcRate = Math.max(0, Math.min(20, Number(serviceFeeRate ?? 2)));
  const vatAmount = Math.round((taxableBase * vRate) / 100);
  const serviceFeeAmount = Math.round((taxableBase * svcRate) / 100);
  const totalPayable = taxableBase + vatAmount + serviceFeeAmount;
  return {
    subtotal: cleanSub,
    discountTotal: cleanDisc,
    taxableBase,
    vatRate: vRate,
    vatAmount,
    serviceFeeRate: svcRate,
    serviceFeeAmount,
    totalPayable,
  };
}

export const StoreInfoContext = createContext(parseStoreInfo(null));

export function useStoreInfo() {
  return useContext(StoreInfoContext);
}

export const DEMO_ACCOUNTS = [
  { username: 'admin', password: '123', role_code: 'OWNER', label: 'Chủ quán', desc: 'Dashboard doanh thu, nhân sự, lương, cấu hình toàn hệ thống', icon: Crown },
  { username: 'Quanly', password: '123', role_code: 'MANAGER', label: 'Quản lý', desc: 'Phân ca tuần, duyệt lịch, thực đơn, kho & đặt nguyên liệu', icon: Briefcase },
  { username: 'Nhanvien', password: '123', role_code: 'STAFF', label: 'Nhân viên', desc: 'Sơ đồ bàn, nhập đơn POS, gọi món, phối hợp thanh toán', icon: Users },
  { username: 'Daubep', password: '123', role_code: 'KITCHEN', label: 'Đầu bếp', desc: 'KDS nhận đơn, chế biến, hoàn thành món (Bếp chính & Bếp phụ)', icon: ChefHat },
  { username: 'Thungan', password: '123', role_code: 'CASHIER', label: 'Thu ngân', desc: 'Xác nhận Tiền mặt / VietQR, in hóa đơn, thu chi & chốt ca', icon: Wallet },
  { username: 'Baovetapvu', password: '123', role_code: 'SUPPORT', label: 'Bảo vệ & Tạp vụ', desc: 'Chấm công Check-in / Check-out, đăng ký ca Bảo vệ & Tạp vụ dọn vệ sinh', icon: Shield },
  { username: 'Khachhang', password: '123', role_code: 'CUSTOMER', label: 'Khách hàng', desc: 'Trang chủ Bếp Việt, thực đơn 30 món, giỏ hàng, Voucher & điểm 60p', icon: User },
];

export function DishImageUploader({ value, onChange, showToast }) {
  const [uploading, setUploading] = useState(false);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
      showToast && showToast('Vui lòng chọn tệp hình ảnh PNG, JPG, WEBP hoặc GIF.', 'error');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      showToast && showToast('Ảnh vượt quá 4MB, vui lòng chọn ảnh nhẹ hơn.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      setUploading(true);
      try {
        const res = await apiPost('/api/upload/dish-image', {
          filename: file.name,
          dataUrl: String(reader.result || ''),
        });
        if (res.image_url) {
          onChange && onChange(res.image_url);
          showToast && showToast('Đã tải lên hình ảnh món ăn thành công!');
        }
      } catch (err) {
        showToast && showToast(err.message || 'Lỗi tải ảnh món ăn', 'error');
      } finally {
        setUploading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div>
      <label className="block font-bold text-[#4B6154] mb-1.5">Hình ảnh món ăn</label>
      <div className="p-3 rounded-2xl bg-[#FBF9F5] border border-[#E6E0D3] flex items-center gap-3.5">
        <div className="w-[72px] h-[72px] rounded-2xl overflow-hidden border border-[#D4DDD7] bg-white shrink-0 flex items-center justify-center shadow-2xs">
          {value ? (
            <img src={value} alt="Xem trước món ăn" className="w-full h-full object-cover" />
          ) : (
            <ImagePlus className="w-6 h-6 text-gray-300" />
          )}
        </div>
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#0B5B33] font-extrabold text-[11.5px] cursor-pointer transition-colors">
              <Upload className="w-3.5 h-3.5" />
              <span>{uploading ? 'Đang tải ảnh...' : 'Tải ảnh từ máy'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handleFileChange}
                disabled={uploading}
                className="hidden"
              />
            </label>
            <span className="text-[10.5px] text-gray-500">PNG, JPG, WEBP (tối đa 4MB)</span>
          </div>
          <input
            type="text"
            value={value || ''}
            onChange={(e) => onChange && onChange(e.target.value)}
            placeholder="/images/dishes/MC01.png hoặc dán đường dẫn ảnh..."
            className="w-full px-2.5 py-1.5 rounded-xl border border-[#D4DDD7] bg-white text-[11.5px] text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
          />
        </div>
      </div>
    </div>
  );
}

export function InfoHelpTip({ text, align = 'left', placement = 'bottom' }) {
  const [open, setOpen] = useState(false);
  const tipRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDocClick = (e) => {
      if (tipRef.current && !tipRef.current.contains(e.target)) setOpen(false);
    };
    const onEsc = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  if (!text) return null;
  return (
    <span ref={tipRef} className="relative inline-flex items-center group/tip align-middle">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-label={typeof text === 'string' ? text : 'Thông tin giải thích'}
        aria-expanded={open}
        className={`w-4.5 h-4.5 rounded-full border inline-flex items-center justify-center text-[10.5px] font-extrabold leading-none transition-colors duration-150 cursor-help focus:outline-none focus:ring-2 focus:ring-[#0E6B3C]/30 shrink-0 ${
          open
            ? 'bg-[#0E6B3C] text-white border-[#0E6B3C]'
            : 'bg-emerald-50 hover:bg-[#0E6B3C] text-[#0E6B3C] hover:text-white border-emerald-200 hover:border-[#0E6B3C]'
        }`}
      >
        ?
      </button>
      <span
        role="tooltip"
        className={`transition-opacity duration-150 fixed sm:absolute left-3 right-3 sm:left-auto sm:right-auto top-[100px] sm:top-auto z-50 sm:w-72 md:w-80 max-w-[calc(100vw-24px)] px-3.5 py-2.5 rounded-2xl bg-[#0B3B22] text-emerald-50 text-[12px] font-medium leading-relaxed shadow-[0_14px_32px_-8px_rgba(6,38,21,0.45)] border border-emerald-400/25 whitespace-pre-line text-left ${
          open
            ? 'opacity-100 visible pointer-events-auto'
            : 'pointer-events-none opacity-0 invisible sm:group-hover/tip:opacity-100 sm:group-hover/tip:visible'
        } ${
          placement === 'top'
            ? 'sm:bottom-full sm:mb-2'
            : 'sm:top-full sm:mt-2'
        } ${align === 'right' ? 'sm:right-0' : 'sm:left-0'}`}
      >
        {text}
      </span>
    </span>
  );
}

export function FormattedNumberInput({
  value,
  onChange,
  placeholder = '0',
  className = '',
  required = false,
  min,
  max,
}) {
  const inputRef = useRef(null);
  const pendingCaretDigitsRef = useRef(null);

  const formatDots = (n) => (n > 0 ? String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '');
  const numVal = Math.max(0, Math.trunc(Number(value || 0)));
  const displayStr = formatDots(numVal);

  const caretPosForDigits = (str, digitCount) => {
    if (digitCount <= 0) return 0;
    let seen = 0;
    for (let i = 0; i < str.length; i++) {
      if (/\d/.test(str[i])) seen++;
      if (seen >= digitCount) return i + 1;
    }
    return str.length;
  };

  useLayoutEffect(() => {
    const targetDigits = pendingCaretDigitsRef.current;
    if (targetDigits === null) return;
    pendingCaretDigitsRef.current = null;
    const inputEl = inputRef.current;
    if (!inputEl || document.activeElement !== inputEl) return;
    const pos = caretPosForDigits(inputEl.value, targetDigits);
    try {
      inputEl.setSelectionRange(pos, pos);
    } catch {
      // ignore unsupported selection errors
    }
  }, [displayStr]);

  const handleKeyDown = (e) => {
    if (['-', '+', 'e', 'E'].includes(e.key)) {
      e.preventDefault();
      return;
    }
    // Smooth Backspace across thousands dot separator (e.g. "350.|000" deletes '0' before dot)
    if (e.key === 'Backspace') {
      const inputEl = e.target;
      const start = inputEl.selectionStart ?? 0;
      const end = inputEl.selectionEnd ?? 0;
      if (start === end && start > 1 && inputEl.value[start - 1] === '.') {
        e.preventDefault();
        const curVal = inputEl.value;
        const nextRaw = curVal.slice(0, start - 2) + curVal.slice(start);
        const digitsBefore = curVal.slice(0, start - 2).replace(/\D/g, '').length;
        const cleanDigits = nextRaw.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
        let nextNum = cleanDigits === '' ? 0 : Number(cleanDigits);
        if (!Number.isFinite(nextNum) || nextNum < 0) nextNum = 0;
        if (max !== undefined && nextNum > max) nextNum = max;
        pendingCaretDigitsRef.current = digitsBefore;
        onChange && onChange(nextNum);
      }
    }
  };

  const handleChange = (e) => {
    const inputEl = e.target;
    const raw = inputEl.value;
    const selStart = inputEl.selectionStart ?? raw.length;

    const rawBeforeCaretDigits = raw.slice(0, selStart).replace(/\D/g, '');
    const allRawDigits = raw.replace(/\D/g, '');
    const trimmedDigits = allRawDigits.replace(/^0+(?=\d)/, '');
    const leadingZerosRemoved = allRawDigits.length - trimmedDigits.length;

    let digitsBefore = Math.max(0, rawBeforeCaretDigits.length - leadingZerosRemoved);
    let nextNum = trimmedDigits === '' ? 0 : Number(trimmedDigits);
    if (!Number.isFinite(nextNum) || nextNum < 0) nextNum = 0;
    if (max !== undefined && nextNum > max) {
      nextNum = max;
      digitsBefore = String(Math.trunc(nextNum)).length;
    }
    if (nextNum === 0) {
      digitsBefore = 0;
    }

    const formatted = formatDots(nextNum);

    if (nextNum === numVal) {
      // React won't re-render when numeric value is unchanged (e.g. invalid char or leading 0)
      if (inputEl.value !== formatted) {
        inputEl.value = formatted;
      }
      const pos = caretPosForDigits(formatted, digitsBefore);
      try {
        inputEl.setSelectionRange(pos, pos);
      } catch {
        // ignore unsupported selection errors
      }
      pendingCaretDigitsRef.current = null;
      return;
    }

    pendingCaretDigitsRef.current = digitsBefore;
    onChange && onChange(nextNum);
  };

  const handleBlur = () => {
    pendingCaretDigitsRef.current = null;
    if (min !== undefined && numVal < min) {
      onChange && onChange(min);
    }
  };

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode="numeric"
      value={displayStr}
      onKeyDown={handleKeyDown}
      onChange={handleChange}
      onBlur={handleBlur}
      placeholder={placeholder}
      required={required}
      className={className}
    />
  );
}

export function BrandLogo({ compact = false, light = true, size = 'md' }) {
  const store = useStoreInfo();
  const iconDim = size === 'xs' ? 'w-8 h-8' : size === 'sm' ? 'w-9 h-9' : 'w-10 h-10';
  const svgDim = size === 'xs' ? 'w-5 h-5' : 'w-6 h-6';
  const titleCls = size === 'xs' ? 'text-[14.5px]' : size === 'sm' ? 'text-base' : 'text-[17px]';
  const subCls = size === 'xs' ? 'text-[11px]' : 'text-[10.5px]';
  return (
    <div className={`flex items-center ${size === 'xs' ? 'gap-2' : 'gap-2.5'} select-none shrink-0 group`}>
      <div className={`${iconDim} rounded-full bg-gradient-to-br from-[#FDE68A] via-[#F59E0B] to-[#B45309] p-0.5 shadow-md shrink-0 transition-transform duration-300 group-hover:scale-105`}>
        <div className="w-full h-full rounded-full bg-[#084124] flex items-center justify-center">
          <svg viewBox="0 0 36 36" className={`${svgDim} text-[#FCD34D]`} fill="none">
            <path d="M13 7.5c0 1.8 1.6 2.2 1.6 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="bv-steam-1" />
            <path d="M18 6c0 1.8 1.6 2.2 1.6 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="bv-steam-2" />
            <path d="M23 7.5c0 1.8 1.6 2.2 1.6 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="bv-steam-3" />
            <path d="M7 15h22c0 6.5-4.8 11.5-11 11.5S7 21.5 7 15Z" stroke="currentColor" strokeWidth="2" fill="rgba(252,211,77,0.18)" />
            <path d="M12 28.5h12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </div>
      </div>
      {!compact && (
        <div className="leading-tight whitespace-nowrap">
          <div className="flex items-center gap-1.5">
            <span className={`font-extrabold ${titleCls} tracking-tight truncate max-w-[130px] ${light ? 'text-white' : 'text-[#0B5B33]'}`} title={store.brandName}>
              {store.brandName}
            </span>
            <span className="px-1.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider rounded bg-gradient-to-r from-[#EF4444] to-[#B91C1C] text-white shadow-xs shrink-0">
              POS
            </span>
          </div>
          <p className={`${subCls} font-medium ${light ? 'text-emerald-100/85' : 'text-[#52685A]'}`}>
            Ẩm thực Việt – Trọn vị nhà
          </p>
        </div>
      )}
    </div>
  );
}

/**
 * Slim 36px non-overlapping Top Demo Role Bar with live online indicator & tactile pills
 */
export function DemoRoleTopBar({ roleCode, onQuickSwitchRole, onOpenLogin, lang = 'vi' }) {
  return (
    <div className="fixed top-0 left-0 right-0 h-[36px] bg-gradient-to-r from-[#042314] via-[#06311C] to-[#042314] text-white border-b border-emerald-400/20 px-2 sm:px-4 lg:px-5 flex flex-nowrap items-center justify-between gap-1.5 sm:gap-2 text-[11.5px] z-40 shadow-sm">
      <div className="flex flex-nowrap items-center gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar min-w-0 flex-1">
        <span className="items-center gap-1.5 text-emerald-300/95 font-semibold whitespace-nowrap hidden xl:inline-flex mr-1.5 shrink-0">
          <span className="w-2 h-2 rounded-full bg-emerald-400 bv-live-dot" />
          <span>{tKey(lang, 'demoBarLabel')}</span>
        </span>
        {DEMO_ACCOUNTS.map((acc) => {
          const active = roleCode === acc.role_code;
          const Icon = acc.icon;
          const roleLabel = lang === 'en' ? ROLE_EN[acc.role_code] : acc.label;
          return (
            <button
              key={acc.username}
              type="button"
              onClick={() => onQuickSwitchRole(acc.username, acc.password)}
              title={roleLabel}
              aria-label={roleLabel}
              className={`inline-flex items-center justify-center gap-1 h-7 px-2 md:px-2.5 rounded-full text-[11.5px] font-bold whitespace-nowrap shrink-0 transition-all duration-200 cursor-pointer active:scale-95 ${
                active
                  ? 'bg-gradient-to-r from-[#34D399] to-[#10B981] text-[#042314] shadow-[0_0_12px_rgba(16,185,129,0.45)]'
                  : 'text-emerald-100/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              {Icon && <Icon className="w-3.5 h-3.5 shrink-0 md:hidden" />}
              <span className="hidden md:inline">{roleLabel}</span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onOpenLogin}
        title={`${tKey(lang, 'accountsBtn')} (MK: 123)`}
        aria-label={`${tKey(lang, 'accountsBtn')} (MK: 123)`}
        className="inline-flex items-center justify-center gap-1.5 h-7 w-7 md:w-auto md:px-3 rounded-full bg-gradient-to-r from-[#FCD34D] to-[#F59E0B] hover:brightness-105 text-[#052917] font-extrabold whitespace-nowrap shrink-0 cursor-pointer shadow-xs transition-all duration-200 active:scale-95"
      >
        <KeyRound className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden lg:inline">{tKey(lang, 'accountsBtn')} (MK: 123)</span>
        <span className="hidden md:inline lg:hidden">TK (123)</span>
      </button>
    </div>
  );
}

export function RoleShell({
  roleTitle,
  roleSubtitle,
  navItems,
  activeTab,
  onTabChange,
  searchPlaceholder = 'Tìm kiếm món ăn, đơn hàng, nhân viên...',
  searchValue = '',
  onSearchChange,
  session,
  onQuickSwitchRole,
  onSelectProfile,
  onOpenLogin,
  onLogout,
  notifications = [],
  onMarkNotificationsRead,
  dateRange = null,
  onDateRangeChange = null,
  showToast = null,
  lang = 'vi',
  children,
}) {
  const store = useStoreInfo();
  const [showNotif, setShowNotif] = useState(false);
  const [showRoleMenu, setShowRoleMenu] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showCompactSearch, setShowCompactSearch] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const searchInputRef = useRef(null);
  const compactSearchRef = useRef(null);
  const datePickerRef = useRef(null);
  const profileMenuRef = useRef(null);
  const notifMenuRef = useRef(null);
  const roleMenuRef = useRef(null);
  const unreadCount = notifications.filter((n) => n.status === 'Chưa đọc').length;

  // Always close mobile/tablet sidebar drawer whenever tab changes
  useEffect(() => {
    setMobileSidebarOpen(false);
  }, [activeTab]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setShowDatePicker(false);
        setShowProfileMenu(false);
        setShowNotif(false);
        setShowRoleMenu(false);
        setShowCompactSearch(false);
        setMobileSidebarOpen(false);
      }
    };
    const onDocClick = (e) => {
      if (datePickerRef.current && !datePickerRef.current.contains(e.target)) {
        setShowDatePicker(false);
      }
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) {
        setShowProfileMenu(false);
      }
      if (notifMenuRef.current && !notifMenuRef.current.contains(e.target)) {
        setShowNotif(false);
      }
      if (roleMenuRef.current && !roleMenuRef.current.contains(e.target)) {
        setShowRoleMenu(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onDocClick);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onDocClick);
    };
  }, []);

  const fmtVNDate = (iso) => {
    if (!iso || iso.length < 10) return iso || '';
    return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
  };

  const shiftIsoDate = (iso, deltaDays) => {
    const d = new Date(`${iso}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + deltaDays);
    return d.toISOString().slice(0, 10);
  };

  const applyRangePreset = (nextFrom, nextTo) => {
    if (!dateRange || !onDateRangeChange) return;
    const minD = dateRange.minDate || '2026-11-07';
    const maxD = dateRange.maxDate || '2026-12-06';
    let f = nextFrom < minD ? minD : nextFrom > maxD ? maxD : nextFrom;
    let t = nextTo > maxD ? maxD : nextTo < minD ? minD : nextTo;
    if (f > t) f = t;
    onDateRangeChange({ from: f, to: t });
  };

  return (
    <div className="min-h-[calc(100vh-36px)] flex text-[#1A2E22]">
      {/* Mobile/Tablet Sidebar Backdrop */}
      {mobileSidebarOpen && (
        <div
          onClick={() => setMobileSidebarOpen(false)}
          className="fixed inset-0 top-[36px] bg-black/40 backdrop-blur-[1px] z-30 lg:hidden"
        />
      )}

      {/* Crisp Opaque Mobile Drawer / Frosted-Mint Desktop Sidebar — Explicit hidden/flex toggle guarantees instant close */}
      <aside
        className={`fixed top-[36px] bottom-0 left-0 w-[212px] z-40 bv-sidebar text-[#143623] flex-col justify-between overflow-x-hidden overflow-y-auto no-scrollbar border-r border-[#CFE0D5] ${
          mobileSidebarOpen ? 'flex shadow-2xl bv-fade-in' : 'hidden lg:flex'
        }`}
      >
        <div>
          <div className="px-3 py-3 border-b border-[#D4E3DA] flex items-center justify-between gap-2">
            <BrandLogo light={false} size="xs" />
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(false)}
              aria-label="Đóng thanh menu"
              className="lg:hidden p-1 rounded-lg hover:bg-[#0E6B3C]/10 text-[#183E2A] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="px-2 py-2.5 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onTabChange(item.id);
                    setMobileSidebarOpen(false);
                  }}
                  className={`group relative w-full flex items-center justify-between gap-1.5 px-2.5 py-[8px] rounded-xl text-[12.5px] transition-transform duration-150 cursor-pointer active:scale-[0.98] ${
                    active
                      ? 'bg-[#0B5B33] bg-gradient-to-r from-[#0E6B3C] to-[#0A522E] text-white font-bold shadow-[0_6px_16px_-4px_rgba(11,91,51,0.45)]'
                      : 'text-[#183E2A] hover:bg-[#0E6B3C]/10 hover:text-[#083B21] font-semibold'
                  }`}
                >
                  {active && (
                    <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-[#FDE047] shadow-[0_0_8px_rgba(253,224,71,0.85)]" />
                  )}
                  <span className="flex items-center gap-2 min-w-0">
                    {Icon && (
                      <Icon
                        className={`w-[15px] h-[15px] shrink-0 transition-transform duration-200 ${
                          active ? 'text-[#FDE047] scale-105' : 'text-[#0E6B3C] group-hover:translate-x-0.5'
                        }`}
                      />
                    )}
                    <span className="whitespace-nowrap truncate">{item.label}</span>
                  </span>
                  {item.badge > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 text-[11px] font-extrabold rounded-full bg-[#DC2626] text-white shrink-0 flex items-center justify-center bv-alert-dot shadow-2xs">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Compact Crisp Glass Bottom Culinary Pho Bowl Emblem */}
        <div className="p-2.5 mt-auto">
          <div className="rounded-xl border border-[#CBE0D3] bg-white/75 backdrop-blur-xs p-2 flex items-center gap-2 hover:bg-white/90 transition-colors shadow-2xs">
            <img
              src="/images/dishes/MC01.png"
              alt="Phở bò Bếp Việt"
              className="w-8 h-8 rounded-lg object-cover border border-amber-400/70 shadow-xs shrink-0"
            />
            <div className="min-w-0 leading-tight">
              <div className="text-[11px] font-extrabold text-[#0B5B33] truncate" title={store.brandName}>
                {store.brandName}
              </div>
              <div className="text-[11px] font-semibold text-[#476354] mt-0.5 tabular-nums">
                {store.morningHours && store.eveningHours ? (
                  <>
                    <div className="whitespace-nowrap">Sáng {store.morningHours}</div>
                    <div className="whitespace-nowrap">Tối {store.eveningHours}</div>
                  </>
                ) : (
                  <div className="truncate" title={store.hours}>{store.shortHours}</div>
                )}
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="pl-0 lg:pl-[212px] flex-1 flex flex-col min-w-0">
        {/* Crisp Frosted Single-Row 56px Header — Container-Aware Icon-Only Fallback When Narrow */}
        <header className="@container sticky top-[36px] z-30 h-14 bg-[#FBF8F3]/92 backdrop-blur-md border-b border-[#E7E0D3] px-3 sm:px-5 flex flex-nowrap items-center justify-between gap-2 shadow-[0_1px_0_rgba(255,255,255,0.6)]">
          <div className="flex flex-nowrap items-center gap-2 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Mở menu điều hướng"
              title="Mở menu điều hướng"
              className="lg:hidden w-9 h-9 rounded-xl bg-white border border-[#D8E1DA] hover:border-[#0E6B3C]/50 text-[#0B5B33] flex items-center justify-center shrink-0 shadow-2xs cursor-pointer"
            >
              <Menu className="w-4.5 h-4.5" />
            </button>

            {/* Compact Search Icon Button (< 620px header width) */}
            {onSearchChange && (
              <button
                type="button"
                onClick={() => {
                  setShowCompactSearch((v) => !v);
                  setShowDatePicker(false);
                  setShowProfileMenu(false);
                  setShowNotif(false);
                  setShowRoleMenu(false);
                  setTimeout(() => compactSearchRef.current?.focus(), 40);
                }}
                title={searchPlaceholder}
                aria-label={searchPlaceholder}
                className={`relative @[620px]:hidden w-9 h-9 rounded-full border flex items-center justify-center shrink-0 transition-colors cursor-pointer shadow-2xs ${
                  showCompactSearch || searchValue
                    ? 'bg-[#0E6B3C] border-[#0E6B3C] text-white'
                    : 'bg-white border-[#D8E1DA] hover:border-[#0E6B3C]/50 text-[#0E6B3C]'
                }`}
              >
                <Search className="w-4 h-4" />
                {searchValue && !showCompactSearch && (
                  <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#FDE047]" />
                )}
              </button>
            )}

            {/* Full Inline Search Bar (>= 620px header width) */}
            <div className="hidden @[620px]:flex group flex-1 min-w-[140px] max-w-[440px] items-center gap-2 bg-white border border-[#D8E1DA] hover:border-[#0E6B3C]/45 focus-within:border-[#0E6B3C] focus-within:ring-4 focus-within:ring-[#0E6B3C]/10 focus-within:shadow-[0_6px_18px_-6px_rgba(11,91,51,0.18)] rounded-full pl-1.5 pr-2.5 py-1 shadow-[0_1px_2px_rgba(16,62,45,0.04)] transition-all duration-200">
              <span className="w-7 h-7 rounded-full bg-[#EEF7F1] text-[#0E6B3C] group-focus-within:bg-[#0E6B3C] group-focus-within:text-white flex items-center justify-center shrink-0 transition-colors duration-200">
                <Search className="w-3.5 h-3.5" />
              </span>
              <input
                ref={searchInputRef}
                type="text"
                value={searchValue}
                onChange={(e) => onSearchChange && onSearchChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    if (searchValue && onSearchChange) onSearchChange('');
                    searchInputRef.current?.blur();
                  }
                }}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="flex-1 min-w-0 bg-transparent text-[13px] font-medium text-[#143623] placeholder:text-[#788B80] focus:outline-none"
              />
              {searchValue ? (
                <button
                  type="button"
                  onClick={() => {
                    onSearchChange && onSearchChange('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="w-5 h-5 rounded-full bg-[#EEF2EF] hover:bg-rose-100 text-[#5D7366] hover:text-rose-600 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              ) : (
                <kbd className="hidden @[1040px]:inline-flex items-center px-1.5 py-0.5 rounded-md bg-[#F4F7F4] border border-[#DCE5DF] text-[11px] font-bold text-[#5C7365] shrink-0 select-none">
                  Ctrl K
                </kbd>
              )}
            </div>
          </div>

          <div className="flex flex-nowrap items-center gap-1.5 @[760px]:gap-2 shrink-0">
            {session?.account?.role_code &&
              !['OWNER', 'CUSTOMER'].includes(session.account.role_code) &&
              session?.activeProfile?.id && (
                <HeaderAttendancePill
                  employeeId={session.activeProfile.id}
                  employeeName={session.activeProfile.name}
                  employeeTitle={session.activeProfile.title}
                  showToast={showToast}
                />
              )}

            {session?.profiles?.length > 1 && (
              <div ref={profileMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowProfileMenu((v) => !v);
                    setShowDatePicker(false);
                    setShowNotif(false);
                    setShowRoleMenu(false);
                  }}
                  title={`Hồ sơ ca: ${
                    session?.activeProfile
                      ? `${session.activeProfile.name} (${session.activeProfile.title})`
                      : session.profiles[0]?.name
                  }`}
                  aria-label="Chọn hồ sơ trực ca"
                  className={`inline-flex items-center justify-center gap-1.5 h-8 w-8 @[780px]:w-auto @[780px]:px-3 rounded-full text-xs shadow-2xs transition-colors cursor-pointer border whitespace-nowrap shrink-0 @[780px]:max-w-[210px] @[1060px]:max-w-[290px] ${
                    showProfileMenu
                      ? 'bg-[#EEF8F2] border-emerald-400 text-[#0B5B33]'
                      : 'bg-white border-[#DFD9CE] hover:border-emerald-300 text-[#1A2E22]'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 text-[#0E6B3C] shrink-0 @[1060px]:hidden" />
                  <span className="hidden @[1060px]:inline text-[#5C6F63] font-medium whitespace-nowrap shrink-0">
                    {tKey(lang, 'shiftProfileLabel')}
                  </span>
                  <span className="hidden @[780px]:inline @[1060px]:hidden font-bold text-[#0B5B33] truncate">
                    {session?.activeProfile?.name || session.profiles[0]?.name}
                  </span>
                  <span className="hidden @[1060px]:inline font-bold text-[#0B5B33] truncate">
                    {session?.activeProfile
                      ? `${session.activeProfile.name} (${session.activeProfile.title})`
                      : session.profiles[0]?.name}
                  </span>
                  <ChevronDown
                    className={`hidden @[780px]:block w-3.5 h-3.5 text-[#0B5B33] shrink-0 transition-transform duration-200 ${
                      showProfileMenu ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {showProfileMenu && (
                  <div className="bv-scale-in fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-[96px] sm:top-auto sm:mt-2 sm:w-64 bg-white rounded-2xl shadow-2xl border border-[#E5DFD3] z-50 overflow-hidden">
                    <div className="px-3.5 py-2 bg-[#F6FBF8] border-b border-[#E5DFD3] text-[11px] font-bold uppercase tracking-wider text-[#0B5B33]">
                      Chọn hồ sơ trực ca
                    </div>
                    <div className="p-1.5 space-y-0.5 max-h-64 overflow-y-auto">
                      {session.profiles.map((p) => {
                        const active = session?.activeProfile?.id === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setShowProfileMenu(false);
                              onSelectProfile && onSelectProfile(p);
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs transition-colors cursor-pointer ${
                              active
                                ? 'bg-emerald-50 text-[#0B5B33] font-bold'
                                : 'text-gray-700 hover:bg-gray-50 font-medium'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="truncate">{p.name}</div>
                              <div className="text-[10.5px] text-gray-500">
                                {p.title} • {p.id}
                              </div>
                            </div>
                            {active && <CheckCircle2 className="w-4 h-4 text-[#0E6B3C] shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {dateRange && onDateRangeChange ? (
              <div ref={datePickerRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowDatePicker((v) => !v);
                    setShowNotif(false);
                    setShowRoleMenu(false);
                    setShowProfileMenu(false);
                  }}
                  title={`Khoảng ngày: ${
                    dateRange.from === dateRange.to
                      ? fmtVNDate(dateRange.from)
                      : `${fmtVNDate(dateRange.from)} – ${fmtVNDate(dateRange.to)}`
                  } (${dateRange.daysCount} ngày)`}
                  aria-label="Chọn khoảng ngày lọc báo cáo"
                  className={`inline-flex items-center justify-center gap-1.5 h-8 w-8 @[680px]:w-auto @[680px]:px-3 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 shadow-2xs transition-all cursor-pointer border ${
                    !dateRange.isFullPeriod
                      ? 'bg-[#EEF8F2] border-emerald-400 text-[#0B5B33]'
                      : 'bg-white border-[#E3DDD2] hover:border-emerald-300 hover:bg-[#F7FBF9] text-[#2B4334]'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5 text-[#0E6B3C] shrink-0" />
                  <span className="hidden @[680px]:inline @[940px]:hidden tabular-nums">
                    {dateRange.daysCount} ngày
                  </span>
                  <span className="hidden @[940px]:inline tabular-nums">
                    {dateRange.from === dateRange.to
                      ? fmtVNDate(dateRange.from)
                      : `${fmtVNDate(dateRange.from)} – ${fmtVNDate(dateRange.to)}`}
                    {' • '}
                    {dateRange.daysCount} ngày
                  </span>
                  <ChevronDown
                    className={`hidden @[680px]:block w-3.5 h-3.5 text-[#5C7365] shrink-0 transition-transform duration-200 ${
                      showDatePicker ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {showDatePicker && (
                  <div className="bv-scale-in fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-[96px] sm:top-auto sm:mt-2 sm:w-[332px] bg-white rounded-2xl shadow-2xl border border-[#DFD8CA] z-50 overflow-hidden">
                    <div className="px-4 py-2.5 bg-[#F4FAF6] border-b border-[#E5DFD3] flex items-center justify-between gap-2">
                      <span className="font-extrabold text-xs text-[#0B5B33]">
                        Chọn khoảng ngày có dữ liệu
                      </span>
                      {!dateRange.isFullPeriod && (
                        <button
                          type="button"
                          onClick={() => applyRangePreset(dateRange.minDate, dateRange.maxDate)}
                          className="text-[11px] font-bold text-[#0E6B3C] hover:underline cursor-pointer"
                        >
                          Đặt lại toàn kỳ
                        </button>
                      )}
                    </div>

                    <div className="p-3.5 space-y-3 text-xs">
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-bold text-[#486353] mb-1">
                            Từ ngày
                          </label>
                          <input
                            type="date"
                            min={dateRange.minDate}
                            max={dateRange.to || dateRange.maxDate}
                            value={dateRange.from}
                            onChange={(e) => {
                              if (!e.target.value) return;
                              applyRangePreset(e.target.value, dateRange.to || dateRange.maxDate);
                            }}
                            className="w-full px-2.5 py-1.5 rounded-xl border border-[#D4DDD7] focus:border-[#0E6B3C] focus:outline-none text-xs font-bold text-[#143623] tabular-nums bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-[#486353] mb-1">
                            Đến ngày cuối
                          </label>
                          <input
                            type="date"
                            min={dateRange.from || dateRange.minDate}
                            max={dateRange.maxDate}
                            value={dateRange.to}
                            onChange={(e) => {
                              if (!e.target.value) return;
                              applyRangePreset(dateRange.from || dateRange.minDate, e.target.value);
                            }}
                            className="w-full px-2.5 py-1.5 rounded-xl border border-[#D4DDD7] focus:border-[#0E6B3C] focus:outline-none text-xs font-bold text-[#143623] tabular-nums bg-white"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-[10.5px] font-bold text-gray-500">Chọn nhanh đến ngày cuối ({fmtVNDate(dateRange.maxDate)}):</div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {[
                            { label: `Toàn kỳ (${fmtVNDate(dateRange.minDate).slice(0, 5)}–${fmtVNDate(dateRange.maxDate).slice(0, 5)})`, from: dateRange.minDate, to: dateRange.maxDate },
                            { label: '14 ngày cuối', from: shiftIsoDate(dateRange.maxDate, -13), to: dateRange.maxDate },
                            { label: '7 ngày cuối', from: shiftIsoDate(dateRange.maxDate, -6), to: dateRange.maxDate },
                            { label: `Ngày cuối (${fmtVNDate(dateRange.maxDate).slice(0, 5)})`, from: dateRange.maxDate, to: dateRange.maxDate },
                          ].map((preset) => {
                            const clampedFrom = preset.from < dateRange.minDate ? dateRange.minDate : preset.from;
                            const isActive = dateRange.from === clampedFrom && dateRange.to === preset.to;
                            return (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() => applyRangePreset(clampedFrom, preset.to)}
                                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer text-left truncate ${
                                  isActive
                                    ? 'bg-[#0B5B33] text-white border-[#0B5B33]'
                                    : 'bg-[#F8F6F1] text-[#284534] border-[#E5DFD3] hover:bg-emerald-50 hover:border-emerald-300'
                                }`}
                              >
                                {preset.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-gray-100 flex items-center justify-between gap-2 text-[11px] text-gray-500">
                        <span className="tabular-nums">
                          Có dữ liệu: <strong className="text-[#143623]">{fmtVNDate(dateRange.minDate)}</strong> → <strong className="text-[#143623]">{fmtVNDate(dateRange.maxDate)}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowDatePicker(false)}
                          className="px-2.5 py-1 rounded-lg bg-[#0B5B33] text-white font-bold hover:brightness-110 cursor-pointer shrink-0"
                        >
                          Xong
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="hidden 2xl:flex items-center gap-1.5 bg-white border border-[#E3DDD2] rounded-full px-3 py-1 text-xs font-semibold text-[#2B4334] whitespace-nowrap shadow-2xs">
                <Calendar className="w-3.5 h-3.5 text-[#0E6B3C]" />
                <span>{tKey(lang, 'periodBadge')}</span>
              </div>
            )}

            <div ref={notifMenuRef} className="relative">
              <button
                onClick={() => {
                  setShowNotif((v) => !v);
                  setShowProfileMenu(false);
                  setShowDatePicker(false);
                  setShowRoleMenu(false);
                }}
                aria-label="Thông báo"
                className="relative p-1.5 rounded-full bg-white border border-[#E3DDD2] hover:bg-emerald-50 hover:border-emerald-300 text-[#233D2D] cursor-pointer transition-all duration-200 active:scale-95 shadow-2xs"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#DC2626] text-white text-[11px] font-bold flex items-center justify-center bv-alert-dot">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {showNotif && (
                <div className="bv-scale-in fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-[96px] sm:top-auto sm:mt-2 sm:w-80 bg-white rounded-2xl shadow-2xl border border-[#E5DFD3] z-50 overflow-hidden">
                  <div className="px-4 py-2.5 bg-[#F6FBF8] border-b border-[#E5DFD3] flex items-center justify-between">
                    <span className="font-bold text-xs text-[#0B5B33]">{tKey(lang, 'notifications')}</span>
                    <button
                      onClick={() => {
                        onMarkNotificationsRead && onMarkNotificationsRead();
                        setShowNotif(false);
                      }}
                      className="text-xs font-semibold text-[#0E6B3C] hover:underline cursor-pointer"
                    >
                      {tKey(lang, 'markAllRead')}
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#F1ECE2]">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-xs text-center text-gray-500">{tKey(lang, 'noNotifications')}</div>
                    ) : (
                      notifications.slice(0, 12).map((n) => (
                        <div key={n.id} className={`px-4 py-2.5 text-xs transition-colors hover:bg-[#FBF8F3] ${n.status === 'Chưa đọc' ? 'bg-emerald-50/50' : ''}`}>
                          <div className="flex items-center justify-between font-bold text-[#1A2E22]">
                            <span>{n.notif_type}</span>
                            <span className="text-[11px] font-normal text-gray-500">{formatDateTime(n.created_at)}</span>
                          </div>
                          <p className="text-gray-600 mt-0.5 leading-relaxed">{n.content}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div ref={roleMenuRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowRoleMenu((v) => !v);
                  setShowProfileMenu(false);
                  setShowDatePicker(false);
                  setShowNotif(false);
                }}
                title={
                  session?.activeProfile
                    ? `${session.activeProfile.title}: ${session.activeProfile.name}`
                    : session?.account?.role_name || 'Tài khoản'
                }
                aria-label="Chuyển tài khoản hoặc đăng xuất"
                className="flex items-center justify-center gap-1.5 @[880px]:gap-2 bv-btn-primary text-white rounded-full p-1 @[640px]:pl-1.5 @[640px]:pr-2.5 @[880px]:pr-3 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="w-6 h-6 rounded-full bg-gradient-to-br from-[#FDE68A] to-[#F59E0B] text-[#094928] font-extrabold flex items-center justify-center shrink-0 shadow-xs">
                  {(session?.activeProfile?.title || session?.account?.role_name || 'B')[0]}
                </span>
                <span className="hidden @[640px]:inline @[880px]:hidden max-w-[125px] truncate">
                  {session?.activeProfile?.name || session?.account?.role_name || 'Tài khoản'}
                </span>
                <span className="hidden @[880px]:inline max-w-[220px] truncate">
                  {session?.activeProfile
                    ? `${session.activeProfile.title}: ${session.activeProfile.name}`
                    : session?.account?.role_name || 'Tài khoản'}
                </span>
                <ChevronDown className={`hidden @[640px]:block w-3.5 h-3.5 opacity-80 shrink-0 transition-transform duration-200 ${showRoleMenu ? 'rotate-180' : ''}`} />
              </button>

              {showRoleMenu && (
                <div className="bv-scale-in fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-[96px] sm:top-auto sm:mt-2 sm:w-72 bg-white rounded-2xl shadow-2xl border border-[#E5DFD3] z-50 overflow-hidden">
                  <div className="px-4 py-2.5 bg-[#F6FBF8] border-b border-[#E5DFD3] text-[11px] font-bold uppercase tracking-wider text-[#0B5B33]">
                    {tKey(lang, 'roleSwitchHeader')}
                  </div>
                  <div className="p-1.5 space-y-0.5">
                    {DEMO_ACCOUNTS.map((acc) => {
                      const Icon = acc.icon;
                      const isCurrent = session?.account?.role_code === acc.role_code;
                      return (
                        <button
                          key={acc.username}
                          onClick={() => {
                            setShowRoleMenu(false);
                            onQuickSwitchRole && onQuickSwitchRole(acc.username, acc.password);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left text-xs transition-all duration-150 cursor-pointer ${
                            isCurrent ? 'bg-emerald-50 text-[#0B5B33] font-bold' : 'hover:bg-gray-50 text-gray-700'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <Icon className="w-4 h-4 text-[#0E6B3C]" />
                            <span>
                              <span className="block font-semibold">{lang === 'en' ? ROLE_EN[acc.role_code] : acc.label}</span>
                              <span className="text-[11px] text-gray-500">TK: {acc.username} / MK: 123</span>
                            </span>
                          </span>
                          {isCurrent && <CheckCircle2 className="w-4 h-4 text-[#0E6B3C]" />}
                        </button>
                      );
                    })}
                  </div>
                  <div className="border-t border-[#E5DFD3] p-2 flex items-center justify-between gap-2 bg-gray-50">
                    <button
                      onClick={() => {
                        setShowRoleMenu(false);
                        onOpenLogin && onOpenLogin();
                      }}
                      className="flex-1 py-1.5 px-2.5 rounded-lg bg-white border border-gray-200 text-xs font-semibold text-[#0B5B33] hover:bg-emerald-50 cursor-pointer"
                    >
                      {tKey(lang, 'accountsBtn')}
                    </button>
                    <button
                      onClick={() => {
                        setShowRoleMenu(false);
                        onLogout && onLogout();
                      }}
                      className="py-1.5 px-2.5 rounded-lg bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 flex items-center gap-1 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      {tKey(lang, 'logout')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Expandable Compact Search Bar (only when toggled via 🔍 icon on narrow headers) */}
        {showCompactSearch && onSearchChange && (
          <div className="px-3 py-2 bg-[#F7F3EA] border-b border-[#E7E0D3] flex items-center gap-2 bv-fade-in">
            <div className="flex-1 flex items-center gap-2 bg-white border border-[#0E6B3C]/60 rounded-full pl-2.5 pr-2 py-1 shadow-xs">
              <Search className="w-3.5 h-3.5 text-[#0E6B3C] shrink-0" />
              <input
                ref={compactSearchRef}
                type="text"
                value={searchValue}
                onChange={(e) => onSearchChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setShowCompactSearch(false);
                }}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="flex-1 min-w-0 bg-transparent text-[13px] font-medium text-[#143623] placeholder:text-[#788B80] focus:outline-none"
              />
              {searchValue && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="w-5 h-5 rounded-full bg-[#EEF2EF] hover:bg-rose-100 text-[#5D7366] hover:text-rose-600 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowCompactSearch(false)}
              className="px-2.5 py-1 rounded-full bg-white border border-[#D8E1DA] text-xs font-bold text-[#3B5244] cursor-pointer shrink-0"
            >
              Đóng
            </button>
          </div>
        )}

        {/* Smoothly Animated Page Header & Content per Tab */}
        <div key={activeTab} className="bv-animate-in flex-1 flex flex-col min-w-0">
          <div className="px-3.5 sm:px-5 pt-2.5 pb-0.5 flex items-center gap-2 min-w-0">
            <h1 className="text-[15.5px] sm:text-lg xl:text-[19px] font-extrabold text-[#123524] tracking-tight leading-snug">{roleTitle}</h1>
            <InfoHelpTip text={roleSubtitle} />
          </div>

          <main className="px-3.5 sm:px-5 py-2.5 pb-4 flex-1 min-w-0">{children}</main>
        </div>
      </div>
    </div>
  );
}

export function LoginModal({ open, onClose, onLoginSubmit, currentAccount }) {
  const store = useStoreInfo();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('123');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onEsc = (e) => {
      if (e.key === 'Escape') onClose && onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await onLoginSubmit(username, password);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = async (u, p) => {
    setUsername(u);
    setPassword(p);
    setError('');
    setLoading(true);
    try {
      await onLoginSubmit(u, p);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bv-scale-in bg-[#072316] text-white rounded-2xl sm:rounded-3xl max-w-[calc(100vw-20px)] sm:max-w-4xl w-full shadow-[0_24px_64px_-12px_rgba(0,0,0,0.65)] border border-emerald-400/30 overflow-x-hidden max-h-[90vh] overflow-y-auto"
      >
        <div className="px-4 sm:px-6 py-3 sm:py-3.5 bg-gradient-to-r from-[#0C6136] to-[#083A21] border-b border-emerald-400/20 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo light size="xs" />
            <span className="hidden sm:inline-block h-5 w-px bg-emerald-300/25 mx-1" />
            <span className="hidden sm:inline-block text-sm font-semibold text-emerald-100 truncate">
              Bảng điều khiển tài khoản đăng nhập & phân quyền
            </span>
          </div>
          <button
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer transition shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5 p-3.5 sm:p-5">
          <div className="md:col-span-5 min-w-0 bg-white/5 border border-emerald-400/20 rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm mb-3">
                <KeyRound className="w-4 h-4" />
                <span>Đăng nhập hệ thống {store.brandName}</span>
              </div>
              <form onSubmit={handleSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs text-emerald-100/80 mb-1">
                    Tên đăng nhập / Mã thành viên (KH001..KH080) / SĐT
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="admin, Quanly, Nhanvien, KH001..."
                    className="w-full px-3.5 py-2 rounded-xl bg-[#04180F] border border-emerald-400/30 text-sm text-white focus:outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20 transition"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs text-emerald-100/80 mb-1">Mật khẩu</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="123"
                    className="w-full px-3.5 py-2 rounded-xl bg-[#04180F] border border-emerald-400/30 text-sm text-white focus:outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20 transition"
                    required
                  />
                </div>
                {error && (
                  <div className="p-2.5 rounded-xl bg-red-500/20 border border-red-400/40 text-xs text-red-200">
                    {error}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#34D399] to-[#10B981] hover:brightness-105 text-[#042314] font-extrabold text-sm shadow-lg cursor-pointer transition active:scale-[0.98]"
                >
                  {loading ? 'Đang xác thực...' : 'Đăng nhập ngay'}
                </button>
              </form>
            </div>

            <div className="mt-4 pt-3 border-t border-emerald-400/15 text-[11px] text-emerald-200/75 leading-relaxed">
              <ShieldCheck className="w-3.5 h-3.5 inline mr-1 text-emerald-400" />
              Mật khẩu mặc định cho tất cả tài khoản demo là <strong className="text-white">123</strong>. Hỗ trợ đăng nhập thành viên từ <strong className="text-white">KH001</strong> đến <strong className="text-white">KH080</strong>.
            </div>
          </div>

          <div className="md:col-span-7 min-w-0">
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-300 mb-2">
              Chọn nhanh tài khoản theo vai trò (Nhấn để vào ngay)
            </div>
            <div className="space-y-2">
              {DEMO_ACCOUNTS.map((acc) => {
                const Icon = acc.icon;
                const active = currentAccount?.role_code === acc.role_code;
                return (
                  <button
                    key={acc.username}
                    type="button"
                    onClick={() => handleQuickLogin(acc.username, acc.password)}
                    className={`group w-full flex items-center justify-between gap-2 p-2.5 rounded-xl border text-left transition-all duration-200 cursor-pointer active:scale-[0.99] ${
                      active
                        ? 'bg-emerald-500/20 border-emerald-400 shadow-[0_0_16px_rgba(16,185,129,0.2)]'
                        : 'bg-white/5 border-emerald-400/15 hover:bg-white/10 hover:border-emerald-400/45 hover:translate-x-0.5'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                      <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                        <Icon className="w-4 h-4 text-emerald-300" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                          <span className="font-bold text-[13px] sm:text-sm text-white">{acc.label}</span>
                          <span className="px-2 py-0.5 text-[11px] font-mono rounded-full bg-emerald-950 border border-emerald-400/30 text-emerald-300">
                            {acc.username}
                          </span>
                          <span className="px-2 py-0.5 text-[11px] font-mono rounded-full bg-emerald-950 border border-emerald-400/20 text-amber-300">
                            MK: {acc.password}
                          </span>
                        </div>
                        <p className="text-[11.5px] sm:text-xs text-emerald-100/75 line-clamp-2 mt-0.5">{acc.desc}</p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-emerald-300 shrink-0 ml-1 whitespace-nowrap group-hover:translate-x-0.5 transition-transform">
                      Vào →
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ReceiptModal({ order, onClose }) {
  const store = useStoreInfo();
  useEffect(() => {
    if (!order) return undefined;
    const onEsc = (e) => {
      if (e.key === 'Escape') onClose && onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [order, onClose]);
  if (!order) return null;
  const isQR = order.payment_method && order.payment_method !== 'Tiền mặt';

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bv-scale-in bg-white rounded-3xl max-w-md w-full shadow-2xl border border-[#E6E0D4] overflow-hidden"
      >
        <div className="px-5 py-3 bg-gradient-to-r from-[#0D6137] to-[#084124] text-white flex items-center justify-between">
          <span className="font-bold text-sm flex items-center gap-2">
            <Printer className="w-4 h-4" />
            Hóa đơn – {store.brandName}
          </span>
          <button onClick={onClose} className="p-1 rounded-full hover:bg-white/15 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div id="printable-receipt" className="p-5 text-xs text-gray-800 space-y-3 max-h-[75vh] overflow-y-auto">
          <div className="text-center border-b border-dashed border-gray-300 pb-3 space-y-0.5">
            <div className="font-extrabold text-base text-[#0B5B33] uppercase">{store.brandName}</div>
            <div className="text-[11px] font-medium text-[#3B5244]">Ẩm thực Việt – Trọn vị nhà</div>
            <div className="text-[11px] text-gray-500">Hotline: {store.hotline}</div>
            <div className="text-[11px] text-gray-500">{store.address}</div>
            <div className="font-bold text-sm pt-1.5">PHIẾU THANH TOÁN #{order.id}</div>
            <div className="text-[11px] text-gray-500">Thời gian: {order.created_at}</div>
          </div>

          <div className="grid grid-cols-2 gap-1 text-[11px] border-b border-dashed border-gray-300 pb-2.5">
            <div>Kênh: <strong>{order.channel}</strong></div>
            <div>Bàn: <strong>{order.table_id || 'Mang đi'}</strong></div>
            <div>Nhân viên: <strong>{order.staff_id || 'POS'}</strong></div>
            <div>Khách hàng: <strong>{order.customer_id || 'Khách lẻ'}</strong></div>
          </div>

          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-gray-200 text-left text-gray-500">
                <th className="py-1">Món</th>
                <th className="py-1 text-center">SL</th>
                <th className="py-1 text-right">Đ.Giá</th>
                <th className="py-1 text-right">T.Tiền</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {(order.items || []).map((it) => (
                <tr key={it.id}>
                  <td className="py-1.5 font-medium">
                    {it.menu_item_name}
                    {it.item_note && <div className="text-[11px] text-orange-700 italic">({it.item_note})</div>}
                  </td>
                  <td className="py-1.5 text-center">{it.qty}</td>
                  <td className="py-1.5 text-right whitespace-nowrap">{formatVND(it.unit_price)}</td>
                  <td className="py-1.5 text-right font-semibold whitespace-nowrap">{formatVND(it.line_total)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="border-t border-dashed border-gray-300 pt-2.5 space-y-1">
            {(() => {
              const svcRate = order.service_fee_rate !== undefined && order.service_fee_rate !== null
                ? Number(order.service_fee_rate)
                : store.serviceFeeRate;
              const vatRate = order.vat_rate !== undefined && order.vat_rate !== null
                ? Number(order.vat_rate)
                : store.vatRate;
              const svcAmount = Number(order.service_fee_amount || 0);
              const vatAmount = Number(order.vat_amount || 0);
              const afterDisc = Math.max(
                0,
                Number(order.subtotal || 0) - Number(order.voucher_discount || 0) - Number(order.points_discount || 0)
              );
              const isInclusive =
                (svcAmount > 0 || vatAmount > 0) &&
                Math.abs(afterDisc - Number(order.payable_amount || 0)) <= 2;
              return (
                <>
                  <div className="flex justify-between">
                    <span>Tạm tính (tiền món):</span>
                    <span className="whitespace-nowrap tabular-nums">{formatVND(order.subtotal)}</span>
                  </div>
                  {order.voucher_discount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Giảm Voucher ({order.voucher_code || 'VC'}):</span>
                      <span className="whitespace-nowrap tabular-nums">-{formatVND(order.voucher_discount)}</span>
                    </div>
                  )}
                  {order.points_discount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Dùng điểm thành viên ({order.points_used} điểm):</span>
                      <span className="whitespace-nowrap tabular-nums">-{formatVND(order.points_discount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-gray-700">
                    <span>Thuế GTGT (VAT {vatRate}%{isInclusive ? ', gồm trong giá' : ''}):</span>
                    <span className="whitespace-nowrap tabular-nums font-medium">
                      {isInclusive ? '' : '+'}
                      {formatVND(vatAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between text-gray-700">
                    <span>Phí dịch vụ (DV {svcRate}%{isInclusive ? ', gồm trong giá' : ''}):</span>
                    <span className="whitespace-nowrap tabular-nums font-medium">
                      {isInclusive ? '' : '+'}
                      {formatVND(svcAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm font-extrabold text-[#0B5B33] pt-1.5 border-t border-gray-200">
                    <span>TỔNG THANH TOÁN:</span>
                    <span className="whitespace-nowrap tabular-nums">{formatVND(order.payable_amount)}</span>
                  </div>
                  <div className="text-[11px] text-right text-gray-400 italic">
                    (Đã bao gồm Thuế VAT {vatRate}% & Phí DV {svcRate}%)
                  </div>
                </>
              );
            })()}
            <div className="flex justify-between text-[11px] text-gray-500 pt-1">
              <span>Phương thức: {order.payment_method || 'Tiền mặt / QR'}</span>
              <span>Trạng thái: {order.payment_status}</span>
            </div>
          </div>

          {isQR && (
            <div className="mt-2 p-3 rounded-2xl bg-[#F4FBF7] border border-emerald-200 flex items-center gap-3">
              <div className="w-16 h-16 rounded-xl bg-white border border-emerald-300 flex items-center justify-center shrink-0 shadow-xs">
                <QrCode className="w-11 h-11 text-[#0B5B33]" />
              </div>
              <div className="text-[11px]">
                <div className="font-bold text-[#0B5B33]">VietQR – {store.brandName}</div>
                <div className="text-gray-600">Nội dung CK: <strong>BEPVIET {order.id}</strong></div>
                <div className="text-emerald-700 font-semibold whitespace-nowrap">Số tiền: {formatVND(order.payable_amount)}</div>
              </div>
            </div>
          )}

          {order.customer_id && (
            <div className="text-[10.5px] text-center bg-amber-50 text-amber-900 rounded-xl p-2 border border-amber-200">
              Điểm tích lũy dự kiến: <strong>+{Math.floor(Number(order.payable_amount || 0) / 50)} điểm</strong> (50 VNĐ = 1 điểm • Khả dụng sau 60 phút)
            </div>
          )}
          <div className="text-center text-[11px] text-gray-500 pt-1">
            Cảm ơn Quý khách đã tin chọn {store.brandName}!
          </div>
        </div>

        <div className="px-5 py-3 bg-gray-50 border-t border-gray-200 flex justify-end gap-2">
          <button
            onClick={() => window.print()}
            className="px-4 py-2 rounded-xl bv-btn-primary text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            In hóa đơn
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-100 cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Interactive SVG Area Line Chart with live hover crosshair & floating tooltip!
 */
export function AreaLineChart({
  data = [],
  xKey = 'label',
  yKey = 'value',
  height = 205,
  color = '#16A34A',
  showPointTags = false,
}) {
  const [hoverIdx, setHoverIdx] = useState(null);

  if (!data.length) {
    return <div className="h-44 flex items-center justify-center text-xs text-gray-400">Chưa có dữ liệu biểu đồ</div>;
  }

  const width = 760;
  const padL = 54;
  const padR = 28;
  const padT = 32;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const vals = data.map((d) => Number(d[yKey] || 0));
  const maxVal = Math.max(...vals, 1) * 1.18;

  const pts = data.map((d, i) => {
    const x = padL + (data.length === 1 ? plotW / 2 : (i / (data.length - 1)) * plotW);
    const y = padT + plotH - (Number(d[yKey] || 0) / maxVal) * plotH;
    return { x, y, raw: d };
  });

  // Smooth Catmull-Rom cubic bezier spline for editorial-grade curve
  const buildSmoothPath = (points) => {
    if (points.length < 2) return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
    let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[Math.max(0, i - 1)];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = points[Math.min(points.length - 1, i + 2)];
      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = Math.min(padT + plotH, Math.max(padT, p1.y + (p2.y - p0.y) / 6));
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = Math.min(padT + plotH, Math.max(padT, p2.y - (p3.y - p1.y) / 6));
      d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    return d;
  };

  const linePath = buildSmoothPath(pts);
  const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const stepX = Math.max(1, Math.ceil(data.length / 7));
  const activeIdx = hoverIdx !== null && hoverIdx < pts.length ? hoverIdx : null;
  const activePt = activeIdx !== null ? pts[activeIdx] : null;
  const activeText = activePt
    ? `${activePt.raw[xKey]}: ${formatCompactVND(activePt.raw[yKey])}${activePt.raw.subLabel ? ` • ${activePt.raw.subLabel}` : ''}`
    : '';
  const tooltipW = Math.max(124, Math.min(220, activeText.length * 6.5 + 22));
  const tooltipX = activePt ? Math.max(padL, Math.min(activePt.x - tooltipW / 2, width - padR - tooltipW)) : 0;
  const tooltipY = activePt ? Math.max(2, activePt.y - 34) : 0;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-auto max-h-[235px] overflow-visible select-none"
      onMouseLeave={() => setHoverIdx(null)}
    >
      <defs>
        <linearGradient id="bvAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0.01" />
        </linearGradient>
      </defs>

      {yTicks.map((t, idx) => {
        const y = padT + plotH - t * plotH;
        const val = maxVal * t;
        return (
          <g key={idx}>
            <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#EAE5DA" strokeDasharray="3 3" />
            <text x={padL - 8} y={y + 4} textAnchor="end" className="fill-[#6D7E73] text-[10.5px]">
              {formatCompactVND(val)}
            </text>
          </g>
        );
      })}

      <path d={areaPath} fill="url(#bvAreaGrad)" />
      <path d={linePath} fill="none" stroke={color} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />

      {/* Vertical interactive hover guideline */}
      {activePt && (
        <line
          x1={activePt.x}
          y1={padT}
          x2={activePt.x}
          y2={padT + plotH}
          stroke="#0B5B33"
          strokeOpacity="0.25"
          strokeDasharray="3 3"
        />
      )}

      {pts.map((p, idx) => {
        const isActive = idx === activeIdx;
        const showLabel = idx % stepX === 0 || idx === pts.length - 1;
        return (
          <g key={idx}>
            {isActive && (
              <circle cx={p.x} cy={p.y} r="10" fill={color} fillOpacity="0.16" />
            )}
            <circle
              cx={p.x}
              cy={p.y}
              r={isActive ? 5.2 : 3.2}
              fill="#FFFFFF"
              stroke={color}
              strokeWidth={isActive ? 3 : 2}
              style={{ transition: 'r 160ms ease, stroke-width 160ms ease' }}
            />
            {showPointTags && !isActive && p.raw.pointTag && (() => {
              const tagW = 50;
              const tagH = 16;
              const tagX = Math.max(padL, Math.min(p.x - tagW / 2, width - padR - tagW));
              const aboveY = Math.max(4, p.y - 24);
              const overlapsTooltip =
                activePt &&
                tagX < tooltipX + tooltipW + 4 &&
                tagX + tagW > tooltipX - 4 &&
                aboveY < tooltipY + 26 &&
                aboveY + tagH > tooltipY - 2;
              const tagY = overlapsTooltip ? Math.min(padT + plotH - tagH - 4, p.y + 10) : aboveY;
              return (
                <g style={{ pointerEvents: 'none' }}>
                  <rect
                    x={tagX}
                    y={tagY}
                    width={tagW}
                    height={tagH}
                    rx="6"
                    fill="#EEF8F2"
                    stroke="#B7DEC7"
                    strokeWidth="0.9"
                  />
                  <text
                    x={tagX + tagW / 2}
                    y={tagY + 11}
                    textAnchor="middle"
                    className="fill-[#0B5B33] text-[11px] font-bold"
                  >
                    {p.raw.pointTag}
                  </text>
                </g>
              );
            })()}
            {showLabel && (
              <text x={p.x} y={height - 6} textAnchor="middle" className="fill-[#5E7165] text-[10.5px] font-medium">
                {p.raw[xKey]}
              </text>
            )}
            {/* Invisible wide hit-column for smooth mouse tracking */}
            <rect
              x={p.x - plotW / Math.max(data.length * 2, 1)}
              y={padT}
              width={plotW / Math.max(data.length, 1)}
              height={plotH}
              fill="transparent"
              className="cursor-crosshair"
              onMouseEnter={() => setHoverIdx(idx)}
            />
          </g>
        );
      })}

      {/* Sleek Dynamic Floating Tooltip Pill */}
      {activePt && (
        <g style={{ pointerEvents: 'none', transition: 'transform 160ms ease' }}>
          <rect x={tooltipX} y={tooltipY} width={tooltipW} height="24" rx="8" fill="#084225" />
          <text
            x={tooltipX + tooltipW / 2}
            y={tooltipY + 15.5}
            textAnchor="middle"
            className="fill-white text-[10.5px] font-bold"
          >
            {activeText}
          </text>
        </g>
      )}
    </svg>
  );
}

/**
 * Interactive SVG Donut Chart with live hover slice expansion & dynamic center readout!
 */
export function DonutChart({ segments = [], centerTop = '', centerBottom = '', size = 132 }) {
  const [hovered, setHovered] = useState(null);
  const total = segments.reduce((s, item) => s + Number(item.value || 0), 0) || 1;
  const r = 50;
  const c = 2 * Math.PI * r;
  let acc = 0;

  const activeSeg = hovered !== null ? segments[hovered] : null;
  const activePct = activeSeg ? `${((Number(activeSeg.value || 0) / total) * 100).toFixed(1)}%` : null;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0 select-none"
      style={{ width: size, height: size }}
      onMouseLeave={() => setHovered(null)}
    >
      <svg viewBox="0 0 128 128" className="w-full h-full -rotate-90 overflow-visible">
        <circle cx="64" cy="64" r={r} fill="none" stroke="#EFECE4" strokeWidth="15" />
        {segments.map((seg, i) => {
          const val = Number(seg.value || 0);
          const frac = val / total;
          const dash = frac * c;
          const offset = -acc * c;
          acc += frac;
          const isHov = hovered === i;
          return (
            <circle
              key={i}
              cx="64"
              cy="64"
              r={r}
              fill="none"
              stroke={seg.color}
              strokeWidth={isHov ? 19 : 15}
              strokeOpacity={hovered !== null && !isHov ? 0.35 : 1}
              strokeDasharray={`${dash} ${c}`}
              strokeDashoffset={offset}
              className="cursor-pointer transition-all duration-200"
              onMouseEnter={() => setHovered(i)}
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3 pointer-events-none">
        <span className="text-base font-extrabold text-[#143523] leading-none transition-all duration-150">
          {activePct || centerTop}
        </span>
        {(activeSeg?.label || centerBottom) && (
          <span className="text-[11px] text-[#5F7266] mt-1 line-clamp-1">
            {activeSeg?.label || centerBottom}
          </span>
        )}
      </div>
    </div>
  );
}
