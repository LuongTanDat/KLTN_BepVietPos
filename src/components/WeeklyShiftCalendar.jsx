import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Moon,
  Printer,
  RotateCcw,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { apiGet, apiPost, formatShortDate } from '../lib/api';
import { InfoHelpTip } from './SharedUI';

const WEEKDAY_NAMES = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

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
  const diff = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - diff);
  return toIsoUtc(d);
}

function addDaysIso(dateStr, days) {
  const d = parseIsoUtc(dateStr);
  d.setUTCDate(d.getUTCDate() + days);
  return toIsoUtc(d);
}

function weekdayFull(dateStr) {
  const d = parseIsoUtc(dateStr);
  return WEEKDAY_NAMES[d.getUTCDay()];
}

function getRoleSlotInfo(shift, title) {
  if (!shift) return { used: 0, max: 0, remaining: 0, label: title || 'Nhân viên' };
  const counts = shift.counts || {};
  const rem = shift.remaining || {};
  if (title === 'Quản lý') {
    const max = Number(shift.max_manager || 1);
    const used = Number(counts.managerCount || 0);
    return { used, max, remaining: rem.manager ?? Math.max(0, max - used), label: 'Quản lý' };
  }
  if (title === 'Thu ngân') {
    const max = Number(shift.max_cashier || 1);
    const used = Number(counts.cashierCount || 0);
    return { used, max, remaining: rem.cashier ?? Math.max(0, max - used), label: 'Thu ngân / Kế toán' };
  }
  if (title === 'Bếp phụ') {
    const max = Number(shift.max_asst_chef || 4);
    const used = Number(counts.asstChefCount || 0);
    return { used, max, remaining: rem.asstChef ?? Math.max(0, max - used), label: 'Bếp phụ' };
  }
  if (title === 'Bếp chính') {
    const max = Number(shift.max_head_chef || 2);
    const used = Number(counts.headChefCount || 0);
    return { used, max, remaining: rem.headChef ?? Math.max(0, max - used), label: 'Đầu bếp chính' };
  }
  if (title === 'Bảo vệ') {
    const max = Number(shift.max_security || 2);
    const used = Number(counts.securityCount || 0);
    return { used, max, remaining: rem.security ?? Math.max(0, max - used), label: 'Bảo vệ' };
  }
  if (title === 'Tạp vụ') {
    const max = Number(shift.max_janitor || 2);
    const used = Number(counts.janitorCount || 0);
    return { used, max, remaining: rem.janitor ?? Math.max(0, max - used), label: 'Tạp vụ' };
  }
  const max = Number(shift.max_staff || 6);
  const used = Number(counts.staffCount || 0);
  return { used, max, remaining: rem.staff ?? Math.max(0, max - used), label: 'Nhân viên' };
}

export default function WeeklyShiftCalendar({
  employeeId,
  employeeName,
  employeeTitle = 'Nhân viên',
  todayDate = '2026-12-07',
  onRequestCreated,
  showToast,
}) {
  const [anchorDate, setAnchorDate] = useState(todayDate);
  const [viewFilter, setViewFilter] = useState('ALL'); // ALL | OPEN | MINE
  const [shifts, setShifts] = useState([]);
  const [myRequests, setMyRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  const [selectedCell, setSelectedCell] = useState(null); // { date, shiftName }
  const [noteInput, setNoteInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalFeedback, setModalFeedback] = useState(null); // { type: 'success' | 'error', text: string }

  useEffect(() => {
    if (!selectedCell) return undefined;
    const onEsc = (e) => {
      if (e.key === 'Escape') setSelectedCell(null);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [selectedCell]);

  const isHeadChef = employeeTitle === 'Bếp chính';
  const isSwapEligibleRole = isHeadChef || employeeTitle === 'Quản lý' || employeeTitle === 'Thu ngân';
  const weekStart = useMemo(() => getMondayIso(anchorDate), [anchorDate]);
  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysIso(weekStart, i)),
    [weekStart]
  );
  const weekEnd = weekDates[6];

  const loadCalendarData = async () => {
    setLoading(true);
    try {
      const [shRes, reqRes] = await Promise.all([
        apiGet(`/api/shifts?from=${weekStart}&to=${weekEnd}`),
        employeeId ? apiGet(`/api/shift-requests?employee_id=${employeeId}`) : Promise.resolve({ requests: [] }),
      ]);
      setShifts(shRes.shifts || []);
      setMyRequests(reqRes.requests || []);
    } catch (err) {
      showToast && showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCalendarData();
  }, [weekStart, weekEnd, employeeId]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && selectedCell) {
        setSelectedCell(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedCell]);

  const shiftMap = useMemo(() => {
    const map = {};
    for (const sh of shifts) {
      map[`${sh.date}__${sh.shift_name}`] = sh;
    }
    return map;
  }, [shifts]);

  const myReqMap = useMemo(() => {
    const map = {};
    for (const r of myRequests) {
      const key = `${r.target_date}__${r.shift_name}`;
      // Prefer 'Đã duyệt' > 'Chờ duyệt' > latest
      const prev = map[key];
      if (!prev) {
        map[key] = r;
      } else if (prev.status !== 'Đã duyệt' && r.status === 'Đã duyệt') {
        map[key] = r;
      } else if (prev.status === 'Từ chối' && r.status === 'Chờ duyệt') {
        map[key] = r;
      }
    }
    return map;
  }, [myRequests]);

  const getCellMeta = (dateStr, shiftName) => {
    const sh = shiftMap[`${dateStr}__${shiftName}`];
    const req = myReqMap[`${dateStr}__${shiftName}`];
    const isAssigned = (sh?.members || []).some((m) => m.employee_id === employeeId);
    const isApproved = isAssigned || req?.status === 'Đã duyệt';
    const isPending = !isApproved && req?.status === 'Chờ duyệt';
    const isRejected = !isApproved && !isPending && req?.status === 'Từ chối';
    const mySlot = getRoleSlotInfo(sh, employeeTitle);
    const isSwapMode = !isApproved && !isPending && isSwapEligibleRole && (isHeadChef || mySlot.remaining <= 0);
    const isSlotFull = !isApproved && !isPending && !isSwapMode && mySlot.remaining <= 0;

    return { sh, req, isAssigned, isApproved, isPending, isRejected, mySlot, isSwapMode, isSlotFull };
  };

  const openCellModal = (dateStr, shiftName) => {
    const meta = getCellMeta(dateStr, shiftName);
    setSelectedCell({ date: dateStr, shiftName });
    setModalFeedback(null);
    setNoteInput(
      meta.isSwapMode
        ? `${employeeName} (${employeeTitle}) xin đổi lịch sang Ca ${shiftName} ngày ${formatShortDate(dateStr)}`
        : `Đăng ký làm Ca ${shiftName} ngày ${formatShortDate(dateStr)}`
    );
  };

  const handleConfirmRegister = async (e) => {
    e.preventDefault();
    if (!selectedCell || !employeeId) return;
    setSubmitting(true);
    setModalFeedback(null);
    try {
      const meta = getCellMeta(selectedCell.date, selectedCell.shiftName);
      const requestType = meta.isSwapMode ? 'Yêu cầu đổi lịch' : 'Đăng ký ca';
      const res = await apiPost('/api/shift-requests', {
        employee_id: employeeId,
        target_date: selectedCell.date,
        shift_name: selectedCell.shiftName,
        request_type: requestType,
        note: noteInput,
      });
      const msg =
        res.message || 'Đã đăng ký! Yêu cầu đã được chuyển sang cho Quản lý chờ duyệt.';
      setModalFeedback({ type: 'success', text: msg });
      showToast && showToast(msg, 'success');
      await loadCalendarData();
      onRequestCreated && onRequestCreated();
    } catch (err) {
      const msg = err.message || 'Hết Slot! Vui lòng chọn Ca khác hoặc Ngày khác.';
      setModalFeedback({ type: 'error', text: msg });
      showToast && showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const activeModalMeta = selectedCell
    ? getCellMeta(selectedCell.date, selectedCell.shiftName)
    : null;

  const roleSummaryRows = (sh) => {
    const counts = sh?.counts || {};
    const rem = sh?.remaining || {};
    const maxManager = Number(sh?.max_manager || 1);
    const maxStaff = Number(sh?.max_staff || 6);
    const maxCashier = Number(sh?.max_cashier || 1);
    const maxAsst = Number(sh?.max_asst_chef || 4);
    const maxHead = Number(sh?.max_head_chef || 2);
    const maxSecurity = Number(sh?.max_security || 2);
    const maxJanitor = Number(sh?.max_janitor || 2);

    return [
      {
        key: 'Quản lý',
        short: 'Quản lý',
        fullLabel: 'Quản lý ca',
        used: Number(counts.managerCount || 0),
        max: maxManager,
        remaining: rem.manager ?? Math.max(0, maxManager - Number(counts.managerCount || 0)),
      },
      {
        key: 'Nhân viên',
        short: 'Nhân viên',
        fullLabel: 'Nhân viên phục vụ',
        used: Number(counts.staffCount || 0),
        max: maxStaff,
        remaining: rem.staff ?? Math.max(0, maxStaff - Number(counts.staffCount || 0)),
      },
      {
        key: 'Thu ngân',
        short: 'Thu ngân/KT',
        fullLabel: 'Thu ngân / Kế toán',
        used: Number(counts.cashierCount || 0),
        max: maxCashier,
        remaining: rem.cashier ?? Math.max(0, maxCashier - Number(counts.cashierCount || 0)),
      },
      {
        key: 'Bếp phụ',
        short: 'Bếp phụ',
        fullLabel: 'Bếp phụ',
        used: Number(counts.asstChefCount || 0),
        max: maxAsst,
        remaining: rem.asstChef ?? Math.max(0, maxAsst - Number(counts.asstChefCount || 0)),
      },
      {
        key: 'Bếp chính',
        short: 'Đầu bếp',
        fullLabel: 'Bếp chính / Đầu bếp',
        used: Number(counts.headChefCount || 0),
        max: maxHead,
        remaining: rem.headChef ?? Math.max(0, maxHead - Number(counts.headChefCount || 0)),
      },
      {
        key: 'Bảo vệ',
        short: 'Bảo vệ',
        fullLabel: 'Nhân viên Bảo vệ',
        used: Number(counts.securityCount || 0),
        max: maxSecurity,
        remaining: rem.security ?? Math.max(0, maxSecurity - Number(counts.securityCount || 0)),
      },
      {
        key: 'Tạp vụ',
        short: 'Tạp vụ',
        fullLabel: 'Tạp vụ dọn vệ sinh & rửa chén',
        used: Number(counts.janitorCount || 0),
        max: maxJanitor,
        remaining: rem.janitor ?? Math.max(0, maxJanitor - Number(counts.janitorCount || 0)),
      },
    ];
  };

  return (
    <div className="space-y-4">
      {/* WEEKLY TIMETABLE CARD (Modeled after classic weekly schedule grid + Bếp Việt styling) */}
      <div className="bv-card rounded-3xl p-4 sm:p-5 space-y-3.5">
        {/* Top Control Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-extrabold text-base text-[#0B5B33] flex items-center gap-2">
                <Calendar className="w-4.5 h-4.5 text-[#0E6B3C]" />
                <span>Lịch làm việc & Đăng ký ca theo tuần</span>
              </h2>
              <InfoHelpTip text="Nhấn trực tiếp vào từng ô ngày & ca làm bên dưới để kiểm tra slot trống và đăng ký ca gửi Quản lý duyệt." />
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-[#0B5B33] whitespace-nowrap">
                {employeeName || employeeId} • {employeeTitle === 'Thu ngân' ? 'Thu ngân / Kế toán' : employeeTitle}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {/* Filter Radios */}
            <div className="flex items-center gap-1 bg-[#F5F2EB] p-1 rounded-xl border border-[#E6E0D3]">
              {[
                { id: 'ALL', label: 'Tất cả' },
                { id: 'OPEN', label: 'Còn slot' },
                { id: 'MINE', label: 'Ca của tôi' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setViewFilter(f.id)}
                  className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer whitespace-nowrap ${
                    viewFilter === f.id
                      ? 'bg-[#0B5B33] text-white shadow-2xs'
                      : 'text-[#3B5244] hover:bg-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Date Picker */}
            <input
              type="date"
              value={anchorDate}
              onChange={(e) => e.target.value && setAnchorDate(e.target.value)}
              aria-label="Chọn ngày xem tuần"
              className="px-2.5 py-1.5 rounded-xl border border-[#DCD5C7] bg-white font-semibold text-[#1A2E22] focus:outline-none focus:border-[#0E6B3C]"
            />

            {/* Quick Navigation Buttons */}
            <button
              type="button"
              onClick={() => setAnchorDate(todayDate)}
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

        {/* 7-Day x 2-Shift Weekly Matrix Table — Readable on Mobile/Tablet via smooth horizontal scroll */}
        <div className="lg:hidden text-[11px] font-semibold text-[#5C7365] flex items-center justify-between">
          <span>← Vuốt ngang bảng để xem đủ 7 ngày trong tuần →</span>
        </div>
        <div className="overflow-x-auto rounded-2xl border border-[#D8E2DC]">
          <table className="w-full min-w-[940px] table-fixed border-collapse text-xs">
            <thead>
              <tr className="bg-gradient-to-r from-[#0E6B3C] via-[#0C6136] to-[#0B5B33] text-white">
                <th className="w-[78px] p-2 text-center border-r border-white/20 font-extrabold text-[11.5px]">
                  Ca làm
                </th>
                {weekDates.map((dt) => {
                  const isToday = dt === todayDate;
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
                    {/* Left Shift Header Cell (Soft warm cream-yellow like weekly timetable) */}
                    <td className="bg-[#FFFCE8] border-r border-[#D8E2DC] p-1.5 text-center align-middle">
                      <div className="inline-flex flex-col items-center justify-center gap-0.5 font-extrabold text-[12px] text-[#143623]">
                        <ShiftIcon className={`w-4 h-4 ${shiftRow.iconCls}`} />
                        <span>Ca {shiftRow.name}</span>
                      </div>
                      <div className="text-[11px] font-semibold text-[#5E6D64] mt-0.5 whitespace-nowrap tabular-nums">
                        {shiftRow.hours}
                      </div>
                    </td>

                    {/* 7 Day Cells */}
                    {weekDates.map((dt) => {
                      const meta = getCellMeta(dt, shiftRow.name);
                      const rows = roleSummaryRows(meta.sh);

                      const matchesFilter =
                        viewFilter === 'ALL' ||
                        (viewFilter === 'OPEN' && !meta.isSlotFull && !meta.isApproved && !meta.isPending) ||
                        (viewFilter === 'MINE' && (meta.isApproved || meta.isPending));

                      const cardTone = meta.isApproved
                        ? 'bg-emerald-50/95 border-emerald-400 hover:border-emerald-600'
                        : meta.isPending
                        ? 'bg-amber-50/95 border-amber-400 hover:border-amber-600'
                        : meta.isSlotFull
                        ? 'bg-rose-50/85 border-rose-300 hover:border-rose-500'
                        : 'bg-white border-[#E2E8E4] hover:border-[#0E6B3C] hover:bg-emerald-50/35';

                      return (
                        <td
                          key={dt}
                          className="p-1.5 border-r last:border-r-0 border-[#E3EAE5] align-top bg-[#FAFCFA]"
                        >
                          <button
                            type="button"
                            onClick={() => openCellModal(dt, shiftRow.name)}
                            disabled={loading && !meta.sh}
                            className={`w-full overflow-hidden text-left rounded-xl border p-1.5 transition-all duration-150 cursor-pointer hover:shadow-sm active:scale-[0.99] flex flex-col gap-1 ${cardTone} ${
                              matchesFilter ? 'opacity-100' : 'opacity-30'
                            }`}
                          >
                            {/* Full-Width Status Header Banner (Compact font so zero clipping at 360px) */}
                            {meta.isApproved ? (
                              <div className="w-full py-0.5 px-1 rounded-md bg-[#0E6B3C] text-white text-[10px] font-extrabold text-center whitespace-nowrap tracking-tight">
                                ✓ ĐK thành công
                              </div>
                            ) : meta.isPending ? (
                              <div className="w-full py-0.5 px-1 rounded-md bg-amber-500 text-white text-[10px] font-extrabold text-center whitespace-nowrap tracking-tight">
                                ⏳ Chờ duyệt
                              </div>
                            ) : meta.isSlotFull ? (
                              <div className="w-full py-0.5 px-1 rounded-md bg-rose-600 text-white text-[10px] font-extrabold text-center whitespace-nowrap tracking-tight">
                                ✕ Hết slot
                              </div>
                            ) : (
                              <div className="w-full py-0.5 px-1 rounded-md bg-emerald-100 text-[#0B5B33] text-[10px] font-extrabold text-center whitespace-nowrap tracking-tight">
                                + Đăng ký ca
                              </div>
                            )}

                            {/* Shift Time Line */}
                            <div className="text-[11px] font-semibold text-[#51685B] text-center tabular-nums leading-none py-0.5">
                              {shiftRow.hours}
                            </div>

                            {/* Remaining Slots per Position (Crisp, Zero Truncation) */}
                            <div className="space-y-0.5">
                              {rows.map((r) => {
                                const isMyRole = r.key === employeeTitle;
                                const isFull = r.remaining <= 0;
                                return (
                                  <div
                                    key={r.key}
                                    className={`flex items-center justify-between gap-1 px-1 py-0.5 rounded text-[11px] leading-tight ${
                                      isMyRole
                                        ? 'bg-white/95 ring-1 ring-[#0E6B3C]/40 font-extrabold text-[#0B3B22]'
                                        : 'text-[#4B5E53] font-medium'
                                    }`}
                                  >
                                    <span className="whitespace-nowrap">{r.short}</span>
                                    <span
                                      className={`whitespace-nowrap tabular-nums font-extrabold ${
                                        r.key === 'Bếp chính'
                                          ? 'text-[#5D6D63]'
                                          : isFull
                                          ? 'text-rose-600'
                                          : 'text-[#0E6B3C]'
                                      }`}
                                    >
                                      {r.key === 'Bếp chính'
                                        ? `${r.used}/${r.max}`
                                        : isFull
                                        ? 'Hết'
                                        : `Còn ${r.remaining}`}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>

                            {meta.isRejected && (
                              <div className="text-[11px] font-bold text-rose-700 bg-rose-100/80 rounded px-1 py-0.5 text-center whitespace-nowrap">
                                Từ chối • ĐK lại
                              </div>
                            )}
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
              <span className="w-3.5 h-3.5 rounded bg-emerald-500 border border-emerald-700 inline-block" />
              Đăng ký thành công
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span className="w-3.5 h-3.5 rounded bg-amber-400 border border-amber-600 inline-block" />
              Đã đăng ký
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span className="w-3.5 h-3.5 rounded bg-white border border-[#0E6B3C] inline-block" />
              Còn slot
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span className="w-3.5 h-3.5 rounded bg-rose-500 border border-rose-700 inline-block" />
              Hết slot
            </span>
          </div>
          <span className="text-[11px] font-bold text-[#0E6B3C]">
            Tuần: {formatShortDate(weekStart)} – {formatShortDate(weekEnd)}
          </span>
        </div>
      </div>

      {/* PERSONAL SHIFT REQUEST HISTORY */}
      <div className="bv-card rounded-3xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="font-extrabold text-sm text-[#123524]">
            Lịch sử đăng ký ca của bạn ({employeeName || employeeId})
          </h3>
          <span className="text-[11px] font-semibold text-gray-500">
            {myRequests.length} yêu cầu
          </span>
        </div>

        {myRequests.length === 0 ? (
          <div className="py-6 text-center text-xs text-gray-400">
            Chưa có yêu cầu đăng ký ca nào. Nhấn vào ô ngày trên lịch tuần để đăng ký!
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-2.5 text-xs">
            {myRequests.slice(0, 9).map((r) => (
              <div
                key={r.id}
                className="p-3 rounded-2xl border border-[#EAE4D7] bg-[#FBF9F5] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-bold text-[#143623] truncate">
                    {weekdayFull(r.target_date)} • {formatShortDate(r.target_date)} • Ca {r.shift_name}
                  </div>
                  <div className="text-[11px] text-gray-500 truncate mt-0.5">
                    {r.shift_name === 'Sáng' ? '07:00 – 15:00' : '15:00 – 23:00'} • {r.note || r.request_type}
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full font-extrabold text-[10.5px] whitespace-nowrap shrink-0 ${
                    r.status === 'Đã duyệt'
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      : r.status === 'Chờ duyệt'
                      ? 'bg-amber-100 text-amber-900 border border-amber-200'
                      : 'bg-rose-100 text-rose-700 border border-rose-200'
                  }`}
                >
                  {r.status === 'Đã duyệt'
                    ? 'Đăng ký thành công'
                    : r.status === 'Chờ duyệt'
                    ? 'Đã đăng ký • Chờ duyệt'
                    : 'Từ chối'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* INTERACTIVE DAY-SHIFT REGISTRATION MODAL */}
      {selectedCell && activeModalMeta && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4 bv-fade-in"
          onClick={() => setSelectedCell(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-[#E5DFD3] bv-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 bg-gradient-to-r from-[#0E6B3C] to-[#0B5B33] text-white flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-200">
                  {activeModalMeta.isSwapMode ? 'Yêu cầu đổi lịch ca làm' : 'Đăng ký ca làm theo ngày'}
                </div>
                <h3 className="font-extrabold text-base mt-0.5">
                  Ca {selectedCell.shiftName} • {weekdayFull(selectedCell.date)} ({formatShortDate(selectedCell.date)})
                </h3>
                <div className="text-xs text-emerald-100 flex items-center gap-1.5 mt-0.5">
                  <Clock className="w-3.5 h-3.5" />
                  <span>
                    Giờ làm việc: {selectedCell.shiftName === 'Sáng' ? '07:00 – 15:00' : '15:00 – 23:00'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCell(null)}
                aria-label="Đóng"
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {/* Slot Breakdown Cards for Every Position */}
              <div>
                <div className="font-extrabold text-[#123524] mb-2 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#0E6B3C]" />
                  <span>Số slot còn lại theo từng vị trí</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {roleSummaryRows(activeModalMeta.sh).map((r) => {
                    const isMine = r.key === employeeTitle;
                    const isFull = r.remaining <= 0;
                    return (
                      <div
                        key={r.key}
                        className={`p-2.5 rounded-2xl border flex items-center justify-between gap-2 ${
                          isMine
                            ? isFull && !isHeadChef
                              ? 'bg-rose-50 border-rose-300 ring-2 ring-rose-200'
                              : 'bg-emerald-50/90 border-[#0E6B3C] ring-2 ring-emerald-100'
                            : 'bg-[#FBF9F5] border-[#E7E1D5]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-extrabold text-[#143623] truncate flex items-center gap-1">
                            <span>{r.fullLabel}</span>
                          </div>
                          <div className="text-[10.5px] text-gray-500">
                            Đã xếp: <strong>{r.used}/{r.max}</strong>
                            {isMine && <span className="ml-1 text-[#0E6B3C] font-bold">(Vị trí của bạn)</span>}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-1 rounded-xl text-[10.5px] font-extrabold whitespace-nowrap shrink-0 ${
                            r.key === 'Bếp chính'
                              ? 'bg-gray-100 text-gray-700'
                              : isFull
                              ? 'bg-rose-600 text-white'
                              : 'bg-[#0E6B3C] text-white'
                          }`}
                        >
                          {r.key === 'Bếp chính'
                            ? `${r.used}/${r.max}`
                            : isFull
                            ? 'Hết slot'
                            : `Còn ${r.remaining}`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Scheduled Staff Preview */}
              {(activeModalMeta.sh?.members || []).length > 0 && (
                <div className="p-3 rounded-2xl bg-[#F8FAF8] border border-[#E4EBE6]">
                  <div className="text-[11px] font-bold text-[#4B6355] mb-1.5">
                    Nhân sự đã xếp trong ca này ({activeModalMeta.sh.members.length} người):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeModalMeta.sh.members.map((m) => (
                      <span
                        key={`${m.employee_id}-${m.position}`}
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${
                          m.employee_id === employeeId
                            ? 'bg-emerald-100 border-emerald-400 text-emerald-900 font-extrabold'
                            : 'bg-white border-gray-200 text-gray-700'
                        }`}
                      >
                        {m.employee_name} ({m.position === 'Thu ngân' ? 'Thu ngân/KT' : m.position})
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Live Feedback Banner (Slot Full / Registered / Approved) */}
              {modalFeedback && (
                <div
                  className={`p-3 rounded-2xl border flex items-start gap-2.5 font-bold ${
                    modalFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : 'bg-rose-50 border-rose-300 text-rose-800'
                  }`}
                >
                  {modalFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <span>{modalFeedback.text}</span>
                </div>
              )}

              {/* Current Status or Registration Form */}
              {activeModalMeta.isApproved ? (
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 flex items-center gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <div>
                    <div className="font-extrabold text-sm">Đăng Ký Thành Công!</div>
                    <div className="text-[11.5px] text-emerald-800">
                      Quản lý đã duyệt và bạn đã có tên trong lịch làm Ca {selectedCell.shiftName} ngày{' '}
                      {formatShortDate(selectedCell.date)}.
                    </div>
                  </div>
                </div>
              ) : activeModalMeta.isPending ? (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 flex items-center gap-2.5">
                  <Clock className="w-5 h-5 text-amber-600 shrink-0" />
                  <div>
                    <div className="font-extrabold text-sm">Đã đăng ký • Đang chờ Quản lý duyệt</div>
                    <div className="text-[11.5px] text-amber-800">
                      Yêu cầu đăng ký Ca {selectedCell.shiftName} ngày {formatShortDate(selectedCell.date)} đã được
                      chuyển sang Quản lý. Sau khi Quản lý duyệt, trạng thái sẽ cập nhật thành{' '}
                      <strong>Đăng Ký Thành Công</strong>.
                    </div>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleConfirmRegister} className="space-y-3">
                  {activeModalMeta.isSlotFull && !modalFeedback && (
                    <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2 font-semibold">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <span>
                        Vị trí <strong>{activeModalMeta.mySlot.label}</strong> hiện đã hết slot (
                        {activeModalMeta.mySlot.used}/{activeModalMeta.mySlot.max}). Nếu nhấn đăng ký, hệ thống sẽ kiểm
                        tra và thông báo chọn ca khác hoặc ngày khác.
                      </span>
                    </div>
                  )}

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Ghi chú gửi Quản lý</label>
                    <input
                      type="text"
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="Nhập ghi chú đăng ký ca..."
                      className="w-full px-3 py-2 rounded-xl border border-gray-300 focus:outline-none focus:border-[#0E6B3C]"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setSelectedCell(null)}
                      className="px-4 py-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 font-bold text-gray-700 cursor-pointer"
                    >
                      Đóng
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className={`px-4 py-2 rounded-xl font-extrabold text-white cursor-pointer transition-all active:scale-97 disabled:opacity-60 ${
                        activeModalMeta.isSlotFull
                          ? 'bg-rose-600 hover:bg-rose-700 shadow-xs'
                          : 'bv-btn-primary'
                      }`}
                    >
                      {submitting
                        ? 'Đang xử lý...'
                        : activeModalMeta.isSwapMode
                        ? 'Gửi yêu cầu đổi ca'
                        : 'Kiểm tra slot & Đăng ký ca này'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
