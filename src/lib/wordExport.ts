import {
  AlignmentType,
  BorderStyle,
  Document,
  HeightRule,
  ImageRun,
  Packer,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
  convertMillimetersToTwip,
} from 'docx';
import type {
  BosMonthlyClosure,
  BosTransaction,
  ChangeLogEntry,
  InventoryItem,
  KelasLevel,
  PTK,
  ScheduleSlot,
  SchoolDatabase,
  SchoolLetter,
  SchoolProfile,
  Student,
  StudentRaporNote,
} from '../types/school';
import {
  formatAngkaRibuan,
  formatHariTanggalIndo,
  formatRupiah,
  formatShortDateIndo,
  formatTanggalIndo,
  generateKopInfo,
  getNamaBulan,
  hitungNilaiAkhir,
  predikatNilai,
  terbilangRupiah,
  todayIso,
} from './formatters';
import { computePeriodSummary } from './bosAudit';
import {
  APP_BUILD_STAGES,
  APP_COMPLETED_FEATURES,
  APP_IDENTITY_NOTES,
  APP_MISSING_FEATURES,
  buildDocumentationSummaryRows,
} from './appDocumentation';
import { resolveCreatorTtd } from './emptyTemplate';
import { buildVerificationCode, generateVerificationQrDataUrl } from './qrVerification';

const FONT_OFFICIAL = 'Times New Roman';

const NO_BORDERS = {
  top: { style: BorderStyle.NONE, size: 0, color: 'auto' },
  bottom: { style: BorderStyle.NONE, size: 0, color: 'auto' },
  left: { style: BorderStyle.NONE, size: 0, color: 'auto' },
  right: { style: BorderStyle.NONE, size: 0, color: 'auto' },
} as const;

const THIN_BORDER = { style: BorderStyle.SINGLE, size: 4, color: '334155' } as const;

const FULL_TABLE_BORDERS = {
  top: THIN_BORDER,
  bottom: THIN_BORDER,
  left: THIN_BORDER,
  right: THIN_BORDER,
  insideHorizontal: THIN_BORDER,
  insideVertical: THIN_BORDER,
} as const;

const CELL_PADDING = {
  top: 90,
  bottom: 90,
  left: 120,
  right: 120,
};

async function saveDocx(doc: Document, filename: string): Promise<void> {
  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.docx') ? filename : `${filename}.docx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function dataUrlToImageBytes(dataUrl?: string): { data: Uint8Array; type: 'png' | 'jpg' } | null {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return null;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return null;
  const header = dataUrl.slice(0, commaIdx).toLowerCase();
  const type: 'png' | 'jpg' = header.includes('jpeg') || header.includes('jpg') ? 'jpg' : 'png';
  try {
    const b64 = dataUrl.slice(commaIdx + 1);
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
    return { data: bytes, type };
  } catch {
    return null;
  }
}

function buildKopSuratParagraphs(
  profile: SchoolProfile,
  targetWidthDxa?: number
): Array<Paragraph | Table> {
  const kop = generateKopInfo(profile);
  const leftImg = dataUrlToImageBytes(profile.logoKabupatenDataUrl);
  const rightImg = dataUrlToImageBytes(profile.logoSekolahDataUrl);

  const centerTextParagraphs = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 20 },
      children: [
        new TextRun({ text: kop.pemerintah, font: FONT_OFFICIAL, size: 22, bold: true }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 20 },
      children: [
        new TextRun({ text: kop.dinas, font: FONT_OFFICIAL, size: 22, bold: true }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 30 },
      children: [
        new TextRun({ text: kop.sekolah, font: FONT_OFFICIAL, size: 30, bold: true }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 20 },
      children: [
        new TextRun({ text: kop.alamatBaris, font: FONT_OFFICIAL, size: 18 }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
      children: [
        new TextRun({ text: kop.kontakBaris, font: FONT_OFFICIAL, size: 18 }),
      ],
    }),
  ];

  if (!leftImg && !rightImg) {
    return [
      ...centerTextParagraphs.slice(0, -1),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: targetWidthDxa ? 140 : 200 },
        border: {
          bottom: { style: BorderStyle.DOUBLE, size: 12, color: '000000', space: 6 },
        },
        children: [
          new TextRun({ text: kop.kontakBaris, font: FONT_OFFICIAL, size: 18 }),
        ],
      }),
    ];
  }

  const sideWidth = targetWidthDxa ? Math.round(targetWidthDxa * 0.14) : 14;
  const centerWidth = targetWidthDxa ? targetWidthDxa - sideWidth * 2 : 72;
  const widthType = targetWidthDxa ? WidthType.DXA : WidthType.PERCENTAGE;

  const makeLogoCell = (img: { data: Uint8Array; type: 'png' | 'jpg' } | null) =>
    new TableCell({
      width: { size: sideWidth, type: widthType },
      verticalAlign: VerticalAlign.CENTER,
      borders: {
        ...NO_BORDERS,
        bottom: { style: BorderStyle.DOUBLE, size: 12, color: '000000' },
      },
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: img
            ? [
                new ImageRun({
                  data: img.data,
                  transformation: { width: 56, height: 56 },
                  type: img.type,
                }),
              ]
            : [],
        }),
      ],
    });

  return [
    new Table({
      width: targetWidthDxa
        ? { size: targetWidthDxa, type: WidthType.DXA }
        : { size: 100, type: WidthType.PERCENTAGE },
      ...(targetWidthDxa
        ? {
            columnWidths: [sideWidth, centerWidth, sideWidth],
            layout: TableLayoutType.FIXED,
          }
        : {}),
      borders: {
        top: NO_BORDERS.top,
        left: NO_BORDERS.left,
        right: NO_BORDERS.right,
        insideHorizontal: NO_BORDERS.top,
        insideVertical: NO_BORDERS.top,
        bottom: { style: BorderStyle.DOUBLE, size: 12, color: '000000' },
      },
      rows: [
        new TableRow({
          children: [
            makeLogoCell(leftImg),
            new TableCell({
              width: { size: centerWidth, type: widthType },
              verticalAlign: VerticalAlign.CENTER,
              borders: {
                ...NO_BORDERS,
                bottom: { style: BorderStyle.DOUBLE, size: 12, color: '000000' },
              },
              children: centerTextParagraphs,
            }),
            makeLogoCell(rightImg),
          ],
        }),
      ],
    }),
    new Paragraph({ spacing: { after: targetWidthDxa ? 120 : 180 }, children: [] }),
  ];
}

function makeTextCell(
  text: string,
  opts?: {
    bold?: boolean;
    italics?: boolean;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    widthPct?: number;
    shade?: string;
    size?: number;
    borderless?: boolean;
  }
): TableCell {
  return new TableCell({
    width: opts?.widthPct ? { size: opts.widthPct, type: WidthType.PERCENTAGE } : undefined,
    shading: opts?.shade ? { type: ShadingType.CLEAR, fill: opts.shade } : undefined,
    verticalAlign: VerticalAlign.CENTER,
    margins: CELL_PADDING,
    borders: opts?.borderless ? NO_BORDERS : undefined,
    children: [
      new Paragraph({
        alignment: opts?.align ?? AlignmentType.LEFT,
        spacing: { before: 0, after: 0 },
        children: [
          new TextRun({
            text,
            font: FONT_OFFICIAL,
            size: opts?.size ?? 20,
            bold: opts?.bold ?? false,
            italics: opts?.italics ?? false,
          }),
        ],
      }),
    ],
  });
}

function buildPageMargin(landscape = false) {
  return {
    page: {
      size: {
        width: convertMillimetersToTwip(landscape ? 297 : 210),
        height: convertMillimetersToTwip(landscape ? 210 : 297),
        orientation: landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
      },
      margin: {
        top: convertMillimetersToTwip(16),
        bottom: convertMillimetersToTwip(16),
        left: convertMillimetersToTwip(18),
        right: convertMillimetersToTwip(18),
      },
    },
  };
}

function buildTteImageRuns(
  qrDataUrl?: string,
  stampDataUrl?: string
): ImageRun[] {
  const runs: ImageRun[] = [];
  const stampImg = dataUrlToImageBytes(stampDataUrl);
  const qrImg = dataUrlToImageBytes(qrDataUrl);
  if (stampImg) {
    runs.push(
      new ImageRun({
        data: stampImg.data,
        transformation: { width: 52, height: 52 },
        type: stampImg.type,
      })
    );
  }
  if (qrImg) {
    runs.push(
      new ImageRun({
        data: qrImg.data,
        transformation: { width: 52, height: 52 },
        type: qrImg.type,
      })
    );
  }
  return runs;
}

function buildSignatureBlock(
  leftTitle: string,
  leftName: string,
  leftNip: string,
  rightLocationDate: string,
  rightTitle: string,
  rightName: string,
  rightNip: string,
  tte?: { qrDataUrl?: string; stampDataUrl?: string; kodeVerifikasi?: string }
): Table {
  const sigCell = (
    lines: Array<{ text: string; bold?: boolean; underline?: boolean; spacer?: boolean }>,
    visual?: { qrDataUrl?: string; stampDataUrl?: string; kodeVerifikasi?: string }
  ) => {
    const runs = visual ? buildTteImageRuns(visual.qrDataUrl, visual.stampDataUrl) : [];
    const paras: Paragraph[] = [];
    lines.forEach((l, idx) => {
      if (l.spacer && runs.length > 0) {
        paras.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 80, after: 40 },
            children: runs,
          })
        );
        if (visual?.kodeVerifikasi) {
          paras.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { after: 40 },
              children: [
                new TextRun({
                  text: `TTE: ${visual.kodeVerifikasi}`,
                  font: FONT_OFFICIAL,
                  size: 14,
                  color: '475569',
                }),
              ],
            })
          );
        }
      }
      paras.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: l.spacer && runs.length === 0 ? 650 : idx > 0 && l.spacer ? 40 : 0, after: 20 },
          children: [
            new TextRun({
              text: l.text,
              font: FONT_OFFICIAL,
              size: 20,
              bold: l.bold,
              underline: l.underline ? {} : undefined,
            }),
          ],
        })
      );
    });
    return new TableCell({
      width: { size: 50, type: WidthType.PERCENTAGE },
      borders: NO_BORDERS,
      children: paras,
    });
  };

  const formatNip = (nip: string) => (nip && nip.trim() !== '-' ? `NIP. ${nip.trim()}` : '');

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: NO_BORDERS.top,
      bottom: NO_BORDERS.bottom,
      left: NO_BORDERS.left,
      right: NO_BORDERS.right,
      insideHorizontal: NO_BORDERS.top,
      insideVertical: NO_BORDERS.top,
    },
    rows: [
      new TableRow({
        children: [
          sigCell([
            { text: leftTitle ? 'Mengetahui,' : '' },
            { text: leftTitle },
            { text: leftName, bold: true, underline: true, spacer: true },
            { text: formatNip(leftNip) },
          ]),
          sigCell(
            [
              { text: rightLocationDate },
              { text: rightTitle },
              { text: rightName, bold: true, underline: true, spacer: true },
              { text: formatNip(rightNip) },
            ],
            tte
          ),
        ],
      }),
    ],
  });
}

// 1. Export Surat Resmi (.docx)
export async function exportLetterToWord(letter: SchoolLetter, db: SchoolDatabase): Promise<void> {
  const kepsekNama = db.profile.kepalaSekolahNama || '....................';
  const kepsekNip = db.profile.kepalaSekolahNip || '';
  const children: Array<Paragraph | Table> = [...buildKopSuratParagraphs(db.profile)];

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 80, after: 30 },
      children: [
        new TextRun({
          text: letter.kategori.toUpperCase(),
          font: FONT_OFFICIAL,
          size: 24,
          bold: true,
          underline: {},
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 220 },
      children: [
        new TextRun({
          text: `Nomor: ${letter.nomorSurat}`,
          font: FONT_OFFICIAL,
          size: 21,
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 40 },
      children: [
        new TextRun({ text: 'Perihal : ', font: FONT_OFFICIAL, size: 22, bold: true }),
        new TextRun({ text: letter.perihal, font: FONT_OFFICIAL, size: 22 }),
      ],
    }),
    new Paragraph({
      spacing: { after: 200 },
      children: [
        new TextRun({
          text: letter.jenis === 'Surat Masuk' ? 'Pengirim : ' : 'Kepada Yth. : ',
          font: FONT_OFFICIAL,
          size: 22,
          bold: true,
        }),
        new TextRun({ text: letter.tujuanAtauPengirim, font: FONT_OFFICIAL, size: 22 }),
      ],
    })
  );

  // Parse body lines cleanly: convert consecutive "Label : Value" lines into a neat borderless table!
  const lines = letter.isiSurat.split('\n');
  let kvBuffer: Array<{ key: string; val: string }> = [];

  const flushKv = () => {
    if (kvBuffer.length === 0) return;
    children.push(
      new Table({
        width: { size: 92, type: WidthType.PERCENTAGE },
        indent: { size: 420, type: WidthType.DXA },
        borders: {
          ...NO_BORDERS,
          insideHorizontal: NO_BORDERS.top,
          insideVertical: NO_BORDERS.top,
        },
        rows: kvBuffer.map(
          (item) =>
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 34, type: WidthType.PERCENTAGE },
                  borders: NO_BORDERS,
                  margins: { top: 35, bottom: 35, left: 0, right: 60 },
                  children: [
                    new Paragraph({
                      children: [new TextRun({ text: item.key, font: FONT_OFFICIAL, size: 22 })],
                    }),
                  ],
                }),
                new TableCell({
                  width: { size: 4, type: WidthType.PERCENTAGE },
                  borders: NO_BORDERS,
                  margins: { top: 35, bottom: 35, left: 0, right: 40 },
                  children: [
                    new Paragraph({
                      children: [new TextRun({ text: ':', font: FONT_OFFICIAL, size: 22 })],
                    }),
                  ],
                }),
                new TableCell({
                  width: { size: 62, type: WidthType.PERCENTAGE },
                  borders: NO_BORDERS,
                  margins: { top: 35, bottom: 35, left: 0, right: 0 },
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({ text: item.val, font: FONT_OFFICIAL, size: 22, bold: item.key.toLowerCase().includes('nama') }),
                      ],
                    }),
                  ],
                }),
              ],
            })
        ),
      })
    );
    children.push(new Paragraph({ spacing: { after: 120 }, children: [] }));
    kvBuffer = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const colonIdx = line.indexOf(' : ');
    if (colonIdx > 0 && colonIdx < 36) {
      kvBuffer.push({
        key: line.slice(0, colonIdx).trim(),
        val: line.slice(colonIdx + 3).trim(),
      });
    } else {
      flushKv();
      if (line === '') {
        children.push(new Paragraph({ spacing: { after: 100 }, children: [] }));
      } else {
        children.push(
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            spacing: { after: 120, line: 300 },
            children: [new TextRun({ text: line, font: FONT_OFFICIAL, size: 22 })],
          })
        );
      }
    }
  }
  flushKv();

  const letterTtePayload = {
    jenisDokumen: letter.kategori,
    nomorAtauId: letter.nomorSurat,
    penandaTangan: kepsekNama,
    nip: kepsekNip,
    tanggal: letter.tanggal,
    extra: letter.perihal,
  };
  const letterQrDataUrl =
    db.profile.tteQrEnabled !== false
      ? await generateVerificationQrDataUrl(db.profile, letterTtePayload)
      : undefined;

  children.push(new Paragraph({ spacing: { before: 240 }, children: [] }));
  children.push(
    buildSignatureBlock(
      '',
      '',
      '',
      `${db.profile.kotaTandaTangan || db.profile.kabupaten || 'Tempat'}, ${formatTanggalIndo(letter.tanggal)}`,
      `Kepala ${db.profile.namaSekolah}`,
      kepsekNama,
      kepsekNip,
      {
        qrDataUrl: letterQrDataUrl,
        stampDataUrl: db.profile.stempelDataUrl,
        kodeVerifikasi:
          db.profile.tteQrEnabled !== false
            ? buildVerificationCode(db.profile, letterTtePayload)
            : undefined,
      }
    )
  );

  const doc = new Document({
    sections: [{ properties: buildPageMargin(false), children }],
  });
  const safeName = letter.perihal.replace(/[^a-zA-Z0-9]+/g, '-').slice(0, 45);
  await saveDocx(doc, `Surat-${safeName}.docx`);
}

// 2. Helper & Export E-Rapor Siswa (.docx) + Ekspor Rapor Massal 1 Kelas
async function buildSingleRaporDocChildren(
  student: Student,
  db: SchoolDatabase,
  note: Omit<StudentRaporNote, 'id'>
): Promise<Array<Paragraph | Table>> {
  const waliKelas = db.ptk.find((p) => p.waliKelas === student.kelas);
  const kepsekNama = db.profile.kepalaSekolahNama || '....................';
  const kepsekNip = db.profile.kepalaSekolahNip || '';
  const studentAtt = db.attendance.filter((a) => a.studentId === student.id);
  const sakit = studentAtt.filter((a) => a.status === 'S').length;
  const izin = studentAtt.filter((a) => a.status === 'I').length;
  const alpa = studentAtt.filter((a) => a.status === 'A').length;

  const bioRow = (l1: string, v1: string, l2: string, v2: string) =>
    new TableRow({
      children: [
        makeTextCell(l1, { widthPct: 20, size: 19, borderless: true }),
        makeTextCell(`: ${v1}`, { widthPct: 32, size: 19, bold: true, borderless: true }),
        makeTextCell(l2, { widthPct: 20, size: 19, borderless: true }),
        makeTextCell(`: ${v2}`, { widthPct: 28, size: 19, bold: true, borderless: true }),
      ],
    });

  const bioTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { ...NO_BORDERS, insideHorizontal: NO_BORDERS.top, insideVertical: NO_BORDERS.top },
    rows: [
      bioRow('Nama Peserta Didik', student.nama, 'Kelas / Fase', `Kelas ${student.kelas}`),
      bioRow('NIS / NISN', `${student.nis} / ${student.nisn}`, 'Semester', db.profile.semester),
      bioRow('Nama Sekolah', db.profile.namaSekolah, 'Tahun Pelajaran', db.profile.tahunPelajaran),
    ],
  });

  const gradeRows = db.subjects.map((subj, idx) => {
    const grd = db.grades.find(
      (g) =>
        g.studentId === student.id &&
        g.mapelId === subj.id &&
        g.tahunPelajaran === db.profile.tahunPelajaran &&
        g.semester === db.profile.semester
    );
    const na = grd ? hitungNilaiAkhir(grd) : null;
    const pred = na !== null ? predikatNilai(na, subj.kkm).huruf : '-';
    return new TableRow({
      children: [
        makeTextCell(String(idx + 1), { align: AlignmentType.CENTER, widthPct: 7, size: 19 }),
        makeTextCell(subj.nama, { widthPct: 31, size: 19, bold: true }),
        makeTextCell(na !== null ? `${na} (${pred})` : '-', {
          align: AlignmentType.CENTER,
          widthPct: 14,
          size: 19,
          bold: true,
        }),
        makeTextCell(grd?.deskripsi || 'Belum dinilai pada semester ini.', { widthPct: 48, size: 19 }),
      ],
    });
  });

  const gradesTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: FULL_TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeTextCell('No', { bold: true, align: AlignmentType.CENTER, widthPct: 7, shade: 'E2E8F0', size: 19 }),
          makeTextCell('Mata Pelajaran', { bold: true, widthPct: 31, shade: 'E2E8F0', size: 19 }),
          makeTextCell('Nilai Akhir', { bold: true, align: AlignmentType.CENTER, widthPct: 14, shade: 'E2E8F0', size: 19 }),
          makeTextCell('Capaian Kompetensi', { bold: true, widthPct: 48, shade: 'E2E8F0', size: 19 }),
        ],
      }),
      ...gradeRows,
    ],
  });

  const ekskulAttTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: FULL_TABLE_BORDERS,
    rows: [
      new TableRow({
        children: [
          makeTextCell('Kegiatan Ekstrakurikuler', { bold: true, widthPct: 35, shade: 'E2E8F0', size: 19 }),
          makeTextCell('Predikat', { bold: true, align: AlignmentType.CENTER, widthPct: 15, shade: 'E2E8F0', size: 19 }),
          makeTextCell('Ketidakhadiran', { bold: true, widthPct: 35, shade: 'E2E8F0', size: 19 }),
          makeTextCell('Jumlah', { bold: true, align: AlignmentType.CENTER, widthPct: 15, shade: 'E2E8F0', size: 19 }),
        ],
      }),
      new TableRow({
        children: [
          makeTextCell(note.ekskulNama, { size: 19 }),
          makeTextCell(note.ekskulPredikat, { align: AlignmentType.CENTER, size: 19 }),
          makeTextCell('Sakit / Izin / Alpa', { size: 19 }),
          makeTextCell(`${sakit} / ${izin} / ${alpa} hr`, { align: AlignmentType.CENTER, size: 19 }),
        ],
      }),
    ],
  });

  const noteBox = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: FULL_TABLE_BORDERS,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            margins: CELL_PADDING,
            children: [
              new Paragraph({
                spacing: { after: 60 },
                children: [new TextRun({ text: 'Catatan Wali Kelas:', font: FONT_OFFICIAL, size: 19, bold: true })],
              }),
              new Paragraph({
                spacing: { after: 40 },
                children: [new TextRun({ text: note.catatanWali, font: FONT_OFFICIAL, size: 19 })],
              }),
            ],
          }),
        ],
      }),
      new TableRow({
        children: [
          new TableCell({
            margins: CELL_PADDING,
            shading: { fill: 'F8FAFC' },
            children: [
              new Paragraph({
                spacing: { after: 40 },
                children: [
                  new TextRun({
                    text: `Keputusan Akhir ${db.profile.semester === 'Genap' ? 'Tahun Pelajaran' : 'Semester'}: `,
                    font: FONT_OFFICIAL,
                    size: 19,
                    bold: true,
                  }),
                  new TextRun({
                    text: 'Berdasarkan pencapaian seluruh kompetensi peserta didik, peserta didik ditetapkan:',
                    font: FONT_OFFICIAL,
                    size: 18,
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 40, after: 40 },
                children: [
                  new TextRun({
                    text: note.keputusanNaik.toUpperCase(),
                    font: FONT_OFFICIAL,
                    size: 21,
                    bold: true,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const raporTtePayload = {
    jenisDokumen: `E-Rapor ${db.profile.semester} ${db.profile.tahunPelajaran}`,
    nomorAtauId: `${student.nama} (NISN ${student.nisn || student.nis || '-'})`,
    penandaTangan: kepsekNama,
    nip: kepsekNip,
    tanggal: db.profile.tanggalRapor,
    extra: `Kelas ${student.kelas} | ${note.keputusanNaik}`,
  };
  const raporQrDataUrl =
    db.profile.tteQrEnabled !== false
      ? await generateVerificationQrDataUrl(db.profile, raporTtePayload)
      : undefined;
  const raporKodeVerifikasi =
    db.profile.tteQrEnabled !== false ? buildVerificationCode(db.profile, raporTtePayload) : undefined;
  const tteRuns = buildTteImageRuns(raporQrDataUrl, db.profile.stempelDataUrl);

  // 3-Column signature table for Rapor
  const sig3Cell = (
    lines: Array<{ text: string; bold?: boolean; underline?: boolean; spacer?: boolean }>,
    includeTteVisual = false
  ) => {
    const paras: Paragraph[] = [];
    lines.forEach((l) => {
      if (l.spacer && includeTteVisual && tteRuns.length > 0) {
        paras.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 60, after: 30 },
            children: tteRuns,
          })
        );
        if (raporKodeVerifikasi) {
          paras.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { after: 30 },
              children: [
                new TextRun({
                  text: `TTE: ${raporKodeVerifikasi}`,
                  font: FONT_OFFICIAL,
                  size: 13,
                  color: '475569',
                }),
              ],
            })
          );
        }
      }
      paras.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: {
            before:
              l.spacer && (!includeTteVisual || tteRuns.length === 0) ? 600 : l.spacer ? 30 : 0,
            after: 20,
          },
          children: [
            new TextRun({
              text: l.text,
              font: FONT_OFFICIAL,
              size: 19,
              bold: l.bold,
              underline: l.underline ? {} : undefined,
            }),
          ],
        })
      );
    });
    return new TableCell({
      width: { size: 33, type: WidthType.PERCENTAGE },
      borders: NO_BORDERS,
      children: paras,
    });
  };

  const sig3Table = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { ...NO_BORDERS, insideHorizontal: NO_BORDERS.top, insideVertical: NO_BORDERS.top },
    rows: [
      new TableRow({
        children: [
          sig3Cell([
            { text: 'Mengetahui,' },
            { text: 'Orang Tua / Wali' },
            { text: student.namaOrtu, bold: true, underline: true, spacer: true },
          ]),
          sig3Cell([
            { text: ' ' },
            { text: `Wali Kelas ${student.kelas}` },
            { text: waliKelas?.nama || '....................', bold: true, underline: true, spacer: true },
            { text: waliKelas?.nip && waliKelas.nip !== '-' ? `NIP. ${waliKelas.nip}` : '' },
          ]),
          sig3Cell(
            [
              {
                text: `${db.profile.kotaTandaTangan || db.profile.kabupaten || 'Tempat'}, ${formatTanggalIndo(
                  db.profile.tanggalRapor
                )}`,
              },
              { text: `Kepala ${db.profile.namaSekolah}` },
              { text: kepsekNama, bold: true, underline: true, spacer: true },
              { text: kepsekNip ? `NIP. ${kepsekNip}` : '' },
            ],
            true
          ),
        ],
      }),
    ],
  });

  return [
    ...buildKopSuratParagraphs(db.profile),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 60, after: 180 },
      children: [
        new TextRun({
          text: 'LAPORAN HASIL BELAJAR PESERTA DIDIK (RAPOR)',
          font: FONT_OFFICIAL,
          size: 24,
          bold: true,
        }),
      ],
    }),
    bioTable,
    new Paragraph({ spacing: { after: 140 }, children: [] }),
    gradesTable,
    new Paragraph({ spacing: { after: 140 }, children: [] }),
    ekskulAttTable,
    new Paragraph({ spacing: { after: 140 }, children: [] }),
    noteBox,
    new Paragraph({ spacing: { after: 200 }, children: [] }),
    sig3Table,
  ];
}

export async function exportRaporToWord(
  student: Student,
  db: SchoolDatabase,
  note: Omit<StudentRaporNote, 'id'>
): Promise<void> {
  const children = await buildSingleRaporDocChildren(student, db, note);
  const doc = new Document({
    sections: [
      {
        properties: buildPageMargin(false),
        children,
      },
    ],
  });

  await saveDocx(doc, `Rapor-${student.nama.replace(/\s+/g, '-')}-Kelas-${student.kelas}.docx`);
}

export async function exportBatchRaporToWord(
  kelas: KelasLevel,
  students: Student[],
  db: SchoolDatabase
): Promise<void> {
  if (students.length === 0) return;
  const sections = [];

  for (const student of students) {
    const existing = db.raporNotes.find(
      (n) =>
        n.studentId === student.id &&
        n.tahunPelajaran === db.profile.tahunPelajaran &&
        n.semester === db.profile.semester
    );
    const defaultDecision =
      db.profile.semester === 'Ganjil'
        ? 'Melanjutkan ke Semester Berikutnya'
        : student.kelas === '6'
          ? 'Lulus dari Satuan Pendidikan'
          : `Naik ke Kelas ${Math.min(6, (Number(student.kelas) || 1) + 1)}`;

    const note: Omit<StudentRaporNote, 'id'> = {
      studentId: student.id,
      tahunPelajaran: db.profile.tahunPelajaran,
      semester: db.profile.semester,
      catatanWali:
        existing?.catatanWali ||
        `${student.nama} menunjukkan perkembangan belajar yang baik dan aktif berpartisipasi dalam kegiatan kelas.`,
      ekskulNama: existing?.ekskulNama || 'Pramuka',
      ekskulPredikat: existing?.ekskulPredikat || 'Baik',
      keputusanNaik: existing?.keputusanNaik || defaultDecision,
    };

    const children = await buildSingleRaporDocChildren(student, db, note);
    sections.push({
      properties: buildPageMargin(false),
      children,
    });
  }

  const doc = new Document({ sections });
  const safeTahun = (db.profile.tahunPelajaran || '2026').replace(/[^a-zA-Z0-9]+/g, '-');
  await saveDocx(doc, `Rapor-Massal-Kelas-${kelas}-${db.profile.semester}-${safeTahun}.docx`);
}

// 3. Export Jadwal Pelajaran Kelas (.docx Landscape)
export async function exportScheduleToWord(kelas: KelasLevel, db: SchoolDatabase): Promise<void> {
  const waliKelas = db.ptk.find((p) => p.waliKelas === kelas);
  const kepsekNama = db.profile.kepalaSekolahNama || '....................';
  const kepsekNip = db.profile.kepalaSekolahNip || '';
  const hariList: ScheduleSlot['hari'][] = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const jamList = [
    { jamKe: 1, waktu: '07:30 - 08:05' },
    { jamKe: 2, waktu: '08:05 - 08:40' },
    { jamKe: 3, waktu: '08:40 - 09:15' },
    { jamKe: 4, waktu: '09:30 - 10:05' },
    { jamKe: 5, waktu: '10:05 - 10:40' },
    { jamKe: 6, waktu: '10:40 - 11:15' },
  ];

  const rows = jamList.map((jam) => {
    const cells = hariList.map((hari) => {
      const slot = db.schedules.find(
        (s) => s.kelas === kelas && s.hari === hari && s.jamKe === jam.jamKe
      );
      if (!slot) return makeTextCell('-', { align: AlignmentType.CENTER, size: 18 });
      const mapel = db.subjects.find((m) => m.id === slot.mapelId);
      const guru = db.ptk.find((p) => p.id === slot.ptkId);
      return new TableCell({
        margins: CELL_PADDING,
        children: [
          new Paragraph({
            spacing: { after: 20 },
            children: [
              new TextRun({
                text: mapel?.singkatan || mapel?.nama || '-',
                font: FONT_OFFICIAL,
                size: 19,
                bold: true,
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 0 },
            children: [
              new TextRun({ text: guru?.nama || '-', font: FONT_OFFICIAL, size: 16 }),
            ],
          }),
        ],
      });
    });

    return new TableRow({
      children: [
        makeTextCell(`Jam ${jam.jamKe}\n(${jam.waktu})`, { bold: true, widthPct: 16, size: 18 }),
        ...cells,
      ],
    });
  });

  const table = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: FULL_TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeTextCell('Jam & Waktu', { bold: true, widthPct: 16, shade: 'E2E8F0', size: 19 }),
          ...hariList.map((h) =>
            makeTextCell(h, {
              bold: true,
              align: AlignmentType.CENTER,
              widthPct: 14,
              shade: 'E2E8F0',
              size: 19,
            })
          ),
        ],
      }),
      ...rows,
    ],
  });

  const doc = new Document({
    sections: [
      {
        properties: buildPageMargin(true),
        children: [
          ...buildKopSuratParagraphs(db.profile),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 40, after: 40 },
            children: [
              new TextRun({
                text: `JADWAL PELAJARAN KELAS ${kelas}`,
                font: FONT_OFFICIAL,
                size: 24,
                bold: true,
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 180 },
            children: [
              new TextRun({
                text: `Tahun Pelajaran ${db.profile.tahunPelajaran} · Semester ${db.profile.semester} · Wali Kelas: ${waliKelas?.nama || '-'}`,
                font: FONT_OFFICIAL,
                size: 20,
              }),
            ],
          }),
          table,
          new Paragraph({ spacing: { after: 200 }, children: [] }),
          buildSignatureBlock(
            `Wali Kelas ${kelas}`,
            waliKelas?.nama || '....................',
            waliKelas?.nip || '',
            `${db.profile.kotaTandaTangan || db.profile.kabupaten || 'Tempat'}, ${formatTanggalIndo(db.profile.tanggalRapor)}`,
            `Kepala ${db.profile.namaSekolah}`,
            kepsekNama,
            kepsekNip
          ),
        ],
      },
    ],
  });

  await saveDocx(doc, `Jadwal-Pelajaran-Kelas-${kelas}.docx`);
}

async function buildOfficialKwitansiChildren(
  tx: BosTransaction,
  db: SchoolDatabase,
  precomputedTte?: { qrDataUrl: string; kodeVerifikasi: string }
): Promise<Array<Paragraph | Table>> {
  const kepsekNama = db.profile.kepalaSekolahNama || '....................';
  const kepsekNip = db.profile.kepalaSekolahNip || '';
  const bendaharaNama = db.profile.bendaharaBosNama || '....................';
  const bendaharaNip = db.profile.bendaharaBosNip || '';

  const sumberDana = tx.sumberDanaBos || 'BOSP Reguler';
  const tanggalKwitansi = tx.tanggalKwitansi || tx.tanggal;
  const tahunAnggaran = tx.tahunAnggaran || tx.tanggal.slice(0, 4);
  const kodeProg = tx.kodeProgramKegiatan || '';
  const namaProg = tx.namaProgramKegiatan || '';
  const kodeSub = tx.kodeSubKomponen || tx.kodeKegiatanArkas || '';
  const namaSub = tx.namaSubKomponen || tx.komponen || '';
  const kodeRek = tx.kodeRekeningArkas || '';
  const namaRek = tx.namaRekeningObjek || '';
  const sudahTerima = tx.sudahTerimaDari || `Bendahara Dana BOSP ${db.profile.namaSekolah}`;

  const qrPayload = {
    jenisDokumen: `Kwitansi ${tx.jenis} BOS`,
    nomorAtauId: tx.noBukti,
    penandaTangan: kepsekNama,
    nip: kepsekNip,
    tanggal: tanggalKwitansi,
    extra: `${tx.komponen} | ${formatRupiah(tx.nominal)}`,
  };
  const qrDataUrl = precomputedTte
    ? precomputedTte.qrDataUrl
    : db.profile.tteQrEnabled !== false
      ? await generateVerificationQrDataUrl(db.profile, qrPayload)
      : '';
  const kodeVerifikasi = precomputedTte
    ? precomputedTte.kodeVerifikasi
    : db.profile.tteQrEnabled !== false
      ? buildVerificationCode(db.profile, qrPayload)
      : '';
  const tteRuns = buildTteImageRuns(qrDataUrl, db.profile.stempelDataUrl);
  const BOX_BORDER = { style: BorderStyle.SINGLE, size: 6, color: '000000' } as const;
  const SOLID_BOX_BORDERS = {
    top: BOX_BORDER,
    bottom: BOX_BORDER,
    left: BOX_BORDER,
    right: BOX_BORDER,
  } as const;
  const TABLE_NO_GRID_BORDERS = {
    top: NO_BORDERS.top,
    bottom: NO_BORDERS.bottom,
    left: NO_BORDERS.left,
    right: NO_BORDERS.right,
    insideHorizontal: NO_BORDERS.top,
    insideVertical: NO_BORDERS.top,
  } as const;

  const dxaCell = (
    text: string,
    widthDxa: number,
    opts?: {
      bold?: boolean;
      italics?: boolean;
      align?: (typeof AlignmentType)[keyof typeof AlignmentType];
      size?: number;
      color?: string;
      columnSpan?: number;
      borders?: {
        top?: (typeof NO_BORDERS)['top'] | typeof BOX_BORDER;
        bottom?: (typeof NO_BORDERS)['bottom'] | typeof BOX_BORDER;
        left?: (typeof NO_BORDERS)['left'] | typeof BOX_BORDER;
        right?: (typeof NO_BORDERS)['right'] | typeof BOX_BORDER;
      };
      margins?: { top: number; bottom: number; left: number; right: number };
      shade?: string;
      verticalAlign?:
        | typeof VerticalAlign.TOP
        | typeof VerticalAlign.CENTER
        | typeof VerticalAlign.BOTTOM;
    }
  ) =>
    new TableCell({
      width: { size: widthDxa, type: WidthType.DXA },
      columnSpan: opts?.columnSpan,
      borders: opts?.borders ?? NO_BORDERS,
      shading: opts?.shade ? { type: ShadingType.CLEAR, fill: opts.shade } : undefined,
      verticalAlign: opts?.verticalAlign ?? VerticalAlign.TOP,
      margins: opts?.margins ?? { top: 32, bottom: 32, left: 20, right: 30 },
      children: [
        new Paragraph({
          alignment: opts?.align ?? AlignmentType.LEFT,
          spacing: { before: 0, after: 0, line: 240 },
          children: [
            new TextRun({
              text,
              font: FONT_OFFICIAL,
              size: opts?.size ?? 18,
              bold: opts?.bold ?? false,
              italics: opts?.italics ?? false,
              color: opts?.color,
            }),
          ],
        }),
      ],
    });

  // Total printable A4 width (210mm - 36mm margins = 174mm ~= 9864 twips -> exact 9840 DXA)
  // Grid Meta: [3120 Label | 220 ':' | 1740 Code | 2360 Desc | 2400 Nomor Box] = 9840
  const metaTable = new Table({
    width: { size: 9840, type: WidthType.DXA },
    columnWidths: [3120, 220, 1740, 2360, 2400],
    layout: TableLayoutType.FIXED,
    borders: TABLE_NO_GRID_BORDERS,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          dxaCell('Sumber Dana', 3120, { size: 18 }),
          dxaCell(':', 220, { size: 18, align: AlignmentType.CENTER }),
          dxaCell(sumberDana, 4100, { size: 18, columnSpan: 2 }),
          dxaCell(`Nomor : ${tx.noBukti}`, 2400, {
            size: 17,
            bold: true,
            align: AlignmentType.CENTER,
            verticalAlign: VerticalAlign.CENTER,
            borders: SOLID_BOX_BORDERS,
            margins: { top: 50, bottom: 50, left: 80, right: 80 },
            shade: 'F8FAFC',
          }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          dxaCell('Tahun Anggaran', 3120, { size: 18 }),
          dxaCell(':', 220, { size: 18, align: AlignmentType.CENTER }),
          dxaCell(tahunAnggaran, 6500, { size: 18, columnSpan: 3 }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          dxaCell('Kode Program/Kegiatan', 3120, { size: 18 }),
          dxaCell(':', 220, { size: 18, align: AlignmentType.CENTER }),
          ...(kodeProg || namaProg
            ? [
                dxaCell(kodeProg || '-', 1740, { size: 18 }),
                dxaCell(namaProg || '-', 4760, { size: 18, columnSpan: 2 }),
              ]
            : [dxaCell('-', 6500, { size: 18, columnSpan: 3 })]),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          dxaCell('Kode Sub Komponen Pembiayaan BOS', 3120, { size: 18 }),
          dxaCell(':', 220, { size: 18, align: AlignmentType.CENTER }),
          ...(kodeSub || namaSub
            ? [
                dxaCell(kodeSub || '-', 1740, { size: 18 }),
                dxaCell(namaSub || '-', 4760, { size: 18, columnSpan: 2 }),
              ]
            : [dxaCell('-', 6500, { size: 18, columnSpan: 3 })]),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          dxaCell('Kode Rekening Rincian Objek Belanja', 3120, { size: 18 }),
          dxaCell(':', 220, { size: 18, align: AlignmentType.CENTER }),
          ...(kodeRek || namaRek
            ? [
                dxaCell(kodeRek || '-', 1740, { size: 17 }),
                dxaCell(namaRek || '-', 4760, { size: 18, columnSpan: 2 }),
              ]
            : [dxaCell('-', 6500, { size: 18, columnSpan: 3 })]),
        ],
      }),
    ],
  });

  // Grid Body: [3120 Label | 220 ':' | 6500 Value] = 9840 (exact colon match with metaTable!)
  const bodyLinesTable = new Table({
    width: { size: 9840, type: WidthType.DXA },
    columnWidths: [3120, 220, 6500],
    layout: TableLayoutType.FIXED,
    borders: TABLE_NO_GRID_BORDERS,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          dxaCell('Sudah Terima Dari', 3120, { size: 19 }),
          dxaCell(':', 220, { size: 19, align: AlignmentType.CENTER }),
          dxaCell(sudahTerima, 6500, { size: 19, bold: true }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          dxaCell('Uang Sebanyak', 3120, { size: 19 }),
          dxaCell(':', 220, { size: 19, align: AlignmentType.CENTER }),
          dxaCell(terbilangRupiah(tx.nominal).toUpperCase(), 6500, {
            size: 19,
            bold: true,
            italics: true,
          }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          dxaCell('Untuk Pembayaran', 3120, { size: 19 }),
          dxaCell(':', 220, { size: 19, align: AlignmentType.CENTER }),
          dxaCell(tx.uraian, 6500, { size: 19 }),
        ],
      }),
    ],
  });

  const detailItems =
    tx.rincianKwitansi && tx.rincianKwitansi.length > 0
      ? tx.rincianKwitansi
      : [
          {
            nama: tx.uraian,
            volume: tx.volume || 1,
            satuan: tx.satuan || 'Paket',
            hargaSatuan: tx.hargaSatuan || tx.nominal,
            subtotal: tx.nominal,
          },
        ];

  // Grid Rincian: [3340 indent | 2540 Item | 1080 Qty | 280 x | 1020 Harga | 480 '= Rp' | 1100 Subtotal] = 9840
  const rincianTable = new Table({
    width: { size: 9840, type: WidthType.DXA },
    columnWidths: [3340, 2540, 1080, 280, 1020, 480, 1100],
    layout: TableLayoutType.FIXED,
    borders: TABLE_NO_GRID_BORDERS,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          dxaCell('', 3340, { size: 18 }),
          dxaCell('Rincian :', 6500, {
            size: 18,
            bold: true,
            columnSpan: 6,
            margins: { top: 60, bottom: 30, left: 20, right: 20 },
          }),
        ],
      }),
      ...detailItems.map(
        (item) =>
          new TableRow({
            cantSplit: true,
            children: [
              dxaCell('', 3340, { size: 18 }),
              dxaCell(`-  ${item.nama}`, 2540, {
                size: 18,
                margins: { top: 24, bottom: 24, left: 20, right: 40 },
              }),
              dxaCell(`${item.volume} ${item.satuan}`, 1080, {
                size: 18,
                align: AlignmentType.RIGHT,
                margins: { top: 24, bottom: 24, left: 20, right: 30 },
              }),
              dxaCell('x', 280, {
                size: 18,
                align: AlignmentType.CENTER,
                margins: { top: 24, bottom: 24, left: 10, right: 10 },
              }),
              dxaCell(formatAngkaRibuan(item.hargaSatuan), 1020, {
                size: 18,
                align: AlignmentType.RIGHT,
                margins: { top: 24, bottom: 24, left: 20, right: 30 },
              }),
              dxaCell('=  Rp', 480, {
                size: 18,
                align: AlignmentType.LEFT,
                margins: { top: 24, bottom: 24, left: 40, right: 10 },
              }),
              dxaCell(formatAngkaRibuan(item.subtotal), 1100, {
                size: 18,
                align: AlignmentType.RIGHT,
                margins: { top: 24, bottom: 24, left: 20, right: 20 },
              }),
            ],
          })
      ),
      new TableRow({
        cantSplit: true,
        children: [
          dxaCell('', 3340, { size: 18 }),
          dxaCell('', 4920, { size: 18, columnSpan: 4 }),
          dxaCell('=  Rp', 480, {
            size: 18,
            bold: true,
            align: AlignmentType.LEFT,
            borders: {
              ...NO_BORDERS,
              top: BOX_BORDER,
              bottom: BOX_BORDER,
            },
            margins: { top: 45, bottom: 45, left: 40, right: 10 },
          }),
          dxaCell(formatAngkaRibuan(tx.nominal), 1100, {
            size: 18,
            bold: true,
            align: AlignmentType.RIGHT,
            borders: {
              ...NO_BORDERS,
              top: BOX_BORDER,
              bottom: BOX_BORDER,
            },
            margins: { top: 45, bottom: 45, left: 20, right: 20 },
          }),
        ],
      }),
    ],
  });

  // Grid JUMLAH: [3120 Label | 220 ':' | 560 'Rp' | 1940 Nominal | 4000 Spacer] = 9840
  const jumlahBoxTable = new Table({
    width: { size: 9840, type: WidthType.DXA },
    columnWidths: [3120, 220, 560, 1940, 4000],
    layout: TableLayoutType.FIXED,
    borders: TABLE_NO_GRID_BORDERS,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          dxaCell('JUMLAH', 3120, {
            size: 20,
            bold: true,
            verticalAlign: VerticalAlign.CENTER,
          }),
          dxaCell(':', 220, {
            size: 20,
            bold: true,
            align: AlignmentType.CENTER,
            verticalAlign: VerticalAlign.CENTER,
          }),
          dxaCell('Rp', 560, {
            size: 21,
            bold: true,
            align: AlignmentType.LEFT,
            verticalAlign: VerticalAlign.CENTER,
            shade: 'F8FAFC',
            borders: {
              top: BOX_BORDER,
              bottom: BOX_BORDER,
              left: BOX_BORDER,
              right: NO_BORDERS.right,
            },
            margins: { top: 65, bottom: 65, left: 100, right: 20 },
          }),
          dxaCell(formatAngkaRibuan(tx.nominal), 1940, {
            size: 21,
            bold: true,
            align: AlignmentType.RIGHT,
            verticalAlign: VerticalAlign.CENTER,
            shade: 'F8FAFC',
            borders: {
              top: BOX_BORDER,
              bottom: BOX_BORDER,
              left: NO_BORDERS.left,
              right: BOX_BORDER,
            },
            margins: { top: 65, bottom: 65, left: 20, right: 110 },
          }),
          dxaCell('', 4000, { size: 18 }),
        ],
      }),
    ],
  });

  // Grid TTD 3 Kolom: [3280 | 3280 | 3280] = 9840
  // Menggunakan 2 baris agar nama Kepala Sekolah, Bendahara, dan Penerima sejajar persis 1 garis lurus!
  const sig3Table = new Table({
    width: { size: 9840, type: WidthType.DXA },
    columnWidths: [3280, 3280, 3280],
    layout: TableLayoutType.FIXED,
    borders: TABLE_NO_GRID_BORDERS,
    rows: [
      new TableRow({
        cantSplit: true,
        height: { value: 1450, rule: HeightRule.ATLEAST },
        children: [
          new TableCell({
            width: { size: 3280, type: WidthType.DXA },
            borders: NO_BORDERS,
            verticalAlign: VerticalAlign.TOP,
            margins: { top: 40, bottom: 40, left: 40, right: 40 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20 },
                children: [new TextRun({ text: 'Setuju Bayar', font: FONT_OFFICIAL, size: 18 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 40 },
                children: [new TextRun({ text: 'Kepala Sekolah', font: FONT_OFFICIAL, size: 18 })],
              }),
              ...(tteRuns.length > 0
                ? [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 40, after: 20 },
                      children: tteRuns,
                    }),
                  ]
                : []),
              ...(kodeVerifikasi
                ? [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 0, after: 20 },
                      children: [
                        new TextRun({
                          text: `TTE: ${kodeVerifikasi}`,
                          font: FONT_OFFICIAL,
                          size: 13,
                          color: '475569',
                        }),
                      ],
                    }),
                  ]
                : []),
            ],
          }),
          new TableCell({
            width: { size: 3280, type: WidthType.DXA },
            borders: NO_BORDERS,
            verticalAlign: VerticalAlign.TOP,
            margins: { top: 40, bottom: 40, left: 40, right: 40 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20 },
                children: [
                  new TextRun({
                    text: `Lunas Bayar, ${formatTanggalIndo(tanggalKwitansi)}`,
                    font: FONT_OFFICIAL,
                    size: 18,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 40 },
                children: [new TextRun({ text: 'Bendahara BOSP', font: FONT_OFFICIAL, size: 18 })],
              }),
            ],
          }),
          new TableCell({
            width: { size: 3280, type: WidthType.DXA },
            borders: NO_BORDERS,
            verticalAlign: VerticalAlign.TOP,
            margins: { top: 40, bottom: 40, left: 40, right: 40 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20 },
                children: [new TextRun({ text: 'Yang Menerima', font: FONT_OFFICIAL, size: 18 })],
              }),
            ],
          }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: 3280, type: WidthType.DXA },
            borders: NO_BORDERS,
            verticalAlign: VerticalAlign.TOP,
            margins: { top: 40, bottom: 20, left: 40, right: 40 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20 },
                children: [
                  new TextRun({
                    text: kepsekNama,
                    font: FONT_OFFICIAL,
                    size: 18,
                    bold: true,
                    underline: {},
                  }),
                ],
              }),
              ...(kepsekNip
                ? [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 0, after: 0 },
                      children: [
                        new TextRun({ text: `NIP. ${kepsekNip}`, font: FONT_OFFICIAL, size: 17 }),
                      ],
                    }),
                  ]
                : []),
            ],
          }),
          new TableCell({
            width: { size: 3280, type: WidthType.DXA },
            borders: NO_BORDERS,
            verticalAlign: VerticalAlign.TOP,
            margins: { top: 40, bottom: 20, left: 40, right: 40 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20 },
                children: [
                  new TextRun({
                    text: bendaharaNama,
                    font: FONT_OFFICIAL,
                    size: 18,
                    bold: true,
                    underline: {},
                  }),
                ],
              }),
              ...(bendaharaNip
                ? [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 0, after: 0 },
                      children: [
                        new TextRun({ text: `NIP. ${bendaharaNip}`, font: FONT_OFFICIAL, size: 17 }),
                      ],
                    }),
                  ]
                : []),
            ],
          }),
          new TableCell({
            width: { size: 3280, type: WidthType.DXA },
            borders: NO_BORDERS,
            verticalAlign: VerticalAlign.TOP,
            margins: { top: 40, bottom: 20, left: 40, right: 40 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20 },
                children: [
                  new TextRun({
                    text: tx.namaTokoAtauPenerima || '....................',
                    font: FONT_OFFICIAL,
                    size: 18,
                    bold: true,
                    underline: {},
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  return [
    ...buildKopSuratParagraphs(db.profile, 9840),
    metaTable,
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 200, after: 200 },
      children: [
        new TextRun({
          text: 'KWITANSI',
          font: FONT_OFFICIAL,
          size: 36,
          bold: true,
          color: '1D4ED8',
          characterSpacing: 180,
        }),
      ],
    }),
    bodyLinesTable,
    new Paragraph({ spacing: { before: 0, after: 40 }, children: [] }),
    rincianTable,
    new Paragraph({ spacing: { before: 0, after: 120 }, children: [] }),
    jumlahBoxTable,
    new Paragraph({ spacing: { before: 0, after: 200 }, children: [] }),
    sig3Table,
  ];
}

// 4. Export Kwitansi BOS (.docx) Sesuai Model Resmi + Kolom Kode Manual + Rincian Item
export async function exportBosReceiptToWord(tx: BosTransaction, db: SchoolDatabase): Promise<void> {
  const children = await buildOfficialKwitansiChildren(tx, db);
  const doc = new Document({
    sections: [
      {
        properties: buildPageMargin(false),
        children,
      },
    ],
  });

  await saveDocx(doc, `Kwitansi-${tx.noBukti.replace(/[^a-zA-Z0-9]+/g, '-')}.docx`);
}

export type BosOfficialBookType = 'bku' | 'bank' | 'tunai' | 'pajak';

// 5. Export Pembukuan Resmi BOS Model Gambar 2 (BKU, Buku Bank, Buku Kas Tunai, Buku Pajak)
export async function exportBosLedgerBookToWord(
  db: SchoolDatabase,
  bookType: BosOfficialBookType,
  options?: { tahun?: number | 'semua'; bulan?: number | 'semua'; tanggalTutup?: string }
): Promise<void> {
  const kepsekNama = db.profile.kepalaSekolahNama || '....................';
  const kepsekNip = db.profile.kepalaSekolahNip || '';
  const bendaharaNama = db.profile.bendaharaBosNama || '....................';
  const bendaharaNip = db.profile.bendaharaBosNip || '';
  const kotaTtd = db.profile.kotaTandaTangan || db.profile.kabupaten || 'Tempat';

  const filterTahun = options?.tahun ?? 'semua';
  const filterBulan = options?.bulan ?? 'semua';
  const summary = computePeriodSummary(db.bosTransactions, filterTahun, filterBulan);

  const bulanText =
    filterBulan === 'semua' ? 'Januari - Desember' : getNamaBulan(filterBulan);
  const tahunText =
    filterTahun === 'semua' ? todayIso().slice(0, 4) : String(filterTahun);
  const periodeSlug = `${bulanText}-${tahunText}`.replace(/[^a-zA-Z0-9]+/g, '-');

  const bookMeta: Record<
    BosOfficialBookType,
    { title: string; badge: string; filePrefix: string }
  > = {
    bku: { title: 'BUKU PEMBANTU KAS UMUM', badge: 'BKU', filePrefix: 'BKU-Umum' },
    bank: { title: 'BUKU PEMBANTU BANK', badge: 'BANK', filePrefix: 'Buku-Bank' },
    tunai: { title: 'BUKU PEMBANTU KAS TUNAI', badge: 'TUNAI', filePrefix: 'Buku-Kas-Tunai' },
    pajak: { title: 'BUKU PEMBANTU PAJAK', badge: 'PAJAK', filePrefix: 'Buku-Pajak' },
  };
  const meta = bookMeta[bookType];

  const prevMonthLabel =
    filterBulan !== 'semua'
      ? filterBulan === 1
        ? `Saldo Tahun Sebelumnya`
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

  interface BookLineRow {
    tanggal: string;
    kodeKeg: string;
    kodeRek: string;
    noBukti: string;
    uraian: string;
    penerimaan: number;
    pengeluaran: number;
    saldo: number;
  }

  const lineRows: BookLineRow[] = [];

  if (bookType === 'bku') {
    summary.periodRows.forEach((r) => {
      const masuk = r.jenis === 'Penerimaan' ? r.nominal : 0;
      const keluar = r.jenis === 'Pengeluaran' ? r.nominal : 0;
      totalPenerimaanCol += masuk;
      totalPengeluaranCol += keluar;
      lineRows.push({
        tanggal: formatShortDateIndo(r.tanggal),
        kodeKeg: r.kodeSubKomponen || r.kodeKegiatanArkas || '-',
        kodeRek: r.kodeRekeningArkas || '-',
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

  const headerInfoTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: { ...NO_BORDERS, insideHorizontal: NO_BORDERS.top, insideVertical: NO_BORDERS.top },
    rows: [
      new TableRow({
        children: [
          makeTextCell('NPSN', { widthPct: 18, size: 17, borderless: true }),
          makeTextCell(`: ${db.profile.npsn || '-'}`, { widthPct: 62, size: 17, borderless: true }),
          new TableCell({
            width: { size: 20, type: WidthType.PERCENTAGE },
            borders: FULL_TABLE_BORDERS,
            margins: { top: 40, bottom: 40, left: 60, right: 60 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: meta.badge, font: FONT_OFFICIAL, size: 18, bold: true })],
              }),
            ],
          }),
        ],
      }),
      new TableRow({
        children: [
          makeTextCell('Nama Sekolah', { widthPct: 18, size: 17, borderless: true }),
          makeTextCell(`: ${db.profile.namaSekolah}`, { widthPct: 62, size: 17, borderless: true }),
          makeTextCell('', { widthPct: 20, size: 17, borderless: true }),
        ],
      }),
      new TableRow({
        children: [
          makeTextCell('Desa/Kecamatan', { widthPct: 18, size: 17, borderless: true }),
          makeTextCell(
            `: ${[db.profile.desa, db.profile.kecamatan].filter(Boolean).join(' / ') || db.profile.alamat || '-'}`,
            { widthPct: 62, size: 17, borderless: true }
          ),
          makeTextCell('', { widthPct: 20, size: 17, borderless: true }),
        ],
      }),
      new TableRow({
        children: [
          makeTextCell('Kabupaten', { widthPct: 18, size: 17, borderless: true }),
          makeTextCell(`: ${db.profile.kabupaten || '-'}`, { widthPct: 62, size: 17, borderless: true }),
          makeTextCell('', { widthPct: 20, size: 17, borderless: true }),
        ],
      }),
      new TableRow({
        children: [
          makeTextCell('Provinsi', { widthPct: 18, size: 17, borderless: true }),
          makeTextCell(`: ${db.profile.provinsi || '-'}`, { widthPct: 62, size: 17, borderless: true }),
          makeTextCell('', { widthPct: 20, size: 17, borderless: true }),
        ],
      }),
      new TableRow({
        children: [
          makeTextCell('Sumber Dana', { widthPct: 18, size: 17, borderless: true }),
          makeTextCell(': BOSP Reguler', { widthPct: 62, size: 17, borderless: true }),
          makeTextCell('', { widthPct: 20, size: 17, borderless: true }),
        ],
      }),
    ],
  });

  const ledgerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: FULL_TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeTextCell('NO.', { bold: true, align: AlignmentType.CENTER, widthPct: 5, shade: 'E2E8F0', size: 16 }),
          makeTextCell('TANGGAL', { bold: true, align: AlignmentType.CENTER, widthPct: 10, shade: 'E2E8F0', size: 16 }),
          makeTextCell('KODE KEGIATAN', { bold: true, align: AlignmentType.CENTER, widthPct: 11, shade: 'E2E8F0', size: 15 }),
          makeTextCell('KODE REKENING', { bold: true, align: AlignmentType.CENTER, widthPct: 13, shade: 'E2E8F0', size: 15 }),
          makeTextCell('NO. BUKTI', { bold: true, align: AlignmentType.CENTER, widthPct: 10, shade: 'E2E8F0', size: 15 }),
          makeTextCell('URAIAN', { bold: true, align: AlignmentType.CENTER, widthPct: 21, shade: 'E2E8F0', size: 16 }),
          makeTextCell('PENERIMAAN', { bold: true, align: AlignmentType.CENTER, widthPct: 10, shade: 'E2E8F0', size: 16 }),
          makeTextCell('PENGELUARAN', { bold: true, align: AlignmentType.CENTER, widthPct: 10, shade: 'E2E8F0', size: 16 }),
          makeTextCell('SALDO', { bold: true, align: AlignmentType.CENTER, widthPct: 10, shade: 'E2E8F0', size: 16 }),
        ],
      }),
      new TableRow({
        tableHeader: true,
        children: ['1', '2', '3', '3', '4', '5', '6', '7', '8'].map((n) =>
          makeTextCell(n, { bold: true, align: AlignmentType.CENTER, shade: 'F8FAFC', size: 15 })
        ),
      }),
      ...(bookType !== 'pajak'
        ? [
            new TableRow({
              children: [
                makeTextCell('', { align: AlignmentType.CENTER, size: 16 }),
                makeTextCell('', { align: AlignmentType.CENTER, size: 16 }),
                makeTextCell('', { size: 16 }),
                makeTextCell('', { size: 16 }),
                makeTextCell('', { size: 16 }),
                makeTextCell(prevMonthLabel, { size: 16 }),
                makeTextCell(`Rp ${formatAngkaRibuan(saldoAwalBuku)}`, { align: AlignmentType.RIGHT, size: 16 }),
                makeTextCell('Rp -', { align: AlignmentType.RIGHT, size: 16 }),
                makeTextCell(`Rp ${formatAngkaRibuan(saldoAwalBuku)}`, { align: AlignmentType.RIGHT, size: 16 }),
              ],
            }),
          ]
        : []),
      ...lineRows.map(
        (r, idx) =>
          new TableRow({
            children: [
              makeTextCell(String(idx + 1), { align: AlignmentType.CENTER, size: 16 }),
              makeTextCell(r.tanggal, { align: AlignmentType.CENTER, size: 16 }),
              makeTextCell(r.kodeKeg, { align: AlignmentType.CENTER, size: 15 }),
              makeTextCell(r.kodeRek, { align: AlignmentType.CENTER, size: 15 }),
              makeTextCell(r.noBukti, { align: AlignmentType.CENTER, size: 15 }),
              makeTextCell(r.uraian, { size: 16 }),
              makeTextCell(r.penerimaan > 0 ? `Rp ${formatAngkaRibuan(r.penerimaan)}` : '', {
                align: AlignmentType.RIGHT,
                size: 16,
              }),
              makeTextCell(r.pengeluaran > 0 ? `Rp ${formatAngkaRibuan(r.pengeluaran)}` : '', {
                align: AlignmentType.RIGHT,
                size: 16,
              }),
              makeTextCell(`Rp ${formatAngkaRibuan(r.saldo)}`, { align: AlignmentType.RIGHT, size: 16 }),
            ],
          })
      ),
      new TableRow({
        children: [
          makeTextCell('', { shade: 'F1F5F9', size: 16 }),
          makeTextCell('', { shade: 'F1F5F9', size: 16 }),
          makeTextCell('', { shade: 'F1F5F9', size: 16 }),
          makeTextCell('', { shade: 'F1F5F9', size: 16 }),
          makeTextCell('', { shade: 'F1F5F9', size: 16 }),
          makeTextCell('JUMLAH', { bold: true, align: AlignmentType.CENTER, shade: 'F1F5F9', size: 16 }),
          makeTextCell(`Rp ${formatAngkaRibuan(totalPenerimaanCol)}`, {
            bold: true,
            align: AlignmentType.RIGHT,
            shade: 'F1F5F9',
            size: 16,
          }),
          makeTextCell(`Rp ${formatAngkaRibuan(totalPengeluaranCol)}`, {
            bold: true,
            align: AlignmentType.RIGHT,
            shade: 'F1F5F9',
            size: 16,
          }),
          makeTextCell(`Rp ${formatAngkaRibuan(saldoAkhirBuku)}`, {
            bold: true,
            align: AlignmentType.RIGHT,
            shade: 'F1F5F9',
            size: 16,
          }),
        ],
      }),
    ],
  });

  const closingIso = options?.tanggalTutup || todayIso();
  const closingTable = new Table({
    width: { size: 65, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: { ...NO_BORDERS, insideHorizontal: NO_BORDERS.top, insideVertical: NO_BORDERS.top },
    rows:
      bookType === 'pajak'
        ? [
            new TableRow({
              children: [
                makeTextCell('Total Pajak Dipungut', { bold: true, widthPct: 60, size: 17, borderless: true }),
                makeTextCell(`Rp ${formatAngkaRibuan(summary.totalPajakDipungut)}`, {
                  bold: true,
                  align: AlignmentType.RIGHT,
                  widthPct: 40,
                  size: 17,
                  borderless: true,
                }),
              ],
            }),
            new TableRow({
              children: [
                makeTextCell('- Pajak Sudah Disetor (NTPN)', { widthPct: 60, size: 17, borderless: true }),
                makeTextCell(`Rp ${formatAngkaRibuan(summary.totalPajakDisetor)}`, {
                  align: AlignmentType.RIGHT,
                  widthPct: 40,
                  size: 17,
                  borderless: true,
                }),
              ],
            }),
            new TableRow({
              children: [
                makeTextCell('- Saldo Pajak Belum Disetor', { bold: true, widthPct: 60, size: 17, borderless: true }),
                makeTextCell(`Rp ${formatAngkaRibuan(summary.totalPajakBelumSetor)}`, {
                  bold: true,
                  align: AlignmentType.RIGHT,
                  widthPct: 40,
                  size: 17,
                  borderless: true,
                }),
              ],
            }),
          ]
        : [
            new TableRow({
              children: [
                makeTextCell(`Saldo ${meta.title.replace('BUKU PEMBANTU ', 'Buku Pembantu ')}`, {
                  bold: true,
                  widthPct: 60,
                  size: 17,
                  borderless: true,
                }),
                makeTextCell(`Rp ${formatAngkaRibuan(saldoAkhirBuku)}`, {
                  bold: true,
                  align: AlignmentType.RIGHT,
                  widthPct: 40,
                  size: 17,
                  borderless: true,
                }),
              ],
            }),
            new TableRow({
              children: [
                makeTextCell('Terdiri dari :', { widthPct: 60, size: 17, borderless: true }),
                makeTextCell('', { widthPct: 40, size: 17, borderless: true }),
              ],
            }),
            new TableRow({
              children: [
                makeTextCell('- Saldo Bank', { widthPct: 60, size: 17, borderless: true }),
                makeTextCell(`Rp ${formatAngkaRibuan(summary.saldoAkhirBank)}`, {
                  align: AlignmentType.RIGHT,
                  widthPct: 40,
                  size: 17,
                  borderless: true,
                }),
              ],
            }),
            new TableRow({
              children: [
                makeTextCell('- Saldo Kas Tunai', { widthPct: 60, size: 17, borderless: true }),
                makeTextCell(`Rp ${formatAngkaRibuan(summary.saldoAkhirTunai)}`, {
                  align: AlignmentType.RIGHT,
                  widthPct: 40,
                  size: 17,
                  borderless: true,
                }),
              ],
            }),
            new TableRow({
              children: [
                makeTextCell('Jumlah', { bold: true, widthPct: 60, size: 17, borderless: true }),
                makeTextCell(`Rp ${formatAngkaRibuan(summary.saldoAkhirTotal)}`, {
                  bold: true,
                  align: AlignmentType.RIGHT,
                  widthPct: 40,
                  size: 17,
                  borderless: true,
                }),
              ],
            }),
          ],
  });

  const qrPayload = {
    jenisDokumen: `${meta.title} (${bulanText} ${tahunText})`,
    nomorAtauId: db.profile.npsn || db.profile.namaSekolah,
    penandaTangan: kepsekNama,
    nip: kepsekNip,
    tanggal: closingIso,
    extra: `Saldo Akhir ${formatRupiah(saldoAkhirBuku)}`,
  };
  const qrDataUrl =
    db.profile.tteQrEnabled !== false ? await generateVerificationQrDataUrl(db.profile, qrPayload) : '';
  const kodeVerifikasi =
    db.profile.tteQrEnabled !== false ? buildVerificationCode(db.profile, qrPayload) : '';

  const doc = new Document({
    sections: [
      {
        properties: buildPageMargin(true),
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 20 },
            children: [
              new TextRun({ text: meta.title, font: FONT_OFFICIAL, size: 22, bold: true }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 120 },
            children: [
              new TextRun({
                text: `BULAN: ${bulanText}   TAHUN: ${tahunText}`,
                font: FONT_OFFICIAL,
                size: 19,
                bold: true,
              }),
            ],
          }),
          headerInfoTable,
          new Paragraph({ spacing: { after: 100 }, children: [] }),
          ledgerTable,
          new Paragraph({
            spacing: { before: 140, after: 80 },
            children: [
              new TextRun({
                text: `Pada hari ini ${formatHariTanggalIndo(closingIso)} ${meta.title} Ditutup dengan keadaan/posisi buku sebagai berikut :`,
                font: FONT_OFFICIAL,
                size: 17,
              }),
            ],
          }),
          closingTable,
          new Paragraph({ spacing: { after: 180 }, children: [] }),
          buildSignatureBlock(
            `Mengetahui\nKepala Sekolah`,
            kepsekNama,
            kepsekNip,
            `${kotaTtd}, ${formatTanggalIndo(closingIso)}`,
            'Bendahara',
            bendaharaNama,
            bendaharaNip,
            {
              qrDataUrl,
              stampDataUrl: db.profile.stempelDataUrl,
              kodeVerifikasi,
            }
          ),
        ],
      },
    ],
  });

  await saveDocx(doc, `${meta.filePrefix}-${periodeSlug}.docx`);
}

export async function exportBosBkuToWord(
  db: SchoolDatabase,
  options?: { tahun?: number | 'semua'; bulan?: number | 'semua' }
): Promise<void> {
  return exportBosLedgerBookToWord(db, 'bku', options);
}

// 5B. Export Paket Bundel SPJ / LPJ Lengkap Satu Klik (.docx)
export async function exportBosSpjBundleToWord(
  db: SchoolDatabase,
  options: {
    tahun: number | 'semua';
    bulan: number | 'semua';
    closure?: BosMonthlyClosure;
    tanggalTutup?: string;
  }
): Promise<void> {
  const kepsekNama = db.profile.kepalaSekolahNama || '....................';
  const kepsekNip = db.profile.kepalaSekolahNip || '';
  const bendaharaNama = db.profile.bendaharaBosNama || '....................';
  const bendaharaNip = db.profile.bendaharaBosNip || '';
  const kotaTtd = db.profile.kotaTandaTangan || db.profile.kabupaten || 'Tempat';

  const summary = computePeriodSummary(db.bosTransactions, options.tahun, options.bulan);
  const periodeLabel =
    options.bulan !== 'semua' && options.tahun !== 'semua'
      ? `Bulan ${getNamaBulan(options.bulan)} ${options.tahun}`
      : options.tahun !== 'semua'
        ? `Tahun Anggaran ${options.tahun}`
        : `${db.profile.tahunPelajaran} (${db.profile.semester})`;
  const resolvedClosingIso =
    options.tanggalTutup || options.closure?.tanggalPenutupan || todayIso();

  const sptjmQrPayload = {
    jenisDokumen: `SPTJM & Paket SPJ BOS (${periodeLabel})`,
    nomorAtauId: db.profile.npsn || db.profile.namaSekolah,
    penandaTangan: kepsekNama,
    nip: kepsekNip,
    tanggal: resolvedClosingIso,
    extra: `Realisasi ${formatRupiah(summary.totalKeluar)}`,
  };
  const sptjmQrDataUrl =
    db.profile.tteQrEnabled !== false ? await generateVerificationQrDataUrl(db.profile, sptjmQrPayload) : '';
  const sptjmKode =
    db.profile.tteQrEnabled !== false ? buildVerificationCode(db.profile, sptjmQrPayload) : '';

  // Bagian 1: SPTJM & Rekapitulasi Komponen (Portrait)
  const rekapTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: FULL_TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeTextCell('No', { bold: true, align: AlignmentType.CENTER, widthPct: 6, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Komponen Penggunaan BOSP / RKAS', { bold: true, widthPct: 40, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Pagu RKAS', { bold: true, align: AlignmentType.RIGHT, widthPct: 18, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Realisasi Periode', { bold: true, align: AlignmentType.RIGHT, widthPct: 18, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Sisa Pagu', { bold: true, align: AlignmentType.RIGHT, widthPct: 18, shade: 'E2E8F0', size: 18 }),
        ],
      }),
      ...db.bosBudgets.map((b, idx) => {
        const realisasiPeriode = summary.periodRows
          .filter((t) => t.jenis === 'Pengeluaran' && t.komponen === b.komponen)
          .reduce((s, t) => s + t.nominal, 0);
        const totalRealisasi = db.bosTransactions
          .filter((t) => t.jenis === 'Pengeluaran' && t.komponen === b.komponen)
          .reduce((s, t) => s + t.nominal, 0);
        return new TableRow({
          children: [
            makeTextCell(String(idx + 1), { align: AlignmentType.CENTER, widthPct: 6, size: 18 }),
            makeTextCell(b.komponen, { widthPct: 40, size: 18 }),
            makeTextCell(formatRupiah(b.paguAnggaran), { align: AlignmentType.RIGHT, widthPct: 18, size: 18 }),
            makeTextCell(formatRupiah(realisasiPeriode), { align: AlignmentType.RIGHT, widthPct: 18, size: 18 }),
            makeTextCell(formatRupiah(b.paguAnggaran - totalRealisasi), { align: AlignmentType.RIGHT, widthPct: 18, size: 18 }),
          ],
        });
      }),
    ],
  });

  // Bagian 2: BKU Periode (Landscape)
  const bkuTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: FULL_TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeTextCell('No', { bold: true, align: AlignmentType.CENTER, widthPct: 5, shade: 'E2E8F0', size: 17 }),
          makeTextCell('Tanggal', { bold: true, widthPct: 12, shade: 'E2E8F0', size: 17 }),
          makeTextCell('No. Bukti', { bold: true, widthPct: 13, shade: 'E2E8F0', size: 17 }),
          makeTextCell('Uraian Kegiatan & Kode ARKAS', { bold: true, widthPct: 34, shade: 'E2E8F0', size: 17 }),
          makeTextCell('Penerimaan', { bold: true, align: AlignmentType.RIGHT, widthPct: 12, shade: 'E2E8F0', size: 17 }),
          makeTextCell('Pengeluaran', { bold: true, align: AlignmentType.RIGHT, widthPct: 12, shade: 'E2E8F0', size: 17 }),
          makeTextCell('Saldo BKU', { bold: true, align: AlignmentType.RIGHT, widthPct: 12, shade: 'E2E8F0', size: 17 }),
        ],
      }),
      ...summary.periodRows.map((t, idx) =>
        new TableRow({
          children: [
            makeTextCell(String(idx + 1), { align: AlignmentType.CENTER, widthPct: 5, size: 17 }),
            makeTextCell(formatTanggalIndo(t.tanggal), { widthPct: 12, size: 17 }),
            makeTextCell(t.noBukti, { widthPct: 13, size: 17 }),
            makeTextCell(
              `${t.uraian} [${t.komponen}${t.kodeRekeningArkas ? ` · ${t.kodeRekeningArkas}` : ''}]`,
              { widthPct: 34, size: 17 }
            ),
            makeTextCell(t.jenis === 'Penerimaan' ? formatRupiah(t.nominal) : '-', { align: AlignmentType.RIGHT, widthPct: 12, size: 17 }),
            makeTextCell(t.jenis === 'Pengeluaran' ? formatRupiah(t.nominal) : '-', { align: AlignmentType.RIGHT, widthPct: 12, size: 17 }),
            makeTextCell(formatRupiah(t.saldoBerjalan), { align: AlignmentType.RIGHT, bold: true, widthPct: 12, size: 17 }),
          ],
        })
      ),
    ],
  });

  // Bagian 3: Buku Pembantu Bank, Tunai, dan Pajak
  const bankRows = summary.periodRows.filter((r) => r.bankDebet > 0 || r.bankKredit > 0);
  const tunaiRows = summary.periodRows.filter((r) => r.tunaiDebet > 0 || r.tunaiKredit > 0);

  const bankTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: FULL_TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeTextCell('No', { bold: true, align: AlignmentType.CENTER, widthPct: 6, shade: 'E0F2FE', size: 17 }),
          makeTextCell('Tanggal', { bold: true, widthPct: 14, shade: 'E0F2FE', size: 17 }),
          makeTextCell('No. Bukti', { bold: true, widthPct: 14, shade: 'E0F2FE', size: 17 }),
          makeTextCell('Uraian Mutasi Rekening Bank', { bold: true, widthPct: 30, shade: 'E0F2FE', size: 17 }),
          makeTextCell('Debet Bank', { bold: true, align: AlignmentType.RIGHT, widthPct: 12, shade: 'E0F2FE', size: 17 }),
          makeTextCell('Kredit Bank', { bold: true, align: AlignmentType.RIGHT, widthPct: 12, shade: 'E0F2FE', size: 17 }),
          makeTextCell('Saldo Bank', { bold: true, align: AlignmentType.RIGHT, widthPct: 12, shade: 'E0F2FE', size: 17 }),
        ],
      }),
      ...(bankRows.length > 0
        ? bankRows.map((t, idx) =>
            new TableRow({
              children: [
                makeTextCell(String(idx + 1), { align: AlignmentType.CENTER, widthPct: 6, size: 17 }),
                makeTextCell(formatTanggalIndo(t.tanggal), { widthPct: 14, size: 17 }),
                makeTextCell(t.noBukti, { widthPct: 14, size: 17 }),
                makeTextCell(t.uraian, { widthPct: 30, size: 17 }),
                makeTextCell(t.bankDebet > 0 ? formatRupiah(t.bankDebet) : '-', { align: AlignmentType.RIGHT, widthPct: 12, size: 17 }),
                makeTextCell(t.bankKredit > 0 ? formatRupiah(t.bankKredit) : '-', { align: AlignmentType.RIGHT, widthPct: 12, size: 17 }),
                makeTextCell(formatRupiah(t.saldoBankBerjalan), { align: AlignmentType.RIGHT, bold: true, widthPct: 12, size: 17 }),
              ],
            })
          )
        : [
            new TableRow({
              children: [
                makeTextCell('-', { align: AlignmentType.CENTER, widthPct: 6, size: 17 }),
                makeTextCell('-', { widthPct: 14, size: 17 }),
                makeTextCell('-', { widthPct: 14, size: 17 }),
                makeTextCell('Tidak ada mutasi bank pada periode ini', { widthPct: 30, size: 17 }),
                makeTextCell('-', { align: AlignmentType.RIGHT, widthPct: 12, size: 17 }),
                makeTextCell('-', { align: AlignmentType.RIGHT, widthPct: 12, size: 17 }),
                makeTextCell(formatRupiah(summary.saldoAkhirBank), { align: AlignmentType.RIGHT, widthPct: 12, size: 17 }),
              ],
            }),
          ]),
    ],
  });

  const tunaiTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: FULL_TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeTextCell('No', { bold: true, align: AlignmentType.CENTER, widthPct: 6, shade: 'FEF3C7', size: 17 }),
          makeTextCell('Tanggal', { bold: true, widthPct: 14, shade: 'FEF3C7', size: 17 }),
          makeTextCell('No. Bukti', { bold: true, widthPct: 14, shade: 'FEF3C7', size: 17 }),
          makeTextCell('Uraian Mutasi Kas Tunai', { bold: true, widthPct: 30, shade: 'FEF3C7', size: 17 }),
          makeTextCell('Debet Tunai', { bold: true, align: AlignmentType.RIGHT, widthPct: 12, shade: 'FEF3C7', size: 17 }),
          makeTextCell('Kredit Tunai', { bold: true, align: AlignmentType.RIGHT, widthPct: 12, shade: 'FEF3C7', size: 17 }),
          makeTextCell('Saldo Tunai', { bold: true, align: AlignmentType.RIGHT, widthPct: 12, shade: 'FEF3C7', size: 17 }),
        ],
      }),
      ...(tunaiRows.length > 0
        ? tunaiRows.map((t, idx) =>
            new TableRow({
              children: [
                makeTextCell(String(idx + 1), { align: AlignmentType.CENTER, widthPct: 6, size: 17 }),
                makeTextCell(formatTanggalIndo(t.tanggal), { widthPct: 14, size: 17 }),
                makeTextCell(t.noBukti, { widthPct: 14, size: 17 }),
                makeTextCell(t.uraian, { widthPct: 30, size: 17 }),
                makeTextCell(t.tunaiDebet > 0 ? formatRupiah(t.tunaiDebet) : '-', { align: AlignmentType.RIGHT, widthPct: 12, size: 17 }),
                makeTextCell(t.tunaiKredit > 0 ? formatRupiah(t.tunaiKredit) : '-', { align: AlignmentType.RIGHT, widthPct: 12, size: 17 }),
                makeTextCell(formatRupiah(t.saldoTunaiBerjalan), { align: AlignmentType.RIGHT, bold: true, widthPct: 12, size: 17 }),
              ],
            })
          )
        : [
            new TableRow({
              children: [
                makeTextCell('-', { align: AlignmentType.CENTER, widthPct: 6, size: 17 }),
                makeTextCell('-', { widthPct: 14, size: 17 }),
                makeTextCell('-', { widthPct: 14, size: 17 }),
                makeTextCell('Tidak ada mutasi tunai pada periode ini', { widthPct: 30, size: 17 }),
                makeTextCell('-', { align: AlignmentType.RIGHT, widthPct: 12, size: 17 }),
                makeTextCell('-', { align: AlignmentType.RIGHT, widthPct: 12, size: 17 }),
                makeTextCell(formatRupiah(summary.saldoAkhirTunai), { align: AlignmentType.RIGHT, widthPct: 12, size: 17 }),
              ],
            }),
          ]),
    ],
  });

  const taxTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: FULL_TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeTextCell('No', { bold: true, align: AlignmentType.CENTER, widthPct: 6, shade: 'EDE9FE', size: 17 }),
          makeTextCell('Tanggal & Bukti', { bold: true, widthPct: 18, shade: 'EDE9FE', size: 17 }),
          makeTextCell('Uraian Transaksi', { bold: true, widthPct: 28, shade: 'EDE9FE', size: 17 }),
          makeTextCell('Jenis Pajak', { bold: true, widthPct: 12, shade: 'EDE9FE', size: 17 }),
          makeTextCell('Nominal Pajak', { bold: true, align: AlignmentType.RIGHT, widthPct: 14, shade: 'EDE9FE', size: 17 }),
          makeTextCell('Status & NTPN', { bold: true, widthPct: 22, shade: 'EDE9FE', size: 17 }),
        ],
      }),
      ...(summary.taxRows.length > 0
        ? summary.taxRows.map((t, idx) =>
            new TableRow({
              children: [
                makeTextCell(String(idx + 1), { align: AlignmentType.CENTER, widthPct: 6, size: 17 }),
                makeTextCell(`${formatTanggalIndo(t.tanggal)} (${t.noBukti})`, { widthPct: 18, size: 17 }),
                makeTextCell(t.uraian, { widthPct: 28, size: 17 }),
                makeTextCell(t.pajakJenis || '-', { widthPct: 12, size: 17 }),
                makeTextCell(formatRupiah(t.pajakNominal || 0), { align: AlignmentType.RIGHT, bold: true, widthPct: 14, size: 17 }),
                makeTextCell(`${t.pajakStatus || 'Belum Disetor'}${t.ntpn ? ` · NTPN ${t.ntpn}` : ''}`, { widthPct: 22, size: 17 }),
              ],
            })
          )
        : [
            new TableRow({
              children: [
                makeTextCell('-', { align: AlignmentType.CENTER, widthPct: 6, size: 17 }),
                makeTextCell('-', { widthPct: 18, size: 17 }),
                makeTextCell('Tidak ada pungutan pajak pada periode ini', { widthPct: 28, size: 17 }),
                makeTextCell('-', { widthPct: 12, size: 17 }),
                makeTextCell('Rp 0', { align: AlignmentType.RIGHT, widthPct: 14, size: 17 }),
                makeTextCell('-', { widthPct: 22, size: 17 }),
              ],
            }),
          ]),
    ],
  });

  // Bagian 4: Berita Acara Pemeriksaan Kas & Register Penutupan Kas
  const baSaldoBank = options.closure?.saldoBankFisik ?? summary.saldoAkhirBank;
  const baSaldoTunai = options.closure?.saldoTunaiBrankas ?? summary.saldoAkhirTunai;
  const baTanggal = resolvedClosingIso;

  const baTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: FULL_TABLE_BORDERS,
    rows: [
      new TableRow({
        children: [
          makeTextCell('Uraian Pemeriksaan Kas', { bold: true, shade: 'F1F5F9', widthPct: 60, size: 19 }),
          makeTextCell('Jumlah (Rp)', { bold: true, align: AlignmentType.RIGHT, shade: 'F1F5F9', widthPct: 40, size: 19 }),
        ],
      }),
      new TableRow({
        children: [
          makeTextCell('1. Saldo Awal Periode', { widthPct: 60, size: 19 }),
          makeTextCell(formatRupiah(summary.saldoAwalTotal), { align: AlignmentType.RIGHT, widthPct: 40, size: 19 }),
        ],
      }),
      new TableRow({
        children: [
          makeTextCell('2. Jumlah Penerimaan Periode Ini', { widthPct: 60, size: 19 }),
          makeTextCell(formatRupiah(summary.totalMasuk), { align: AlignmentType.RIGHT, widthPct: 40, size: 19 }),
        ],
      }),
      new TableRow({
        children: [
          makeTextCell('3. Jumlah Pengeluaran Periode Ini', { widthPct: 60, size: 19 }),
          makeTextCell(formatRupiah(summary.totalKeluar), { align: AlignmentType.RIGHT, widthPct: 40, size: 19 }),
        ],
      }),
      new TableRow({
        children: [
          makeTextCell('4. Saldo Akhir Menurut Buku Kas Umum (BKU)', { bold: true, widthPct: 60, size: 19 }),
          makeTextCell(formatRupiah(summary.saldoAkhirTotal), { bold: true, align: AlignmentType.RIGHT, widthPct: 40, size: 19 }),
        ],
      }),
      new TableRow({
        children: [
          makeTextCell('5. Uang Tunai di Brankas Bendahara', { widthPct: 60, size: 19 }),
          makeTextCell(formatRupiah(baSaldoTunai), { align: AlignmentType.RIGHT, widthPct: 40, size: 19 }),
        ],
      }),
      new TableRow({
        children: [
          makeTextCell('6. Saldo Rekening Bank Sekolah', { widthPct: 60, size: 19 }),
          makeTextCell(formatRupiah(baSaldoBank), { align: AlignmentType.RIGHT, widthPct: 40, size: 19 }),
        ],
      }),
      new TableRow({
        children: [
          makeTextCell('7. Total Kas Fisik (Tunai + Bank) & Selisih', { bold: true, shade: 'F8FAFC', widthPct: 60, size: 19 }),
          makeTextCell(
            `${formatRupiah(baSaldoTunai + baSaldoBank)} (Selisih: ${formatRupiah(
              baSaldoTunai + baSaldoBank - summary.saldoAkhirTotal
            )})`,
            { bold: true, align: AlignmentType.RIGHT, shade: 'F8FAFC', widthPct: 40, size: 19 }
          ),
        ],
      }),
    ],
  });

  // Bagian 5: Lampiran Kwitansi Pengeluaran Periode
  const pengeluaranPeriode = summary.periodRows.filter((t) => t.jenis === 'Pengeluaran');
  const kwitansiSections = await Promise.all(
    pengeluaranPeriode.map(async (tx) => ({
      properties: buildPageMargin(false),
      children: await buildOfficialKwitansiChildren(tx, db, {
        qrDataUrl: sptjmQrDataUrl,
        kodeVerifikasi: sptjmKode,
      }),
    }))
  );

  const doc = new Document({
    sections: [
      // Halaman 1: SPTJM & Rekapitulasi
      {
        properties: buildPageMargin(false),
        children: [
          ...buildKopSuratParagraphs(db.profile),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 40, after: 140 },
            children: [
              new TextRun({
                text: 'SURAT PERNYATAAN TANGGUNG JAWAB MUTLAK (SPTJM)',
                font: FONT_OFFICIAL,
                size: 24,
                bold: true,
                underline: {},
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 120 },
            children: [
              new TextRun({
                text: `Yang bertanda tangan di bawah ini, Kepala ${db.profile.namaSekolah} (NPSN: ${
                  db.profile.npsn || '-'
                }), menyatakan bahwa kami bertanggung jawab mutlak atas seluruh realisasi penggunaan Dana BOSP periode ${periodeLabel}:`,
                font: FONT_OFFICIAL,
                size: 20,
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 80 },
            children: [
              new TextRun({
                text: `• Saldo Awal: ${formatRupiah(summary.saldoAwalTotal)}   |   Penerimaan: ${formatRupiah(
                  summary.totalMasuk
                )}   |   Pengeluaran: ${formatRupiah(summary.totalKeluar)}`,
                font: FONT_OFFICIAL,
                size: 20,
                bold: true,
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 140 },
            children: [
              new TextRun({
                text: `• Saldo Akhir Kas: ${formatRupiah(summary.saldoAkhirTotal)} (${terbilangRupiah(
                  summary.saldoAkhirTotal
                )})`,
                font: FONT_OFFICIAL,
                size: 20,
                bold: true,
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 80 },
            children: [
              new TextRun({
                text: 'Rekapitulasi Realisasi per Komponen Penggunaan BOSP / RKAS:',
                font: FONT_OFFICIAL,
                size: 20,
                bold: true,
              }),
            ],
          }),
          rekapTable,
          new Paragraph({ spacing: { after: 220 }, children: [] }),
          buildSignatureBlock(
            'Bendahara Dana BOS',
            bendaharaNama,
            bendaharaNip,
            `${kotaTtd}, ${formatTanggalIndo(resolvedClosingIso)}`,
            `Kepala ${db.profile.namaSekolah}`,
            kepsekNama,
            kepsekNip,
            {
              qrDataUrl: sptjmQrDataUrl,
              stampDataUrl: db.profile.stempelDataUrl,
              kodeVerifikasi: sptjmKode,
            }
          ),
        ],
      },
      // Halaman 2: BKU Periode
      {
        properties: buildPageMargin(true),
        children: [
          ...buildKopSuratParagraphs(db.profile),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 40, after: 140 },
            children: [
              new TextRun({
                text: `BUKU KAS UMUM (BKU) — ${periodeLabel.toUpperCase()}`,
                font: FONT_OFFICIAL,
                size: 22,
                bold: true,
              }),
            ],
          }),
          bkuTable,
        ],
      },
      // Halaman 3: Buku Pembantu Bank, Tunai & Pajak
      {
        properties: buildPageMargin(true),
        children: [
          ...buildKopSuratParagraphs(db.profile),
          new Paragraph({
            spacing: { before: 20, after: 80 },
            children: [
              new TextRun({
                text: `A. BUKU PEMBANTU BANK (${periodeLabel})`,
                font: FONT_OFFICIAL,
                size: 20,
                bold: true,
              }),
            ],
          }),
          bankTable,
          new Paragraph({
            spacing: { before: 160, after: 80 },
            children: [
              new TextRun({
                text: `B. BUKU PEMBANTU KAS TUNAI (${periodeLabel})`,
                font: FONT_OFFICIAL,
                size: 20,
                bold: true,
              }),
            ],
          }),
          tunaiTable,
          new Paragraph({
            spacing: { before: 160, after: 80 },
            children: [
              new TextRun({
                text: `C. BUKU PEMBANTU PAJAK PPN / PPh (${periodeLabel})`,
                font: FONT_OFFICIAL,
                size: 20,
                bold: true,
              }),
            ],
          }),
          taxTable,
        ],
      },
      // Halaman 4: Berita Acara Pemeriksaan Kas
      {
        properties: buildPageMargin(false),
        children: [
          ...buildKopSuratParagraphs(db.profile),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 40, after: 140 },
            children: [
              new TextRun({
                text: `BERITA ACARA PEMERIKSAAN KAS & PENUTUPAN BKU (${periodeLabel.toUpperCase()})`,
                font: FONT_OFFICIAL,
                size: 22,
                bold: true,
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 120 },
            children: [
              new TextRun({
                text: `Pada tanggal ${formatTanggalIndo(baTanggal)}, telah dilakukan pemeriksaan kas dan penutupan Buku Kas Umum (BKU) Dana BOS ${db.profile.namaSekolah} dengan hasil sebagai berikut:`,
                font: FONT_OFFICIAL,
                size: 20,
              }),
            ],
          }),
          baTable,
          new Paragraph({ spacing: { after: 220 }, children: [] }),
          buildSignatureBlock(
            'Yang Diperiksa / Bendahara BOS',
            bendaharaNama,
            bendaharaNip,
            `${kotaTtd}, ${formatTanggalIndo(baTanggal)}`,
            `Pemeriksa / Kepala ${db.profile.namaSekolah}`,
            kepsekNama,
            kepsekNip,
            {
              qrDataUrl: sptjmQrDataUrl,
              stampDataUrl: db.profile.stempelDataUrl,
              kodeVerifikasi: sptjmKode,
            }
          ),
        ],
      },
      ...kwitansiSections,
    ],
  });

  await saveDocx(doc, `Paket-SPJ-Lengkap-BOS-${periodeLabel.replace(/[^a-zA-Z0-9]+/g, '-')}.docx`);
}

// 6. Export Buku Induk / Daftar Siswa & Rekapitulasi (.docx Landscape)
export async function exportStudentsToWord(
  students: Student[],
  db: SchoolDatabase,
  labelFilter: string
): Promise<void> {
  const kepsekNama = db.profile.kepalaSekolahNama || '....................';
  const kepsekNip = db.profile.kepalaSekolahNip || '';

  const formatShortTgl = (iso: string) => {
    if (!iso) return '';
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
  };
  const formatTtl = (tempat: string, tanggal: string) => {
    const t = tempat && tempat !== '-' ? tempat.trim() : '';
    const d = formatShortTgl(tanggal);
    if (t && d) return `${t}, ${d}`;
    return t || d || '-';
  };

  // A. Rekapitulasi per Kelas (6..1)
  const activePool = db.students.filter((s) => s.status === 'Aktif');
  const kelasDesc: KelasLevel[] = ['6', '5', '4', '3', '2', '1'];
  const countAg = (group: Student[], ag: string) =>
    group.filter((s) => (s.agama || 'Islam').toLowerCase() === ag.toLowerCase()).length;

  const rekapRows = kelasDesc.map((kls) => {
    const grp = activePool.filter((s) => s.kelas === kls);
    return {
      label: `Kelas ${kls}`,
      L: grp.filter((s) => s.jenisKelamin === 'L').length,
      P: grp.filter((s) => s.jenisKelamin === 'P').length,
      total: grp.length,
      Islam: countAg(grp, 'Islam'),
      Kristen: countAg(grp, 'Kristen'),
      Katolik: countAg(grp, 'Katolik'),
      Hindu: countAg(grp, 'Hindu'),
      Buddha: countAg(grp, 'Buddha'),
      Konghucu: countAg(grp, 'Konghucu'),
      Kepercayaan: countAg(grp, 'Kepercayaan'),
    };
  });

  const tot = rekapRows.reduce(
    (a, r) => ({
      L: a.L + r.L,
      P: a.P + r.P,
      total: a.total + r.total,
      Islam: a.Islam + r.Islam,
      Kristen: a.Kristen + r.Kristen,
      Katolik: a.Katolik + r.Katolik,
      Hindu: a.Hindu + r.Hindu,
      Buddha: a.Buddha + r.Buddha,
      Konghucu: a.Konghucu + r.Konghucu,
      Kepercayaan: a.Kepercayaan + r.Kepercayaan,
    }),
    { L: 0, P: 0, total: 0, Islam: 0, Kristen: 0, Katolik: 0, Hindu: 0, Buddha: 0, Konghucu: 0, Kepercayaan: 0 }
  );

  const rekapTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: FULL_TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeTextCell('Kelas', { bold: true, widthPct: 16, shade: 'E2E8F0', size: 17 }),
          makeTextCell('L', { bold: true, align: AlignmentType.CENTER, widthPct: 7, shade: 'E2E8F0', size: 17 }),
          makeTextCell('P', { bold: true, align: AlignmentType.CENTER, widthPct: 7, shade: 'E2E8F0', size: 17 }),
          makeTextCell('Total', { bold: true, align: AlignmentType.CENTER, widthPct: 8, shade: 'E2E8F0', size: 17 }),
          makeTextCell('Islam', { bold: true, align: AlignmentType.CENTER, widthPct: 8, shade: 'E2E8F0', size: 17 }),
          makeTextCell('Kristen', { bold: true, align: AlignmentType.CENTER, widthPct: 9, shade: 'E2E8F0', size: 17 }),
          makeTextCell('Katolik', { bold: true, align: AlignmentType.CENTER, widthPct: 9, shade: 'E2E8F0', size: 17 }),
          makeTextCell('Hindu', { bold: true, align: AlignmentType.CENTER, widthPct: 8, shade: 'E2E8F0', size: 17 }),
          makeTextCell('Buddha', { bold: true, align: AlignmentType.CENTER, widthPct: 9, shade: 'E2E8F0', size: 17 }),
          makeTextCell('Konghucu', { bold: true, align: AlignmentType.CENTER, widthPct: 9, shade: 'E2E8F0', size: 17 }),
          makeTextCell('Kepercayaan', { bold: true, align: AlignmentType.CENTER, widthPct: 10, shade: 'E2E8F0', size: 17 }),
        ],
      }),
      ...rekapRows.map(
        (r) =>
          new TableRow({
            children: [
              makeTextCell(r.label, { bold: true, size: 17 }),
              makeTextCell(String(r.L), { align: AlignmentType.CENTER, size: 17 }),
              makeTextCell(String(r.P), { align: AlignmentType.CENTER, size: 17 }),
              makeTextCell(String(r.total), { bold: true, align: AlignmentType.CENTER, size: 17 }),
              makeTextCell(String(r.Islam), { align: AlignmentType.CENTER, size: 17 }),
              makeTextCell(String(r.Kristen), { align: AlignmentType.CENTER, size: 17 }),
              makeTextCell(String(r.Katolik), { align: AlignmentType.CENTER, size: 17 }),
              makeTextCell(String(r.Hindu), { align: AlignmentType.CENTER, size: 17 }),
              makeTextCell(String(r.Buddha), { align: AlignmentType.CENTER, size: 17 }),
              makeTextCell(String(r.Konghucu), { align: AlignmentType.CENTER, size: 17 }),
              makeTextCell(String(r.Kepercayaan), { align: AlignmentType.CENTER, size: 17 }),
            ],
          })
      ),
      new TableRow({
        children: [
          makeTextCell('TOTAL KESELURUHAN', { bold: true, shade: 'F1F5F9', size: 17 }),
          makeTextCell(String(tot.L), { bold: true, align: AlignmentType.CENTER, shade: 'F1F5F9', size: 17 }),
          makeTextCell(String(tot.P), { bold: true, align: AlignmentType.CENTER, shade: 'F1F5F9', size: 17 }),
          makeTextCell(String(tot.total), { bold: true, align: AlignmentType.CENTER, shade: 'F1F5F9', size: 17 }),
          makeTextCell(String(tot.Islam), { bold: true, align: AlignmentType.CENTER, shade: 'F1F5F9', size: 17 }),
          makeTextCell(String(tot.Kristen), { bold: true, align: AlignmentType.CENTER, shade: 'F1F5F9', size: 17 }),
          makeTextCell(String(tot.Katolik), { bold: true, align: AlignmentType.CENTER, shade: 'F1F5F9', size: 17 }),
          makeTextCell(String(tot.Hindu), { bold: true, align: AlignmentType.CENTER, shade: 'F1F5F9', size: 17 }),
          makeTextCell(String(tot.Buddha), { bold: true, align: AlignmentType.CENTER, shade: 'F1F5F9', size: 17 }),
          makeTextCell(String(tot.Konghucu), { bold: true, align: AlignmentType.CENTER, shade: 'F1F5F9', size: 17 }),
          makeTextCell(String(tot.Kepercayaan), { bold: true, align: AlignmentType.CENTER, shade: 'F1F5F9', size: 17 }),
        ],
      }),
    ],
  });

  // B. Daftar Peserta Didik
  const lCount = students.filter((s) => s.jenisKelamin === 'L').length;
  const pCount = students.filter((s) => s.jenisKelamin === 'P').length;

  const table = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: FULL_TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeTextCell('No', { bold: true, align: AlignmentType.CENTER, widthPct: 5, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Nama Siswa', { bold: true, widthPct: 24, shade: 'E2E8F0', size: 18 }),
          makeTextCell('NISN', { bold: true, widthPct: 14, shade: 'E2E8F0', size: 18 }),
          makeTextCell('L/P', { bold: true, align: AlignmentType.CENTER, widthPct: 6, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Tempat, Tgl Lahir', { bold: true, widthPct: 21, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Agama', { bold: true, widthPct: 10, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Kelas', { bold: true, align: AlignmentType.CENTER, widthPct: 10, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Status', { bold: true, align: AlignmentType.CENTER, widthPct: 10, shade: 'E2E8F0', size: 18 }),
        ],
      }),
      ...students.map(
        (s, idx) =>
          new TableRow({
            children: [
              makeTextCell(String(idx + 1), { align: AlignmentType.CENTER, size: 18 }),
              makeTextCell(s.nama, { bold: true, size: 18 }),
              makeTextCell(s.nisn || '-', { size: 18 }),
              makeTextCell(s.jenisKelamin, { align: AlignmentType.CENTER, size: 18 }),
              makeTextCell(formatTtl(s.tempatLahir, s.tanggalLahir), { size: 18 }),
              makeTextCell(s.agama || 'Islam', { size: 18 }),
              makeTextCell(`Kelas ${s.kelas}`, { align: AlignmentType.CENTER, size: 18 }),
              makeTextCell(s.status, { align: AlignmentType.CENTER, size: 18 }),
            ],
          })
      ),
    ],
  });

  const ttePayload = {
    jenisDokumen: 'Laporan Data Induk & Rekapitulasi Peserta Didik',
    nomorAtauId: `${labelFilter}-${students.length}-Siswa`,
    penandaTangan: kepsekNama,
    nip: kepsekNip,
    tanggal: todayIso(),
    extra: db.profile.namaSekolah,
  };
  const qrDataUrl =
    db.profile.tteQrEnabled !== false
      ? await generateVerificationQrDataUrl(db.profile, ttePayload)
      : undefined;
  const kodeVerifikasi =
    db.profile.tteQrEnabled !== false ? buildVerificationCode(db.profile, ttePayload) : undefined;

  const doc = new Document({
    sections: [
      {
        properties: buildPageMargin(true),
        children: [
          ...buildKopSuratParagraphs(db.profile),
          new Paragraph({
            spacing: { before: 40, after: 120 },
            children: [
              new TextRun({ text: 'Perihal : ', font: FONT_OFFICIAL, size: 19, bold: true }),
              new TextRun({
                text: `Laporan Data Induk & Rekapitulasi Peserta Didik (${labelFilter}) — TA ${db.profile.tahunPelajaran}`,
                font: FONT_OFFICIAL,
                size: 19,
                bold: true,
              }),
            ],
          }),
          new Paragraph({
            spacing: { before: 40, after: 80 },
            children: [
              new TextRun({
                text: `A. Rekapitulasi Jumlah Siswa per Kelas (Jenis Kelamin & Agama) — Total ${tot.total} Siswa (Laki-laki: ${tot.L}, Perempuan: ${tot.P})`,
                font: FONT_OFFICIAL,
                size: 19,
                bold: true,
              }),
            ],
          }),
          rekapTable,
          new Paragraph({
            spacing: { before: 160, after: 80 },
            children: [
              new TextRun({
                text: `B. Daftar Peserta Didik (${students.length} siswa - L: ${lCount}, P: ${pCount})`,
                font: FONT_OFFICIAL,
                size: 19,
                bold: true,
              }),
            ],
          }),
          table,
          new Paragraph({ spacing: { after: 200 }, children: [] }),
          buildSignatureBlock(
            '',
            '',
            '',
            `${db.profile.kotaTandaTangan || db.profile.kabupaten || 'Tempat'}, ${formatTanggalIndo(todayIso())}`,
            `Kepala ${db.profile.namaSekolah}`,
            kepsekNama,
            kepsekNip,
            { qrDataUrl, stampDataUrl: db.profile.stempelDataUrl, kodeVerifikasi }
          ),
        ],
      },
    ],
  });

  await saveDocx(doc, `Daftar-Siswa-${labelFilter.replace(/\s+/g, '-')}.docx`);
}

// 7. Export Daftar PTK (.docx Landscape)
export async function exportPtkToWord(ptkList: PTK[], db: SchoolDatabase): Promise<void> {
  const kepsekNama = db.profile.kepalaSekolahNama || '....................';
  const kepsekNip = db.profile.kepalaSekolahNip || '';

  const table = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: FULL_TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeTextCell('No', { bold: true, align: AlignmentType.CENTER, widthPct: 5, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Nama & Gelar', { bold: true, widthPct: 26, shade: 'E2E8F0', size: 18 }),
          makeTextCell('NIP', { bold: true, widthPct: 18, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Status', { bold: true, align: AlignmentType.CENTER, widthPct: 10, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Jabatan', { bold: true, widthPct: 18, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Wali Kelas', { bold: true, align: AlignmentType.CENTER, widthPct: 10, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Pendidikan', { bold: true, widthPct: 13, shade: 'E2E8F0', size: 18 }),
        ],
      }),
      ...ptkList.map(
        (p, idx) =>
          new TableRow({
            children: [
              makeTextCell(String(idx + 1), { align: AlignmentType.CENTER, size: 18 }),
              makeTextCell(p.nama, { bold: true, size: 18 }),
              makeTextCell(p.nip || '-', { size: 18 }),
              makeTextCell(p.statusKepegawaian, { align: AlignmentType.CENTER, size: 18 }),
              makeTextCell(p.jabatan, { size: 18 }),
              makeTextCell(p.waliKelas ? `Kelas ${p.waliKelas}` : '-', { align: AlignmentType.CENTER, size: 18 }),
              makeTextCell(p.pendidikan, { size: 18 }),
            ],
          })
      ),
    ],
  });

  const doc = new Document({
    sections: [
      {
        properties: buildPageMargin(true),
        children: [
          ...buildKopSuratParagraphs(db.profile),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 40, after: 160 },
            children: [
              new TextRun({
                text: `DAFTAR PENDIDIK DAN TENAGA KEPENDIDIKAN (PTK) — TA ${db.profile.tahunPelajaran}`,
                font: FONT_OFFICIAL,
                size: 23,
                bold: true,
              }),
            ],
          }),
          table,
          new Paragraph({ spacing: { after: 200 }, children: [] }),
          buildSignatureBlock(
            '',
            '',
            '',
            `${db.profile.kotaTandaTangan || db.profile.kabupaten || 'Tempat'}, ${formatTanggalIndo(db.profile.tanggalRapor)}`,
            `Kepala ${db.profile.namaSekolah}`,
            kepsekNama,
            kepsekNip
          ),
        ],
      },
    ],
  });

  await saveDocx(doc, 'Daftar-PTK-SDN-Saladang.docx');
}

// 8. Export Kartu Inventaris Barang / KIB (.docx Landscape)
export async function exportInventoryToWord(
  items: InventoryItem[],
  db: SchoolDatabase
): Promise<void> {
  const kepsekNama = db.profile.kepalaSekolahNama || '....................';
  const kepsekNip = db.profile.kepalaSekolahNip || '';
  const operatorNama = db.profile.operatorNama || '....................';
  const operatorNip = db.profile.operatorNip || '';

  const table = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: FULL_TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeTextCell('No', { bold: true, align: AlignmentType.CENTER, widthPct: 5, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Kode KIB', { bold: true, widthPct: 13, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Nama Barang & Kategori', { bold: true, widthPct: 28, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Ruangan', { bold: true, widthPct: 16, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Jml', { bold: true, align: AlignmentType.CENTER, widthPct: 7, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Kondisi', { bold: true, align: AlignmentType.CENTER, widthPct: 12, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Sumber', { bold: true, align: AlignmentType.CENTER, widthPct: 7, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Total Nilai', { bold: true, align: AlignmentType.RIGHT, widthPct: 12, shade: 'E2E8F0', size: 18 }),
        ],
      }),
      ...items.map(
        (i, idx) =>
          new TableRow({
            children: [
              makeTextCell(String(idx + 1), { align: AlignmentType.CENTER, size: 18 }),
              makeTextCell(i.kodeBarang, { size: 18 }),
              makeTextCell(`${i.namaBarang} (${i.kategori})`, { bold: true, size: 18 }),
              makeTextCell(i.ruangan, { size: 18 }),
              makeTextCell(String(i.jumlah), { align: AlignmentType.CENTER, size: 18 }),
              makeTextCell(i.kondisi, { align: AlignmentType.CENTER, size: 18 }),
              makeTextCell(i.sumberDana, { align: AlignmentType.CENTER, size: 18 }),
              makeTextCell(formatRupiah(i.jumlah * i.nilaiSatuan), {
                align: AlignmentType.RIGHT,
                size: 18,
              }),
            ],
          })
      ),
    ],
  });

  const doc = new Document({
    sections: [
      {
        properties: buildPageMargin(true),
        children: [
          ...buildKopSuratParagraphs(db.profile),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 40, after: 160 },
            children: [
              new TextRun({
                text: `KARTU INVENTARIS BARANG (KIB) & SARPRAS — ${db.profile.namaSekolah.toUpperCase()}`,
                font: FONT_OFFICIAL,
                size: 23,
                bold: true,
              }),
            ],
          }),
          table,
          new Paragraph({ spacing: { after: 200 }, children: [] }),
          buildSignatureBlock(
            `Kepala ${db.profile.namaSekolah}`,
            kepsekNama,
            kepsekNip,
            `${db.profile.kotaTandaTangan || db.profile.kabupaten || 'Tempat'}, ${formatTanggalIndo(db.profile.tanggalRapor)}`,
            'Pengurus Barang / Operator',
            operatorNama,
            operatorNip
          ),
        ],
      },
    ],
  });

  await saveDocx(doc, 'Inventaris-KIB-SDN-Saladang.docx');
}

// 9. Export Rekapitulasi Absensi Kelas (.docx Portrait)
export async function exportAttendanceRekapToWord(
  kelas: KelasLevel,
  db: SchoolDatabase
): Promise<void> {
  const kepsekNama = db.profile.kepalaSekolahNama || '....................';
  const kepsekNip = db.profile.kepalaSekolahNip || '';
  const waliKelas = db.ptk.find((p) => p.waliKelas === kelas);
  const activeStudents = db.students.filter((s) => s.status === 'Aktif' && s.kelas === kelas);

  const rows = activeStudents.map((s, idx) => {
    const recs = db.attendance.filter((a) => a.studentId === s.id);
    const h = recs.filter((r) => r.status === 'H').length;
    const sk = recs.filter((r) => r.status === 'S').length;
    const iz = recs.filter((r) => r.status === 'I').length;
    const al = recs.filter((r) => r.status === 'A').length;
    const pct = recs.length > 0 ? `${Math.round((h / recs.length) * 100)}%` : '100%';
    return new TableRow({
      children: [
        makeTextCell(String(idx + 1), { align: AlignmentType.CENTER, size: 18 }),
        makeTextCell(s.nisn, { size: 18 }),
        makeTextCell(s.nama, { bold: true, size: 18 }),
        makeTextCell(String(h), { align: AlignmentType.CENTER, size: 18 }),
        makeTextCell(String(sk), { align: AlignmentType.CENTER, size: 18 }),
        makeTextCell(String(iz), { align: AlignmentType.CENTER, size: 18 }),
        makeTextCell(String(al), { align: AlignmentType.CENTER, size: 18 }),
        makeTextCell(pct, { align: AlignmentType.CENTER, bold: true, size: 18 }),
      ],
    });
  });

  const table = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: FULL_TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeTextCell('No', { bold: true, align: AlignmentType.CENTER, widthPct: 6, shade: 'E2E8F0', size: 18 }),
          makeTextCell('NISN', { bold: true, widthPct: 16, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Nama Peserta Didik', { bold: true, widthPct: 36, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Hadir', { bold: true, align: AlignmentType.CENTER, widthPct: 8, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Sakit', { bold: true, align: AlignmentType.CENTER, widthPct: 8, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Izin', { bold: true, align: AlignmentType.CENTER, widthPct: 8, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Alpa', { bold: true, align: AlignmentType.CENTER, widthPct: 8, shade: 'E2E8F0', size: 18 }),
          makeTextCell('%', { bold: true, align: AlignmentType.CENTER, widthPct: 10, shade: 'E2E8F0', size: 18 }),
        ],
      }),
      ...rows,
    ],
  });

  const doc = new Document({
    sections: [
      {
        properties: buildPageMargin(false),
        children: [
          ...buildKopSuratParagraphs(db.profile),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 40, after: 160 },
            children: [
              new TextRun({
                text: `REKAPITULASI KEHADIRAN SISWA KELAS ${kelas} — ${db.profile.tahunPelajaran} (${db.profile.semester})`,
                font: FONT_OFFICIAL,
                size: 22,
                bold: true,
              }),
            ],
          }),
          table,
          new Paragraph({ spacing: { after: 200 }, children: [] }),
          buildSignatureBlock(
            `Wali Kelas ${kelas}`,
            waliKelas?.nama || '....................',
            waliKelas?.nip || '',
            `${db.profile.kotaTandaTangan || db.profile.kabupaten || 'Tempat'}, ${formatTanggalIndo(db.profile.tanggalRapor)}`,
            `Kepala ${db.profile.namaSekolah}`,
            kepsekNama,
            kepsekNip
          ),
        ],
      },
    ],
  });

  await saveDocx(doc, `Rekap-Absensi-Kelas-${kelas}.docx`);
}

// 10. Export Catatan Pembuatan Aplikasi, Daftar Fitur, Kekurangan & Riwayat Perubahan (.docx)
export async function exportChangeLogToWord(
  changeLog: ChangeLogEntry[],
  db: SchoolDatabase
): Promise<void> {
  const creator = resolveCreatorTtd(db.profile);

  const makeChapterHeading = (text: string) =>
    new Paragraph({
      spacing: { before: 220, after: 80 },
      children: [
        new TextRun({
          text,
          font: FONT_OFFICIAL,
          size: 21,
          bold: true,
          color: '0F172A',
        }),
      ],
    });

  const summaryRows = buildDocumentationSummaryRows(db, changeLog);
  const summaryTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: FULL_TABLE_BORDERS,
    rows: [
      new TableRow({
        children: [
          makeTextCell('Nama Aplikasi', { bold: true, widthPct: 26, shade: 'E2E8F0', size: 18 }),
          makeTextCell(APP_IDENTITY_NOTES.namaAplikasi, { bold: true, widthPct: 74, size: 18 }),
        ],
      }),
      new TableRow({
        children: [
          makeTextCell('Arsitektur & Teknologi', { bold: true, widthPct: 26, shade: 'E2E8F0', size: 18 }),
          makeTextCell(APP_IDENTITY_NOTES.arsitektur, { widthPct: 74, size: 18 }),
        ],
      }),
      new TableRow({
        children: [
          makeTextCell('Privasi Data & Pemulihan', { bold: true, widthPct: 26, shade: 'E2E8F0', size: 18 }),
          makeTextCell(APP_IDENTITY_NOTES.prinsipPrivasi, { widthPct: 74, size: 18 }),
        ],
      }),
      ...summaryRows.map(
        (r) =>
          new TableRow({
            children: [
              makeTextCell(r.label, { bold: true, widthPct: 26, shade: 'F1F5F9', size: 18 }),
              makeTextCell(r.value, { widthPct: 74, size: 18 }),
            ],
          })
      ),
    ],
  });

  const buildHistoryTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: FULL_TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeTextCell('Tahap', { bold: true, align: AlignmentType.CENTER, widthPct: 10, shade: 'CCFBF1', size: 18 }),
          makeTextCell('Judul Pengembangan & Komponen', { bold: true, widthPct: 28, shade: 'CCFBF1', size: 18 }),
          makeTextCell('Uraian Pembuatan Sampai Jadi', { bold: true, widthPct: 52, shade: 'CCFBF1', size: 18 }),
          makeTextCell('Status', { bold: true, align: AlignmentType.CENTER, widthPct: 10, shade: 'CCFBF1', size: 18 }),
        ],
      }),
      ...APP_BUILD_STAGES.map(
        (st) =>
          new TableRow({
            children: [
              makeTextCell(st.tahap, { bold: true, align: AlignmentType.CENTER, size: 17 }),
              makeTextCell(`${st.judul}\n(${st.komponenTerkait})`, { bold: true, size: 17 }),
              makeTextCell(st.uraian, { size: 17 }),
              makeTextCell(st.status, { bold: true, align: AlignmentType.CENTER, size: 17 }),
            ],
          })
      ),
    ],
  });

  const completedTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: FULL_TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeTextCell('No', { bold: true, align: AlignmentType.CENTER, widthPct: 5, shade: 'E0E7FF', size: 18 }),
          makeTextCell('Modul / Fitur', { bold: true, widthPct: 18, shade: 'E0E7FF', size: 18 }),
          makeTextCell('Fitur Utama yang Sudah Tersedia', { bold: true, widthPct: 39, shade: 'E0E7FF', size: 18 }),
          makeTextCell('Keterhubungan Antar Fitur', { bold: true, widthPct: 26, shade: 'E0E7FF', size: 18 }),
          makeTextCell('Status', { bold: true, align: AlignmentType.CENTER, widthPct: 12, shade: 'E0E7FF', size: 18 }),
        ],
      }),
      ...APP_COMPLETED_FEATURES.map(
        (f) =>
          new TableRow({
            children: [
              makeTextCell(String(f.no), { align: AlignmentType.CENTER, size: 17 }),
              makeTextCell(f.modul, { bold: true, size: 17 }),
              makeTextCell(f.fiturUtama, { size: 17 }),
              makeTextCell(f.keterhubunganSistem, { size: 17 }),
              makeTextCell(f.status, { bold: true, align: AlignmentType.CENTER, size: 17 }),
            ],
          })
      ),
    ],
  });

  const missingTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: FULL_TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeTextCell('No', { bold: true, align: AlignmentType.CENTER, widthPct: 5, shade: 'FEF3C7', size: 18 }),
          makeTextCell('Area Fitur yang Masih Kurang', { bold: true, widthPct: 22, shade: 'FEF3C7', size: 18 }),
          makeTextCell('Kondisi & Keterbatasan Saat Ini', { bold: true, widthPct: 37, shade: 'FEF3C7', size: 18 }),
          makeTextCell('Dampak bagi Pengguna', { bold: true, widthPct: 24, shade: 'FEF3C7', size: 18 }),
          makeTextCell('Prioritas', { bold: true, align: AlignmentType.CENTER, widthPct: 12, shade: 'FEF3C7', size: 18 }),
        ],
      }),
      ...APP_MISSING_FEATURES.map(
        (m) =>
          new TableRow({
            children: [
              makeTextCell(String(m.no), { align: AlignmentType.CENTER, size: 17 }),
              makeTextCell(m.area, { bold: true, size: 17 }),
              makeTextCell(m.kekuranganSaatIni, { size: 17 }),
              makeTextCell(m.dampak, { size: 17 }),
              makeTextCell(m.saranPengembangan, { bold: true, align: AlignmentType.CENTER, size: 17 }),
            ],
          })
      ),
    ],
  });

  const logTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: FULL_TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeTextCell('No', { bold: true, align: AlignmentType.CENTER, widthPct: 6, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Waktu Perubahan', { bold: true, widthPct: 20, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Modul', { bold: true, widthPct: 18, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Aksi', { bold: true, align: AlignmentType.CENTER, widthPct: 12, shade: 'E2E8F0', size: 18 }),
          makeTextCell('Ringkasan Perubahan Data', { bold: true, widthPct: 44, shade: 'E2E8F0', size: 18 }),
        ],
      }),
      ...changeLog.map((entry, idx) => {
        const dt = new Date(entry.timestamp);
        const dtStr = Number.isNaN(dt.getTime())
          ? entry.timestamp
          : dt.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
        return new TableRow({
          children: [
            makeTextCell(String(idx + 1), { align: AlignmentType.CENTER, size: 17 }),
            makeTextCell(dtStr, { size: 17 }),
            makeTextCell(entry.modul, { bold: true, size: 17 }),
            makeTextCell(entry.aksi, { align: AlignmentType.CENTER, size: 17 }),
            makeTextCell(entry.ringkasan, { size: 17 }),
          ],
        });
      }),
    ],
  });

  const notesDate = new Date().toISOString().slice(0, 10);
  const notesTtePayload = {
    jenisDokumen: 'Catatan Pembuatan Aplikasi & Audit Fitur',
    nomorAtauId: db.profile.namaSekolah,
    penandaTangan: creator.nama,
    nip: creator.nip,
    tanggal: notesDate,
    extra: 'Hak Cipta Pembuat Aplikasi',
  };
  const notesQrDataUrl =
    db.profile.tteQrEnabled !== false
      ? await generateVerificationQrDataUrl(db.profile, notesTtePayload)
      : undefined;
  const notesKodeVerifikasi =
    db.profile.tteQrEnabled !== false ? buildVerificationCode(db.profile, notesTtePayload) : undefined;
  const notesTteRuns = buildTteImageRuns(notesQrDataUrl, db.profile.stempelDataUrl);

  const doc = new Document({
    sections: [
      {
        properties: buildPageMargin(true),
        children: [
          ...buildKopSuratParagraphs(db.profile),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 40, after: 40 },
            children: [
              new TextRun({
                text: 'CATATAN PEMBUATAN APLIKASI, INVENTARISASI FITUR & ARSIP PERUBAHAN',
                font: FONT_OFFICIAL,
                size: 23,
                bold: true,
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 140 },
            children: [
              new TextRun({
                text: `Dicetak pada ${formatTanggalIndo(notesDate)} · ${db.profile.namaSekolah}`,
                font: FONT_OFFICIAL,
                size: 18,
              }),
            ],
          }),
          makeChapterHeading('BAB I. PROFIL APLIKASI, ARSITEKTUR & RINGKASAN DATABASE'),
          summaryTable,
          makeChapterHeading('BAB II. RIWAYAT LENGKAP PEMBUATAN APLIKASI SAMPAI JADI (TAHAP 1 – 9)'),
          buildHistoryTable,
          makeChapterHeading('BAB III. DAFTAR SEMUA FITUR YANG SUDAH ADA & BERFUNGSI (13 MODUL)'),
          completedTable,
          makeChapterHeading('BAB IV. DAFTAR FITUR YANG MASIH KURANG / RENCANA PENGEMBANGAN'),
          missingTable,
          makeChapterHeading('BAB V. LOG PERUBAHAN AKTIVITAS PENGGUNA PERMANEN'),
          logTable,
          new Paragraph({ spacing: { after: 180 }, children: [] }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: { ...NO_BORDERS, insideHorizontal: NO_BORDERS.top, insideVertical: NO_BORDERS.top },
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    width: { size: 58, type: WidthType.PERCENTAGE },
                    borders: NO_BORDERS,
                    children: [new Paragraph({ children: [] })],
                  }),
                  new TableCell({
                    width: { size: 42, type: WidthType.PERCENTAGE },
                    borders: NO_BORDERS,
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { after: 30 },
                        children: [
                          new TextRun({
                            text: `${db.profile.kotaTandaTangan || db.profile.kabupaten || 'Tempat'}, ${formatTanggalIndo(notesDate)}`,
                            font: FONT_OFFICIAL,
                            size: 19,
                          }),
                        ],
                      }),
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { after: 30 },
                        children: [
                          new TextRun({
                            text: 'Hak Cipta Pembuat Aplikasi',
                            font: FONT_OFFICIAL,
                            size: 19,
                            bold: true,
                          }),
                        ],
                      }),
                      ...(notesTteRuns.length > 0
                        ? [
                            new Paragraph({
                              alignment: AlignmentType.CENTER,
                              spacing: { before: 80, after: 40 },
                              children: notesTteRuns,
                            }),
                            ...(notesKodeVerifikasi
                              ? [
                                  new Paragraph({
                                    alignment: AlignmentType.CENTER,
                                    spacing: { after: 30 },
                                    children: [
                                      new TextRun({
                                        text: `TTE: ${notesKodeVerifikasi}`,
                                        font: FONT_OFFICIAL,
                                        size: 14,
                                        color: '475569',
                                      }),
                                    ],
                                  }),
                                ]
                              : []),
                          ]
                        : []),
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { before: notesTteRuns.length === 0 ? 720 : 40, after: 20 },
                        children: [
                          new TextRun({
                            text: creator.nama,
                            font: FONT_OFFICIAL,
                            size: 20,
                            bold: true,
                            underline: {},
                          }),
                        ],
                      }),
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { after: 20 },
                        children: [
                          new TextRun({
                            text: `NIP. ${creator.nip}`,
                            font: FONT_OFFICIAL,
                            size: 19,
                          }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      },
    ],
  });

  await saveDocx(
    doc,
    `Catatan-Lengkap-Aplikasi-${db.profile.namaSekolah.replace(/[^a-zA-Z0-9]+/g, '-')}.docx`
  );
}

// 11. Export Nilai Harian Berdasarkan Bulan & Tahun (.docx Landscape)
export async function exportDailyGradesToWord(params: {
  kelas: KelasLevel;
  mapelId: string;
  bulan: number;
  tahun: number;
  db: SchoolDatabase;
}): Promise<void> {
  const { kelas, mapelId, bulan, tahun, db } = params;
  const kepsekNama = db.profile.kepalaSekolahNama || '....................';
  const kepsekNip = db.profile.kepalaSekolahNip || '';
  const waliKelas = db.ptk.find((p) => p.waliKelas === kelas);
  const subject = db.subjects.find((m) => m.id === mapelId);
  const students = db.students.filter((s) => s.status === 'Aktif' && s.kelas === kelas);

  const monthRecords = db.dailyGrades.filter(
    (d) =>
      d.kelas === kelas &&
      d.mapelId === mapelId &&
      d.bulan === bulan &&
      d.tahun === tahun
  );

  // Unique sorted assessment sessions (tanggal + jenis)
  const sessionMap = new Map<string, { tanggal: string; jenis: string }>();
  for (const r of monthRecords) {
    const key = `${r.tanggal}__${r.jenis}`;
    if (!sessionMap.has(key)) {
      sessionMap.set(key, { tanggal: r.tanggal, jenis: r.jenis });
    }
  }
  const sessions = Array.from(sessionMap.entries())
    .sort((a, b) => a[1].tanggal.localeCompare(b[1].tanggal) || a[1].jenis.localeCompare(b[1].jenis))
    .map(([key, val]) => ({ key, ...val }));

  const nameWidth = sessions.length > 6 ? 22 : 26;
  const sessionWidth = sessions.length > 0 ? Math.max(6, Math.floor(46 / sessions.length)) : 12;

  const headerCells: TableCell[] = [
    makeTextCell('No', { bold: true, align: AlignmentType.CENTER, widthPct: 5, shade: 'E2E8F0', size: 17 }),
    makeTextCell('NISN', { bold: true, widthPct: 11, shade: 'E2E8F0', size: 17 }),
    makeTextCell('Nama Peserta Didik', { bold: true, widthPct: nameWidth, shade: 'E2E8F0', size: 17 }),
    ...(sessions.length > 0
      ? sessions.map((ses) => {
          const tglShort = ses.tanggal.slice(8, 10) + '/' + ses.tanggal.slice(5, 7);
          return makeTextCell(`${tglShort}\n(${ses.jenis})`, {
            bold: true,
            align: AlignmentType.CENTER,
            widthPct: sessionWidth,
            shade: 'E2E8F0',
            size: 15,
          });
        })
      : [makeTextCell('Nilai Harian', { bold: true, align: AlignmentType.CENTER, widthPct: 16, shade: 'E2E8F0', size: 17 })]),
    makeTextCell('Rata-rata', { bold: true, align: AlignmentType.CENTER, widthPct: 10, shade: 'E2E8F0', size: 17 }),
    makeTextCell('Predikat', { bold: true, align: AlignmentType.CENTER, widthPct: 9, shade: 'E2E8F0', size: 17 }),
  ];

  const dataRows = students.map((s, idx) => {
    const studentMonth = monthRecords.filter((r) => r.studentId === s.id);
    const avg =
      studentMonth.length > 0
        ? Math.round(studentMonth.reduce((sum, r) => sum + r.nilai, 0) / studentMonth.length)
        : null;
    const pred = avg !== null ? predikatNilai(avg, subject?.kkm || 75).huruf : '-';

    const sesCells =
      sessions.length > 0
        ? sessions.map((ses) => {
            const match = studentMonth.find((r) => r.tanggal === ses.tanggal && r.jenis === ses.jenis);
            return makeTextCell(match ? String(match.nilai) : '-', {
              align: AlignmentType.CENTER,
              size: 17,
            });
          })
        : [makeTextCell('-', { align: AlignmentType.CENTER, size: 17 })];

    return new TableRow({
      children: [
        makeTextCell(String(idx + 1), { align: AlignmentType.CENTER, size: 17 }),
        makeTextCell(s.nisn || '-', { size: 17 }),
        makeTextCell(s.nama, { bold: true, size: 17 }),
        ...sesCells,
        makeTextCell(avg !== null ? String(avg) : '-', {
          align: AlignmentType.CENTER,
          bold: true,
          size: 17,
        }),
        makeTextCell(pred, { align: AlignmentType.CENTER, size: 17 }),
      ],
    });
  });

  const table = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: FULL_TABLE_BORDERS,
    rows: [new TableRow({ tableHeader: true, children: headerCells }), ...dataRows],
  });

  const namaBulan = getNamaBulan(bulan);
  const doc = new Document({
    sections: [
      {
        properties: buildPageMargin(true),
        children: [
          ...buildKopSuratParagraphs(db.profile),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 40, after: 40 },
            children: [
              new TextRun({
                text: `DAFTAR NILAI HARIAN SISWA — BULAN ${namaBulan.toUpperCase()} ${tahun}`,
                font: FONT_OFFICIAL,
                size: 23,
                bold: true,
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 160 },
            children: [
              new TextRun({
                text: `Kelas ${kelas} · Mata Pelajaran: ${subject?.nama || '-'} · TA ${db.profile.tahunPelajaran} (${db.profile.semester})`,
                font: FONT_OFFICIAL,
                size: 19,
              }),
            ],
          }),
          table,
          new Paragraph({ spacing: { after: 200 }, children: [] }),
          buildSignatureBlock(
            `Wali Kelas ${kelas}`,
            waliKelas?.nama || '....................',
            waliKelas?.nip || '',
            `${db.profile.kotaTandaTangan || db.profile.kabupaten || 'Tempat'}, ${formatTanggalIndo(db.profile.tanggalRapor)}`,
            `Kepala ${db.profile.namaSekolah}`,
            kepsekNama,
            kepsekNip
          ),
        ],
      },
    ],
  });

  const mapelSlug = (subject?.singkatan || subject?.kode || 'Mapel').replace(/[^a-zA-Z0-9]+/g, '-');
  await saveDocx(doc, `Nilai-Harian-${mapelSlug}-Kls-${kelas}-${namaBulan}-${tahun}.docx`);
}

// 12. Export Leger Nilai Kelas (.docx Landscape)
export async function exportLegerToWord(params: {
  kelas: KelasLevel;
  sourceMode: 'semester' | 'bulanan';
  bulan: number;
  tahun: number;
  db: SchoolDatabase;
}): Promise<void> {
  const { kelas, sourceMode, bulan, tahun, db } = params;
  const kepsekNama = db.profile.kepalaSekolahNama || '....................';
  const kepsekNip = db.profile.kepalaSekolahNip || '';
  const waliKelas = db.ptk.find((p) => p.waliKelas === kelas);
  const students = db.students.filter((s) => s.status === 'Aktif' && s.kelas === kelas);

  const getScore = (studentId: string, mapelId: string): number | null => {
    if (sourceMode === 'semester') {
      const g = db.grades.find(
        (item) =>
          item.studentId === studentId &&
          item.mapelId === mapelId &&
          item.tahunPelajaran === db.profile.tahunPelajaran &&
          item.semester === db.profile.semester
      );
      return g ? hitungNilaiAkhir(g) : null;
    }
    const recs = db.dailyGrades.filter(
      (d) =>
        d.studentId === studentId &&
        d.mapelId === mapelId &&
        d.bulan === bulan &&
        d.tahun === tahun
    );
    if (recs.length === 0) return null;
    return Math.round(recs.reduce((s, r) => s + r.nilai, 0) / recs.length);
  };

  const computed = students.map((s) => {
    const scores = db.subjects.map((subj) => getScore(s.id, subj.id));
    const valid = scores.filter((v): v is number => v !== null);
    const jumlah = valid.reduce((a, b) => a + b, 0);
    const rata = valid.length > 0 ? Number((jumlah / valid.length).toFixed(1)) : 0;

    const att = db.attendance.filter((a) => a.studentId === s.id);
    const sakit = att.filter((a) => a.status === 'S').length;
    const izin = att.filter((a) => a.status === 'I').length;
    const alpa = att.filter((a) => a.status === 'A').length;

    return { student: s, scores, jumlah, rata, hasGrades: valid.length > 0, sia: `${sakit}/${izin}/${alpa}` };
  });

  // Ranking by rata descending (then jumlah descending)
  const rankedOrder = [...computed]
    .filter((c) => c.hasGrades)
    .sort((a, b) => b.rata - a.rata || b.jumlah - a.jumlah);

  const getRank = (studentId: string): string => {
    const idx = rankedOrder.findIndex((c) => c.student.id === studentId);
    return idx >= 0 ? String(idx + 1) : '-';
  };

  const subjCount = Math.max(1, db.subjects.length);
  const subjWidth = Math.max(5, Math.floor(46 / subjCount));

  const headerCells: TableCell[] = [
    makeTextCell('No', { bold: true, align: AlignmentType.CENTER, widthPct: 4, shade: 'E2E8F0', size: 16 }),
    makeTextCell('NISN', { bold: true, widthPct: 10, shade: 'E2E8F0', size: 16 }),
    makeTextCell('Nama Peserta Didik', { bold: true, widthPct: 20, shade: 'E2E8F0', size: 16 }),
    makeTextCell('L/P', { bold: true, align: AlignmentType.CENTER, widthPct: 4, shade: 'E2E8F0', size: 16 }),
    ...db.subjects.map((subj) =>
      makeTextCell(subj.singkatan || subj.kode, {
        bold: true,
        align: AlignmentType.CENTER,
        widthPct: subjWidth,
        shade: 'E2E8F0',
        size: 15,
      })
    ),
    makeTextCell('Jml', { bold: true, align: AlignmentType.CENTER, widthPct: 6, shade: 'E2E8F0', size: 16 }),
    makeTextCell('Rata', { bold: true, align: AlignmentType.CENTER, widthPct: 6, shade: 'E2E8F0', size: 16 }),
    makeTextCell('Rank', { bold: true, align: AlignmentType.CENTER, widthPct: 5, shade: 'E2E8F0', size: 16 }),
    makeTextCell('S/I/A', { bold: true, align: AlignmentType.CENTER, widthPct: 6, shade: 'E2E8F0', size: 15 }),
  ];

  const rows = computed.map((item, idx) => {
    return new TableRow({
      children: [
        makeTextCell(String(idx + 1), { align: AlignmentType.CENTER, size: 16 }),
        makeTextCell(item.student.nisn || '-', { size: 16 }),
        makeTextCell(item.student.nama, { bold: true, size: 16 }),
        makeTextCell(item.student.jenisKelamin, { align: AlignmentType.CENTER, size: 16 }),
        ...item.scores.map((sc) =>
          makeTextCell(sc !== null ? String(sc) : '-', { align: AlignmentType.CENTER, size: 16 })
        ),
        makeTextCell(item.hasGrades ? String(item.jumlah) : '-', { align: AlignmentType.CENTER, size: 16 }),
        makeTextCell(item.hasGrades ? String(item.rata) : '-', {
          align: AlignmentType.CENTER,
          bold: true,
          size: 16,
        }),
        makeTextCell(getRank(item.student.id), { align: AlignmentType.CENTER, bold: true, size: 16 }),
        makeTextCell(item.sia, { align: AlignmentType.CENTER, size: 15 }),
      ],
    });
  });

  // Class average summary row
  const avgRowCells: TableCell[] = [
    makeTextCell('', { shade: 'F1F5F9', size: 16 }),
    makeTextCell('', { shade: 'F1F5F9', size: 16 }),
    makeTextCell('Rata-rata Kelas', { bold: true, shade: 'F1F5F9', size: 16 }),
    makeTextCell('', { shade: 'F1F5F9', size: 16 }),
    ...db.subjects.map((_, sIdx) => {
      const vals = computed.map((c) => c.scores[sIdx]).filter((v): v is number => v !== null);
      const avg = vals.length > 0 ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1) : '-';
      return makeTextCell(avg, { align: AlignmentType.CENTER, bold: true, shade: 'F1F5F9', size: 16 });
    }),
    makeTextCell('-', { align: AlignmentType.CENTER, shade: 'F1F5F9', size: 16 }),
    makeTextCell(
      rankedOrder.length > 0
        ? (rankedOrder.reduce((a, b) => a + b.rata, 0) / rankedOrder.length).toFixed(1)
        : '-',
      { align: AlignmentType.CENTER, bold: true, shade: 'F1F5F9', size: 16 }
    ),
    makeTextCell('', { shade: 'F1F5F9', size: 16 }),
    makeTextCell('', { shade: 'F1F5F9', size: 16 }),
  ];

  const table = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: FULL_TABLE_BORDERS,
    rows: [
      new TableRow({ tableHeader: true, children: headerCells }),
      ...rows,
      new TableRow({ children: avgRowCells }),
    ],
  });

  const periodLabel =
    sourceMode === 'semester'
      ? `SEMESTER ${db.profile.semester.toUpperCase()} — TAHUN PELAJARAN ${db.profile.tahunPelajaran}`
      : `NILAI HARIAN BULAN ${getNamaBulan(bulan).toUpperCase()} ${tahun}`;

  const doc = new Document({
    sections: [
      {
        properties: buildPageMargin(true),
        children: [
          ...buildKopSuratParagraphs(db.profile),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 40, after: 40 },
            children: [
              new TextRun({
                text: `LEGER NILAI PESERTA DIDIK KELAS ${kelas}`,
                font: FONT_OFFICIAL,
                size: 24,
                bold: true,
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 160 },
            children: [
              new TextRun({
                text: `${periodLabel} · Wali Kelas: ${waliKelas?.nama || '-'}`,
                font: FONT_OFFICIAL,
                size: 19,
              }),
            ],
          }),
          table,
          new Paragraph({ spacing: { after: 200 }, children: [] }),
          buildSignatureBlock(
            `Wali Kelas ${kelas}`,
            waliKelas?.nama || '....................',
            waliKelas?.nip || '',
            `${db.profile.kotaTandaTangan || db.profile.kabupaten || 'Tempat'}, ${formatTanggalIndo(db.profile.tanggalRapor)}`,
            `Kepala ${db.profile.namaSekolah}`,
            kepsekNama,
            kepsekNip
          ),
        ],
      },
    ],
  });

  const suffix = sourceMode === 'semester' ? `Semester-${db.profile.semester}` : `${getNamaBulan(bulan)}-${tahun}`;
  await saveDocx(doc, `Leger-Nilai-Kelas-${kelas}-${suffix}.docx`);
}

// 13. Export Rincian RKAS Perubahan & Realisasi BKU (.docx Landscape)
export async function exportRkasToWord(db: SchoolDatabase): Promise<void> {
  const kepsekNama = db.profile.kepalaSekolahNama || '....................';
  const kepsekNip = db.profile.kepalaSekolahNip || '';
  const bendaharaNama = db.profile.bendaharaBosNama || '....................';
  const bendaharaNip = db.profile.bendaharaBosNip || '';
  const kotaTtd = db.profile.kotaTandaTangan || db.profile.kabupaten || 'Tempat';

  const items = db.rkasItems || [];
  const tahun = db.rkasPendapatan?.tahunAnggaran || items[0]?.tahunAnggaran || todayIso().slice(0, 4);

  const tableRows: TableRow[] = [
    new TableRow({
      tableHeader: true,
      children: [
        makeTextCell('No', { bold: true, align: AlignmentType.CENTER, widthPct: 4, shade: 'E2E8F0', size: 15 }),
        makeTextCell('Kode Rekening', { bold: true, widthPct: 14, shade: 'E2E8F0', size: 15 }),
        makeTextCell('Program / Kegiatan SNP', { bold: true, widthPct: 16, shade: 'E2E8F0', size: 15 }),
        makeTextCell('Uraian Belanja', { bold: true, widthPct: 24, shade: 'E2E8F0', size: 15 }),
        makeTextCell('Vol & Satuan', { bold: true, align: AlignmentType.CENTER, widthPct: 8, shade: 'E2E8F0', size: 15 }),
        makeTextCell('Harga Satuan', { bold: true, align: AlignmentType.RIGHT, widthPct: 8, shade: 'E2E8F0', size: 15 }),
        makeTextCell('Jumlah BOS', { bold: true, align: AlignmentType.RIGHT, widthPct: 9, shade: 'E2E8F0', size: 15 }),
        makeTextCell('Tahap I', { bold: true, align: AlignmentType.RIGHT, widthPct: 8, shade: 'E2E8F0', size: 15 }),
        makeTextCell('Tahap II', { bold: true, align: AlignmentType.RIGHT, widthPct: 9, shade: 'E2E8F0', size: 15 }),
      ],
    }),
  ];

  if (db.rkasPendapatan) {
    tableRows.push(
      new TableRow({
        children: [
          makeTextCell('-', { align: AlignmentType.CENTER, shade: 'ECFDF5', size: 15 }),
          makeTextCell('4.2.01.01', { bold: true, shade: 'ECFDF5', size: 15 }),
          makeTextCell('PENDAPATAN BOS', { bold: true, shade: 'ECFDF5', size: 15 }),
          makeTextCell(db.rkasPendapatan.uraian, { bold: true, shade: 'ECFDF5', size: 15 }),
          makeTextCell(`${db.rkasPendapatan.volume || '-'} Siswa`, { align: AlignmentType.CENTER, shade: 'ECFDF5', size: 15 }),
          makeTextCell(formatRupiah(db.rkasPendapatan.satuanHarga || 0), { align: AlignmentType.RIGHT, shade: 'ECFDF5', size: 15 }),
          makeTextCell(formatRupiah(db.rkasPendapatan.jumlahTotal), { bold: true, align: AlignmentType.RIGHT, shade: 'ECFDF5', size: 15 }),
          makeTextCell(formatRupiah(db.rkasPendapatan.tahap1), { bold: true, align: AlignmentType.RIGHT, shade: 'ECFDF5', size: 15 }),
          makeTextCell(formatRupiah(db.rkasPendapatan.tahap2), { bold: true, align: AlignmentType.RIGHT, shade: 'ECFDF5', size: 15 }),
        ],
      })
    );
  }

  let currentGroupKey = '';
  let rowNo = 1;
  let grandPagu = 0;
  let grandT1 = 0;
  let grandT2 = 0;

  for (const item of items) {
    const grpKey = `${item.standarSnp || item.komponen}||${item.kodeRekeningArkas}||${item.kelompokBelanja || item.komponen}`;
    if (grpKey !== currentGroupKey) {
      currentGroupKey = grpKey;
      const groupChildren = items.filter(
        (x) =>
          `${x.standarSnp || x.komponen}||${x.kodeRekeningArkas}||${x.kelompokBelanja || x.komponen}` === grpKey
      );
      const gPagu = groupChildren.reduce((s, x) => s + x.jumlahAnggaran, 0);
      const gT1 = groupChildren.reduce((s, x) => s + (x.paguTahap1 ?? Math.round(x.jumlahAnggaran / 2)), 0);
      const gT2 = groupChildren.reduce((s, x) => s + (x.paguTahap2 ?? Math.max(0, x.jumlahAnggaran - Math.round(x.jumlahAnggaran / 2))), 0);

      tableRows.push(
        new TableRow({
          children: [
            makeTextCell('', { shade: 'DCFCE7', size: 15 }),
            makeTextCell(item.kodeRekeningArkas, { bold: true, shade: 'DCFCE7', size: 14 }),
            makeTextCell(item.standarSnp || item.komponen, { bold: true, shade: 'DCFCE7', size: 14 }),
            makeTextCell(`${item.kelompokBelanja || item.komponen}${item.kodeKegiatanArkas ? ` (${item.kodeKegiatanArkas})` : ''}`, { bold: true, shade: 'DCFCE7', size: 15 }),
            makeTextCell('', { shade: 'DCFCE7', size: 14 }),
            makeTextCell('', { shade: 'DCFCE7', size: 14 }),
            makeTextCell(formatRupiah(gPagu), { bold: true, align: AlignmentType.RIGHT, shade: 'DCFCE7', size: 15 }),
            makeTextCell(formatRupiah(gT1), { bold: true, align: AlignmentType.RIGHT, shade: 'DCFCE7', size: 15 }),
            makeTextCell(formatRupiah(gT2), { bold: true, align: AlignmentType.RIGHT, shade: 'DCFCE7', size: 15 }),
          ],
        })
      );
    }

    const t1 = item.paguTahap1 ?? Math.round(item.jumlahAnggaran / 2);
    const t2 = item.paguTahap2 ?? Math.max(0, item.jumlahAnggaran - t1);
    const realisasi = db.bosTransactions
      .filter((t) => t.jenis === 'Pengeluaran' && t.rkasItemId === item.id)
      .reduce((s, t) => s + t.nominal, 0);

    grandPagu += item.jumlahAnggaran;
    grandT1 += t1;
    grandT2 += t2;

    tableRows.push(
      new TableRow({
        children: [
          makeTextCell(String(rowNo++), { align: AlignmentType.CENTER, size: 15 }),
          makeTextCell(item.kodeRekeningArkas, { size: 14 }),
          makeTextCell(item.kodeKegiatanArkas, { size: 14 }),
          makeTextCell(
            `${item.uraian}${realisasi > 0 ? ` [Realisasi BKU: ${formatRupiah(realisasi)}]` : ''}`,
            { size: 15 }
          ),
          makeTextCell(`${item.volume} ${item.satuan}`, { align: AlignmentType.CENTER, size: 15 }),
          makeTextCell(formatRupiah(item.hargaSatuan), { align: AlignmentType.RIGHT, size: 15 }),
          makeTextCell(formatRupiah(item.jumlahAnggaran), { bold: true, align: AlignmentType.RIGHT, size: 15 }),
          makeTextCell(formatRupiah(t1), { align: AlignmentType.RIGHT, size: 15 }),
          makeTextCell(formatRupiah(t2), { align: AlignmentType.RIGHT, size: 15 }),
        ],
      })
    );
  }

  tableRows.push(
    new TableRow({
      children: [
        makeTextCell('', { shade: 'F1F5F9', size: 15 }),
        makeTextCell('', { shade: 'F1F5F9', size: 15 }),
        makeTextCell('', { shade: 'F1F5F9', size: 15 }),
        makeTextCell('TOTAL ANGGARAN RKAS', { bold: true, shade: 'F1F5F9', size: 16 }),
        makeTextCell('', { shade: 'F1F5F9', size: 15 }),
        makeTextCell('', { shade: 'F1F5F9', size: 15 }),
        makeTextCell(formatRupiah(grandPagu), { bold: true, align: AlignmentType.RIGHT, shade: 'F1F5F9', size: 16 }),
        makeTextCell(formatRupiah(grandT1), { bold: true, align: AlignmentType.RIGHT, shade: 'F1F5F9', size: 16 }),
        makeTextCell(formatRupiah(grandT2), { bold: true, align: AlignmentType.RIGHT, shade: 'F1F5F9', size: 16 }),
      ],
    })
  );

  const table = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: FULL_TABLE_BORDERS,
    rows: tableRows,
  });

  const ttePayload = {
    jenisDokumen: `RKAS BOS TA ${tahun}`,
    nomorAtauId: db.profile.npsn || db.profile.namaSekolah,
    penandaTangan: kepsekNama,
    nip: kepsekNip,
    tanggal: todayIso(),
    extra: `Total Pagu ${formatRupiah(grandPagu)}`,
  };
  const qrDataUrl = db.profile.tteQrEnabled !== false ? await generateVerificationQrDataUrl(db.profile, ttePayload) : '';
  const kodeVerifikasi = db.profile.tteQrEnabled !== false ? buildVerificationCode(db.profile, ttePayload) : '';

  const doc = new Document({
    sections: [
      {
        properties: buildPageMargin(true),
        children: [
          ...buildKopSuratParagraphs(db.profile),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 40, after: 40 },
            children: [
              new TextRun({
                text: `RENCANA KEGIATAN DAN ANGGARAN SEKOLAH (RKAS) — TAHUN ANGGARAN ${tahun}`,
                font: FONT_OFFICIAL,
                size: 22,
                bold: true,
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 140 },
            children: [
              new TextRun({
                text: `Total Belanja RKAS: ${formatRupiah(grandPagu)} · Tahap I (Jan–Jun): ${formatRupiah(grandT1)} · Tahap II (Jul–Des): ${formatRupiah(grandT2)}`,
                font: FONT_OFFICIAL,
                size: 18,
                italics: true,
              }),
            ],
          }),
          table,
          new Paragraph({ spacing: { after: 200 }, children: [] }),
          buildSignatureBlock(
            'Bendahara Dana BOS',
            bendaharaNama,
            bendaharaNip,
            `${kotaTtd}, ${formatTanggalIndo(todayIso())}`,
            `Kepala ${db.profile.namaSekolah}`,
            kepsekNama,
            kepsekNip,
            {
              qrDataUrl,
              stampDataUrl: db.profile.stempelDataUrl,
              kodeVerifikasi,
            }
          ),
        ],
      },
    ],
  });

  await saveDocx(doc, `RKAS-Resmi-${db.profile.namaSekolah.replace(/[^a-zA-Z0-9]+/g, '-')}-TA-${tahun}.docx`);
}




