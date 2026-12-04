import * as XLSX from 'xlsx';
import type { RkasItem, RkasPendapatanInfo } from '../types/school';
import { ARKAS_COMPONENT_PRESETS } from './arkasExport';

export interface ParsedRkasResult {
  sheetName: string;
  pendapatan?: RkasPendapatanInfo;
  items: RkasItem[];
  warnings: string[];
}

function cleanText(v: unknown): string {
  return String(v ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseIndonesianMoney(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(0, Math.round(raw));
  }
  const str = cleanText(raw);
  if (!str || str === '-' || str === '—') return 0;
  // Remove currency symbols and spaces
  let cleaned = str.replace(/rp/gi, '').replace(/\s+/g, '');
  // Handle Indonesian thousand separators like "18,800,000" or "18.800.000"
  if (/^\d{1,3}([.,]\d{3})+$/.test(cleaned)) {
    cleaned = cleaned.replace(/[.,]/g, '');
  } else {
    cleaned = cleaned.replace(/\.(?=\d{3}(\D|$))/g, '').replace(/,(?=\d{3}(\D|$))/g, '');
    cleaned = cleaned.replace(/,/g, '.');
  }
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
}

function mapToBosComponent(
  standarSnp: string,
  kodeKegiatan: string,
  kodeRekening: string,
  kelompok: string,
  uraian: string
): string {
  const text = `${standarSnp} ${kelompok} ${uraian}`.toLowerCase();
  const rek = kodeRekening.replace(/\s+/g, '');
  const keg = kodeKegiatan.replace(/\s+/g, '');

  if (text.includes('perpustakaan') || text.includes('buku') || rek.startsWith('5.2.05')) {
    return 'Pengembangan Perpustakaan';
  }
  if (
    text.includes('honor') ||
    text.includes('jasa tenaga') ||
    text.includes('gaji') ||
    text.includes('insentif') ||
    rek.startsWith('5.1.02.02.01.0013') ||
    rek.startsWith('5.1.02.02.01.0026') ||
    keg.startsWith('07.12')
  ) {
    return 'Honorarium Guru/Tendik';
  }
  if (
    text.includes('listrik') ||
    text.includes('daya dan jasa') ||
    text.includes('internet') ||
    text.includes('air') ||
    text.includes('telepon') ||
    rek.startsWith('5.1.02.02.01.0061') ||
    keg.startsWith('06.07.01')
  ) {
    return 'Langganan Daya & Jasa';
  }
  if (
    text.includes('sarana') ||
    text.includes('prasarana') ||
    text.includes('pelihara') ||
    text.includes('rehab') ||
    text.includes('olahraga') ||
    text.includes('perlengkapan kantor') ||
    keg.startsWith('05.08')
  ) {
    return 'Pemeliharaan Sarpras';
  }
  if (
    text.includes('pembelajaran') ||
    text.includes('ekstrakurikuler') ||
    text.includes('ekskul') ||
    text.includes('pramuka') ||
    text.includes('pesantren') ||
    text.includes('o2sn') ||
    text.includes('lomba') ||
    text.includes('ppdb') ||
    text.includes('kkg') ||
    text.includes('kkks') ||
    text.includes('evaluasi') ||
    keg.startsWith('03.') ||
    keg.startsWith('04.')
  ) {
    return 'Kegiatan Pembelajaran & Ekskul';
  }
  return 'Administrasi Sekolah';
}

function isKodeRekeningFragmentOrFull(cells: string[]): { found: boolean; code: string } {
  const nonEmpty = cells.map(cleanText).filter(Boolean);
  if (nonEmpty.length === 0) return { found: false, code: '' };

  // Case 1: single cell like "5.1.02.02.01.0061" or "5 1 02 02 01 0061"
  if (nonEmpty.length === 1) {
    const c = nonEmpty[0];
    if (/^[45](\s*[.\s]\s*\d{1,4}){3,6}$/.test(c)) {
      return { found: true, code: c.replace(/\s+/g, '.') };
    }
    return { found: false, code: '' };
  }

  // Case 2: split across columns like ["5", "1", "02", "02", "01", "0026"]
  if (/^[45]$/.test(nonEmpty[0]) && nonEmpty.slice(1).every((x) => /^\d{1,4}$/.test(x))) {
    const padded = nonEmpty.map((part, idx) => {
      if (idx >= 2 && idx <= 4 && part.length === 1) return `0${part}`;
      if (idx === 5 && part.length < 4) return part.padStart(4, '0');
      return part;
    });
    return { found: true, code: padded.join('.') };
  }

  return { found: false, code: '' };
}

function isKodeKegiatan(text: string): boolean {
  return /^\d{2}\.\d{2}(\.\d{2})?$/.test(cleanText(text));
}

function isStandarSnpLabel(text: string): boolean {
  const lower = cleanText(text).toLowerCase();
  return (
    lower.startsWith('standar ') ||
    lower.startsWith('pengembangan ') ||
    lower.startsWith('pembiayaan ')
  );
}

function isPureCategoryHeading(uraian: string): boolean {
  const u = cleanText(uraian).toUpperCase();
  return (
    u === 'BELANJA LANGSUNG' ||
    u === 'BELANJA PEGAWAI' ||
    u === 'BELANJA PEGAWAI BOS' ||
    u === 'BELANJA BARANG DAN JASA' ||
    u === 'BELANJA MODAL' ||
    u === 'JUMLAH' ||
    u === 'TOTAL' ||
    u === 'TOTAL BELANJA' ||
    u.startsWith('JUMLAH ') ||
    u.startsWith('TOTAL ')
  );
}

interface ColumnLayout {
  headerRowEnd: number;
  rekCols: number[];
  programCols: number[];
  uraianCols: number[];
  volCol: number;
  satuanCol: number;
  hargaCol: number;
  jumlahCol: number;
  berkurangCol: number;
  bertambahCol: number;
  tahap1Col: number;
  tahap2Col: number;
}

function detectRkasColumnLayout(grid: string[][]): ColumnLayout | null {
  const maxScan = Math.min(grid.length, 25);
  let headerStart = -1;

  for (let r = 0; r < maxScan; r += 1) {
    const joined = grid[r].map(cleanText).join(' ').toLowerCase();
    if (
      (joined.includes('kode rekening') || joined.includes('rekening')) &&
      (joined.includes('uraian') || joined.includes('kegiatan'))
    ) {
      headerStart = r;
      break;
    }
    if (
      joined.includes('uraian') &&
      (joined.includes('volume') || joined.includes('satuan') || joined.includes('harga'))
    ) {
      headerStart = r;
      break;
    }
  }

  if (headerStart < 0) return null;

  const headerEnd = Math.min(grid.length - 1, headerStart + 2);
  const maxCols = Math.max(...grid.slice(headerStart, headerEnd + 1).map((r) => r.length));

  // Build combined header label per column across headerStart..headerEnd
  const colHeaders: string[] = [];
  for (let c = 0; c < maxCols; c += 1) {
    const parts: string[] = [];
    for (let r = headerStart; r <= headerEnd; r += 1) {
      const val = cleanText(grid[r]?.[c]);
      if (val && !/^\d{1,2}$/.test(val)) parts.push(val.toLowerCase());
    }
    colHeaders.push(parts.join(' '));
  }

  // Locate key columns
  const findCol = (predicate: (h: string, idx: number) => boolean) =>
    colHeaders.findIndex((h, idx) => predicate(h, idx));

  const uraianCol = findCol((h) => h.includes('uraian'));
  let volCol = findCol((h) => h === 'volume' || h.includes('volume') || h === 'vol');
  let satuanCol = findCol((h) => h.includes('satuan'));
  let hargaCol = findCol((h) => h.includes('harga'));
  let jumlahCol = findCol(
    (h) =>
      h.includes('jumlah bos') ||
      h.includes('jumlah anggaran') ||
      h.includes('pagu') ||
      (h.includes('jumlah') && !h.includes('rencana'))
  );
  const berkurangCol = findCol((h) => h.includes('berkurang'));
  const bertambahCol = findCol((h) => h.includes('bertambah'));
  let tahap1Col = findCol(
    (h) => h.includes('tahap i') && !h.includes('tahap ii') || h.includes('jan-jun') || h.includes('jan - jun')
  );
  let tahap2Col = findCol(
    (h) => h.includes('tahap ii') || h.includes('jul-des') || h.includes('juli-des')
  );

  // Refine sub-header row (headerStart + 1) because merged parent headers like "RENCANA PENARIKAN" or "RINCIAN PERHITUNGAN" often sit above Vol/Satuan/Harga/Tahap I/Tahap II
  for (let r = headerStart; r <= headerEnd; r += 1) {
    for (let c = 0; c < maxCols; c += 1) {
      const cell = cleanText(grid[r]?.[c]).toLowerCase();
      if (!cell) continue;
      if (volCol < 0 && (cell === 'volume' || cell === 'vol')) volCol = c;
      if (satuanCol < 0 && cell === 'satuan') satuanCol = c;
      if (hargaCol < 0 && (cell.includes('harga satuan') || cell === 'harga')) hargaCol = c;
      if (tahap1Col < 0 && (cell === 'tahap i' || cell.includes('jan-jun'))) tahap1Col = c;
      if (tahap2Col < 0 && (cell === 'tahap ii' || cell.includes('jul-des') || cell.includes('juli-des'))) {
        tahap2Col = c;
      }
    }
  }

  // Fallback relative positions around Vol/Satuan/Harga if header labels are merged strangely
  if (volCol >= 0) {
    if (satuanCol < 0) satuanCol = volCol + 1;
    if (hargaCol < 0) hargaCol = volCol + 2;
    if (jumlahCol < 0) jumlahCol = volCol + 3;
  }

  const programCol = findCol(
    (h) => h.includes('program kegiatan') || h.includes('snp') || h.includes('kode keg')
  );
  const rekStartCol = findCol((h) => h.includes('kode rekening') || h.includes('rekening'));

  const firstDetailCol = [volCol, satuanCol, hargaCol, jumlahCol].filter((x) => x >= 0).sort((a, b) => a - b)[0] ?? maxCols;

  const rekCols: number[] = [];
  if (rekStartCol >= 0) {
    const rekEnd = programCol > rekStartCol ? programCol - 1 : uraianCol > rekStartCol ? uraianCol - 1 : rekStartCol;
    for (let c = rekStartCol; c <= rekEnd; c += 1) rekCols.push(c);
  }

  const programCols: number[] = [];
  if (programCol >= 0) {
    const progEnd = uraianCol > programCol ? uraianCol - 1 : programCol;
    for (let c = programCol; c <= progEnd; c += 1) programCols.push(c);
  }

  const uraianCols: number[] = [];
  if (uraianCol >= 0) {
    const uEnd = firstDetailCol > uraianCol ? firstDetailCol - 1 : uraianCol;
    for (let c = uraianCol; c <= uEnd; c += 1) uraianCols.push(c);
  }

  // Check if there is a numeric column header row ("1 2 3 ... 11 12") right below headerEnd
  let actualEnd = headerEnd;
  if (headerEnd + 1 < grid.length) {
    const nextRowNums = grid[headerEnd + 1].map(cleanText).filter(Boolean);
    if (
      nextRowNums.length >= 3 &&
      nextRowNums.every((x) => /^\d{1,2}$/.test(x) || x.endsWith('%'))
    ) {
      actualEnd = headerEnd + 1;
    }
  }

  return {
    headerRowEnd: actualEnd,
    rekCols,
    programCols,
    uraianCols,
    volCol,
    satuanCol,
    hargaCol,
    jumlahCol,
    berkurangCol,
    bertambahCol,
    tahap1Col,
    tahap2Col,
  };
}

interface RawParsedCandidate {
  isParentLikely: boolean;
  hasExplicitRincian: boolean;
  rowIdx: number;
  standarSnp: string;
  kodeKegiatan: string;
  kodeRekening: string;
  kelompokBelanja: string;
  subKegiatan: string;
  uraian: string;
  volume: number;
  satuan: string;
  hargaSatuan: number;
  sebelumPerubahan: number;
  berkurang: number;
  bertambah: number;
  tahap1: number;
  tahap2: number;
  jumlahAnggaran: number;
}

function parseGridAsRkas(
  grid: string[][],
  sheetName: string,
  tahunAnggaran: string
): ParsedRkasResult | null {
  const layout = detectRkasColumnLayout(grid);
  if (!layout) return null;

  let pendapatan: RkasPendapatanInfo | undefined;
  let activeStandarSnp = '';
  let activeKodeKegiatan = '';
  let activeKodeRekening = '';
  let activeKelompokBelanja = '';
  let activeSubKegiatan = '';

  const candidates: RawParsedCandidate[] = [];

  for (let r = layout.headerRowEnd + 1; r < grid.length; r += 1) {
    const row = grid[r] || [];
    const rekCells = layout.rekCols.map((c) => row[c] || '');
    const rekInfo = isKodeRekeningFragmentOrFull(rekCells);

    const progTexts = layout.programCols.map((c) => cleanText(row[c])).filter(Boolean);
    const uraianParts = layout.uraianCols.map((c) => cleanText(row[c])).filter(Boolean);
    const uraian = uraianParts.join(' ');

    const volRaw = layout.volCol >= 0 ? cleanText(row[layout.volCol]) : '';
    const satuanRaw = layout.satuanCol >= 0 ? cleanText(row[layout.satuanCol]) : '';
    const hargaRaw = layout.hargaCol >= 0 ? cleanText(row[layout.hargaCol]) : '';

    const volNum = parseIndonesianMoney(volRaw);
    const hargaNum = parseIndonesianMoney(hargaRaw);
    const sebelumNum = layout.jumlahCol >= 0 ? parseIndonesianMoney(row[layout.jumlahCol]) : 0;
    const berkurangNum = layout.berkurangCol >= 0 ? parseIndonesianMoney(row[layout.berkurangCol]) : 0;
    const bertambahNum = layout.bertambahCol >= 0 ? parseIndonesianMoney(row[layout.bertambahCol]) : 0;
    const tahap1Num = layout.tahap1Col >= 0 ? parseIndonesianMoney(row[layout.tahap1Col]) : 0;
    const tahap2Num = layout.tahap2Col >= 0 ? parseIndonesianMoney(row[layout.tahap2Col]) : 0;

    // Detect PENDAPATAN row
    if (uraian.toLowerCase().includes('pendapatan dana bos')) {
      const totalPendapatan =
        tahap1Num + tahap2Num > 0
          ? tahap1Num + tahap2Num
          : Math.max(0, sebelumNum - berkurangNum + bertambahNum);
      pendapatan = {
        tahunAnggaran,
        uraian,
        volume: volNum,
        satuanHarga: hargaNum,
        jumlahTotal: totalPendapatan,
        tahap1: tahap1Num,
        tahap2: tahap2Num,
      };
      continue;
    }

    // Update active Standar SNP & Kode Kegiatan
    for (const p of progTexts) {
      if (isKodeKegiatan(p)) {
        activeKodeKegiatan = p;
      } else if (isStandarSnpLabel(p)) {
        activeStandarSnp = p;
      } else if (p.length > 3) {
        activeStandarSnp = p;
      }
    }

    // Update active Kode Rekening when a new parent account code appears
    if (rekInfo.found) {
      activeKodeRekening = rekInfo.code;
      if (uraian && !isPureCategoryHeading(uraian)) {
        activeKelompokBelanja = uraian;
        activeSubKegiatan = '';
      }
    } else if (!volRaw && !satuanRaw && !hargaRaw && uraian && !isPureCategoryHeading(uraian)) {
      // If it has a Kode Kegiatan like 03.03.16 or numbered heading like "3. ATK..." without volume/satuan/harga, treat as SubKegiatan / Kelompok context
      if (progTexts.some(isKodeKegiatan) || /^\d+\.\s+/.test(uraian)) {
        activeSubKegiatan = uraian;
      }
    }

    if (!uraian || isPureCategoryHeading(uraian)) continue;

    // Check if this row is a note-only line like "8 orang 11 X Kegiatan" (no money anywhere)
    const hasMoney =
      hargaNum > 0 ||
      sebelumNum > 0 ||
      tahap1Num > 0 ||
      tahap2Num > 0 ||
      berkurangNum > 0 ||
      bertambahNum > 0;
    if (!hasMoney) continue;

    const hasExplicitRincian =
      (volNum > 0 && (satuanRaw !== '' || hargaNum > 0)) ||
      /^[a-z]\.\s+|^-\s+/i.test(uraian);

    let effectiveTotal = 0;
    if (tahap1Num + tahap2Num > 0) {
      effectiveTotal = tahap1Num + tahap2Num;
    } else if (sebelumNum > 0 || berkurangNum > 0 || bertambahNum > 0) {
      effectiveTotal = Math.max(0, sebelumNum - berkurangNum + bertambahNum);
    } else if (volNum > 0 && hargaNum > 0) {
      effectiveTotal = volNum * hargaNum;
    }

    if (effectiveTotal <= 0) continue;

    const isParentLikely =
      !hasExplicitRincian &&
      (rekInfo.found ||
        progTexts.some(isStandarSnpLabel) ||
        (progTexts.some(isKodeKegiatan) && !volRaw && !hargaRaw) ||
        /^\d+\.\s+/.test(uraian));

    candidates.push({
      isParentLikely,
      hasExplicitRincian,
      rowIdx: r,
      standarSnp: activeStandarSnp || 'Standar Pengelolaan Sekolah',
      kodeKegiatan: activeKodeKegiatan || '06.05.01',
      kodeRekening: activeKodeRekening || '5.1.02.01.01.0024',
      kelompokBelanja: activeKelompokBelanja || activeStandarSnp || uraian,
      subKegiatan: activeSubKegiatan,
      uraian,
      volume: Math.max(1, volNum || 1),
      satuan: satuanRaw || 'Paket',
      hargaSatuan: hargaNum || Math.round(effectiveTotal / Math.max(1, volNum || 1)),
      sebelumPerubahan: sebelumNum || effectiveTotal,
      berkurang: berkurangNum,
      bertambah: bertambahNum,
      tahap1: tahap1Num || (tahap2Num === 0 ? Math.round(effectiveTotal / 2) : 0),
      tahap2: tahap2Num || (tahap1Num === 0 ? effectiveTotal - Math.round(effectiveTotal / 2) : 0),
      jumlahAnggaran: effectiveTotal,
    });
  }

  if (candidates.length === 0) return null;

  // Filter out parent summary rows that have child detail rows right after them with same kodeKegiatan/kodeRekening
  const leafCandidates = candidates.filter((cand, idx) => {
    if (!cand.isParentLikely) return true;
    const next = candidates[idx + 1];
    if (!next) return true;
    const sameContext =
      next.kodeRekening === cand.kodeRekening || next.kodeKegiatan === cand.kodeKegiatan;
    if (sameContext && (next.hasExplicitRincian || !next.isParentLikely)) {
      return false; // Skip parent subtotal row so children are not double-counted
    }
    return true;
  });

  const items: RkasItem[] = leafCandidates.map((c, idx) => {
    const komp = mapToBosComponent(
      c.standarSnp,
      c.kodeKegiatan,
      c.kodeRekening,
      c.kelompokBelanja,
      c.uraian
    );
    const preset = ARKAS_COMPONENT_PRESETS.find((p) => p.komponen === komp);
    return {
      id: `rkas-item-${Date.now().toString(36)}-${idx}`,
      tahunAnggaran,
      sumberDanaBos: 'BOSP Reguler',
      komponen: komp,
      standarSnp: c.standarSnp,
      kelompokBelanja: c.kelompokBelanja,
      subKegiatan: c.subKegiatan || undefined,
      kodeKegiatanArkas: c.kodeKegiatan || preset?.kodeKegiatanArkas || '06.05.01',
      kodeRekeningArkas: c.kodeRekening || preset?.kodeRekeningArkas || '5.1.02.01.01.0024',
      uraian: c.uraian,
      volume: c.volume,
      satuan: c.satuan,
      hargaSatuan: c.hargaSatuan,
      jumlahAnggaran: c.jumlahAnggaran,
      paguSebelumPerubahan: c.sebelumPerubahan,
      berkurang: c.berkurang,
      bertambah: c.bertambah,
      paguTahap1: c.tahap1,
      paguTahap2: c.tahap2,
      urutan: idx + 1,
    };
  });

  const warnings: string[] = [];
  if (items.length === 0) {
    warnings.push('Tidak ditemukan rincian belanja RKAS pada sheet ini.');
  }

  return {
    sheetName,
    pendapatan,
    items,
    warnings,
  };
}

function normalizeSpreadsheetGrid(ws: XLSX.WorkSheet): string[][] {
  const ref = ws['!ref'];
  if (!ref) return [];
  const range = XLSX.utils.decode_range(ref);
  const grid: string[][] = Array.from({ length: range.e.r + 1 }, () =>
    Array.from({ length: range.e.c + 1 }, () => '')
  );

  for (let r = range.s.r; r <= range.e.r; r += 1) {
    for (let c = range.s.c; c <= range.e.c; c += 1) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = ws[addr];
      if (!cell) continue;
      // Preserve formatted display string if numeric or code, else raw value
      const formatted = cell.w !== undefined ? String(cell.w) : String(cell.v ?? '');
      grid[r][c] = formatted;
    }
  }

  return grid;
}

export async function parseRkasUploadedFile(
  file: File,
  tahunAnggaran: string
): Promise<ParsedRkasResult> {
  const lowerName = file.name.toLowerCase();

  // Direct Excel reading preserves merged column positions & split Kode Rekening columns
  if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls') || lowerName.endsWith('.csv')) {
    const buffer = await file.arrayBuffer();
    const wb = XLSX.read(buffer, { type: 'array' });

    let bestResult: ParsedRkasResult | null = null;
    for (const sheetName of wb.SheetNames) {
      const ws = wb.Sheets[sheetName];
      if (!ws) continue;
      const grid = normalizeSpreadsheetGrid(ws);
      const parsed = parseGridAsRkas(grid, sheetName, tahunAnggaran);
      if (parsed && (!bestResult || parsed.items.length > bestResult.items.length)) {
        bestResult = parsed;
      }
    }

    if (bestResult && bestResult.items.length > 0) {
      return bestResult;
    }
  }

  // Fallback to generic Word / PDF / Spreadsheet table extractor
  const { parseUploadedFile } = await import('./fileImporter');
  const generic = await parseUploadedFile(file);
  for (const sheet of generic.sheets) {
    const grid = [sheet.headers, ...sheet.rows];
    const asRkas = parseGridAsRkas(grid, sheet.name, tahunAnggaran);
    if (asRkas && asRkas.items.length > 0) {
      return asRkas;
    }
  }

  // Flat fallback mapping if headers are simpler (Uraian, Jumlah, dll.)
  const firstSheet = generic.sheets[0];
  if (!firstSheet || firstSheet.rows.length === 0) {
    throw new Error('Tidak ditemukan tabel RKAS di dalam berkas tersebut.');
  }

  const headers = firstSheet.headers.map((h) => h.toLowerCase());
  const idxUraian = headers.findIndex(
    (h) => h.includes('uraian') || h.includes('kegiatan') || h.includes('barang') || h.includes('nama')
  );
  const idxKomponen = headers.findIndex((h) => h.includes('komponen') || h.includes('standar'));
  const idxKodeKeg = headers.findIndex((h) => h.includes('kode keg') || h.includes('keg'));
  const idxKodeRek = headers.findIndex((h) => h.includes('rekening') || h.includes('rek'));
  const idxVol = headers.findIndex((h) => h.includes('vol') || h.includes('qty'));
  const idxSat = headers.findIndex((h) => h.includes('satuan') || h.includes('unit'));
  const idxHarga = headers.findIndex((h) => h.includes('harga'));
  const idxTotal = headers.findIndex(
    (h) => h.includes('jumlah') || h.includes('total') || h.includes('pagu') || h.includes('anggaran')
  );
  const idxT1 = headers.findIndex((h) => h.includes('tahap 1') || h.includes('tahap i'));
  const idxT2 = headers.findIndex((h) => h.includes('tahap 2') || h.includes('tahap ii'));

  const items: RkasItem[] = [];
  firstSheet.rows.forEach((row, idx) => {
    const uraian = cleanText(row[idxUraian >= 0 ? idxUraian : 0]);
    if (!uraian || isPureCategoryHeading(uraian)) return;
    const kodeKeg = idxKodeKeg >= 0 ? cleanText(row[idxKodeKeg]) : '';
    const kodeRek = idxKodeRek >= 0 ? cleanText(row[idxKodeRek]) : '';
    const standarSnp = idxKomponen >= 0 ? cleanText(row[idxKomponen]) : '';
    const vol = Math.max(1, parseIndonesianMoney(idxVol >= 0 ? row[idxVol] : '1') || 1);
    let total = parseIndonesianMoney(idxTotal >= 0 ? row[idxTotal] : '0');
    let harga = parseIndonesianMoney(idxHarga >= 0 ? row[idxHarga] : '0');
    const t1 = idxT1 >= 0 ? parseIndonesianMoney(row[idxT1]) : 0;
    const t2 = idxT2 >= 0 ? parseIndonesianMoney(row[idxT2]) : 0;
    if (total === 0 && t1 + t2 > 0) total = t1 + t2;
    if (total === 0 && harga > 0) total = harga * vol;
    if (harga === 0 && total > 0) harga = Math.round(total / vol);
    if (total <= 0) return;

    const komp = mapToBosComponent(standarSnp, kodeKeg, kodeRek, '', uraian);
    const preset = ARKAS_COMPONENT_PRESETS.find((p) => p.komponen === komp);

    items.push({
      id: `rkas-item-${Date.now().toString(36)}-${idx}`,
      tahunAnggaran,
      sumberDanaBos: 'BOSP Reguler',
      komponen: komp,
      standarSnp: standarSnp || komp,
      kelompokBelanja: standarSnp || komp,
      kodeKegiatanArkas: kodeKeg || preset?.kodeKegiatanArkas || '06.05.01',
      kodeRekeningArkas: kodeRek || preset?.kodeRekeningArkas || '5.1.02.01.01.0024',
      uraian,
      volume: vol,
      satuan: (idxSat >= 0 ? cleanText(row[idxSat]) : '') || preset?.satuanDefault || 'Paket',
      hargaSatuan: harga,
      jumlahAnggaran: total,
      paguTahap1: t1 || Math.round(total / 2),
      paguTahap2: t2 || total - Math.round(total / 2),
      urutan: idx + 1,
    });
  });

  if (items.length === 0) {
    throw new Error('Tidak ada item RKAS valid dengan nominal anggaran di file tersebut.');
  }

  return {
    sheetName: firstSheet.name,
    items,
    warnings: [],
  };
}
