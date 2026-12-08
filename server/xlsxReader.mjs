import fs from 'fs';
import zlib from 'zlib';

function decodeXml(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

function colToIdx(colStr) {
  let idx = 0;
  for (let i = 0; i < colStr.length; i++) {
    idx = idx * 26 + (colStr.charCodeAt(i) - 64);
  }
  return idx - 1;
}

/**
 * Pure Node.js ZIP reader using built-in zlib (zero external dependencies).
 * Reads EOCD -> Central Directory -> extracts files into a Map<entryName, Buffer>.
 */
function unzipBuffer(buf) {
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65558); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) throw new Error('Invalid ZIP/XLSX file: EOCD not found');

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);

  const entries = new Map();
  let ptr = cdOffset;
  for (let i = 0; i < totalEntries; i++) {
    if (buf.readUInt32LE(ptr) !== 0x02014b50) break;
    const method = buf.readUInt16LE(ptr + 10);
    const compSize = buf.readUInt32LE(ptr + 20);
    const nameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commentLen = buf.readUInt16LE(ptr + 32);
    const localHeaderOffset = buf.readUInt32LE(ptr + 42);
    const entryName = buf.subarray(ptr + 46, ptr + 46 + nameLen).toString('utf8').replace(/\\/g, '/');

    const localNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const compData = buf.subarray(dataStart, dataStart + compSize);

    if (!entryName.endsWith('/')) {
      if (method === 0) {
        entries.set(entryName, compData);
      } else if (method === 8) {
        entries.set(entryName, zlib.inflateRawSync(compData));
      }
    }
    ptr += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

export function readXlsxSheets(xlsxFilePath) {
  const buf = fs.readFileSync(xlsxFilePath);
  const files = unzipBuffer(buf);

  const getText = (p) => (files.has(p) ? files.get(p).toString('utf8') : null);
  const wbXml = getText('xl/workbook.xml');
  const relsXml = getText('xl/_rels/workbook.xml.rels');
  if (!wbXml || !relsXml) throw new Error(`Missing workbook XML in ${xlsxFilePath}`);

  const sharedStrings = [];
  const ssXml = getText('xl/sharedStrings.xml');
  if (ssXml) {
    const siMatches = ssXml.match(/<(?:x:)?si[\s>][\s\S]*?<\/(?:x:)?si>/g) || [];
    for (const si of siMatches) {
      const tMatches = si.match(/<(?:x:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:x:)?t>/g) || [];
      const text = tMatches
        .map((t) => decodeXml(t.replace(/<(?:x:)?t(?:\s[^>]*)?>|<\/(?:x:)?t>/g, '')))
        .join('');
      sharedStrings.push(text);
    }
  }

  const relMap = {};
  const relMatches = relsXml.match(/<(?:[\w]+:)?Relationship\s+[^>]*?\/?>/g) || [];
  for (const r of relMatches) {
    const idM = r.match(/Id="([^"]+)"/);
    const targetM = r.match(/Target="([^"]+)"/);
    if (idM && targetM) {
      let target = targetM[1].replace(/^\//, '');
      if (!target.startsWith('xl/')) target = `xl/${target}`;
      relMap[idM[1]] = target;
    }
  }

  const sheets = {};
  const sheetMatches = wbXml.match(/<(?:x:)?sheet\s+[^>]*?\/?>/g) || [];
  for (const s of sheetMatches) {
    const nameM = s.match(/name="([^"]+)"/);
    const rIdM = s.match(/r:id="([^"]+)"/);
    if (!nameM || !rIdM) continue;
    const name = decodeXml(nameM[1]);
    const target = relMap[rIdM[1]];
    const xml = getText(target);
    if (!xml) continue;

    const rows = [];
    const rowMatches = xml.match(/<(?:x:)?row[\s>][\s\S]*?<\/(?:x:)?row>/g) || [];
    for (const rowXml of rowMatches) {
      const rowObj = [];
      const cellMatches = rowXml.match(/<(?:x:)?c\s+[^>]*?(?:\/>|>[\s\S]*?<\/(?:x:)?c>)/g) || [];
      for (const cXml of cellMatches) {
        const refM = cXml.match(/\br="([A-Z]+)\d+"/);
        const typeM = cXml.match(/\bt="([^"]+)"/);
        const colIdx = refM ? colToIdx(refM[1]) : rowObj.length;
        const t = typeM ? typeM[1] : '';
        let val = '';
        if (t === 'inlineStr') {
          const isM = cXml.match(/<(?:x:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:x:)?t>/g) || [];
          val = isM.map((x) => decodeXml(x.replace(/<(?:x:)?t(?:\s[^>]*)?>|<\/(?:x:)?t>/g, ''))).join('');
        } else {
          const vM = cXml.match(/<(?:x:)?v>([\s\S]*?)<\/(?:x:)?v>/);
          if (vM) {
            const raw = decodeXml(vM[1]);
            if (t === 's') val = sharedStrings[Number(raw)] ?? raw;
            else if (t === 'b') val = raw === '1';
            else if (t === 'str' || t === 'e') val = raw;
            else {
              const num = Number(raw);
              val = Number.isNaN(num) ? raw : num;
            }
          }
        }
        rowObj[colIdx] = val;
      }
      rows.push(rowObj.map((v) => (v === undefined ? '' : v)));
    }
    sheets[name] = rows;
  }
  return sheets;
}

export function excelSerialToDate(serial) {
  if (typeof serial !== 'number' || Number.isNaN(serial)) return String(serial || '');
  const utcDays = Math.floor(serial - 25569);
  const ms = utcDays * 86400 * 1000;
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function excelSerialToDateTime(serial) {
  if (typeof serial !== 'number' || Number.isNaN(serial)) return String(serial || '');
  const utcDays = Math.floor(serial - 25569);
  const frac = serial - Math.floor(serial);
  const totalSec = Math.round(frac * 86400);
  const d = new Date((utcDays * 86400 + totalSec) * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

export function excelTimeToHHMM(frac) {
  if (typeof frac !== 'number' || Number.isNaN(frac)) return String(frac || '');
  const totalMin = Math.round(frac * 24 * 60);
  const hh = Math.floor(totalMin / 60) % 24;
  const mm = totalMin % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
