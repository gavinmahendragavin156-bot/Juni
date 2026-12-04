import * as XLSX from 'xlsx';
import type { BosTransaction, SchoolDatabase } from '../types/school';
import { computeFullBosLedger } from './bosAudit';
import { formatTanggalIndo, todayIso } from './formatters';

export interface ArkasPreset {
  komponen: string;
  kodeKegiatanArkas: string;
  kodeRekeningArkas: string;
  satuanDefault: string;
}

export const ARKAS_COMPONENT_PRESETS: ArkasPreset[] = [
  {
    komponen: 'Pengembangan Perpustakaan',
    kodeKegiatanArkas: '05.05.01',
    kodeRekeningArkas: '5.2.05.01.01.0001',
    satuanDefault: 'Eks / Paket',
  },
  {
    komponen: 'Kegiatan Pembelajaran & Ekskul',
    kodeKegiatanArkas: '03.03.01',
    kodeRekeningArkas: '5.1.02.01.01.0055',
    satuanDefault: 'Paket',
  },
  {
    komponen: 'Pemeliharaan Sarpras',
    kodeKegiatanArkas: '05.08.01',
    kodeRekeningArkas: '5.1.02.03.02.0036',
    satuanDefault: 'Unit / Ls',
  },
  {
    komponen: 'Langganan Daya & Jasa',
    kodeKegiatanArkas: '06.07.01',
    kodeRekeningArkas: '5.1.02.02.01.0061',
    satuanDefault: 'Bulan',
  },
  {
    komponen: 'Honorarium Guru/Tendik',
    kodeKegiatanArkas: '07.12.01',
    kodeRekeningArkas: '5.1.02.02.01.0013',
    satuanDefault: 'OB',
  },
  {
    komponen: 'Administrasi Sekolah',
    kodeKegiatanArkas: '06.05.01',
    kodeRekeningArkas: '5.1.02.01.01.0024',
    satuanDefault: 'Paket / Rim',
  },
];

export function resolveArkasCodes(
  txOrKomponen: Pick<BosTransaction, 'komponen' | 'kodeKegiatanArkas' | 'kodeRekeningArkas' | 'jenis'>
): {
  kodeKegiatan: string;
  kodeRekening: string;
} {
  const preset = ARKAS_COMPONENT_PRESETS.find((p) => p.komponen === txOrKomponen.komponen);
  if (txOrKomponen.jenis === 'Penerimaan') {
    return {
      kodeKegiatan: txOrKomponen.kodeKegiatanArkas || '00.00.00',
      kodeRekening: txOrKomponen.kodeRekeningArkas || '4.2.01.01.01.0001',
    };
  }
  if (txOrKomponen.jenis === 'Mutasi Kas') {
    return {
      kodeKegiatan: txOrKomponen.kodeKegiatanArkas || '00.00.00',
      kodeRekening: txOrKomponen.kodeRekeningArkas || '1.1.01.01.01.0001',
    };
  }
  return {
    kodeKegiatan: txOrKomponen.kodeKegiatanArkas || preset?.kodeKegiatanArkas || '06.05.99',
    kodeRekening: txOrKomponen.kodeRekeningArkas || preset?.kodeRekeningArkas || '5.1.02.01.01.0024',
  };
}

export function exportArkasExcel(db: SchoolDatabase): void {
  const ledgerRows = computeFullBosLedger(db.bosTransactions);

  const bkuSheetRows = ledgerRows.map((tx, idx) => {
    const codes = resolveArkasCodes(tx);
    const vol = tx.volume && tx.volume > 0 ? tx.volume : 1;
    const hargaSatuan = tx.hargaSatuan && tx.hargaSatuan > 0 ? tx.hargaSatuan : Math.round(tx.nominal / vol);

    return {
      No: idx + 1,
      Tanggal: tx.tanggal,
      'No. Bukti': tx.noBukti,
      'Tahun Anggaran': tx.tahunAnggaran || tx.tanggal.slice(0, 4),
      'Jenis / Akun Kas':
        tx.jenis === 'Mutasi Kas'
          ? `Mutasi (${tx.mutasiArah || 'Bank ke Tunai'})`
          : `${tx.jenis} (${tx.akunKas || 'Tunai'})`,
      'Sumber Dana': tx.sumberDanaBos || 'BOSP Reguler',
      'Kode Program/Kegiatan': tx.kodeProgramKegiatan || '-',
      'Kode Kegiatan / Sub Komponen': tx.kodeSubKomponen || codes.kodeKegiatan,
      'Kode Rekening Belanja': codes.kodeRekening,
      'Komponen Penggunaan BOS': tx.komponen,
      'Uraian Kegiatan / Belanja': tx.uraian,
      Volume: vol,
      Satuan: tx.satuan || 'Paket',
      'Harga Satuan (Rp)': hargaSatuan,
      'Penerimaan (Rp)': tx.jenis === 'Penerimaan' ? tx.nominal : 0,
      'Pengeluaran (Rp)': tx.jenis === 'Pengeluaran' ? tx.nominal : 0,
      'Saldo BKU (Rp)': tx.saldoBerjalan,
      'Saldo Bank (Rp)': tx.saldoBankBerjalan,
      'Saldo Tunai (Rp)': tx.saldoTunaiBerjalan,
      Semester: tx.semester,
      'Penanggung Jawab': tx.ptkNama || db.profile.bendaharaBosNama || '-',
    };
  });

  const bankSheetRows = ledgerRows
    .filter((r) => r.bankDebet > 0 || r.bankKredit > 0)
    .map((tx, idx) => ({
      No: idx + 1,
      Tanggal: tx.tanggal,
      'No. Bukti': tx.noBukti,
      Uraian: tx.jenis === 'Mutasi Kas' ? `${tx.mutasiArah || 'Tarik Tunai'}: ${tx.uraian}` : tx.uraian,
      'Debet / Masuk Bank (Rp)': tx.bankDebet,
      'Kredit / Keluar Bank (Rp)': tx.bankKredit,
      'Saldo Bank (Rp)': tx.saldoBankBerjalan,
    }));

  const tunaiSheetRows = ledgerRows
    .filter((r) => r.tunaiDebet > 0 || r.tunaiKredit > 0)
    .map((tx, idx) => ({
      No: idx + 1,
      Tanggal: tx.tanggal,
      'No. Bukti': tx.noBukti,
      Uraian: tx.jenis === 'Mutasi Kas' ? `${tx.mutasiArah || 'Tarik Tunai'}: ${tx.uraian}` : tx.uraian,
      'Debet / Masuk Tunai (Rp)': tx.tunaiDebet,
      'Kredit / Keluar Tunai (Rp)': tx.tunaiKredit,
      'Saldo Tunai (Rp)': tx.saldoTunaiBerjalan,
    }));

  const taxSheetRows = ledgerRows
    .filter((r) => r.pajakJenis && r.pajakJenis !== 'Tidak Ada' && (r.pajakNominal || 0) > 0)
    .map((tx, idx) => ({
      No: idx + 1,
      Tanggal: tx.tanggal,
      'No. Bukti': tx.noBukti,
      'Uraian Belanja': tx.uraian,
      'Nilai Transaksi (Rp)': tx.nominal,
      'Jenis Pajak': tx.pajakJenis || '-',
      'Nominal Pajak (Rp)': tx.pajakNominal || 0,
      'Status Setor': tx.pajakStatus || 'Belum Disetor',
      'No. NTPN': tx.ntpn || '-',
      'Tgl Setor Pajak': tx.tanggalSetorPajak || '-',
    }));

  const rkasSheetRows = db.bosBudgets.map((b, idx) => {
    const preset = ARKAS_COMPONENT_PRESETS.find((p) => p.komponen === b.komponen);
    const realisasi = db.bosTransactions
      .filter((t) => t.jenis === 'Pengeluaran' && t.komponen === b.komponen)
      .reduce((sum, t) => sum + t.nominal, 0);
    const sisa = b.paguAnggaran - realisasi;
    const serapan = b.paguAnggaran > 0 ? Math.round((realisasi / b.paguAnggaran) * 100) : 0;

    return {
      No: idx + 1,
      'Tahun Anggaran': b.tahunAnggaran,
      'Kode Kegiatan (ARKAS)': b.kodeKegiatanArkas || preset?.kodeKegiatanArkas || '06.05.99',
      'Kode Rekening Belanja': b.kodeRekeningArkas || preset?.kodeRekeningArkas || '5.1.02.01.01.0024',
      'Komponen Penggunaan BOS': b.komponen,
      'Pagu Anggaran RKAS (Rp)': b.paguAnggaran,
      'Realisasi Terpakai (Rp)': realisasi,
      'Sisa Pagu (Rp)': sisa,
      'Serapan (%)': `${serapan}%`,
    };
  });

  const rkasItemSheetRows = (db.rkasItems || []).map((item, idx) => {
    const realisasi = db.bosTransactions
      .filter((t) => t.jenis === 'Pengeluaran' && t.rkasItemId === item.id)
      .reduce((sum, t) => sum + t.nominal, 0);
    const t1 = item.paguTahap1 ?? Math.round(item.jumlahAnggaran / 2);
    const t2 = item.paguTahap2 ?? Math.max(0, item.jumlahAnggaran - t1);
    return {
      No: idx + 1,
      Tahun: item.tahunAnggaran,
      'Sumber Dana': item.sumberDanaBos,
      'Standar / Program SNP': item.standarSnp || item.komponen,
      'Kode Kegiatan': item.kodeKegiatanArkas,
      'Kode Rekening': item.kodeRekeningArkas,
      'Kelompok Belanja': item.kelompokBelanja || item.komponen,
      'Uraian Rincian RKAS': item.uraian,
      Volume: item.volume,
      Satuan: item.satuan,
      'Harga Satuan (Rp)': item.hargaSatuan,
      'Jumlah BOS (Rp)': item.jumlahAnggaran,
      'Tahap I Jan-Jun (Rp)': t1,
      'Tahap II Jul-Des (Rp)': t2,
      'Realisasi BKU (Rp)': realisasi,
      'Sisa Item (Rp)': item.jumlahAnggaran - realisasi,
    };
  });

  const infoSheetRows = [
    { Keterangan: 'Nama Satuan Pendidikan', Nilai: db.profile.namaSekolah },
    { Keterangan: 'NPSN', Nilai: db.profile.npsn || '-' },
    { Keterangan: 'Kabupaten / Kota', Nilai: db.profile.kabupaten || '-' },
    { Keterangan: 'Tahun Pelajaran', Nilai: db.profile.tahunPelajaran },
    { Keterangan: 'Semester Aktif', Nilai: db.profile.semester },
    {
      Keterangan: 'Kepala Sekolah / Penanggung Jawab',
      Nilai: `${db.profile.kepalaSekolahNama || '-'}${db.profile.kepalaSekolahNip ? ` (NIP. ${db.profile.kepalaSekolahNip})` : ''}`,
    },
    {
      Keterangan: 'Bendahara BOS',
      Nilai: `${db.profile.bendaharaBosNama || '-'}${db.profile.bendaharaBosNip ? ` (NIP. ${db.profile.bendaharaBosNip})` : ''}`,
    },
    { Keterangan: 'Tanggal Ekspor Format ARKAS', Nilai: formatTanggalIndo(todayIso()) },
  ];

  const wb = XLSX.utils.book_new();
  const wsBku = XLSX.utils.json_to_sheet(
    bkuSheetRows.length > 0
      ? bkuSheetRows
      : [
          {
            No: 1,
            Tanggal: todayIso(),
            'No. Bukti': '-',
            'Jenis / Akun Kas': '-',
            'Sumber Dana': 'BOSP Reguler',
            'Kode Kegiatan (ARKAS)': '06.05.01',
            'Kode Rekening Belanja': '5.1.02.01.01.0024',
            'Komponen Penggunaan BOS': 'Administrasi Sekolah',
            'Uraian Kegiatan / Belanja': 'Belum ada transaksi BOS tercatat',
            Volume: 0,
            Satuan: 'Paket',
            'Harga Satuan (Rp)': 0,
            'Penerimaan (Rp)': 0,
            'Pengeluaran (Rp)': 0,
            'Saldo BKU (Rp)': 0,
            'Saldo Bank (Rp)': 0,
            'Saldo Tunai (Rp)': 0,
            Semester: db.profile.semester,
            'Penanggung Jawab': '-',
          },
        ]
  );
  const wsBank = XLSX.utils.json_to_sheet(
    bankSheetRows.length > 0
      ? bankSheetRows
      : [{ No: 1, Tanggal: '-', 'No. Bukti': '-', Uraian: 'Belum ada mutasi Bank', 'Debet / Masuk Bank (Rp)': 0, 'Kredit / Keluar Bank (Rp)': 0, 'Saldo Bank (Rp)': 0 }]
  );
  const wsTunai = XLSX.utils.json_to_sheet(
    tunaiSheetRows.length > 0
      ? tunaiSheetRows
      : [{ No: 1, Tanggal: '-', 'No. Bukti': '-', Uraian: 'Belum ada mutasi Tunai', 'Debet / Masuk Tunai (Rp)': 0, 'Kredit / Keluar Tunai (Rp)': 0, 'Saldo Tunai (Rp)': 0 }]
  );
  const wsTax = XLSX.utils.json_to_sheet(
    taxSheetRows.length > 0
      ? taxSheetRows
      : [{ No: 1, Tanggal: '-', 'No. Bukti': '-', 'Uraian Belanja': 'Belum ada transaksi berpajak', 'Nilai Transaksi (Rp)': 0, 'Jenis Pajak': '-', 'Nominal Pajak (Rp)': 0, 'Status Setor': '-', 'No. NTPN': '-', 'Tgl Setor Pajak': '-' }]
  );
  const wsRkas = XLSX.utils.json_to_sheet(rkasSheetRows);
  const wsRkasItem = XLSX.utils.json_to_sheet(
    rkasItemSheetRows.length > 0
      ? rkasItemSheetRows
      : [
          {
            No: 1,
            Tahun: '-',
            'Sumber Dana': 'BOSP Reguler',
            'Standar / Program SNP': '-',
            'Kode Kegiatan': '-',
            'Kode Rekening': '-',
            'Kelompok Belanja': '-',
            'Uraian Rincian RKAS': 'Belum ada rincian RKAS',
            Volume: 0,
            Satuan: '-',
            'Harga Satuan (Rp)': 0,
            'Jumlah BOS (Rp)': 0,
            'Tahap I Jan-Jun (Rp)': 0,
            'Tahap II Jul-Des (Rp)': 0,
            'Realisasi BKU (Rp)': 0,
            'Sisa Item (Rp)': 0,
          },
        ]
  );
  const wsInfo = XLSX.utils.json_to_sheet(infoSheetRows);

  wsBku['!cols'] = [
    { wch: 5 },
    { wch: 12 },
    { wch: 16 },
    { wch: 20 },
    { wch: 14 },
    { wch: 18 },
    { wch: 22 },
    { wch: 28 },
    { wch: 36 },
    { wch: 9 },
    { wch: 12 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 11 },
    { wch: 24 },
  ];
  wsBank['!cols'] = [{ wch: 5 }, { wch: 12 }, { wch: 16 }, { wch: 38 }, { wch: 18 }, { wch: 18 }, { wch: 18 }];
  wsTunai['!cols'] = [{ wch: 5 }, { wch: 12 }, { wch: 16 }, { wch: 38 }, { wch: 18 }, { wch: 18 }, { wch: 18 }];
  wsTax['!cols'] = [{ wch: 5 }, { wch: 12 }, { wch: 16 }, { wch: 34 }, { wch: 16 }, { wch: 14 }, { wch: 16 }, { wch: 15 }, { wch: 18 }, { wch: 14 }];
  wsRkas['!cols'] = [
    { wch: 5 },
    { wch: 15 },
    { wch: 20 },
    { wch: 22 },
    { wch: 30 },
    { wch: 22 },
    { wch: 22 },
    { wch: 20 },
    { wch: 12 },
  ];
  wsRkasItem['!cols'] = [
    { wch: 5 },
    { wch: 8 },
    { wch: 14 },
    { wch: 28 },
    { wch: 14 },
    { wch: 20 },
    { wch: 26 },
    { wch: 36 },
    { wch: 9 },
    { wch: 12 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
  ];
  wsInfo['!cols'] = [{ wch: 34 }, { wch: 50 }];

  XLSX.utils.book_append_sheet(wb, wsBku, 'BKU_ARKAS_RESMI');
  XLSX.utils.book_append_sheet(wb, wsBank, 'BUKU_PEMBANTU_BANK');
  XLSX.utils.book_append_sheet(wb, wsTunai, 'BUKU_PEMBANTU_TUNAI');
  XLSX.utils.book_append_sheet(wb, wsTax, 'BUKU_PEMBANTU_PAJAK');
  XLSX.utils.book_append_sheet(wb, wsRkas, 'KERTAS_KERJA_RKAS');
  XLSX.utils.book_append_sheet(wb, wsRkasItem, 'RINCIAN_ITEM_RKAS');
  XLSX.utils.book_append_sheet(wb, wsInfo, 'IDENTITAS_SEKOLAH');

  const slug = (db.profile.namaSekolah || 'Sekolah').replace(/[^a-zA-Z0-9]+/g, '-');
  XLSX.writeFile(wb, `Format-Baku-ARKAS-${slug}-${todayIso()}.xlsx`);
}

export function exportRkasStructuredExcel(db: SchoolDatabase): void {
  const items = db.rkasItems || [];
  const tahun = db.rkasPendapatan?.tahunAnggaran || items[0]?.tahunAnggaran || todayIso().slice(0, 4);

  const aoa: Array<Array<string | number>> = [
    [`RENCANA KEGIATAN DAN ANGGARAN SEKOLAH (RKAS) TAHUN ANGGARAN ${tahun}`],
    [`${db.profile.namaSekolah.toUpperCase()} — NPSN: ${db.profile.npsn || '-'}`],
    [],
    [
      'No',
      'KODE REKENING',
      'PROGRAM KEGIATAN SNP',
      'URAIAN',
      'Volume',
      'Satuan',
      'Harga Satuan',
      'JUMLAH BOS REGULER (Rp)',
      'Berkurang',
      'Bertambah',
      'Tahap I (Jan-Juni)',
      'Tahap II (Juli-Des)',
      'Realisasi BKU (Rp)',
      'Sisa Anggaran (Rp)',
    ],
  ];

  if (db.rkasPendapatan) {
    aoa.push([
      '',
      '',
      '',
      db.rkasPendapatan.uraian,
      db.rkasPendapatan.volume || '',
      'Siswa',
      db.rkasPendapatan.satuanHarga || '',
      db.rkasPendapatan.jumlahTotal,
      0,
      0,
      db.rkasPendapatan.tahap1,
      db.rkasPendapatan.tahap2,
      db.bosTransactions
        .filter((t) => t.jenis === 'Penerimaan')
        .reduce((s, t) => s + t.nominal, 0),
      0,
    ]);
  }

  let currentGroupKey = '';
  let rowNo = 1;
  let grandPagu = 0;
  let grandT1 = 0;
  let grandT2 = 0;
  let grandReal = 0;

  // Group items sequentially by Standar + KodeRekening + Kelompok
  const groups = new Map<
    string,
    {
      standarSnp: string;
      kodeKegiatan: string;
      kodeRekening: string;
      kelompok: string;
      children: typeof items;
    }
  >();

  for (const item of items) {
    const key = `${item.standarSnp || item.komponen}||${item.kodeRekeningArkas}||${
      item.kelompokBelanja || item.komponen
    }`;
    if (!groups.has(key)) {
      groups.set(key, {
        standarSnp: item.standarSnp || item.komponen,
        kodeKegiatan: item.kodeKegiatanArkas,
        kodeRekening: item.kodeRekeningArkas,
        kelompok: item.kelompokBelanja || item.komponen,
        children: [],
      });
    }
    groups.get(key)!.children.push(item);
  }

  for (const [key, grp] of groups.entries()) {
    if (key !== currentGroupKey) {
      currentGroupKey = key;
      const gTotal = grp.children.reduce((s, i) => s + i.jumlahAnggaran, 0);
      const gT1 = grp.children.reduce(
        (s, i) => s + (i.paguTahap1 ?? Math.round(i.jumlahAnggaran / 2)),
        0
      );
      const gT2 = grp.children.reduce(
        (s, i) => s + (i.paguTahap2 ?? Math.max(0, i.jumlahAnggaran - Math.round(i.jumlahAnggaran / 2))),
        0
      );
      const gReal = grp.children.reduce((s, i) => {
        const used = db.bosTransactions
          .filter((t) => t.jenis === 'Pengeluaran' && t.rkasItemId === i.id)
          .reduce((acc, t) => acc + t.nominal, 0);
        return s + used;
      }, 0);

      aoa.push([
        '',
        grp.kodeRekening,
        grp.standarSnp,
        `${grp.kelompok}${grp.kodeKegiatan ? ` (${grp.kodeKegiatan})` : ''}`,
        '',
        '',
        '',
        gTotal,
        0,
        0,
        gT1,
        gT2,
        gReal,
        gTotal - gReal,
      ]);
    }

    for (const item of grp.children) {
      const realisasi = db.bosTransactions
        .filter((t) => t.jenis === 'Pengeluaran' && t.rkasItemId === item.id)
        .reduce((s, t) => s + t.nominal, 0);
      const t1 = item.paguTahap1 ?? Math.round(item.jumlahAnggaran / 2);
      const t2 = item.paguTahap2 ?? Math.max(0, item.jumlahAnggaran - t1);

      grandPagu += item.jumlahAnggaran;
      grandT1 += t1;
      grandT2 += t2;
      grandReal += realisasi;

      aoa.push([
        rowNo++,
        item.kodeRekeningArkas,
        item.kodeKegiatanArkas,
        item.uraian,
        item.volume,
        item.satuan,
        item.hargaSatuan,
        item.jumlahAnggaran,
        item.berkurang || 0,
        item.bertambah || 0,
        t1,
        t2,
        realisasi,
        item.jumlahAnggaran - realisasi,
      ]);
    }
  }

  aoa.push([
    '',
    '',
    '',
    'TOTAL ANGGARAN BELANJA RKAS',
    '',
    '',
    '',
    grandPagu,
    0,
    0,
    grandT1,
    grandT2,
    grandReal,
    grandPagu - grandReal,
  ]);

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 21 },
    { wch: 28 },
    { wch: 42 },
    { wch: 9 },
    { wch: 11 },
    { wch: 15 },
    { wch: 19 },
    { wch: 12 },
    { wch: 12 },
    { wch: 17 },
    { wch: 17 },
    { wch: 17 },
    { wch: 17 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'RKAS_PERUBAHAN');

  const slug = (db.profile.namaSekolah || 'Sekolah').replace(/[^a-zA-Z0-9]+/g, '-');
  XLSX.writeFile(wb, `RKAS-Resmi-${slug}-TA-${tahun}.xlsx`);
}

