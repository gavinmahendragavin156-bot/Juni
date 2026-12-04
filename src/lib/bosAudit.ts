import type { BosPajakJenis, BosTransaction, RkasItem, SchoolDatabase } from '../types/school';
import { formatRupiah, formatTanggalIndo, getNamaBulan } from './formatters';

export interface BosLedgerRow extends BosTransaction {
  saldoBerjalan: number;
  saldoBankBerjalan: number;
  saldoTunaiBerjalan: number;
  bankDebet: number;
  bankKredit: number;
  tunaiDebet: number;
  tunaiKredit: number;
}

export interface BosAuditWarning {
  id: string;
  tingkat: 'kritis' | 'peringatan' | 'info';
  kategori: string;
  judul: string;
  uraian: string;
}

export function computeSuggestedTax(jenis: BosPajakJenis, grossNominal: number): number {
  const n = Math.max(0, Math.round(grossNominal || 0));
  switch (jenis) {
    case 'PPN 11%':
      // Nilai belanja inklusif PPN 11%: DPP = 100/111, PPN = 11/111
      return Math.round((n * 11) / 111);
    case 'PPh 21':
      return Math.round(n * 0.05);
    case 'PPh 22':
      return Math.round(n * 0.015);
    case 'PPh 23':
      return Math.round(n * 0.02);
    default:
      return 0;
  }
}

export function computeFullBosLedger(transactions: BosTransaction[]): BosLedgerRow[] {
  const asc = [...transactions].sort((a, b) => {
    const d = a.tanggal.localeCompare(b.tanggal);
    if (d !== 0) return d;
    return a.noBukti.localeCompare(b.noBukti);
  });

  let runningTotal = 0;
  let runningBank = 0;
  let runningTunai = 0;

  return asc.map((tx) => {
    const akun = tx.akunKas || (tx.jenis === 'Penerimaan' ? 'Bank' : 'Tunai');
    let bankDebet = 0;
    let bankKredit = 0;
    let tunaiDebet = 0;
    let tunaiKredit = 0;

    if (tx.jenis === 'Penerimaan') {
      runningTotal += tx.nominal;
      if (akun === 'Bank') {
        bankDebet = tx.nominal;
        runningBank += tx.nominal;
      } else {
        tunaiDebet = tx.nominal;
        runningTunai += tx.nominal;
      }
    } else if (tx.jenis === 'Pengeluaran') {
      runningTotal -= tx.nominal;
      if (akun === 'Bank') {
        bankKredit = tx.nominal;
        runningBank -= tx.nominal;
      } else {
        tunaiKredit = tx.nominal;
        runningTunai -= tx.nominal;
      }
    } else {
      // Mutasi Kas (Tarik Tunai / Setor Tunai) — Total Kas Umum tidak berubah
      if (tx.mutasiArah === 'Tunai ke Bank') {
        tunaiKredit = tx.nominal;
        bankDebet = tx.nominal;
        runningTunai -= tx.nominal;
        runningBank += tx.nominal;
      } else {
        // Default: Tarik Tunai (Bank ke Tunai)
        bankKredit = tx.nominal;
        tunaiDebet = tx.nominal;
        runningBank -= tx.nominal;
        runningTunai += tx.nominal;
      }
    }

    return {
      ...tx,
      akunKas: akun,
      saldoBerjalan: runningTotal,
      saldoBankBerjalan: runningBank,
      saldoTunaiBerjalan: runningTunai,
      bankDebet,
      bankKredit,
      tunaiDebet,
      tunaiKredit,
    };
  });
}

export function computePeriodSummary(
  transactions: BosTransaction[],
  filterTahun: number | 'semua',
  filterBulan: number | 'semua'
) {
  const allRows = computeFullBosLedger(transactions);

  const isInPeriod = (isoDate: string) => {
    const [yStr, mStr] = isoDate.split('-');
    const y = Number(yStr);
    const m = Number(mStr);
    if (filterTahun !== 'semua' && y !== filterTahun) return false;
    if (filterBulan !== 'semua' && m !== filterBulan) return false;
    return true;
  };

  const isBeforePeriod = (isoDate: string) => {
    if (filterTahun === 'semua' && filterBulan === 'semua') return false;
    const [yStr, mStr] = isoDate.split('-');
    const y = Number(yStr);
    const m = Number(mStr);
    if (filterTahun !== 'semua' && filterBulan === 'semua') {
      return y < filterTahun;
    }
    if (filterTahun !== 'semua' && filterBulan !== 'semua') {
      return y < filterTahun || (y === filterTahun && m < filterBulan);
    }
    if (filterTahun === 'semua' && filterBulan !== 'semua') {
      return m < filterBulan;
    }
    return false;
  };

  let saldoAwalTotal = 0;
  let saldoAwalBank = 0;
  let saldoAwalTunai = 0;

  for (const row of allRows) {
    if (isBeforePeriod(row.tanggal)) {
      saldoAwalTotal = row.saldoBerjalan;
      saldoAwalBank = row.saldoBankBerjalan;
      saldoAwalTunai = row.saldoTunaiBerjalan;
    }
  }

  const periodRows = allRows.filter((r) => isInPeriod(r.tanggal));
  const totalMasuk = periodRows
    .filter((r) => r.jenis === 'Penerimaan')
    .reduce((s, r) => s + r.nominal, 0);
  const totalKeluar = periodRows
    .filter((r) => r.jenis === 'Pengeluaran')
    .reduce((s, r) => s + r.nominal, 0);

  const bankMasuk = periodRows.reduce((s, r) => s + r.bankDebet, 0);
  const bankKeluar = periodRows.reduce((s, r) => s + r.bankKredit, 0);
  const tunaiMasuk = periodRows.reduce((s, r) => s + r.tunaiDebet, 0);
  const tunaiKeluar = periodRows.reduce((s, r) => s + r.tunaiKredit, 0);

  const saldoAkhirTotal = saldoAwalTotal + totalMasuk - totalKeluar;
  const saldoAkhirBank = saldoAwalBank + bankMasuk - bankKeluar;
  const saldoAkhirTunai = saldoAwalTunai + tunaiMasuk - tunaiKeluar;

  const taxRows = periodRows.filter((r) => r.pajakJenis && r.pajakJenis !== 'Tidak Ada' && (r.pajakNominal || 0) > 0);
  const totalPajakDipungut = taxRows.reduce((s, r) => s + (r.pajakNominal || 0), 0);
  const totalPajakDisetor = taxRows
    .filter((r) => r.pajakStatus === 'Sudah Disetor')
    .reduce((s, r) => s + (r.pajakNominal || 0), 0);

  return {
    allRows,
    periodRows,
    saldoAwalTotal,
    saldoAwalBank,
    saldoAwalTunai,
    totalMasuk,
    totalKeluar,
    bankMasuk,
    bankKeluar,
    tunaiMasuk,
    tunaiKeluar,
    saldoAkhirTotal,
    saldoAkhirBank,
    saldoAkhirTunai,
    taxRows,
    totalPajakDipungut,
    totalPajakDisetor,
    totalPajakBelumSetor: totalPajakDipungut - totalPajakDisetor,
  };
}

export function auditBosTransactions(db: SchoolDatabase): BosAuditWarning[] {
  const warnings: BosAuditWarning[] = [];
  const rows = computeFullBosLedger(db.bosTransactions);

  // 1. Cek saldo minus
  const minTotal = rows.find((r) => r.saldoBerjalan < 0);
  if (minTotal) {
    warnings.push({
      id: 'audit-saldo-minus',
      tingkat: 'kritis',
      kategori: 'Saldo Kas Umum',
      judul: 'Saldo Kas Umum Pernah Minus',
      uraian: `Pada ${formatTanggalIndo(minTotal.tanggal)} (${minTotal.noBukti}), saldo BKU turun menjadi ${formatRupiah(
        minTotal.saldoBerjalan
      )}. Pastikan transaksi penerimaan dicatat sebelum pengeluaran.`,
    });
  }

  const minBank = rows.find((r) => r.saldoBankBerjalan < 0);
  if (minBank) {
    warnings.push({
      id: 'audit-bank-minus',
      tingkat: 'kritis',
      kategori: 'Kas Pembantu Bank',
      judul: 'Saldo Rekening Bank Minus',
      uraian: `Pada ${formatTanggalIndo(minBank.tanggal)} (${minBank.noBukti}), saldo Bank tercatat ${formatRupiah(
        minBank.saldoBankBerjalan
      )}. Periksa pilihan akun kas (Bank/Tunai) atau catat penerimaan terlebih dahulu.`,
    });
  }

  const minTunai = rows.find((r) => r.saldoTunaiBerjalan < 0);
  if (minTunai) {
    warnings.push({
      id: 'audit-tunai-minus',
      tingkat: 'peringatan',
      kategori: 'Kas Pembantu Tunai',
      judul: 'Saldo Kas Tunai Minus (Belum Ada Tarik Tunai)',
      uraian: `Pada ${formatTanggalIndo(minTunai.tanggal)} (${minTunai.noBukti}), belanja tunai membuat saldo kas tunai ${formatRupiah(
        minTunai.saldoTunaiBerjalan
      )}. Gunakan tombol "Tarik Tunai Bank → Tunai" sebelum belanja tunai.`,
    });
  }

  // 2. Deteksi No. Bukti ganda
  const buktiCounts = new Map<string, number>();
  for (const tx of db.bosTransactions) {
    const key = tx.noBukti.trim().toUpperCase();
    if (!key) continue;
    buktiCounts.set(key, (buktiCounts.get(key) || 0) + 1);
  }
  for (const [kode, count] of buktiCounts.entries()) {
    if (count > 1) {
      warnings.push({
        id: `audit-dup-${kode}`,
        tingkat: 'peringatan',
        kategori: 'Nomor Bukti',
        judul: `Nomor Bukti Ganda: ${kode}`,
        uraian: `Terdapat ${count} transaksi memakai nomor bukti ${kode}. Dalam BKU resmi, setiap bukti harus memiliki nomor unik.`,
      });
    }
  }

  // 3. Cek Pagu Komponen terlampaui
  for (const b of db.bosBudgets) {
    const spent = db.bosTransactions
      .filter((t) => t.jenis === 'Pengeluaran' && t.komponen === b.komponen)
      .reduce((s, t) => s + t.nominal, 0);
    if (b.paguAnggaran > 0 && spent > b.paguAnggaran) {
      warnings.push({
        id: `audit-pagu-${b.id}`,
        tingkat: 'kritis',
        kategori: 'Pagu RKAS',
        judul: `Belanja "${b.komponen}" Melebihi Pagu RKAS`,
        uraian: `Realisasi ${formatRupiah(spent)} melebihi pagu ${formatRupiah(
          b.paguAnggaran
        )} sebesar ${formatRupiah(spent - b.paguAnggaran)}.`,
      });
    } else if (b.paguAnggaran === 0 && spent > 0) {
      warnings.push({
        id: `audit-nopagu-${b.id}`,
        tingkat: 'peringatan',
        kategori: 'Pagu RKAS',
        judul: `Pagu "${b.komponen}" Belum Diisi`,
        uraian: `Sudah ada belanja ${formatRupiah(spent)}, tetapi pagu anggaran komponen ini masih Rp 0.`,
      });
    }
  }

  // 4. Batas Juknis Honorarium (BOSP Reguler: maks 50% / 20% acuan peringatan)
  const totalPenerimaan = db.bosTransactions
    .filter((t) => t.jenis === 'Penerimaan')
    .reduce((s, t) => s + t.nominal, 0);
  const totalPagu = db.bosBudgets.reduce((s, b) => s + b.paguAnggaran, 0);
  const basisHonor = totalPagu > 0 ? totalPagu : totalPenerimaan;
  const totalHonor = db.bosTransactions
    .filter((t) => t.jenis === 'Pengeluaran' && t.komponen === 'Honorarium Guru/Tendik')
    .reduce((s, t) => s + t.nominal, 0);
  if (basisHonor > 0 && totalHonor / basisHonor > 0.5) {
    warnings.push({
      id: 'audit-honor-limit',
      tingkat: 'kritis',
      kategori: 'Juknis BOSP',
      judul: 'Porsi Honorarium Melebihi 50% Pagu/Penerimaan',
      uraian: `Belanja honorarium mencapai ${Math.round(
        (totalHonor / basisHonor) * 100
      )}% (${formatRupiah(totalHonor)}). Cek kembali batasan persentase Juknis BOSP sekolah negeri/swasta.`,
    });
  }

  // 5. Pajak belum disetor
  const pajakBelum = db.bosTransactions.filter(
    (t) => t.pajakJenis && t.pajakJenis !== 'Tidak Ada' && (t.pajakNominal || 0) > 0 && t.pajakStatus !== 'Sudah Disetor'
  );
  if (pajakBelum.length > 0) {
    const sumBelum = pajakBelum.reduce((s, t) => s + (t.pajakNominal || 0), 0);
    warnings.push({
      id: 'audit-pajak-belum',
      tingkat: 'peringatan',
      kategori: 'Kewajiban Pajak',
      judul: `${pajakBelum.length} Transaksi Pajak Belum Disetor (NTPN)`,
      uraian: `Total pajak terhutang sebesar ${formatRupiah(
        sumBelum
      )} belum ditandai setor. Lengkapi NTPN di tab Buku Pajak sebelum tutup buku.`,
    });
  }

  // 6. Rincian RKAS item terlampaui
  const rkasItems: RkasItem[] = db.rkasItems || [];
  for (const item of rkasItems) {
    const used = db.bosTransactions
      .filter((t) => t.jenis === 'Pengeluaran' && t.rkasItemId === item.id)
      .reduce((s, t) => s + t.nominal, 0);
    if (used > item.jumlahAnggaran) {
      warnings.push({
        id: `audit-rkas-item-${item.id}`,
        tingkat: 'kritis',
        kategori: 'Rincian RKAS',
        judul: `Item RKAS "${item.uraian}" Over-Budget`,
        uraian: `Realisasi ${formatRupiah(used)} melampaui anggaran item ${formatRupiah(item.jumlahAnggaran)}.`,
      });
    }
  }

  // 7. Pengeluaran tanpa lampiran nota
  const noReceiptCount = db.bosTransactions.filter(
    (t) => t.jenis === 'Pengeluaran' && !t.lampiranNotaDataUrl
  ).length;
  if (noReceiptCount > 0) {
    warnings.push({
      id: 'audit-nota-missing',
      tingkat: 'info',
      kategori: 'Bukti Pendukung',
      judul: `${noReceiptCount} Pengeluaran Belum Memiliki Foto Nota/Struk`,
      uraian: 'Unggah foto struk/nota saat mencatat atau lewat edit transaksi agar arsip SPJ lebih kuat saat pemeriksaan.',
    });
  }

  // 8. Transaksi pada bulan yang sudah dikunci
  const lockedMonths = (db.bosMonthlyClosures || []).filter((c) => c.locked);
  for (const closure of lockedMonths) {
    const hasRecentAfter = db.bosTransactions.some((t) => {
      const [y, m] = t.tanggal.split('-').map(Number);
      return y === closure.tahun && m === closure.bulan && t.tanggal > closure.tanggalPenutupan;
    });
    if (hasRecentAfter) {
      warnings.push({
        id: `audit-locked-${closure.id}`,
        tingkat: 'peringatan',
        kategori: 'Tutup Buku',
        judul: `Ada Transaksi Setelah Tanggal Tutup Buku ${getNamaBulan(closure.bulan)} ${closure.tahun}`,
        uraian: `Tutup buku tercatat ${formatTanggalIndo(closure.tanggalPenutupan)}. Perbarui Berita Acara Pemeriksaan Kas.`,
      });
    }
  }

  return warnings;
}
