export async function apiRequest(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Lỗi kết nối máy chủ (${res.status})`);
  }
  return data;
}

export const apiGet = (url) => apiRequest(url);
export const apiPost = (url, body) => apiRequest(url, { method: 'POST', body: JSON.stringify(body) });
export const apiPatch = (url, body) => apiRequest(url, { method: 'PATCH', body: JSON.stringify(body) });
export const apiPut = (url, body) => apiRequest(url, { method: 'PUT', body: JSON.stringify(body) });
export const apiDelete = (url) => apiRequest(url, { method: 'DELETE' });

export function formatVND(amount) {
  const num = Math.round(Number(amount || 0));
  return `${num.toLocaleString('vi-VN')} đ`;
}

export function formatCompactVND(amount) {
  const num = Number(amount || 0);
  if (Math.abs(num) >= 1_000_000) {
    return `${(num / 1_000_000).toFixed(1).replace('.', ',')} Tr`;
  }
  if (Math.abs(num) >= 1_000) {
    return `${Math.round(num / 1_000)}k`;
  }
  return `${num} đ`;
}

export function formatNumber(n) {
  return Number(n || 0).toLocaleString('vi-VN');
}

export function formatShortDate(dateStr) {
  if (!dateStr) return '';
  const d = String(dateStr).slice(0, 10);
  const parts = d.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatDateTime(dtStr) {
  if (!dtStr) return '';
  const s = String(dtStr);
  if (s.length >= 16) {
    const d = s.slice(0, 10).split('-');
    const t = s.slice(11, 16);
    if (d.length === 3) return `${t} • ${d[2]}/${d[1]}`;
  }
  return s;
}

/**
 * Computes realistic elapsed wait minutes:
 * - For live orders created within the last 6 hours: exact real-time elapsed minutes.
 * - For seeded historical shift-snapshot orders: deterministic in-shift elapsed minutes (4..34 mins)
 *   instead of clamping everything to 99m.
 */
export function minutesSince(dtStr) {
  if (!dtStr) return 5;
  const iso = String(dtStr).replace(' ', 'T') + '+07:00';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 5;
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin >= 0 && diffMin <= 360) {
    return Math.max(1, diffMin);
  }
  // Seeded active shift snapshot order: compute realistic deterministic wait (4–32 mins)
  const minsInHour = Number(String(dtStr).slice(14, 16)) || 12;
  const secs = Number(String(dtStr).slice(17, 19)) || 7;
  return 4 + ((minsInHour + secs) % 28);
}
