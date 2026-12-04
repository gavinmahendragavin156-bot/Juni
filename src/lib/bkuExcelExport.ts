import ExcelJS from 'exceljs';
import type { BosTransaction, SchoolDatabase } from '../types/school';
import { computePeriodSummary } from './bosAudit';
import { resolveArkasCodes } from './arkasExport';
import {
  formatHariTanggalIndo,
  formatShortDateIndo,
  formatTanggalIndo,
  getNamaBulan,
  todayIso,
} from './formatters';
import type { BosOfficialBookType } from './wordExport';

const RUPIAH_FMT = '_("Rp"* #,##0_);_("Rp"* (#,##0);_("Rp"* "-"_);_(@_)';
const RUPIAH_BLANK_ZERO_FMT = '_("Rp"* #,##0_);_("Rp"* (#,##0);"";_(@_)';

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FF1E293B' } },
  bottom: { style: 'thin', color: { argb: 'FF1E293B' } },
  left: { style: 'thin', color: { argb: 'FF1E293B' } },
  right: { style: 'thin', color: { argb: 'FF1E293B' } },
};

const BOOK_META: Record<
  BosOfficialBookType,
  { title: string; badge: string; sheetName: string; filePrefix: string }
> = {
  bku: {
    title: 'BUKU PEMBANTU KAS UMUM',
    badge: 'BKU',
    sheetName: 'BKU',
    filePrefix: 'BKU-Resmi',
  },
  bank: {
    title: 'BUKU PEMBANTU BANK',
    badge: 'BANK',
    sheetName: 'BUKU_BANK',
    filePrefix: 'Buku-Bank-Resmi',
  },
  tunai: {
    title: 'BUKU PEMBANTU KAS TUNAI',
    badge: 'TUNAI',
    sheetName: 'BUKU_TUNAI',
    filePrefix: 'Buku-Kas-Tunai-Resmi',
  },
  pajak: {
    title: 'BUKU PEMBANTU PAJAK',
    badge: 'PAJAK',
    sheetName: 'BUKU_PAJAK',
    filePrefix: 'Buku-Pajak-Resmi',
  },
};

export interface BkuExcelOptions {
  tahun?: number | 'semua';
  bulan?: number | 'semua';
  filterJenis?: 'Semua' | 'Penerimaan' | 'Pengeluaran' | 'Mutasi Kas';
  tanggalTutup?: string;
}

function populateBookWorksheet(
  wb: ExcelJS.Workbook,
  db: SchoolDatabase,
  bookType: BosOfficialBookType,
  options?: BkuExcelOptions,
  customSheetName?: string
): void {
  const filterTahun = options?.tahun ?? 'semua';
  const filterBulan = options?.bulan ?? 'semua';
  const filterJenis = options?.filterJenis ?? 'Semua';
  const closingIso = options?.tanggalTutup || todayIso();

  const meta = BOOK_META[bookType];
  const summary = computePeriodSummary(db.bosTransactions, filterTahun, filterBulan);

  const bulanText =
    filterBulan === 'semua' ? 'Januari - Desember' : getNamaBulan(filterBulan);
  const tahunText =
    filterTahun === 'semua' ? todayIso().slice(0, 4) : String(filterTahun);

  const prevMonthLabel =
    filterBulan !== 'semua'
      ? filterBulan === 1
        ? 'Saldo Tahun Sebelumnya'
        : `Saldo Bulan ${getNamaBulan(filterBulan - 1)}`
      : 'Saldo Awal Periode';

  const saldoAwalBuku =
    bookType === 'bku'
      ? summary.saldoAwalTotal
      : bookType === 'bank'
        ? summary.saldoAwalBank
        : bookType === 'tunai'
          ? summary.saldoAwalTunai
          : 0;

  let totalPenerimaanCol = saldoAwalBuku;
  let totalPengeluaranCol = 0;

  interface ExcelBookRow {
    tx: BosTransaction;
    tanggal: string;
    kodeKeg: string;
    kodeRek: string;
    noBukti: string;
    uraian: string;
    penerimaan: number;
    pengeluaran: number;
    saldo: number;
  }

  const lineRows: ExcelBookRow[] = [];

  if (bookType === 'bku') {
    summary.periodRows
      .filter((r) => filterJenis === 'Semua' || r.jenis === filterJenis)
      .forEach((r) => {
        const masuk = r.jenis === 'Penerimaan' ? r.nominal : 0;
        const keluar = r.jenis === 'Pengeluaran' ? r.nominal : 0;
        totalPenerimaanCol += masuk;
        totalPengeluaranCol += keluar;
        lineRows.push({
          tx: r,
          tanggal: formatShortDateIndo(r.tanggal),
          kodeKeg: r.kodeSubKomponen || resolveArkasCodes(r).kodeKegiatan || '-',
          kodeRek: r.kodeRekeningArkas || resolveArkasCodes(r).kodeRekening || '-',
          noBukti: r.noBukti,
          uraian: r.uraian,
          penerimaan: masuk,
          pengeluaran: keluar,
          saldo: r.saldoBerjalan,
        });
      });
  } else if (bookType === 'bank') {
    summary.periodRows
      .filter((r) => r.bankDebet > 0 || r.bankKredit > 0)
      .forEach((r) => {
        totalPenerimaanCol += r.bankDebet;
        totalPengeluaranCol += r.bankKredit;
        lineRows.push({
          tx: r,
          tanggal: formatShortDateIndo(r.tanggal),
          kodeKeg: r.kodeSubKomponen || r.kodeKegiatanArkas || '-',
          kodeRek: r.kodeRekeningArkas || '-',
          noBukti: r.noBukti,
          uraian: r.uraian,
          penerimaan: r.bankDebet,
          pengeluaran: r.bankKredit,
          saldo: r.saldoBankBerjalan,
        });
      });
  } else if (bookType === 'tunai') {
    summary.periodRows
      .filter((r) => r.tunaiDebet > 0 || r.tunaiKredit > 0)
      .forEach((r) => {
        totalPenerimaanCol += r.tunaiDebet;
        totalPengeluaranCol += r.tunaiKredit;
        lineRows.push({
          tx: r,
          tanggal: formatShortDateIndo(r.tanggal),
          kodeKeg: r.kodeSubKomponen || r.kodeKegiatanArkas || '-',
          kodeRek: r.kodeRekeningArkas || '-',
          noBukti: r.noBukti,
          uraian: r.uraian,
          penerimaan: r.tunaiDebet,
          pengeluaran: r.tunaiKredit,
          saldo: r.saldoTunaiBerjalan,
        });
      });
  } else {
    let runningTax = 0;
    summary.taxRows.forEach((r) => {
      const pungut = r.pajakNominal || 0;
      const setor = r.pajakStatus === 'Sudah Disetor' ? pungut : 0;
      runningTax += pungut - setor;
      totalPenerimaanCol += pungut;
      totalPengeluaranCol += setor;
      lineRows.push({
        tx: r,
        tanggal: formatShortDateIndo(r.tanggal),
        kodeKeg: r.kodeSubKomponen || r.kodeKegiatanArkas || '-',
        kodeRek: r.kodeRekeningArkas || '-',
        noBukti: r.noBukti,
        uraian: `${r.pajakJenis}: ${r.uraian}${r.ntpn ? ` (NTPN: ${r.ntpn})` : ''}`,
        penerimaan: pungut,
        pengeluaran: setor,
        saldo: runningTax,
      });
    });
  }

  const saldoAkhirBuku =
    bookType === 'bku'
      ? summary.saldoAkhirTotal
      : bookType === 'bank'
        ? summary.saldoAkhirBank
        : bookType === 'tunai'
          ? summary.saldoAkhirTunai
          : summary.totalPajakBelumSetor;

  const sheetTitle = (customSheetName || meta.sheetName).slice(0, 31);
  const ws = wb.addWorksheet(sheetTitle, {
    views: [{ showGridLines: true }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: {
        left: 0.4,
        right: 0.4,
        top: 0.5,
        bottom: 0.5,
        header: 0.2,
        footer: 0.2,
      },
    },
  });

  ws.columns = [
    { key: 'no', width: 6 },
    { key: 'tanggal', width: 13 },
    { key: 'kodeKeg', width: 15 },
    { key: 'kodeRek', width: 21 },
    { key: 'noBukti', width: 16 },
    { key: 'uraian', width: 44 },
    { key: 'penerimaan', width: 19 },
    { key: 'pengeluaran', width: 19 },
    { key: 'saldo', width: 19 },
  ];

  // Row 1: Judul Buku
  ws.mergeCells('A1:I1');
  const titleCell = ws.getCell('A1');
  titleCell.value = meta.title;
  titleCell.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF0F172A' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 20;

  // Row 2: Bulan & Tahun
  ws.mergeCells('A2:I2');
  const periodCell = ws.getCell('A2');
  periodCell.value = `BULAN: ${bulanText}   TAHUN: ${tahunText}`;
  periodCell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FF0F172A' } };
  periodCell.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(2).height = 18;

  // Rows 3-8: Identitas Sekolah + Box Badge di I3
  const desaKec =
    [db.profile.desa, db.profile.kecamatan].filter(Boolean).join(' / ') ||
    db.profile.alamat ||
    '-';

  const metaRows: Array<[string, string]> = [
    ['NPSN', db.profile.npsn || '-'],
    ['Nama Sekolah', db.profile.namaSekolah],
    ['Desa/Kecamatan', desaKec],
    ['Kabupaten', db.profile.kabupaten || '-'],
    ['Provinsi', db.profile.provinsi || '-'],
    ['Sumber Dana', 'BOSP Reguler'],
  ];

  metaRows.forEach(([label, val], idx) => {
    const rNum = 3 + idx;
    ws.mergeCells(`A${rNum}:B${rNum}`);
    ws.mergeCells(`C${rNum}:G${rNum}`);
    const lblCell = ws.getCell(`A${rNum}`);
    lblCell.value = label;
    lblCell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
    lblCell.alignment = { horizontal: 'left', vertical: 'middle' };

    const valCell = ws.getCell(`C${rNum}`);
    valCell.value = `: ${val}`;
    valCell.font = {
      name: 'Calibri',
      size: 10,
      bold: label === 'Nama Sekolah',
      color: { argb: 'FF0F172A' },
    };
    valCell.alignment = { horizontal: 'left', vertical: 'middle' };
    ws.getRow(rNum).height = 17;
  });

  // Top-right boxed badge [BKU] / [BANK] / [TUNAI] / [PAJAK]
  const badgeCell = ws.getCell('I3');
  badgeCell.value = meta.badge;
  badgeCell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F172A' } };
  badgeCell.alignment = { horizontal: 'center', vertical: 'middle' };
  badgeCell.border = THIN_BORDER;
  badgeCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };

  // Row 9: Spacer
  ws.getRow(9).height = 10;

  // Row 10: Header Tabel 9 Kolom
  const headers = [
    'NO.',
    'TANGGAL',
    'KODE KEGIATAN',
    'KODE REKENING',
    'NO. BUKTI',
    'URAIAN',
    'PENERIMAAN',
    'PENGELUARAN',
    'SALDO',
  ];
  const headerRow = ws.getRow(10);
  headerRow.height = 24;
  headers.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    cell.border = THIN_BORDER;
  });

  // Row 11: Nomor Indeks Kolom (1, 2, 3, 3, 4, 5, 6, 7, 8)
  const indexRow = ws.getRow(11);
  indexRow.height = 17;
  ['1', '2', '3', '3', '4', '5', '6', '7', '8'].forEach((n, i) => {
    const cell = indexRow.getCell(i + 1);
    cell.value = Number(n);
    cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF334155' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    cell.border = THIN_BORDER;
  });

  let currentRowNum = 12;

  // Row 12: Saldo Bulan Sebelumnya (untuk BKU, Bank, Tunai)
  if (bookType !== 'pajak') {
    const initRow = ws.getRow(currentRowNum);
    initRow.height = 19;
    for (let c = 1; c <= 9; c++) {
      const cell = initRow.getCell(c);
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
      cell.border = THIN_BORDER;
      cell.alignment = { vertical: 'middle' };
    }
    initRow.getCell(6).value = prevMonthLabel;
    initRow.getCell(6).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };

    initRow.getCell(7).value = saldoAwalBuku;
    initRow.getCell(7).numFmt = RUPIAH_FMT;
    initRow.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };

    initRow.getCell(8).value = 0;
    initRow.getCell(8).numFmt = RUPIAH_FMT;
    initRow.getCell(8).alignment = { horizontal: 'right', vertical: 'middle' };

    initRow.getCell(9).value = saldoAwalBuku;
    initRow.getCell(9).numFmt = RUPIAH_FMT;
    initRow.getCell(9).alignment = { horizontal: 'right', vertical: 'middle' };

    currentRowNum++;
  }

  const dataStartRow = 12;

  if (lineRows.length === 0) {
    const emptyRow = ws.getRow(currentRowNum);
    emptyRow.height = 24;
    for (let c = 1; c <= 9; c++) {
      emptyRow.getCell(c).border = THIN_BORDER;
    }
    ws.mergeCells(`A${currentRowNum}:I${currentRowNum}`);
    const emptyCell = ws.getCell(`A${currentRowNum}`);
    emptyCell.value = 'Belum ada transaksi pada periode yang dipilih.';
    emptyCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF64748B' } };
    emptyCell.alignment = { horizontal: 'center', vertical: 'middle' };
    currentRowNum++;
  } else {
    lineRows.forEach((r, idx) => {
      const row = ws.getRow(currentRowNum);
      const estimatedLines = Math.max(1, Math.ceil((r.uraian || '').length / 42));
      row.height = Math.max(19, estimatedLines * 15 + 4);

      for (let c = 1; c <= 9; c++) {
        const cell = row.getCell(c);
        cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
        cell.border = THIN_BORDER;
        cell.alignment = { vertical: 'middle' };
      }

      row.getCell(1).value = idx + 1;
      row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };

      row.getCell(2).value = r.tanggal;
      row.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };

      row.getCell(3).value = r.kodeKeg;
      row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };

      row.getCell(4).value = r.kodeRek;
      row.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };

      row.getCell(5).value = r.noBukti;
      row.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };

      row.getCell(6).value = r.uraian;
      row.getCell(6).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

      if (r.penerimaan > 0) {
        row.getCell(7).value = r.penerimaan;
        row.getCell(7).numFmt = RUPIAH_BLANK_ZERO_FMT;
        row.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
      }

      if (r.pengeluaran > 0) {
        row.getCell(8).value = r.pengeluaran;
        row.getCell(8).numFmt = RUPIAH_BLANK_ZERO_FMT;
        row.getCell(8).alignment = { horizontal: 'right', vertical: 'middle' };
      }

      row.getCell(9).value = r.saldo;
      row.getCell(9).numFmt = RUPIAH_FMT;
      row.getCell(9).alignment = { horizontal: 'right', vertical: 'middle' };
      row.getCell(9).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };

      currentRowNum++;
    });
  }

  const dataEndRow = currentRowNum - 1;

  // Baris JUMLAH
  const totalRow = ws.getRow(currentRowNum);
  totalRow.height = 21;
  for (let c = 1; c <= 9; c++) {
    const cell = totalRow.getCell(c);
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    cell.border = THIN_BORDER;
    cell.alignment = { vertical: 'middle' };
  }
  totalRow.getCell(6).value = 'JUMLAH';
  totalRow.getCell(6).alignment = { horizontal: 'center', vertical: 'middle' };

  totalRow.getCell(7).value =
    dataEndRow >= dataStartRow
      ? { formula: `SUM(G${dataStartRow}:G${dataEndRow})`, result: totalPenerimaanCol }
      : totalPenerimaanCol;
  totalRow.getCell(7).numFmt = RUPIAH_FMT;
  totalRow.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };

  totalRow.getCell(8).value =
    dataEndRow >= dataStartRow
      ? { formula: `SUM(H${dataStartRow}:H${dataEndRow})`, result: totalPengeluaranCol }
      : totalPengeluaranCol;
  totalRow.getCell(8).numFmt = RUPIAH_FMT;
  totalRow.getCell(8).alignment = { horizontal: 'right', vertical: 'middle' };

  totalRow.getCell(9).value = saldoAkhirBuku;
  totalRow.getCell(9).numFmt = RUPIAH_FMT;
  totalRow.getCell(9).alignment = { horizontal: 'right', vertical: 'middle' };

  currentRowNum += 2; // 1 blank spacer row

  // Kalimat Penutupan Buku
  ws.mergeCells(`A${currentRowNum}:I${currentRowNum}`);
  const closeSentence = ws.getCell(`A${currentRowNum}`);
  closeSentence.value = `Pada hari ini ${formatHariTanggalIndo(closingIso)} ${meta.title.replace(
    'BUKU PEMBANTU ',
    'Buku Pembantu '
  )} Ditutup dengan keadaan/posisi buku sebagai berikut :`;
  closeSentence.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
  ws.getRow(currentRowNum).height = 18;
  currentRowNum++;

  const addClosingLine = (label: string, amount: number | null, bold = false) => {
    ws.mergeCells(`A${currentRowNum}:D${currentRowNum}`);
    const lc = ws.getCell(`A${currentRowNum}`);
    lc.value = label;
    lc.font = { name: 'Calibri', size: 10, bold, color: { argb: 'FF0F172A' } };
    lc.alignment = { horizontal: 'left', vertical: 'middle' };

    if (amount !== null) {
      const ac = ws.getCell(`E${currentRowNum}`);
      ac.value = amount;
      ac.numFmt = RUPIAH_FMT;
      ac.font = { name: 'Calibri', size: 10, bold, color: { argb: 'FF0F172A' } };
      ac.alignment = { horizontal: 'right', vertical: 'middle' };
    }
    ws.getRow(currentRowNum).height = 17;
    currentRowNum++;
  };

  if (bookType === 'pajak') {
    addClosingLine('Total Pajak Dipungut', summary.totalPajakDipungut, true);
    addClosingLine('- Pajak Sudah Disetor (NTPN)', summary.totalPajakDisetor, false);
    addClosingLine('- Saldo Pajak Belum Disetor', summary.totalPajakBelumSetor, true);
  } else {
    addClosingLine(
      `Saldo ${meta.title.replace('BUKU PEMBANTU ', 'Buku Pembantu ')}`,
      saldoAkhirBuku,
      true
    );
    addClosingLine('Terdiri dari :', null, false);
    addClosingLine('- Saldo Bank', summary.saldoAkhirBank, false);
    addClosingLine('- Saldo Kas Tunai', summary.saldoAkhirTunai, false);
    addClosingLine('Jumlah', summary.saldoAkhirTotal, true);
  }

  currentRowNum += 2; // Spacer before signatures

  const kepsekNama = db.profile.kepalaSekolahNama || '....................';
  const kepsekNip = db.profile.kepalaSekolahNip || '';
  const bendaharaNama = db.profile.bendaharaBosNama || '....................';
  const bendaharaNip = db.profile.bendaharaBosNip || '';
  const kotaTtd = db.profile.kotaTandaTangan || db.profile.kabupaten || 'Tempat';

  // Signature Row 1
  ws.mergeCells(`B${currentRowNum}:D${currentRowNum}`);
  ws.getCell(`B${currentRowNum}`).value = 'Mengetahui';
  ws.getCell(`B${currentRowNum}`).font = { name: 'Calibri', size: 10 };
  ws.getCell(`B${currentRowNum}`).alignment = { horizontal: 'center' };

  ws.mergeCells(`F${currentRowNum}:H${currentRowNum}`);
  ws.getCell(`F${currentRowNum}`).value = `${kotaTtd}, ${formatTanggalIndo(closingIso)}`;
  ws.getCell(`F${currentRowNum}`).font = { name: 'Calibri', size: 10 };
  ws.getCell(`F${currentRowNum}`).alignment = { horizontal: 'center' };
  ws.getRow(currentRowNum).height = 17;
  currentRowNum++;

  // Signature Row 2 (Jabatan)
  ws.mergeCells(`B${currentRowNum}:D${currentRowNum}`);
  ws.getCell(`B${currentRowNum}`).value = 'Kepala Sekolah';
  ws.getCell(`B${currentRowNum}`).font = { name: 'Calibri', size: 10 };
  ws.getCell(`B${currentRowNum}`).alignment = { horizontal: 'center' };

  ws.mergeCells(`F${currentRowNum}:H${currentRowNum}`);
  ws.getCell(`F${currentRowNum}`).value = 'Bendahara';
  ws.getCell(`F${currentRowNum}`).font = { name: 'Calibri', size: 10 };
  ws.getCell(`F${currentRowNum}`).alignment = { horizontal: 'center' };
  ws.getRow(currentRowNum).height = 17;

  // 4 rows space for signatures/stamps
  currentRowNum += 4;

  // Signature Name Row
  ws.mergeCells(`B${currentRowNum}:D${currentRowNum}`);
  ws.getCell(`B${currentRowNum}`).value = kepsekNama;
  ws.getCell(`B${currentRowNum}`).font = { name: 'Calibri', size: 10, bold: true, underline: true };
  ws.getCell(`B${currentRowNum}`).alignment = { horizontal: 'center' };

  ws.mergeCells(`F${currentRowNum}:H${currentRowNum}`);
  ws.getCell(`F${currentRowNum}`).value = bendaharaNama;
  ws.getCell(`F${currentRowNum}`).font = { name: 'Calibri', size: 10, bold: true, underline: true };
  ws.getCell(`F${currentRowNum}`).alignment = { horizontal: 'center' };
  ws.getRow(currentRowNum).height = 18;
  currentRowNum++;

  // Signature NIP Row
  ws.mergeCells(`B${currentRowNum}:D${currentRowNum}`);
  ws.getCell(`B${currentRowNum}`).value = kepsekNip ? `NIP. ${kepsekNip}` : '';
  ws.getCell(`B${currentRowNum}`).font = { name: 'Calibri', size: 9.5 };
  ws.getCell(`B${currentRowNum}`).alignment = { horizontal: 'center' };

  ws.mergeCells(`F${currentRowNum}:H${currentRowNum}`);
  ws.getCell(`F${currentRowNum}`).value = bendaharaNip ? `NIP. ${bendaharaNip}` : '';
  ws.getCell(`F${currentRowNum}`).font = { name: 'Calibri', size: 9.5 };
  ws.getCell(`F${currentRowNum}`).alignment = { horizontal: 'center' };
  ws.getRow(currentRowNum).height = 16;
}

async function downloadWorkbook(wb: ExcelJS.Workbook, fileName: string): Promise<void> {
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function exportBosLedgerBookToExcel(
  db: SchoolDatabase,
  bookType: BosOfficialBookType,
  options?: BkuExcelOptions
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = db.profile.namaSekolah || 'Administrasi Sekolah';
  wb.created = new Date();

  const filterTahun = options?.tahun ?? 'semua';
  const filterBulan = options?.bulan ?? 'semua';
  const bulanText =
    filterBulan === 'semua' ? 'Jan-Des' : getNamaBulan(filterBulan);
  const tahunText =
    filterTahun === 'semua' ? todayIso().slice(0, 4) : String(filterTahun);
  const periodeSlug = `${bulanText}-${tahunText}`.replace(/[^a-zA-Z0-9]+/g, '-');

  const tabName =
    bookType === 'bku' && filterBulan !== 'semua'
      ? getNamaBulan(filterBulan)
      : BOOK_META[bookType].sheetName;

  populateBookWorksheet(wb, db, bookType, options, tabName);

  const slugSekolah = (db.profile.namaSekolah || 'Sekolah').replace(/[^a-zA-Z0-9]+/g, '-');
  await downloadWorkbook(
    wb,
    `${BOOK_META[bookType].filePrefix}-${slugSekolah}-${periodeSlug}.xlsx`
  );
}

export async function exportAllBosBooksToExcel(
  db: SchoolDatabase,
  options?: BkuExcelOptions
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = db.profile.namaSekolah || 'Administrasi Sekolah';
  wb.created = new Date();

  populateBookWorksheet(wb, db, 'bku', options, 'BKU');
  populateBookWorksheet(wb, db, 'bank', options, 'BUKU_BANK');
  populateBookWorksheet(wb, db, 'tunai', options, 'BUKU_TUNAI');
  populateBookWorksheet(wb, db, 'pajak', options, 'BUKU_PAJAK');

  const filterTahun = options?.tahun ?? 'semua';
  const filterBulan = options?.bulan ?? 'semua';
  const bulanText =
    filterBulan === 'semua' ? 'Jan-Des' : getNamaBulan(filterBulan);
  const tahunText =
    filterTahun === 'semua' ? todayIso().slice(0, 4) : String(filterTahun);
  const periodeSlug = `${bulanText}-${tahunText}`.replace(/[^a-zA-Z0-9]+/g, '-');
  const slugSekolah = (db.profile.namaSekolah || 'Sekolah').replace(/[^a-zA-Z0-9]+/g, '-');

  await downloadWorkbook(wb, `Pembukuan-BOS-4-Buku-${slugSekolah}-${periodeSlug}.xlsx`);
}
