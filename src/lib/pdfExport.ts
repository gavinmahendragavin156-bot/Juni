import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { ChangeLogEntry, SchoolDatabase } from '../types/school';
import { formatTanggalIndo, generateKopInfo } from './formatters';
import {
  APP_BUILD_STAGES,
  APP_COMPLETED_FEATURES,
  APP_IDENTITY_NOTES,
  APP_MISSING_FEATURES,
  buildDocumentationSummaryRows,
} from './appDocumentation';
import { resolveCreatorTtd } from './emptyTemplate';
import { buildVerificationCode, generateVerificationQrDataUrl } from './qrVerification';

function getLastTableY(doc: jsPDF, fallback: number): number {
  const internalDoc = doc as unknown as { lastAutoTable?: { finalY?: number } };
  return internalDoc.lastAutoTable?.finalY ?? fallback;
}

function tryAddImageToPdf(
  doc: jsPDF,
  dataUrl: string | undefined,
  x: number,
  y: number,
  w: number,
  h: number
) {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return;
  const lower = dataUrl.slice(0, 40).toLowerCase();
  if (lower.includes('svg')) return;
  const format = lower.includes('jpeg') || lower.includes('jpg') ? 'JPEG' : 'PNG';
  try {
    doc.addImage(dataUrl, format, x, y, w, h);
  } catch {
    // Ignore unsupported embedded logo format
  }
}

export async function exportAppNotesToPdf(
  changeLog: ChangeLogEntry[],
  db: SchoolDatabase
): Promise<void> {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const kop = generateKopInfo(db.profile);

  // Kop Surat Header (Page 1)
  tryAddImageToPdf(doc, db.profile.logoKabupatenDataUrl, marginX + 4, 10, 17, 17);
  tryAddImageToPdf(doc, db.profile.logoSekolahDataUrl, pageWidth - marginX - 21, 10, 17, 17);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(kop.pemerintah, pageWidth / 2, 14, { align: 'center' });
  doc.text(kop.dinas, pageWidth / 2, 18.5, { align: 'center' });

  doc.setFontSize(13);
  doc.text(kop.sekolah, pageWidth / 2, 24, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(kop.alamatBaris, pageWidth / 2, 28.5, { align: 'center', maxWidth: pageWidth - 70 });
  doc.text(kop.kontakBaris, pageWidth / 2, 32.5, { align: 'center', maxWidth: pageWidth - 70 });

  // Double Border Line under Kop
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.7);
  doc.line(marginX, 35.5, pageWidth - marginX, 35.5);
  doc.setLineWidth(0.25);
  doc.line(marginX, 36.6, pageWidth - marginX, 36.6);

  // Main Document Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 118, 110);
  doc.text(
    'CATATAN PEMBUATAN APLIKASI, INVENTARISASI FITUR & ARSIP PERUBAHAN',
    pageWidth / 2,
    43.5,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Dicetak pada ${formatTanggalIndo(new Date().toISOString().slice(0, 10))} · ${db.profile.namaSekolah}`,
    pageWidth / 2,
    48.5,
    { align: 'center' }
  );

  let cursorY = 54;

  const ensureHeadingSpace = (requiredHeight = 28) => {
    if (cursorY + requiredHeight > pageHeight - 16) {
      doc.addPage();
      cursorY = 16;
    }
  };

  const drawChapterHeading = (title: string) => {
    ensureHeadingSpace(26);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(title, marginX, cursorY);
    cursorY += 3;
  };

  // BAB I
  drawChapterHeading('BAB I. PROFIL APLIKASI, ARSITEKTUR & RINGKASAN DATABASE');
  const summaryRows = buildDocumentationSummaryRows(db, changeLog);
  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX, bottom: 16 },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.2,
      cellPadding: 2.5,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      valign: 'middle',
    },
    headStyles: {
      fillColor: [15, 118, 110],
      textColor: 255,
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 64, fontStyle: 'bold', fillColor: [248, 250, 252] },
      1: { cellWidth: 'auto' },
    },
    head: [['Aspek Sistem / Database', 'Keterangan']],
    body: [
      ['Nama Aplikasi', APP_IDENTITY_NOTES.namaAplikasi],
      ['Arsitektur & Teknologi', APP_IDENTITY_NOTES.arsitektur],
      ['Privasi Data & Pemulihan', APP_IDENTITY_NOTES.prinsipPrivasi],
      ...summaryRows.map((r) => [r.label, r.value]),
    ],
    rowPageBreak: 'avoid',
  });
  cursorY = getLastTableY(doc, cursorY + 40) + 8;

  // BAB II
  drawChapterHeading('BAB II. RIWAYAT LENGKAP PEMBUATAN APLIKASI SAMPAI JADI (TAHAP 1 – 9)');
  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX, bottom: 16 },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 2.5,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      valign: 'top',
    },
    headStyles: {
      fillColor: [13, 148, 136],
      textColor: 255,
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 22, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 66, fontStyle: 'bold' },
      2: { cellWidth: 'auto' },
      3: { cellWidth: 22, halign: 'center', fontStyle: 'bold' },
    },
    head: [['Tahap', 'Judul Pengembangan & Komponen', 'Uraian Pekerjaan Sampai Jadi', 'Status']],
    body: APP_BUILD_STAGES.map((st) => [
      st.tahap,
      `${st.judul}\n(${st.komponenTerkait})`,
      st.uraian,
      st.status,
    ]),
    rowPageBreak: 'avoid',
  });
  cursorY = getLastTableY(doc, cursorY + 40) + 8;

  // BAB III
  drawChapterHeading('BAB III. DAFTAR SEMUA FITUR YANG SUDAH ADA & BERFUNGSI (13 MODUL)');
  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX, bottom: 16 },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 2.5,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      valign: 'top',
    },
    headStyles: {
      fillColor: [55, 48, 163],
      textColor: 255,
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 11, halign: 'center' },
      1: { cellWidth: 44, fontStyle: 'bold' },
      2: { cellWidth: 105 },
      3: { cellWidth: 82 },
      4: { cellWidth: 27, halign: 'center', fontStyle: 'bold' },
    },
    head: [['No', 'Modul / Fitur', 'Fitur Utama yang Sudah Tersedia', 'Keterhubungan Sistem', 'Status']],
    body: APP_COMPLETED_FEATURES.map((f) => [
      String(f.no),
      f.modul,
      f.fiturUtama,
      f.keterhubunganSistem,
      f.status,
    ]),
    rowPageBreak: 'avoid',
  });
  cursorY = getLastTableY(doc, cursorY + 40) + 8;

  // BAB IV
  drawChapterHeading('BAB IV. DAFTAR FITUR YANG MASIH KURANG / RENCANA PENGEMBANGAN');
  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX, bottom: 16 },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 2.5,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      valign: 'top',
    },
    headStyles: {
      fillColor: [180, 83, 9],
      textColor: 255,
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [255, 251, 235],
    },
    columnStyles: {
      0: { cellWidth: 11, halign: 'center' },
      1: { cellWidth: 52, fontStyle: 'bold' },
      2: { cellWidth: 102 },
      3: { cellWidth: 74 },
      4: { cellWidth: 30, halign: 'center', fontStyle: 'bold' },
    },
    head: [['No', 'Area Pengembangan', 'Kekurangan Saat Ini', 'Dampak bagi Pengguna', 'Prioritas']],
    body: APP_MISSING_FEATURES.map((m) => [
      String(m.no),
      m.area,
      m.kekuranganSaatIni,
      m.dampak,
      m.saranPengembangan,
    ]),
    rowPageBreak: 'avoid',
  });
  cursorY = getLastTableY(doc, cursorY + 40) + 8;

  // BAB V
  drawChapterHeading('BAB V. LOG PERUBAHAN AKTIVITAS PENGGUNA PERMANEN');
  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX, bottom: 16 },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 2.3,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      valign: 'top',
    },
    headStyles: {
      fillColor: [51, 65, 85],
      textColor: 255,
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 12, halign: 'center' },
      1: { cellWidth: 42 },
      2: { cellWidth: 42, fontStyle: 'bold' },
      3: { cellWidth: 26, halign: 'center' },
      4: { cellWidth: 'auto' },
    },
    head: [['No', 'Waktu', 'Modul', 'Aksi', 'Ringkasan Perubahan Data']],
    body:
      changeLog.length > 0
        ? changeLog.map((entry, idx) => {
            const dt = new Date(entry.timestamp);
            const dtStr = Number.isNaN(dt.getTime())
              ? entry.timestamp
              : dt.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
            return [String(idx + 1), dtStr, entry.modul, entry.aksi, entry.ringkasan];
          })
        : [['1', '-', 'Sistem', 'Inisialisasi', 'Belum ada aktivitas perubahan pengguna.']],
    rowPageBreak: 'avoid',
  });
  cursorY = getLastTableY(doc, cursorY + 30) + 12;

  // Single Signature Block: Hak Cipta Pembuat Aplikasi ONLY + QR TTE & Stempel
  const creator = resolveCreatorTtd(db.profile);
  const notesDate = new Date().toISOString().slice(0, 10);
  const ttePayload = {
    jenisDokumen: 'Catatan Pembuatan Aplikasi & Audit Fitur',
    nomorAtauId: db.profile.namaSekolah,
    penandaTangan: creator.nama,
    nip: creator.nip,
    tanggal: notesDate,
    extra: 'Hak Cipta Pembuat Aplikasi',
  };
  const qrEnabled = db.profile.tteQrEnabled !== false;
  const qrDataUrl = qrEnabled
    ? await generateVerificationQrDataUrl(db.profile, ttePayload)
    : undefined;
  const kodeVerifikasi = qrEnabled ? buildVerificationCode(db.profile, ttePayload) : undefined;
  const hasVisualSeal = Boolean(qrDataUrl || db.profile.stempelDataUrl);

  if (cursorY + (hasVisualSeal ? 44 : 36) > pageHeight - 16) {
    doc.addPage();
    cursorY = 20;
  }
  const tempatTanggal = `${db.profile.kotaTandaTangan || db.profile.kabupaten || 'Tempat'}, ${formatTanggalIndo(
    notesDate
  )}`;

  const rightColX = pageWidth - marginX - 46;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);

  doc.text(tempatTanggal, rightColX, cursorY, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.text('Hak Cipta Pembuat Aplikasi', rightColX, cursorY + 4.5, { align: 'center' });

  let nameY = cursorY + 24;
  if (hasVisualSeal) {
    if (db.profile.stempelDataUrl && qrDataUrl) {
      tryAddImageToPdf(doc, db.profile.stempelDataUrl, rightColX - 18, cursorY + 7, 15, 15);
      tryAddImageToPdf(doc, qrDataUrl, rightColX + 1, cursorY + 7, 15, 15);
    } else if (qrDataUrl) {
      tryAddImageToPdf(doc, qrDataUrl, rightColX - 7.5, cursorY + 7, 15, 15);
    } else if (db.profile.stempelDataUrl) {
      tryAddImageToPdf(doc, db.profile.stempelDataUrl, rightColX - 7.5, cursorY + 7, 15, 15);
    }
    if (kodeVerifikasi) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(71, 85, 105);
      doc.text(`TTE: ${kodeVerifikasi}`, rightColX, cursorY + 25.5, { align: 'center' });
      nameY = cursorY + 31;
    } else {
      nameY = cursorY + 27;
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(creator.nama, rightColX, nameY, { align: 'center' });
  const nameWidth = Math.max(36, doc.getTextWidth(creator.nama) + 6);
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.25);
  doc.line(rightColX - nameWidth / 2, nameY + 1.2, rightColX + nameWidth / 2, nameY + 1.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text(`NIP. ${creator.nip}`, rightColX, nameY + 5.5, { align: 'center' });

  // Page numbers & footer on all pages
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.2);
    doc.line(marginX, pageHeight - 11, pageWidth - marginX, pageHeight - 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Catatan Aplikasi & Inventarisasi Fitur — ${db.profile.namaSekolah}`,
      marginX,
      pageHeight - 7
    );
    doc.text(`Halaman ${i} dari ${totalPages}`, pageWidth - marginX, pageHeight - 7, {
      align: 'right',
    });
  }

  const slug = (db.profile.namaSekolah || 'Sekolah').replace(/[^a-zA-Z0-9]+/g, '-');
  doc.save(`Catatan-Lengkap-Aplikasi-${slug}.pdf`);
}
