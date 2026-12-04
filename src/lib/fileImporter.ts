import * as XLSX from 'xlsx';
import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { KelasLevel, Student } from '../types/school';
import { todayIso } from './formatters';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ParsedTableSheet {
  name: string;
  headers: string[];
  rows: string[][];
}

export interface ParsedDocumentResult {
  fileName: string;
  fileKind: 'excel' | 'word' | 'pdf';
  sheets: ParsedTableSheet[];
  rawText: string;
  pageOrSheetSummary: string;
}

export const STUDENT_IMPORT_FIELDS: Array<{
  key: string;
  label: string;
  aliases: string[];
}> = [
  {
    key: 'nama',
    label: 'Nama Siswa (Wajib)',
    aliases: ['nama lengkap', 'nama siswa', 'nama peserta didik', 'peserta didik', 'nama'],
  },
  { key: 'nis', label: 'NIS', aliases: ['nis / nisn', 'no induk', 'nis'] },
  { key: 'nisn', label: 'NISN', aliases: ['nisn'] },
  {
    key: 'jenisKelamin',
    label: 'L/P (Jenis Kelamin)',
    aliases: ['jenis kelamin', 'l/p', 'kelamin', 'jk', 'gender'],
  },
  { key: 'kelas', label: 'Kelas (1-6)', aliases: ['kelas', 'rombel', 'kls', 'tingkat'] },
  {
    key: 'tempatLahir',
    label: 'Tempat Lahir / TTL',
    aliases: ['tempat, tgl lahir', 'tempat, tanggal lahir', 'tempat lahir', 'tmp lahir', 'ttl'],
  },
  {
    key: 'tanggalLahir',
    label: 'Tanggal Lahir',
    aliases: ['tanggal lahir', 'tgl lahir'],
  },
  { key: 'agama', label: 'Agama', aliases: ['agama'] },
  { key: 'alamat', label: 'Alamat', aliases: ['alamat lengkap', 'alamat', 'dusun', 'desa'] },
  {
    key: 'namaOrtu',
    label: 'Nama Orang Tua / Wali',
    aliases: ['orang tua / wali', 'orang tua/wali', 'orang tua', 'nama wali', 'wali', 'nama ayah', 'nama ibu', 'ortu'],
  },
  { key: 'noHpOrtu', label: 'No. HP Orang Tua', aliases: ['no hp', 'no. hp', 'hp', 'telepon', 'telp', 'wa'] },
  { key: 'status', label: 'Status Siswa', aliases: ['status siswa', 'status'] },
];

const BULAN_MAP: Record<string, string> = {
  januari: '01',
  jan: '01',
  februari: '02',
  feb: '02',
  pebruari: '02',
  maret: '03',
  mar: '03',
  april: '04',
  apr: '04',
  mei: '05',
  may: '05',
  juni: '06',
  jun: '06',
  juli: '07',
  jul: '07',
  agustus: '08',
  agu: '08',
  ags: '08',
  aug: '08',
  september: '09',
  sep: '09',
  sept: '09',
  oktober: '10',
  okt: '10',
  oct: '10',
  november: '11',
  nov: '11',
  desember: '12',
  des: '12',
  dec: '12',
};

function cleanOptionalText(raw: string): string {
  const s = raw.trim();
  if (!s || s === '-' || s === '—' || s === '–') return '';
  return s;
}

export function normalizeKelasValue(raw: string, fallback: KelasLevel = '1'): KelasLevel {
  const m = raw.match(/[1-6]/);
  return (m ? m[0] : fallback) as KelasLevel;
}

export function extractDefaultKelasFromText(text: string, fallback: KelasLevel = '1'): KelasLevel {
  const m = text.match(/\bkelas\s*([1-6])\b/i);
  return (m ? m[1] : fallback) as KelasLevel;
}

export function normalizeBirthDateValue(raw: string): string {
  const clean = cleanOptionalText(raw);
  if (!clean) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = clean.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (dmy) {
    const dd = dmy[1].padStart(2, '0');
    const mm = dmy[2].padStart(2, '0');
    return `${dmy[3]}-${mm}-${dd}`;
  }

  // e.g. "12 Mei 2016"
  const indo = clean.toLowerCase().match(/(\d{1,2})\s+([a-z]+)\s+(\d{4})/);
  if (indo) {
    const dd = indo[1].padStart(2, '0');
    const mm = BULAN_MAP[indo[2]];
    if (mm) return `${indo[3]}-${mm}-${dd}`;
  }

  return '';
}

function splitPlaceAndDate(rawPlace: string, rawDate: string): { tempatLahir: string; tanggalLahir: string } {
  const p = cleanOptionalText(rawPlace);
  const d = cleanOptionalText(rawDate);
  if (d) {
    return {
      tempatLahir: p || '-',
      tanggalLahir: normalizeBirthDateValue(d),
    };
  }
  if (!p) {
    return { tempatLahir: '-', tanggalLahir: '' };
  }
  // Check if place field contains "Tolitoli, 17/08/2019" or "Tolitoli, 12 Mei 2016"
  const commaIdx = p.indexOf(',');
  if (commaIdx > 0) {
    const left = p.slice(0, commaIdx).trim();
    const right = p.slice(commaIdx + 1).trim();
    const parsedDate = normalizeBirthDateValue(right);
    if (parsedDate) {
      return {
        tempatLahir: left || '-',
        tanggalLahir: parsedDate,
      };
    }
  }
  // If place cell itself is just a date
  const pureDate = normalizeBirthDateValue(p);
  if (pureDate) {
    return { tempatLahir: '-', tanggalLahir: pureDate };
  }
  return {
    tempatLahir: p,
    tanggalLahir: '',
  };
}

function splitNisAndNisn(rawNis: string, rawNisn: string): { nis: string; nisn: string } {
  const nisClean = cleanOptionalText(rawNis);
  const nisnClean = cleanOptionalText(rawNisn);
  if (!nisnClean && nisClean.includes('/')) {
    const parts = nisClean.split('/').map((s) => cleanOptionalText(s));
    return {
      nis: parts[0] || '',
      nisn: parts[1] || '',
    };
  }
  return { nis: nisClean, nisn: nisnClean };
}

function normalizeAgamaValue(raw: string): string {
  const lower = cleanOptionalText(raw).toLowerCase();
  if (!lower) return 'Islam';
  if (lower.includes('islam')) return 'Islam';
  if (lower.includes('kristen') || lower.includes('protestan')) return 'Kristen';
  if (lower.includes('katolik')) return 'Katolik';
  if (lower.includes('hindu')) return 'Hindu';
  if (lower.includes('buddha') || lower.includes('budha')) return 'Buddha';
  if (lower.includes('konghucu') || lower.includes('khonghucu')) return 'Konghucu';
  if (lower.includes('kepercayaan')) return 'Kepercayaan';
  return raw.trim();
}

function normalizeStudentStatus(raw: string): Student['status'] {
  const lower = cleanOptionalText(raw).toLowerCase();
  if (lower.includes('mutasi') || lower.includes('pindah') || lower.includes('keluar')) {
    return 'Mutasi Keluar';
  }
  if (lower.includes('lulus') || lower.includes('tamat')) {
    return 'Lulus';
  }
  return 'Aktif';
}

export function autoMapStudentColumns(headers: string[]): Record<string, number> {
  const mapping: Record<string, number> = {};
  headers.forEach((h, idx) => {
    const clean = h.toLowerCase().replace(/\s+/g, ' ').trim();
    if (!clean) return;
    for (const f of STUDENT_IMPORT_FIELDS) {
      if (mapping[f.key] !== undefined) continue;
      if (f.aliases.some((alias) => clean === alias || clean.includes(alias))) {
        mapping[f.key] = idx;
      }
    }
  });
  return mapping;
}

export function findBestStudentSheetIndex(sheets: ParsedTableSheet[]): number {
  if (sheets.length <= 1) return 0;
  let bestIdx = 0;
  let bestScore = -999;

  sheets.forEach((sh, idx) => {
    const map = autoMapStudentColumns(sh.headers);
    const joined = sh.headers.join(' ').toLowerCase();
    let score = 0;
    if (map.nama !== undefined) score += 12;
    if (map.nisn !== undefined) score += 6;
    if (map.nis !== undefined) score += 4;
    if (map.tempatLahir !== undefined || map.tanggalLahir !== undefined) score += 5;
    if (map.jenisKelamin !== undefined) score += 3;
    if (map.agama !== undefined) score += 2;
    if (map.status !== undefined) score += 2;
    if (map.namaOrtu !== undefined) score += 3;

    // Penalize summary/recapitulation tables (e.g. Kelas | L | P | Total | Islam | Kristen | Katolik...)
    if (
      map.nama === undefined &&
      (joined.includes('kristen') || joined.includes('katolik') || joined.includes('total'))
    ) {
      score -= 10;
    }

    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  });

  return bestIdx;
}

export function extractStudentsFromText(
  rawText: string,
  defaultKelas: KelasLevel = '1'
): ParsedTableSheet | null {
  const lines = rawText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return null;

  // 1) Try Key-Value blocks ("Nama: ...", "NISN: ...", "Kelas: ...")
  const kvBlocks: Array<Record<string, string>> = [];
  let currentBlock: Record<string, string> = {};
  for (const line of lines) {
    const kv = line.match(/^([A-Za-z0-9\s./()]+?)\s*:\s*(.+)$/);
    if (!kv) continue;
    const key = kv[1].toLowerCase().trim();
    const val = kv[2].trim();
    if (key.includes('nama siswa') || key === 'nama' || key === 'nama lengkap') {
      if (currentBlock.nama) {
        kvBlocks.push(currentBlock);
        currentBlock = {};
      }
      currentBlock.nama = val;
    } else if (key.includes('nisn')) {
      currentBlock.nisn = val;
    } else if (key === 'nis' || key.includes('no induk')) {
      currentBlock.nis = val;
    } else if (key.includes('kelamin') || key === 'jk' || key === 'l/p') {
      currentBlock.jk = val;
    } else if (key.includes('kelas') || key.includes('rombel')) {
      currentBlock.kelas = val;
    } else if (key.includes('tempat')) {
      currentBlock.tempat = val;
    } else if (key.includes('tanggal lahir') || key.includes('tgl lahir')) {
      currentBlock.tgl = val;
    } else if (key.includes('orang tua') || key.includes('wali') || key.includes('ortu')) {
      currentBlock.ortu = val;
    } else if (key.includes('alamat')) {
      currentBlock.alamat = val;
    } else if (key.includes('agama')) {
      currentBlock.agama = val;
    } else if (key.includes('hp') || key.includes('telp')) {
      currentBlock.hp = val;
    } else if (key.includes('status')) {
      currentBlock.status = val;
    }
  }
  if (currentBlock.nama) kvBlocks.push(currentBlock);

  if (kvBlocks.length >= 1 && kvBlocks.some((b) => b.nama && (b.nisn || b.nis || b.kelas || b.jk))) {
    return {
      name: 'Biodata Siswa Terdeteksi',
      headers: [
        'NIS',
        'NISN',
        'Nama Lengkap',
        'L/P',
        'Kelas',
        'Tempat Lahir',
        'Tanggal Lahir',
        'Agama',
        'Orang Tua/Wali',
        'Alamat',
        'No HP',
        'Status',
      ],
      rows: kvBlocks.map((b) => [
        b.nis || '',
        b.nisn || '',
        b.nama || '',
        b.jk || 'L',
        b.kelas || defaultKelas,
        b.tempat || '-',
        b.tgl || '',
        b.agama || 'Islam',
        b.ortu || '-',
        b.alamat || '-',
        b.hp || '-',
        b.status || 'Aktif',
      ]),
    };
  }

  // 2) Try numbered list lines ("1. Ahmad Fauzan - NISN 0123456789 - L - Kelas 4")
  const listRows: string[][] = [];
  for (const line of lines) {
    const m = line.match(/^\d{1,3}[.)]\s+(.+)$/);
    if (!m) continue;
    let body = m[1].trim();
    if (!body || /^(nama|nisn|no|daftar|sd\s+negeri|rekapitulasi)/i.test(body)) continue;

    let nisn = '';
    let nis = '';
    const nisnMatch = body.match(/\b(?:nisn\s*[:=-]?\s*)?(\d{10})\b/i);
    if (nisnMatch) {
      nisn = nisnMatch[1];
      body = body.replace(nisnMatch[0], ' ');
    }
    const nisMatch = body.match(/\bnis\s*[:=-]?\s*(\d{3,8})\b/i);
    if (nisMatch) {
      nis = nisMatch[1];
      body = body.replace(nisMatch[0], ' ');
    }

    let kelasStr: string = defaultKelas;
    const kelasMatch = body.match(/\b(?:kelas|kls)\s*[:=-]?\s*([1-6])\b/i);
    if (kelasMatch) {
      kelasStr = kelasMatch[1];
      body = body.replace(kelasMatch[0], ' ');
    }

    let jk = 'L';
    const jkMatch = body.match(/(?:\(|\b)(L|P|Laki-laki|Perempuan)(?:\)|\b)/i);
    if (jkMatch) {
      jk = jkMatch[1].toUpperCase().startsWith('P') ? 'P' : 'L';
      body = body.replace(jkMatch[0], ' ');
    }

    const cleanName = body
      .replace(/[-|;]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleanName.length >= 3 && /[a-zA-Z]/.test(cleanName)) {
      listRows.push([nis, nisn, cleanName, jk, kelasStr]);
    }
  }

  if (listRows.length >= 1) {
    return {
      name: 'Daftar Bernomor Terdeteksi',
      headers: ['NIS', 'NISN', 'Nama Siswa', 'L/P', 'Kelas'],
      rows: listRows,
    };
  }

  return null;
}

export function mapSheetToStudents(
  sheet: ParsedTableSheet,
  colMap: Record<string, number>,
  opts: { existingCount: number; defaultKelas: KelasLevel }
): Array<Omit<Student, 'id'>> {
  const cell = (row: string[], key: string) => {
    const idx = colMap[key];
    return idx !== undefined ? (row[idx] || '').trim() : '';
  };

  const results: Array<Omit<Student, 'id'>> = [];
  for (let i = 0; i < sheet.rows.length; i += 1) {
    const r = sheet.rows[i];
    const nama = cleanOptionalText(cell(r, 'nama'));
    if (!nama) continue;

    const lowerName = nama.toLowerCase();
    if (
      lowerName === 'nama' ||
      lowerName === 'nama lengkap' ||
      lowerName === 'nama siswa' ||
      lowerName === 'nama peserta didik' ||
      lowerName.startsWith('jumlah') ||
      lowerName.startsWith('total') ||
      lowerName.startsWith('mengetahui') ||
      lowerName.startsWith('kepala ')
    ) {
      continue;
    }

    const jkRaw = cell(r, 'jenisKelamin').toUpperCase();
    const jenisKelamin: 'L' | 'P' =
      jkRaw.startsWith('P') || jkRaw.includes('PEREMPUAN') || jkRaw.includes('WANITA') ? 'P' : 'L';
    const { nis, nisn } = splitNisAndNisn(cell(r, 'nis'), cell(r, 'nisn'));
    const { tempatLahir, tanggalLahir } = splitPlaceAndDate(
      cell(r, 'tempatLahir'),
      cell(r, 'tanggalLahir')
    );

    results.push({
      nis: nis || String(2600 + opts.existingCount + results.length + 1),
      nisn,
      nama,
      jenisKelamin,
      tempatLahir,
      tanggalLahir,
      agama: normalizeAgamaValue(cell(r, 'agama')),
      alamat: cleanOptionalText(cell(r, 'alamat')) || '-',
      namaOrtu: cleanOptionalText(cell(r, 'namaOrtu')) || '-',
      noHpOrtu: cleanOptionalText(cell(r, 'noHpOrtu')) || '-',
      kelas: normalizeKelasValue(cell(r, 'kelas'), opts.defaultKelas),
      status: normalizeStudentStatus(cell(r, 'status')),
      tanggalMasuk: todayIso(),
    });
  }
  return results;
}

function normalizeRowCells(row: unknown[], targetLen: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < targetLen; i += 1) {
    out.push(String(row[i] ?? '').trim());
  }
  return out;
}

function findBestHeaderRowIndex(rows: string[][]): number {
  const keywords = [
    'nama',
    'nis',
    'nisn',
    'kelas',
    'uraian',
    'nip',
    'barang',
    'kode',
    'jabatan',
    'l/p',
    'tempat',
    'agama',
    'status',
  ];
  const kwIdx = rows.findIndex((row) => {
    const joined = row.join(' ').toLowerCase();
    const hits = keywords.filter((kw) => joined.includes(kw)).length;
    return hits >= 2 || (hits === 1 && row.filter(Boolean).length >= 3);
  });
  if (kwIdx >= 0 && kwIdx < rows.length - 1) return kwIdx;

  const firstMulti = rows.findIndex((r) => r.filter(Boolean).length >= 3);
  return firstMulti >= 0 && firstMulti < rows.length - 1 ? firstMulti : 0;
}

async function parseExcelOrCsv(file: File, buf: ArrayBuffer): Promise<ParsedDocumentResult> {
  const wb = XLSX.read(buf, { type: 'array', cellDates: true });
  const sheets: ParsedTableSheet[] = [];
  const rawParts: string[] = [];

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
      raw: false,
    });

    const nonEmptyRows = matrix
      .filter((r) => Array.isArray(r) && r.some((c) => String(c ?? '').trim() !== ''))
      .map((r) => r.map((c) => String(c ?? '').trim()));
    if (nonEmptyRows.length === 0) continue;

    const headerIdx = findBestHeaderRowIndex(nonEmptyRows);
    const rawHeader = nonEmptyRows[headerIdx];
    const maxCols = Math.max(
      rawHeader.length,
      ...nonEmptyRows.slice(headerIdx + 1).map((r) => r.length)
    );
    const headers = normalizeRowCells(rawHeader, maxCols).map(
      (h, idx) => h || `Kolom ${idx + 1}`
    );
    const rows = nonEmptyRows
      .slice(headerIdx + 1)
      .map((r) => normalizeRowCells(r, maxCols))
      .filter((r) => r.some((cell) => cell !== ''));

    sheets.push({ name: sheetName, headers, rows });
    rawParts.push(
      `[Sheet: ${sheetName}]\n` +
        [headers.join(' | '), ...rows.map((r) => r.join(' | '))].join('\n')
    );
  }

  return {
    fileName: file.name,
    fileKind: 'excel',
    sheets,
    rawText: rawParts.join('\n\n'),
    pageOrSheetSummary: `${sheets.length} lembar kerja (${sheets.reduce((s, t) => s + t.rows.length, 0)} baris data)`,
  };
}

function parseLinesIntoTable(lines: string[], sheetName: string): ParsedTableSheet | null {
  const cleanLines = lines.map((l) => l.trim()).filter(Boolean);
  if (cleanLines.length < 2) return null;

  const splitBySep = (line: string): string[] => {
    if (line.includes('\t')) return line.split('\t').map((s) => s.trim());
    if (line.includes('|')) return line.split('|').map((s) => s.trim()).filter(Boolean);
    if (line.includes(';')) return line.split(';').map((s) => s.trim());
    return line.split(/\s{2,}/).map((s) => s.trim()).filter(Boolean);
  };

  const tokenized = cleanLines.map(splitBySep).filter((arr) => arr.length >= 2);
  if (tokenized.length < 2) return null;

  const headerIdx = findBestHeaderRowIndex(tokenized);
  const maxCols = Math.max(...tokenized.slice(headerIdx).map((r) => r.length));
  const headers = normalizeRowCells(tokenized[headerIdx], maxCols).map(
    (h, i) => h || `Kolom ${i + 1}`
  );
  const rows = tokenized.slice(headerIdx + 1).map((r) => normalizeRowCells(r, maxCols));
  return { name: sheetName, headers, rows };
}

async function parseWordDocx(file: File, buf: ArrayBuffer): Promise<ParsedDocumentResult> {
  const [htmlRes, textRes] = await Promise.all([
    mammoth.convertToHtml({ arrayBuffer: buf }),
    mammoth.extractRawText({ arrayBuffer: buf }),
  ]);

  const doc = new DOMParser().parseFromString(htmlRes.value, 'text/html');
  const tables = Array.from(doc.querySelectorAll('table'));
  const sheets: ParsedTableSheet[] = [];

  tables.forEach((tbl, idx) => {
    const trs = Array.from(tbl.querySelectorAll('tr'));
    const matrix = trs
      .map((tr) =>
        Array.from(tr.querySelectorAll('th, td')).map((cell) =>
          (cell.textContent || '').replace(/\s+/g, ' ').trim()
        )
      )
      .filter((r) => r.some((c) => c !== ''));

    if (matrix.length < 2) return;
    const headerIdx = findBestHeaderRowIndex(matrix);
    const maxCols = Math.max(...matrix.slice(headerIdx).map((r) => r.length));
    const headers = normalizeRowCells(matrix[headerIdx], maxCols).map(
      (h, i) => h || `Kolom ${i + 1}`
    );
    const rows = matrix.slice(headerIdx + 1).map((r) => normalizeRowCells(r, maxCols));
    if (rows.length > 0) {
      const joined = headers.join(' ').toLowerCase();
      const friendlyName =
        joined.includes('nama') && (joined.includes('nisn') || joined.includes('nis'))
          ? `Daftar Peserta Didik (Tabel ${idx + 1})`
          : joined.includes('total') && joined.includes('islam')
            ? `Rekapitulasi Siswa (Tabel ${idx + 1})`
            : `Tabel Word ${idx + 1}`;
      sheets.push({ name: friendlyName, headers, rows });
    }
  });

  const rawText = textRes.value.trim();
  if (sheets.length === 0 && rawText) {
    const fallbackSheet = parseLinesIntoTable(rawText.split('\n'), 'Teks Terstruktur Word');
    if (fallbackSheet) {
      sheets.push(fallbackSheet);
    } else {
      const studentSheet = extractStudentsFromText(rawText);
      if (studentSheet) sheets.push(studentSheet);
    }
  }

  return {
    fileName: file.name,
    fileKind: 'word',
    sheets,
    rawText,
    pageOrSheetSummary:
      sheets.length > 0
        ? `${sheets.length} tabel ditemukan (${sheets.reduce((s, t) => s + t.rows.length, 0)} baris)`
        : `${rawText.split('\n').filter(Boolean).length} baris teks dokumen`,
  };
}

interface RowSegment {
  text: string;
  xStart: number;
  xEnd: number;
  xCenter: number;
}

const PDF_HEADER_LABELS = [
  'no',
  'nama',
  'nama siswa',
  'nama peserta didik',
  'nis',
  'nisn',
  'l',
  'p',
  'l/p',
  'jk',
  'jenis kelamin',
  'tempat, tgl lahir',
  'tempat lahir',
  'tgl lahir',
  'tanggal lahir',
  'ttl',
  'agama',
  'kelas',
  'status',
  'total',
  'islam',
  'kristen',
  'katolik',
  'hindu',
  'buddha',
  'konghucu',
  'kepercayaan',
  'uraian',
  'kode',
  'nominal',
  'nip',
  'jabatan',
  'nama barang',
  'ruangan',
  'orang tua',
];

function isPdfTableHeaderRow(segments: RowSegment[]): boolean {
  if (segments.length < 3) return false;
  let matched = 0;
  for (const seg of segments) {
    const clean = seg.text.toLowerCase().replace(/\s+/g, ' ').trim();
    if (!clean || clean.length > 35) continue;
    // Do not mistake a data row containing a 10-digit NISN or birth date for a header
    if (/\d{6,}/.test(clean) || /\d{1,2}\/\d{1,2}\/\d{4}/.test(clean)) return false;
    if (PDF_HEADER_LABELS.some((lbl) => clean === lbl || clean.includes(lbl))) {
      matched += 1;
    }
  }
  return matched >= 3 || (matched >= 2 && segments.some((s) => /nama|kelas|uraian|nip|barang/i.test(s.text)));
}

function alignSegmentsToHeader(segments: RowSegment[], headerSegments: RowSegment[]): string[] {
  const numCols = headerSegments.length;
  if (segments.length === numCols) {
    return segments.map((s) => s.text);
  }
  const out = new Array<string>(numCols).fill('');
  for (const seg of segments) {
    let bestCol = 0;
    let bestDist = Infinity;
    for (let c = 0; c < numCols; c += 1) {
      const h = headerSegments[c];
      const dist = Math.min(Math.abs(seg.xStart - h.xStart), Math.abs(seg.xCenter - h.xCenter));
      if (dist < bestDist) {
        bestDist = dist;
        bestCol = c;
      }
    }
    out[bestCol] = out[bestCol] ? `${out[bestCol]} ${seg.text}` : seg.text;
  }
  return out;
}

async function parsePdfFile(file: File, buf: ArrayBuffer): Promise<ParsedDocumentResult> {
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buf) });
  const pdf = await loadingTask.promise;

  const pageLines: string[] = [];
  const allRows: RowSegment[][] = [];

  for (let p = 1; p <= pdf.numPages; p += 1) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();

    interface PositionedItem {
      str: string;
      x: number;
      width: number;
      y: number;
    }

    const items: PositionedItem[] = [];
    for (const raw of content.items) {
      if ('str' in raw && typeof raw.str === 'string' && raw.str.trim() !== '') {
        const tx = raw.transform;
        const w =
          'width' in raw && typeof raw.width === 'number' && raw.width > 0
            ? raw.width
            : raw.str.length * 4.5;
        items.push({
          str: raw.str.trim(),
          x: tx[4] ?? 0,
          width: w,
          y: Math.round(tx[5] ?? 0),
        });
      }
    }

    // Group into rows by Y coordinate tolerance (within 5 units)
    items.sort((a, b) => b.y - a.y || a.x - b.x);
    const rowsGrouped: PositionedItem[][] = [];
    for (const item of items) {
      const lastGroup = rowsGrouped[rowsGrouped.length - 1];
      if (!lastGroup || Math.abs(lastGroup[0].y - item.y) > 5) {
        rowsGrouped.push([item]);
      } else {
        lastGroup.push(item);
      }
    }

    for (const row of rowsGrouped) {
      row.sort((a, b) => a.x - b.x);
      const segments: RowSegment[] = [];
      let curText = '';
      let curStart = row[0]?.x ?? 0;
      let curEnd = row[0] ? row[0].x + row[0].width : 0;

      for (const item of row) {
        const gap = item.x - curEnd;
        if (curText && gap > 9) {
          segments.push({
            text: curText.trim(),
            xStart: curStart,
            xEnd: curEnd,
            xCenter: (curStart + curEnd) / 2,
          });
          curText = item.str;
          curStart = item.x;
          curEnd = item.x + item.width;
        } else {
          curText = curText ? `${curText} ${item.str}` : item.str;
          curEnd = Math.max(curEnd, item.x + item.width);
        }
      }
      if (curText.trim()) {
        segments.push({
          text: curText.trim(),
          xStart: curStart,
          xEnd: curEnd,
          xCenter: (curStart + curEnd) / 2,
        });
      }

      pageLines.push(segments.map((s) => s.text).join('  '));
      if (segments.length >= 1) {
        allRows.push(segments);
      }
    }
  }

  // Split PDF into separate tables whenever a distinct header row appears
  const sheets: ParsedTableSheet[] = [];
  let activeHeaderSegments: RowSegment[] | null = null;
  let activeRows: string[][] = [];

  const flushActiveTable = () => {
    if (!activeHeaderSegments || activeRows.length === 0) return;
    const headers = activeHeaderSegments.map((h, i) => h.text || `Kolom ${i + 1}`);
    const joined = headers.join(' ').toLowerCase();
    const tableIndex = sheets.length + 1;
    const name =
      joined.includes('nama') && (joined.includes('nisn') || joined.includes('nis'))
        ? `Daftar Peserta Didik (Tabel ${tableIndex})`
        : joined.includes('total') && joined.includes('islam')
          ? `Rekapitulasi Siswa (Tabel ${tableIndex})`
          : `Tabel Terdeteksi PDF ${tableIndex}`;
    sheets.push({ name, headers, rows: activeRows });
  };

  for (const rowSegs of allRows) {
    const rowLine = rowSegs.map((s) => s.text).join(' ').trim();

    if (isPdfTableHeaderRow(rowSegs)) {
      const headerSig = rowSegs.map((s) => s.text.toLowerCase()).join('|');
      const activeSig = activeHeaderSegments
        ? activeHeaderSegments.map((s) => s.text.toLowerCase()).join('|')
        : '';

      if (activeHeaderSegments && headerSig === activeSig) {
        // Repeated header on PDF page 2+: skip and continue adding rows to active table
        continue;
      }

      flushActiveTable();
      activeHeaderSegments = rowSegs;
      activeRows = [];
      continue;
    }

    if (!activeHeaderSegments) continue;

    // Stop current table on clear section headings or signature blocks
    if (
      rowSegs.length === 1 &&
      (/^[A-Z]\.\s+/.test(rowLine) ||
        /^mengetahui\b/i.test(rowLine) ||
        /^kepala\s+/i.test(rowLine) ||
        /^nip\./i.test(rowLine))
    ) {
      flushActiveTable();
      activeHeaderSegments = null;
      activeRows = [];
      continue;
    }

    if (rowSegs.length >= 2) {
      // Skip "TOTAL KESELURUHAN" summary footer rows inside student list
      if (/^total\s+keseluruhan/i.test(rowLine)) {
        flushActiveTable();
        activeHeaderSegments = null;
        activeRows = [];
        continue;
      }
      activeRows.push(alignSegmentsToHeader(rowSegs, activeHeaderSegments));
    }
  }
  flushActiveTable();

  const rawText = pageLines.join('\n').trim();
  if (sheets.length === 0 && rawText) {
    const studentSheet = extractStudentsFromText(rawText);
    if (studentSheet) sheets.push(studentSheet);
  }

  return {
    fileName: file.name,
    fileKind: 'pdf',
    sheets,
    rawText,
    pageOrSheetSummary: `${pdf.numPages} halaman PDF (${
      sheets.length > 0
        ? `${sheets.length} tabel · ${sheets.reduce((s, t) => s + t.rows.length, 0)} baris data`
        : `${pageLines.length} baris teks`
    })`,
  };
}

export async function parseUploadedFile(file: File): Promise<ParsedDocumentResult> {
  const lower = file.name.toLowerCase();
  const buf = await file.arrayBuffer();

  if (lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.csv')) {
    return parseExcelOrCsv(file, buf);
  }
  if (lower.endsWith('.docx')) {
    return parseWordDocx(file, buf);
  }
  if (lower.endsWith('.doc')) {
    throw new Error(
      'File Word berformat .doc lama belum bisa dibaca langsung. Simpan ulang file menjadi .docx atau .pdf terlebih dahulu.'
    );
  }
  if (lower.endsWith('.pdf')) {
    return parsePdfFile(file, buf);
  }
  throw new Error(
    'Format file belum didukung. Pilih file PDF (.pdf), Word (.docx), atau Excel (.xlsx, .xls, .csv).'
  );
}
