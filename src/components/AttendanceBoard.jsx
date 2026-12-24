import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { apiGet, apiPost, formatShortDate } from '../lib/api';

export function formatWorkDuration(minutes) {
  const m = Math.max(0, Math.round(Number(minutes || 0)));
  if (m === 0) return '—';
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (h <= 0) return `${rem} phút`;
  return rem > 0 ? `${h}g ${rem}p` : `${h} giờ`;
}

// Compact live Check-in / Check-out pill rendered inside RoleShell header for all staff portals
export function HeaderAttendancePill({ employeeId, employeeName, employeeTitle, showToast }) {
  const [activeLog, setActiveLog] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadMine = async () => {
    if (!employeeId) return;
    try {
      const res = await apiGet(`/api/attendance?employee_id=${encodeURIComponent(employeeId)}`);
      setActiveLog(res.activeLog || null);
    } catch {
      // ignore transient errors
    }
  };

  useEffect(() => {
    loadMine();
    const timer = setInterval(loadMine, 20000);
    return () => clearInterval(timer);
  }, [employeeId]);

  if (!employeeId) return null;

  const handleToggle = async () => {
    setBusy(true);
    try {
      if (activeLog) {
        const res = await apiPost('/api/attendance/check-out', {
          employee_id: employeeId,
          log_id: activeLog.id,
        });
        setActiveLog(null);
        showToast &&
          showToast(
            `Đã Check-out Ca ${res.log.shift_name} lúc ${res.log.check_out_at.slice(11, 16)} (${formatWorkDuration(res.log.work_minutes)})!`
          );
      } else {
        const res = await apiPost('/api/attendance/check-in', {
          employee_id: employeeId,
          note: `Chấm công nhanh từ phân hệ ${employeeTitle || ''}`.trim(),
        });
        setActiveLog(res.log || null);
        showToast &&
          showToast(
            `Đã Check-in Ca ${res.log.shift_name} thành công cho ${employeeName || employeeId} lúc ${res.log.check_in_at.slice(11, 16)}!`
          );
      }
      window.dispatchEvent(new CustomEvent('bepviet:attendance-updated'));
    } catch (err) {
      showToast && showToast(err.message || 'Lỗi chấm công', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      disabled={busy}
      onClick={handleToggle}
      title={
        activeLog
          ? `Đang trực Ca ${activeLog.shift_name} từ ${activeLog.check_in_at.slice(11, 16)} — Nhấn để Check-out`
          : `Nhấn để Check-in vào ca cho ${employeeName || employeeId}`
      }
      className={`relative inline-flex items-center justify-center gap-1.5 h-8 w-8 @[860px]:w-auto @[860px]:px-3 rounded-full text-xs font-extrabold transition-all active:scale-95 cursor-pointer border shrink-0 whitespace-nowrap disabled:opacity-60 ${
        activeLog
          ? 'bg-amber-50 hover:bg-rose-50 border-amber-300 hover:border-rose-300 text-amber-900 hover:text-rose-700 shadow-2xs'
          : 'bg-emerald-50 hover:bg-[#0E6B3C] border-emerald-300 text-[#0B5B33] hover:text-white shadow-2xs'
      }`}
    >
      {activeLog ? (
        <>
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0 absolute top-0.5 right-0.5 @[860px]:static" />
          <span className="hidden @[1060px]:inline tabular-nums">
            Vào {activeLog.check_in_at.slice(11, 16)} •
          </span>
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden @[860px]:inline">Check-out</span>
        </>
      ) : (
        <>
          <LogIn className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden @[860px]:inline @[1060px]:hidden">Check-in</span>
          <span className="hidden @[1060px]:inline">Check-in ca</span>
        </>
      )}
    </button>
  );
}

// Full Attendance Check-in / Check-out Board (Personal mode for staff OR All-Team oversight for Manager / Owner)
export default function AttendanceBoard({
  mode = 'all', // 'all' | 'self'
  employeeId = '',
  employeeName = '',
  employeeTitle = '',
  allowSelfClock = true,
  showToast,
}) {
  const [logs, setLogs] = useState([]);
  const [activeLog, setActiveLog] = useState(null);
  const [summary, setSummary] = useState({ activeNowCount: 0, completedCount: 0, totalCount: 0 });
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const [selectedShift, setSelectedShift] = useState(() => (new Date().getHours() < 14 ? 'Sáng' : 'Tối'));
  const [noteInput, setNoteInput] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [shiftFilter, setShiftFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const loadAttendance = async () => {
    setLoading(true);
    try {
      const qs = mode === 'self' && employeeId ? `?employee_id=${encodeURIComponent(employeeId)}` : '';
      const res = await apiGet(`/api/attendance${qs}`);
      setLogs(res.logs || []);
      setSummary(res.summary || { activeNowCount: 0, completedCount: 0, totalCount: 0 });
      if (mode === 'self') {
        setActiveLog(res.activeLog || null);
      } else if (employeeId) {
        const mine = (res.logs || []).find((l) => l.employee_id === employeeId && l.status === 'Đang trong ca') || null;
        setActiveLog(mine);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAttendance();
    const onExternalUpdate = () => loadAttendance();
    window.addEventListener('bepviet:attendance-updated', onExternalUpdate);
    return () => window.removeEventListener('bepviet:attendance-updated', onExternalUpdate);
  }, [mode, employeeId]);

  const handleCheckIn = async () => {
    if (!employeeId) return;
    setBusy(true);
    try {
      const res = await apiPost('/api/attendance/check-in', {
        employee_id: employeeId,
        shift_name: selectedShift,
        note: noteInput.trim(),
      });
      setNoteInput('');
      await loadAttendance();
      window.dispatchEvent(new CustomEvent('bepviet:attendance-updated'));
      showToast &&
        showToast(
          `Đã Check-in Ca ${res.log.shift_name} cho ${employeeName || employeeId} lúc ${res.log.check_in_at.slice(11, 16)}!`
        );
    } catch (err) {
      showToast && showToast(err.message || 'Lỗi Check-in', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckOut = async (targetLog = null) => {
    const logObj = targetLog || activeLog;
    if (!logObj) return;
    setBusy(true);
    try {
      const res = await apiPost('/api/attendance/check-out', {
        employee_id: logObj.employee_id,
        log_id: logObj.id,
        note: noteInput.trim(),
      });
      setNoteInput('');
      await loadAttendance();
      window.dispatchEvent(new CustomEvent('bepviet:attendance-updated'));
      showToast &&
        showToast(
          `Đã Check-out Ca ${res.log.shift_name} (${res.log.employee_name}) — Thời lượng: ${formatWorkDuration(res.log.work_minutes)}!`
        );
    } catch (err) {
      showToast && showToast(err.message || 'Lỗi Check-out', 'error');
    } finally {
      setBusy(false);
    }
  };

  const filteredLogs = logs.filter((l) => {
    if (roleFilter !== 'ALL' && l.title !== roleFilter) return false;
    if (shiftFilter !== 'ALL' && l.shift_name !== shiftFilter) return false;
    if (statusFilter !== 'ALL' && l.status !== statusFilter) return false;
    return true;
  });

  const titleBadges = {
    'Quản lý': 'bg-indigo-50 text-indigo-800 border-indigo-200',
    'Thu ngân': 'bg-violet-50 text-violet-800 border-violet-200',
    'Bếp chính': 'bg-orange-50 text-orange-800 border-orange-200',
    'Bếp phụ': 'bg-amber-50 text-amber-800 border-amber-200',
    'Nhân viên': 'bg-sky-50 text-sky-800 border-sky-200',
    'Bảo vệ': 'bg-emerald-50 text-emerald-800 border-emerald-200',
    'Tạp vụ': 'bg-teal-50 text-teal-800 border-teal-200',
  };

  return (
    <div className="space-y-4">
      {/* Personal Check-in / Check-out Action Card */}
      {allowSelfClock && employeeId && (
        <div className="bv-card rounded-3xl p-4 sm:p-5 bg-gradient-to-br from-[#F4FBF7] to-white border border-emerald-200/80 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#0E6B3C] text-white flex items-center justify-center shadow-xs shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-sm sm:text-base text-[#113522]">
                  Chấm công Check-in / Check-out — {employeeName} ({employeeTitle})
                </h3>
                <p className="text-[11.5px] text-[#486353]">
                  {activeLog
                    ? `Đang trực Ca ${activeLog.shift_name} • Đã Check-in lúc ${activeLog.check_in_at}`
                    : 'Chọn ca làm việc và bấm Check-in khi bắt đầu nhận ca trực.'}
                </p>
              </div>
            </div>

            <span
              className={`px-3 py-1 rounded-full text-xs font-extrabold border ${
                activeLog
                  ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                  : 'bg-gray-100 text-gray-600 border-gray-200'
              }`}
            >
              {activeLog ? '● Đang trong ca trực' : '○ Chưa Check-in ca'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center text-xs">
            <div className="md:col-span-4 min-w-0">
              <select
                value={selectedShift}
                disabled={!!activeLog}
                onChange={(e) => setSelectedShift(e.target.value)}
                className="w-full px-2.5 py-2.5 rounded-xl border border-[#D4DDD7] bg-white font-bold text-[#143623] disabled:opacity-60"
              >
                <option value="Sáng">Ca Sáng (07:00 – 15:00)</option>
                <option value="Tối">Ca Tối (15:00 – 23:00)</option>
              </select>
            </div>
            <div className="md:col-span-4 min-w-0">
              <input
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder={
                  activeLog
                    ? 'Ghi chú bàn giao khi Check-out (tùy chọn)...'
                    : 'Ghi chú nhận ca (VD: Nhận đủ dụng cụ, trực bãi xe, dọn khu sảnh...)'
                }
                className="w-full px-3 py-2.5 rounded-xl border border-[#D4DDD7] bg-white text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
              />
            </div>
            <div className="md:col-span-4 min-w-0">
              {activeLog ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleCheckOut(activeLog)}
                  className="w-full py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shadow-sm cursor-pointer transition-all active:scale-97 disabled:opacity-60"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span>{busy ? 'Đang xử lý...' : 'Check-out Tan ca'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCheckIn}
                  className="bv-btn-primary w-full py-2.5 px-3 rounded-xl text-white font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  <LogIn className="w-4 h-4 shrink-0" />
                  <span>{busy ? 'Đang xử lý...' : 'Check-in Vào ca'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Summary KPIs (All-Team Mode) */}
      {mode === 'all' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="bv-kpi bg-gradient-to-br from-[#EEF8F2] to-white border border-emerald-200/80 rounded-2xl px-4 py-3 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white text-[#0E6B3C] flex items-center justify-center ring-1 ring-emerald-100 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11.5px] font-semibold text-[#486353]">Nhân sự đang trong ca</div>
              <div className="text-xl font-extrabold text-[#0B5B33] tabular-nums">{summary.activeNowCount} người</div>
              <div className="text-[11px] text-emerald-700">Đã Check-in, chưa tan ca</div>
            </div>
          </div>

          <div className="bv-kpi bg-gradient-to-br from-[#F4F3FF] to-white border border-indigo-200/80 rounded-2xl px-4 py-3 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white text-indigo-600 flex items-center justify-center ring-1 ring-indigo-100 shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11.5px] font-semibold text-indigo-900">Lượt ca đã hoàn thành</div>
              <div className="text-xl font-extrabold text-indigo-950 tabular-nums">{summary.completedCount} lượt</div>
              <div className="text-[11px] text-gray-500">Đã ghi nhận đủ giờ vào & giờ ra</div>
            </div>
          </div>

          <div className="bv-kpi bg-gradient-to-br from-[#FFF9ED] to-white border border-amber-200/80 rounded-2xl px-4 py-3 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white text-amber-600 flex items-center justify-center ring-1 ring-amber-100 shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11.5px] font-semibold text-[#7A5416]">Tổng bản ghi chấm công</div>
              <div className="text-xl font-extrabold text-[#113522] tabular-nums">{logs.length} lượt</div>
              <div className="text-[11px] text-gray-500">Đồng bộ Quản lý & Chủ quán</div>
            </div>
          </div>
        </div>
      )}

      {/* Attendance Table + Filters */}
      <div className="bv-card rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-extrabold text-sm sm:text-base text-[#113522]">
              {mode === 'self' ? 'Lịch sử Check-in / Check-out của bạn' : 'Bảng theo dõi Chấm công toàn quán'}
            </h3>
            <p className="text-[11px] text-gray-500">
              Ghi nhận giờ vào ca, giờ tan ca và tổng thời lượng làm việc thực tế
            </p>
          </div>
          <button
            type="button"
            onClick={loadAttendance}
            className="px-3 py-1.5 rounded-xl bg-white hover:bg-emerald-50 border border-gray-200 text-xs font-bold text-[#0B5B33] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>

        {mode === 'all' && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 pb-1 border-y border-gray-100 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              {['ALL', 'Quản lý', 'Thu ngân', 'Bếp chính', 'Bếp phụ', 'Nhân viên', 'Bảo vệ', 'Tạp vụ'].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer transition-colors ${
                    roleFilter === r
                      ? 'bg-[#0E6B3C] text-white border-[#0E6B3C]'
                      : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-emerald-50'
                  }`}
                >
                  {r === 'ALL' ? 'Tất cả vị trí' : r}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              {['ALL', 'Sáng', 'Tối'].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setShiftFilter(s)}
                  className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                    shiftFilter === s
                      ? 'bg-[#113522] text-white border-[#113522]'
                      : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  {s === 'ALL' ? 'Mọi ca' : `Ca ${s}`}
                </button>
              ))}
              {['ALL', 'Đang trong ca', 'Đã hoàn thành ca'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                    statusFilter === st
                      ? 'bg-amber-500 text-white border-amber-500'
                      : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  {st === 'ALL' ? 'Mọi trạng thái' : st}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-gray-500 border-b border-gray-200">
                <th className="py-2 pr-3 whitespace-nowrap">Mã</th>
                {mode === 'all' && <th className="py-2 pr-3 whitespace-nowrap">Nhân sự</th>}
                {mode === 'all' && <th className="py-2 pr-3 whitespace-nowrap">Vị trí</th>}
                <th className="py-2 pr-3 whitespace-nowrap">Ngày & Ca</th>
                <th className="py-2 pr-3 whitespace-nowrap">Check-in</th>
                <th className="py-2 pr-3 whitespace-nowrap">Check-out</th>
                <th className="py-2 pr-3 whitespace-nowrap">Thời lượng</th>
                <th className="py-2 pr-3 whitespace-nowrap">Trạng thái</th>
                <th className="py-2">Ghi chú</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={mode === 'all' ? 9 : 7} className="py-8 text-center text-gray-400">
                    Chưa có bản ghi chấm công nào khớp bộ lọc.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((l) => (
                  <tr key={l.id} className="hover:bg-emerald-50/35 transition-colors">
                    <td className="py-2.5 pr-3 font-mono font-bold text-gray-500 whitespace-nowrap">{l.id}</td>
                    {mode === 'all' && (
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <div className="font-bold text-[#143623]">{l.employee_name}</div>
                        <div className="text-[11px] text-gray-400 font-mono">{l.employee_id}</div>
                      </td>
                    )}
                    {mode === 'all' && (
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${titleBadges[l.title] || 'bg-gray-100 text-gray-700 border-gray-200'}`}>
                          {l.title}
                        </span>
                      </td>
                    )}
                    <td className="py-2.5 pr-3 whitespace-nowrap tabular-nums">
                      <span className="font-semibold">{formatShortDate(l.date)}</span> • Ca {l.shift_name}
                    </td>
                    <td className="py-2.5 pr-3 font-bold text-emerald-700 whitespace-nowrap tabular-nums">
                      {l.check_in_at?.slice(11, 16) || '—'}
                    </td>
                    <td className="py-2.5 pr-3 font-bold text-gray-700 whitespace-nowrap tabular-nums">
                      {l.check_out_at ? l.check_out_at.slice(11, 16) : '—'}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-[#113522] whitespace-nowrap tabular-nums">
                      {formatWorkDuration(l.work_minutes)}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-extrabold ${
                          l.status === 'Đang trong ca'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {l.status}
                      </span>
                    </td>
                    <td className="py-2.5 text-gray-600 max-w-[220px] truncate" title={l.note}>
                      {l.note || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
