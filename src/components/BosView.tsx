import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  BookCheck,
  Building2,
  Camera,
  CheckCircle2,
  ClipboardList,
  Download,
  Edit3,
  FileDown,
  FileSpreadsheet,
  FolderOpen,
  Landmark,
  Link2,
  Lock,
  PackagePlus,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import type {
  BosBudgetPlan,
  BosMonthlyClosure,
  BosPajakJenis,
  BosReceiptLineItem,
  BosTransaction,
  InventoryItem,
  RkasItem,
  RkasPendapatanInfo,
  SchoolDatabase,
} from '../types/school';
import {
  BULAN_ID,
  downloadCsv,
  fileToNormalizedImageDataUrl,
  formatAngkaRibuan,
  formatHariTanggalIndo,
  formatRupiah,
  formatShortDateIndo,
  formatTanggalIndo,
  getNamaBulan,
  terbilangRupiah,
  todayIso,
} from '../lib/formatters';
import {
  type BosOfficialBookType,
  exportBosLedgerBookToWord,
  exportBosReceiptToWord,
  exportBosSpjBundleToWord,
  exportRkasToWord,
} from '../lib/wordExport';
import {
  ARKAS_COMPONENT_PRESETS,
  exportArkasExcel,
  exportRkasStructuredExcel,
  resolveArkasCodes,
} from '../lib/arkasExport';
import {
  exportAllBosBooksToExcel,
  exportBosLedgerBookToExcel,
} from '../lib/bkuExcelExport';
import {
  auditBosTransactions,
  computePeriodSummary,
  computeSuggestedTax,
} from '../lib/bosAudit';
import { parseUploadedFile } from '../lib/fileImporter';
import { parseRkasUploadedFile } from '../lib/rkasImporter';
import { KopSurat, QrTteSignatureMark } from './SchoolCrest';

interface BosViewProps {
  db: SchoolDatabase;
  onCreateTransaction: (payload: {
    transaction: Omit<BosTransaction, 'id'>;
    newAsset?: Omit<InventoryItem, 'id' | 'linkedBosId'>;
  }) => Promise<void>;
  onBatchCreateTransactions: (transactions: Array<Omit<BosTransaction, 'id'>>) => Promise<void>;
  onUpdateTransaction: (id: string, patch: Partial<BosTransaction>) => Promise<void>;
  onBatchUpdateTransactions?: (patches: Array<{ id: string; patch: Partial<BosTransaction> }>) => Promise<void>;
  onDeleteTransaction: (id: string) => Promise<void>;
  onUpdateBudgets: (budgets: BosBudgetPlan[]) => Promise<void>;
  onUpdateRkasItems: (
    items: RkasItem[],
    updatedBudgets?: BosBudgetPlan[],
    pendapatan?: RkasPendapatanInfo | null
  ) => Promise<void>;
  onSaveMonthlyClosure: (closure: Omit<BosMonthlyClosure, 'id'>) => Promise<void>;
}

type BosTab = 'bku' | 'bank_tunai' | 'pajak' | 'rkas' | 'tutup_buku' | 'spj';
type PrintModeType =
  | 'kwitansi'
  | 'berita_acara'
  | 'spj'
  | 'book_bku'
  | 'book_bank'
  | 'book_tunai'
  | 'book_pajak';

const KOMPONEN_BOS = [
  'Pengembangan Perpustakaan',
  'Kegiatan Pembelajaran & Ekskul',
  'Pemeliharaan Sarpras',
  'Langganan Daya & Jasa',
  'Honorarium Guru/Tendik',
  'Administrasi Sekolah',
];

const DENOM_LABELS = [
  { key: 'k100', label: 'Rp 100.000', nilai: 100000 },
  { key: 'k50', label: 'Rp 50.000', nilai: 50000 },
  { key: 'k20', label: 'Rp 20.000', nilai: 20000 },
  { key: 'k10', label: 'Rp 10.000', nilai: 10000 },
  { key: 'k5', label: 'Rp 5.000', nilai: 5000 },
  { key: 'k2', label: 'Rp 2.000', nilai: 2000 },
  { key: 'k1', label: 'Rp 1.000', nilai: 1000 },
] as const;

interface AiDraftRow {
  selected: boolean;
  tanggal: string;
  jenis: 'Penerimaan' | 'Pengeluaran' | 'Mutasi Kas';
  akunKas: 'Bank' | 'Tunai';
  komponen: string;
  uraian: string;
  namaTokoAtauPenerima: string;
  volume: number;
  satuan: string;
  hargaSatuan: number;
  nominal: number;
  pajakJenis: BosPajakJenis;
  pajakNominal: number;
}

function normalizeKomponenName(raw: string): string {
  const lower = raw.toLowerCase();
  const match = KOMPONEN_BOS.find((k) => k.toLowerCase() === lower);
  if (match) return match;
  if (lower.includes('pustaka') || lower.includes('buku')) return 'Pengembangan Perpustakaan';
  if (lower.includes('ajar') || lower.includes('ekskul') || lower.includes('ujian')) {
    return 'Kegiatan Pembelajaran & Ekskul';
  }
  if (lower.includes('sarpras') || lower.includes('pelihara') || lower.includes('rehab')) {
    return 'Pemeliharaan Sarpras';
  }
  if (lower.includes('daya') || lower.includes('listrik') || lower.includes('internet')) {
    return 'Langganan Daya & Jasa';
  }
  if (lower.includes('honor') || lower.includes('gaji') || lower.includes('insentif')) {
    return 'Honorarium Guru/Tendik';
  }
  return 'Administrasi Sekolah';
}

export function BosView({
  db,
  onCreateTransaction,
  onBatchCreateTransactions,
  onUpdateTransaction,
  onDeleteTransaction,
  onUpdateBudgets,
  onUpdateRkasItems,
  onSaveMonthlyClosure,
}: BosViewProps) {
  const currentYear = Number(todayIso().slice(0, 4)) || 2026;
  const currentMonth = Number(todayIso().slice(5, 7)) || 1;

  const [activeTab, setActiveTab] = useState<BosTab>('bku');
  const [filterTahun, setFilterTahun] = useState<number | 'semua'>(currentYear);
  const [filterBulan, setFilterBulan] = useState<number | 'semua'>('semua');
  const [filterJenis, setFilterJenis] = useState<'Semua' | 'Penerimaan' | 'Pengeluaran' | 'Mutasi Kas'>('Semua');
  const [bankTunaiView, setBankTunaiView] = useState<'both' | 'bank' | 'tunai'>('both');
  const [showAuditList, setShowAuditList] = useState(false);

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [isBudgetOpen, setIsBudgetOpen] = useState(false);
  const [isRkasModalOpen, setIsRkasModalOpen] = useState(false);
  const [isScanOpen, setIsScanOpen] = useState(false);
  const [taxPayTx, setTaxPayTx] = useState<BosTransaction | null>(null);
  const [ntpnInput, setNtpnInput] = useState('');
  const [ntpnDateInput, setNtpnDateInput] = useState(todayIso());

  const [budgetDraft, setBudgetDraft] = useState<BosBudgetPlan[]>(db.bosBudgets);
  const [receiptTx, setReceiptTx] = useState<BosTransaction | null>(null);
  const [previewNotaUrl, setPreviewNotaUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [printMode, setPrintMode] = useState<PrintModeType>('kwitansi');

  // Denominations for Cash Inspection
  const [denomCounts, setDenomCounts] = useState<Record<string, number>>({
    k100: 0,
    k50: 0,
    k20: 0,
    k10: 0,
    k5: 0,
    k2: 0,
    k1: 0,
    logam: 0,
  });
  const [bankFisikInput, setBankFisikInput] = useState<number | ''>('');
  const [bkuDateMode, setBkuDateMode] = useState<'otomatis' | 'manual'>('otomatis');
  const [baTanggalInput, setBaTanggalInput] = useState(todayIso());
  const [txBkuDateMode, setTxBkuDateMode] = useState<'otomatis' | 'manual'>('otomatis');
  const [txKwitansiDateMode, setTxKwitansiDateMode] = useState<'otomatis' | 'manual'>('otomatis');
  const [baCatatanInput, setBaCatatanInput] = useState(
    'Pemeriksaan kas dilakukan bersama Kepala Sekolah dan Bendahara Dana BOS dengan hasil sesuai buku kas.'
  );

  // Scan Nota / Rekening Koran AI state
  const [scanMode, setScanMode] = useState<'nota' | 'rekening_koran'>('nota');
  const [scanLoading, setScanLoading] = useState(false);
  const [scanError, setScanError] = useState('');
  const [scanSummary, setScanSummary] = useState('');
  const [scanPreviewImage, setScanPreviewImage] = useState('');
  const [scanFileName, setScanFileName] = useState('');
  const [scanDrafts, setScanDrafts] = useState<AiDraftRow[]>([]);

  const computeAutoClosingDate = (
    tahun: number | 'semua',
    bulan: number | 'semua'
  ): string => {
    const resolvedYear = tahun === 'semua' ? currentYear : tahun;
    if (bulan !== 'semua') {
      const lastDay = new Date(resolvedYear, bulan, 0).getDate();
      return `${resolvedYear}-${String(bulan).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    }
    if (tahun !== 'semua' && tahun !== currentYear) {
      return `${tahun}-12-31`;
    }
    return todayIso();
  };

  const autoClosingDate = useMemo(
    () => computeAutoClosingDate(filterTahun, filterBulan),
    [filterTahun, filterBulan, currentYear]
  );

  const effectiveClosingDate =
    bkuDateMode === 'otomatis' ? autoClosingDate : baTanggalInput || autoClosingDate;

  const computeAutoTxDate = (): string => {
    const today = todayIso();
    if (filterTahun !== 'semua' && filterBulan !== 'semua') {
      const todayY = Number(today.slice(0, 4));
      const todayM = Number(today.slice(5, 7));
      if (todayY === filterTahun && todayM === filterBulan) return today;
      return autoClosingDate;
    }
    if (filterTahun !== 'semua' && filterTahun !== currentYear) {
      return `${filterTahun}-12-31`;
    }
    return today;
  };

  const buildEmptyTxForm = (preset?: Partial<Omit<BosTransaction, 'id'>>): Omit<BosTransaction, 'id'> => {
    const seq = String(db.bosTransactions.length + 1).padStart(2, '0');
    const yearStr = String(filterTahun === 'semua' ? currentYear : filterTahun);
    return {
      tanggal: computeAutoTxDate(),
      tanggalKwitansi: undefined,
      noBukti: `BOSP/${seq}/${yearStr}`,
      jenis: 'Pengeluaran',
      akunKas: 'Tunai',
      mutasiArah: 'Bank ke Tunai',
      komponen: KOMPONEN_BOS[2],
      uraian: '',
      nominal: 0,
      ptkNama: db.profile.bendaharaBosNama || db.ptk[0]?.nama || '',
      semester: db.profile.semester,
      sumberDanaBos: 'BOSP Reguler',
      tahunAnggaran: yearStr,
      kodeProgramKegiatan: '',
      namaProgramKegiatan: '',
      kodeSubKomponen: '',
      namaSubKomponen: '',
      kodeKegiatanArkas: '',
      kodeRekeningArkas: '',
      namaRekeningObjek: '',
      sudahTerimaDari: `Bendahara Dana BOSP ${db.profile.namaSekolah}`,
      rincianKwitansi: [],
      volume: 1,
      satuan: 'Unit / Ls',
      hargaSatuan: 0,
      pajakJenis: 'Tidak Ada',
      pajakNominal: 0,
      pajakStatus: 'Belum Disetor',
      namaTokoAtauPenerima: '',
      lampiranNotaDataUrl: '',
      lampiranNama: '',
      ...preset,
    };
  };

  // Transaction modal form (semua kolom kode & kwitansi dapat diisi manual)
  const [txForm, setTxForm] = useState<Omit<BosTransaction, 'id'>>(() => buildEmptyTxForm());

  const [alsoAddAsset, setAlsoAddAsset] = useState(false);
  const [assetForm, setAssetForm] = useState<Omit<InventoryItem, 'id' | 'linkedBosId'>>({
    kodeBarang: `KIB-B.01.${String(db.inventory.length + 1).padStart(3, '0')}`,
    namaBarang: '',
    kategori: 'Elektronik & TIK',
    ruangan: 'Ruang Kelas',
    jumlah: 1,
    kondisi: 'Baik',
    sumberDana: 'BOS',
    tahunPerolehan: String(currentYear),
    nilaiSatuan: 0,
    penanggungJawabNama: db.profile.operatorNama || db.ptk[0]?.nama || '',
  });

  const [rkasForm, setRkasForm] = useState<Omit<RkasItem, 'id'>>({
    tahunAnggaran: String(currentYear),
    sumberDanaBos: 'BOSP Reguler',
    komponen: KOMPONEN_BOS[0],
    standarSnp: 'Pengembangan Perpustakaan',
    kelompokBelanja: 'Pengembangan Perpustakaan',
    kodeKegiatanArkas: '05.05.01',
    kodeRekeningArkas: '5.2.05.01.01.0001',
    uraian: '',
    volume: 1,
    satuan: 'Paket',
    hargaSatuan: 0,
    jumlahAnggaran: 0,
    paguTahap1: 0,
    paguTahap2: 0,
  });

  // RKAS search & import mode (pilihan manual, TIDAK auto-insert ke BKU)
  const [rkasImportMode, setRkasImportMode] = useState<'replace' | 'append'>('replace');
  const [rkasSearch, setRkasSearch] = useState('');
  const [modalRkasSearch, setModalRkasSearch] = useState('');

  const rkasItems = db.rkasItems || [];
  const monthlyClosures = db.bosMonthlyClosures || [];

  const availableYears = useMemo(() => {
    const years = new Set<number>([currentYear, currentYear - 1, currentYear + 1]);
    for (const t of db.bosTransactions) {
      const y = Number(t.tanggal.slice(0, 4));
      if (y >= 2020 && y <= 2040) years.add(y);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [db.bosTransactions, currentYear]);

  const periodSummary = useMemo(
    () => computePeriodSummary(db.bosTransactions, filterTahun, filterBulan),
    [db.bosTransactions, filterTahun, filterBulan]
  );

  const auditWarnings = useMemo(() => auditBosTransactions(db), [db]);

  const bendaharaNama = db.profile.bendaharaBosNama || '....................';
  const bendaharaNip = db.profile.bendaharaBosNip || '';
  const kepsekNama = db.profile.kepalaSekolahNama || '....................';
  const kepsekNip = db.profile.kepalaSekolahNip || '';

  const selectedKomponenBudget = useMemo(() => {
    const budget = db.bosBudgets.find((b) => b.komponen === txForm.komponen);
    const spent = db.bosTransactions
      .filter((t) => t.id !== editingTxId && t.jenis === 'Pengeluaran' && t.komponen === txForm.komponen)
      .reduce((s, t) => s + t.nominal, 0);
    return {
      pagu: budget?.paguAnggaran || 0,
      spent,
      sisa: (budget?.paguAnggaran || 0) - spent,
    };
  }, [db.bosBudgets, db.bosTransactions, txForm.komponen, editingTxId]);

  const selectedRkasBudget = useMemo(() => {
    if (!txForm.rkasItemId) return null;
    const item = rkasItems.find((i) => i.id === txForm.rkasItemId);
    if (!item) return null;
    const spent = db.bosTransactions
      .filter((t) => t.id !== editingTxId && t.jenis === 'Pengeluaran' && t.rkasItemId === item.id)
      .reduce((s, t) => s + t.nominal, 0);
    return {
      item,
      spent,
      sisa: item.jumlahAnggaran - spent,
    };
  }, [txForm.rkasItemId, rkasItems, db.bosTransactions, editingTxId]);

  const tunaiFisikHitung = useMemo(() => {
    const kertas = DENOM_LABELS.reduce((s, d) => s + (denomCounts[d.key] || 0) * d.nilai, 0);
    return kertas + (denomCounts.logam || 0);
  }, [denomCounts]);

  const activeClosureBulan = filterBulan === 'semua' ? currentMonth : filterBulan;
  const activeClosureTahun = filterTahun === 'semua' ? currentYear : filterTahun;
  const closureSummary = useMemo(
    () => computePeriodSummary(db.bosTransactions, activeClosureTahun, activeClosureBulan),
    [db.bosTransactions, activeClosureTahun, activeClosureBulan]
  );

  const existingClosure = useMemo(
    () =>
      monthlyClosures.find(
        (c) => c.tahun === activeClosureTahun && c.bulan === activeClosureBulan
      ),
    [monthlyClosures, activeClosureTahun, activeClosureBulan]
  );

  function openNewTxModal(preset?: Partial<Omit<BosTransaction, 'id'>>) {
    setEditingTxId(null);
    setModalRkasSearch('');
    setTxBkuDateMode(preset?.tanggal ? 'manual' : 'otomatis');
    setTxKwitansiDateMode(
      preset?.tanggalKwitansi && preset.tanggalKwitansi !== (preset.tanggal || computeAutoTxDate())
        ? 'manual'
        : 'otomatis'
    );
    setTxForm(buildEmptyTxForm(preset));
    setAlsoAddAsset(false);
    setIsAddOpen(true);
  }

  function openEditTxModal(tx: BosTransaction) {
    setEditingTxId(tx.id);
    setModalRkasSearch('');
    setTxBkuDateMode('manual');
    setTxKwitansiDateMode(
      tx.tanggalKwitansi && tx.tanggalKwitansi !== tx.tanggal ? 'manual' : 'otomatis'
    );
    const { id: _ignoredId, ...rest } = tx;
    setTxForm({
      ...buildEmptyTxForm(),
      ...rest,
      tanggalKwitansi: tx.tanggalKwitansi || undefined,
      tahunAnggaran: tx.tahunAnggaran || tx.tanggal.slice(0, 4),
      kodeProgramKegiatan: tx.kodeProgramKegiatan || '',
      namaProgramKegiatan: tx.namaProgramKegiatan || '',
      kodeSubKomponen: tx.kodeSubKomponen || tx.kodeKegiatanArkas || '',
      namaSubKomponen: tx.namaSubKomponen || tx.komponen || '',
      kodeRekeningArkas: tx.kodeRekeningArkas || '',
      namaRekeningObjek: tx.namaRekeningObjek || '',
      sudahTerimaDari: tx.sudahTerimaDari || `Bendahara Dana BOSP ${db.profile.namaSekolah}`,
      rincianKwitansi: tx.rincianKwitansi ? tx.rincianKwitansi.map((r) => ({ ...r })) : [],
    });
    setAlsoAddAsset(false);
    setIsAddOpen(true);
  }

  function openRkasItemInForm(item: RkasItem, nominalOverride?: number) {
    const spent = getRkasSpent(item.id);
    const remaining = Math.max(0, item.jumlahAnggaran - spent);
    const targetNominal =
      nominalOverride !== undefined
        ? nominalOverride
        : remaining > 0
          ? remaining
          : item.jumlahAnggaran;
    const progCode = (item.kodeKegiatanArkas || '').split('.')[0] || '';

    openNewTxModal({
      jenis: 'Pengeluaran',
      rkasItemId: item.id,
      sumberDanaBos: item.sumberDanaBos || 'BOSP Reguler',
      tahunAnggaran: item.tahunAnggaran || String(currentYear),
      kodeProgramKegiatan: progCode,
      namaProgramKegiatan: item.standarSnp || '',
      kodeSubKomponen: item.kodeKegiatanArkas || '',
      namaSubKomponen: item.subKegiatan || item.kelompokBelanja || item.komponen,
      kodeKegiatanArkas: item.kodeKegiatanArkas || '',
      kodeRekeningArkas: item.kodeRekeningArkas || '',
      namaRekeningObjek: item.kelompokBelanja || '',
      komponen: item.komponen,
      uraian: item.uraian,
      volume: item.volume || 1,
      satuan: item.satuan || 'Paket',
      hargaSatuan: item.hargaSatuan || targetNominal,
      nominal: targetNominal,
      rincianKwitansi: [
        {
          nama: item.uraian,
          volume: item.volume || 1,
          satuan: item.satuan || 'Paket',
          hargaSatuan: item.hargaSatuan || targetNominal,
          subtotal: targetNominal,
        },
      ],
    });
  }

  function applyRkasItemToForm(itemId: string) {
    const item = rkasItems.find((i) => i.id === itemId);
    if (!item) {
      setTxForm((prev) => ({ ...prev, rkasItemId: undefined }));
      return;
    }
    const spent = db.bosTransactions
      .filter((t) => t.id !== editingTxId && t.jenis === 'Pengeluaran' && t.rkasItemId === item.id)
      .reduce((s, t) => s + t.nominal, 0);
    const remaining = Math.max(0, item.jumlahAnggaran - spent);
    const nominal = remaining > 0 ? remaining : item.jumlahAnggaran;
    const progCode = (item.kodeKegiatanArkas || '').split('.')[0] || '';

    setTxForm((prev) => ({
      ...prev,
      jenis: 'Pengeluaran',
      rkasItemId: item.id,
      sumberDanaBos: item.sumberDanaBos || prev.sumberDanaBos,
      tahunAnggaran: item.tahunAnggaran || prev.tahunAnggaran,
      kodeProgramKegiatan: progCode || prev.kodeProgramKegiatan,
      namaProgramKegiatan: item.standarSnp || prev.namaProgramKegiatan,
      kodeSubKomponen: item.kodeKegiatanArkas || prev.kodeSubKomponen,
      namaSubKomponen: item.subKegiatan || item.kelompokBelanja || item.komponen,
      komponen: item.komponen,
      kodeKegiatanArkas: item.kodeKegiatanArkas,
      kodeRekeningArkas: item.kodeRekeningArkas,
      namaRekeningObjek: item.kelompokBelanja || prev.namaRekeningObjek,
      uraian: item.uraian,
      volume: item.volume,
      satuan: item.satuan,
      hargaSatuan: item.hargaSatuan,
      nominal,
      rincianKwitansi: [
        {
          nama: item.uraian,
          volume: item.volume || 1,
          satuan: item.satuan || 'Paket',
          hargaSatuan: item.hargaSatuan || nominal,
          subtotal: nominal,
        },
      ],
    }));
  }

  function updateRincianList(nextItems: BosReceiptLineItem[]) {
    const totalFromRows = nextItems.reduce((s, r) => s + (r.subtotal || 0), 0);
    setTxForm((prev) => {
      const nextNominal = nextItems.length > 0 ? totalFromRows : prev.nominal;
      const nextTax =
        prev.pajakJenis && prev.pajakJenis !== 'Tidak Ada'
          ? computeSuggestedTax(prev.pajakJenis, nextNominal)
          : 0;
      return {
        ...prev,
        rincianKwitansi: nextItems,
        nominal: nextNominal,
        pajakNominal: nextTax,
      };
    });
  }

  async function handleAttachNotaFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await fileToNormalizedImageDataUrl(file, 900, 'image/jpeg');
      setTxForm((prev) => ({
        ...prev,
        lampiranNotaDataUrl: dataUrl,
        lampiranNama: file.name,
      }));
    } catch {
      setNotice('Gagal memproses foto nota. Gunakan file JPG/PNG.');
    }
    e.target.value = '';
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const cleanRincian = (txForm.rincianKwitansi || []).filter((r) => r.nama.trim() !== '');
      const vol = Math.max(1, txForm.volume || 1);
      const computedHarga =
        txForm.hargaSatuan && txForm.hargaSatuan > 0
          ? txForm.hargaSatuan
          : Math.round(txForm.nominal / vol);

      const payload: Omit<BosTransaction, 'id'> = {
        ...txForm,
        tanggalKwitansi:
          txKwitansiDateMode === 'manual'
            ? txForm.tanggalKwitansi || txForm.tanggal
            : undefined,
        kodeKegiatanArkas: txForm.kodeSubKomponen || txForm.kodeKegiatanArkas || '',
        rincianKwitansi: cleanRincian.length > 0 ? cleanRincian : undefined,
        hargaSatuan: computedHarga,
        pajakNominal: txForm.pajakJenis === 'Tidak Ada' ? 0 : txForm.pajakNominal || 0,
      };

      if (editingTxId) {
        await onUpdateTransaction(editingTxId, payload);
        setNotice(`Transaksi & Kwitansi ${txForm.noBukti} berhasil diperbarui.`);
      } else {
        await onCreateTransaction({
          transaction: payload,
          newAsset:
            txForm.jenis === 'Pengeluaran' && alsoAddAsset
              ? {
                  ...assetForm,
                  namaBarang: assetForm.namaBarang || txForm.uraian,
                  nilaiSatuan:
                    assetForm.nilaiSatuan > 0
                      ? assetForm.nilaiSatuan
                      : Math.round(txForm.nominal / Math.max(1, assetForm.jumlah)),
                }
              : undefined,
        });
        setNotice(`Transaksi ${txForm.noBukti} berhasil disimpan ke pembukuan.`);
      }
      setIsAddOpen(false);
      setEditingTxId(null);
      setAlsoAddAsset(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleScanFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    setScanLoading(true);
    setScanError('');
    setScanSummary('');
    setScanDrafts([]);
    setScanFileName(file.name);
    setScanPreviewImage('');

    try {
      let mimeType = file.type;
      let base64Data = '';
      let extractedText = '';

      if (file.type.startsWith('image/')) {
        const compressedUrl = await fileToNormalizedImageDataUrl(file, 1400, 'image/jpeg');
        setScanPreviewImage(compressedUrl);
        mimeType = 'image/jpeg';
        base64Data = compressedUrl.split(',')[1] || '';
      } else if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        mimeType = 'application/pdf';
        if (file.size <= 5 * 1024 * 1024) {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('Gagal membaca file PDF.'));
            reader.readAsDataURL(file);
          });
          base64Data = dataUrl.split(',')[1] || '';
        }
        try {
          const parsedPdf = await parseUploadedFile(file);
          extractedText = parsedPdf.rawText || '';
        } catch {
          // Inline PDF binary will still be sent
        }
      } else {
        throw new Error('Pilih foto nota (JPG/PNG/WEBP) atau dokumen PDF rekening koran.');
      }

      const resp = await fetch('/api/bos/parse-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mimeType,
          base64Data,
          extractedText,
          fileName: file.name,
          docMode: scanMode,
        }),
      });

      const data = (await resp.json()) as {
        error?: string;
        ringkasanDokumen?: string;
        items?: Array<Record<string, unknown>>;
      };

      if (!resp.ok) {
        throw new Error(data.error || 'Gagal membaca dokumen.');
      }

      const items = Array.isArray(data.items) ? data.items : [];
      if (items.length === 0) {
        setScanError('Tidak ada baris transaksi yang terbaca dari dokumen ini.');
      } else {
        setScanSummary(data.ringkasanDokumen || `${items.length} draf transaksi terbaca.`);
        setScanDrafts(
          items.map((raw) => {
            const rawJenis = String(raw.jenis || 'Pengeluaran');
            const jenis: AiDraftRow['jenis'] =
              rawJenis === 'Penerimaan'
                ? 'Penerimaan'
                : rawJenis === 'Mutasi Kas'
                  ? 'Mutasi Kas'
                  : 'Pengeluaran';
            const nominal = Math.max(0, Math.round(Number(raw.nominal || 0)));
            const volume = Math.max(1, Math.round(Number(raw.volume || 1)));
            const pajakJenisRaw = String(raw.pajakJenis || 'Tidak Ada');
            const pajakJenis: BosPajakJenis = (
              ['Tidak Ada', 'PPN 11%', 'PPh 21', 'PPh 22', 'PPh 23'] as const
            ).includes(pajakJenisRaw as BosPajakJenis)
              ? (pajakJenisRaw as BosPajakJenis)
              : 'Tidak Ada';

            return {
              selected: true,
              tanggal: String(raw.tanggal || todayIso()).slice(0, 10),
              jenis,
              akunKas: raw.akunKas === 'Bank' || jenis !== 'Pengeluaran' ? 'Bank' : 'Tunai',
              komponen:
                jenis === 'Penerimaan'
                  ? 'Penerimaan BOS Reguler'
                  : normalizeKomponenName(String(raw.komponen || '')),
              uraian: String(raw.uraian || file.name),
              namaTokoAtauPenerima: String(raw.namaTokoAtauPenerima || ''),
              volume,
              satuan: String(raw.satuan || 'Paket'),
              hargaSatuan: Math.round(Number(raw.hargaSatuan || 0)) || Math.round(nominal / volume),
              nominal,
              pajakJenis,
              pajakNominal:
                Math.round(Number(raw.pajakNominal || 0)) ||
                computeSuggestedTax(pajakJenis, nominal),
            };
          })
        );
      }
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Gagal menganalisis dokumen.');
    } finally {
      setScanLoading(false);
    }
  }

  async function handleCommitScanDrafts() {
    const selected = scanDrafts.filter((d) => d.selected && d.nominal > 0);
    if (selected.length === 0) return;

    setSaving(true);
    try {
      const baseSeq = db.bosTransactions.length + 1;
      const payloads: Array<Omit<BosTransaction, 'id'>> = selected.map((d, idx) => {
        const preset = ARKAS_COMPONENT_PRESETS.find((p) => p.komponen === d.komponen);
        const kodeSub = preset?.kodeKegiatanArkas || (d.jenis === 'Penerimaan' ? '00.00.00' : '06.05.01');
        return {
          tanggal: d.tanggal || todayIso(),
          noBukti: `BOSP/${String(baseSeq + idx).padStart(2, '0')}/${(d.tanggal || todayIso()).slice(0, 4)}`,
          jenis: d.jenis,
          akunKas: d.akunKas,
          mutasiArah: d.jenis === 'Mutasi Kas' ? 'Bank ke Tunai' : undefined,
          komponen: d.komponen,
          uraian: d.uraian,
          nominal: d.nominal,
          ptkNama: db.profile.bendaharaBosNama || db.ptk[0]?.nama || '',
          semester: db.profile.semester,
          sumberDanaBos: 'BOSP Reguler',
          tahunAnggaran: (d.tanggal || todayIso()).slice(0, 4),
          kodeSubKomponen: kodeSub,
          namaSubKomponen: d.komponen,
          kodeKegiatanArkas: kodeSub,
          kodeRekeningArkas:
            preset?.kodeRekeningArkas ||
            (d.jenis === 'Penerimaan' ? '4.2.01.01.01.0001' : '5.1.02.01.01.0024'),
          sudahTerimaDari: `Bendahara Dana BOSP ${db.profile.namaSekolah}`,
          volume: d.volume,
          satuan: d.satuan,
          hargaSatuan: d.hargaSatuan,
          pajakJenis: d.pajakJenis,
          pajakNominal: d.pajakNominal,
          pajakStatus: 'Belum Disetor',
          namaTokoAtauPenerima: d.namaTokoAtauPenerima,
          lampiranNotaDataUrl: scanPreviewImage || undefined,
          lampiranNama: scanPreviewImage ? scanFileName : undefined,
        };
      });

      await onBatchCreateTransactions(payloads);
      setIsScanOpen(false);
      setNotice(`${payloads.length} transaksi hasil scan berhasil disimpan ke pembukuan.`);
    } finally {
      setSaving(false);
    }
  }

  async function handleImportRkasFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    try {
      const targetYear = String(filterTahun === 'semua' ? currentYear : filterTahun);
      const parsed = await parseRkasUploadedFile(file, targetYear);
      if (parsed.items.length === 0) {
        setNotice('Tidak ada rincian belanja RKAS yang terbaca dari file tersebut.');
        return;
      }

      const nextItems =
        rkasImportMode === 'replace' || rkasItems.length === 0
          ? parsed.items
          : [...rkasItems, ...parsed.items];

      // Hanya memperbarui pagu rencana komponen (TIDAK otomatis memasukkan transaksi belanja ke BKU)
      const updatedBudgets = db.bosBudgets.map((b) => {
        const sumKomp = nextItems
          .filter((i) => i.komponen === b.komponen)
          .reduce((s, i) => s + i.jumlahAnggaran, 0);
        if (sumKomp > 0) return { ...b, paguAnggaran: sumKomp };
        return rkasImportMode === 'replace' ? { ...b, paguAnggaran: 0 } : b;
      });

      const nextPendapatan = parsed.pendapatan ?? (rkasImportMode === 'replace' ? null : undefined);
      await onUpdateRkasItems(nextItems, updatedBudgets, nextPendapatan);
      setActiveTab('rkas');

      const totalBelanja = nextItems.reduce((s, i) => s + i.jumlahAnggaran, 0);
      setNotice(
        `Berhasil mengimpor ${parsed.items.length} pilihan belanja RKAS dari "${file.name}" (Total Pagu: ${formatRupiah(
          totalBelanja
        )}). Tidak ada belanja yang otomatis masuk BKU — pilih item secara manual saat mencatat transaksi.`
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Gagal membaca file RKAS.');
    }
  }

  async function handleSaveNewRkasItem(e: React.FormEvent) {
    e.preventDefault();
    const total =
      rkasForm.jumlahAnggaran > 0
        ? rkasForm.jumlahAnggaran
        : Math.max(1, rkasForm.volume) * rkasForm.hargaSatuan;
    const t1 = rkasForm.paguTahap1 && rkasForm.paguTahap1 > 0 ? rkasForm.paguTahap1 : Math.round(total / 2);
    const t2 =
      rkasForm.paguTahap2 && rkasForm.paguTahap2 > 0 ? rkasForm.paguTahap2 : Math.max(0, total - t1);

    const item: RkasItem = {
      ...rkasForm,
      id: `rkas-item-${Date.now().toString(36)}`,
      standarSnp: rkasForm.standarSnp || rkasForm.komponen,
      kelompokBelanja: rkasForm.kelompokBelanja || rkasForm.komponen,
      jumlahAnggaran: total,
      paguTahap1: t1,
      paguTahap2: t2,
      urutan: rkasItems.length + 1,
    };
    const merged = [...rkasItems, item];
    const updatedBudgets = db.bosBudgets.map((b) => {
      if (b.komponen !== item.komponen) return b;
      const sumKomp = merged
        .filter((i) => i.komponen === b.komponen)
        .reduce((s, i) => s + i.jumlahAnggaran, 0);
      return { ...b, paguAnggaran: Math.max(b.paguAnggaran, sumKomp) };
    });
    await onUpdateRkasItems(merged, updatedBudgets);
    setIsRkasModalOpen(false);
    setNotice(`Pilihan belanja RKAS "${item.uraian}" ditambahkan ke daftar pilihan RKAS.`);
  }

  async function handleDeleteRkasItem(id: string) {
    const next = rkasItems.filter((i) => i.id !== id);
    const updatedBudgets = db.bosBudgets.map((b) => {
      const sumKomp = next
        .filter((i) => i.komponen === b.komponen)
        .reduce((s, i) => s + i.jumlahAnggaran, 0);
      return next.length > 0 ? { ...b, paguAnggaran: sumKomp } : b;
    });
    await onUpdateRkasItems(next, updatedBudgets);
  }

  async function handleClearAllRkas() {
    if (rkasItems.length === 0 && !db.rkasPendapatan) return;
    if (!window.confirm('Kosongkan seluruh daftar rincian RKAS yang tersimpan?')) return;
    await onUpdateRkasItems([], db.bosBudgets, null);
    setNotice('Daftar rincian RKAS telah dikosongkan.');
  }

  function getRkasSpent(itemId: string): number {
    return db.bosTransactions
      .filter((t) => t.jenis === 'Pengeluaran' && t.rkasItemId === itemId)
      .reduce((s, t) => s + t.nominal, 0);
  }

  // Sinkronisasi hanya memperbarui pagu rencana komponen dari daftar RKAS (TIDAK otomatis memasukkan pembelanjaan ke BKU)
  async function handleSyncPaguRkasOnly() {
    if (rkasItems.length === 0) {
      setNotice('Impor atau tambah rincian RKAS terlebih dahulu sebelum sinkronisasi pagu.');
      return;
    }
    setSaving(true);
    try {
      const updatedBudgets = db.bosBudgets.map((b) => {
        const sumKomp = rkasItems
          .filter((i) => i.komponen === b.komponen)
          .reduce((s, i) => s + i.jumlahAnggaran, 0);
        return sumKomp > 0 ? { ...b, paguAnggaran: sumKomp } : b;
      });
      await onUpdateRkasItems(rkasItems, updatedBudgets);
      setNotice(
        `Pagu 6 komponen disinkronkan dari ${rkasItems.length} item RKAS. Belanja tetap menunggu pilihan manual Anda di tabel atau formulir BKU.`
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveClosure(e: React.FormEvent) {
    e.preventDefault();
    const bankFisik =
      bankFisikInput === '' ? closureSummary.saldoAkhirBank : Number(bankFisikInput);

    await onSaveMonthlyClosure({
      tahun: activeClosureTahun,
      bulan: activeClosureBulan,
      tanggalPenutupan: effectiveClosingDate,
      saldoAwal: closureSummary.saldoAwalTotal,
      totalPenerimaan: closureSummary.totalMasuk,
      totalPengeluaran: closureSummary.totalKeluar,
      saldoAkhirBuku: closureSummary.saldoAkhirTotal,
      saldoBankFisik: bankFisik,
      saldoTunaiBrankas: tunaiFisikHitung,
      catatanPemeriksaan: baCatatanInput,
      locked: true,
    });
    setNotice(
      `Tutup Buku ${getNamaBulan(activeClosureBulan)} ${activeClosureTahun} berhasil disimpan.`
    );
  }

  function handleExportCsv() {
    downloadCsv(
      `bku-dana-bos-${todayIso()}.csv`,
      [
        'Tanggal',
        'No Bukti',
        'Jenis',
        'Akun Kas',
        'Kode Kegiatan',
        'Kode Rekening',
        'Uraian',
        'Nominal',
        'Pajak',
        'Saldo BKU',
        'Saldo Bank',
        'Saldo Tunai',
      ],
      periodSummary.periodRows.map((r) => [
        r.tanggal,
        r.noBukti,
        r.jenis,
        r.akunKas || 'Tunai',
        r.kodeSubKomponen || r.kodeKegiatanArkas || '',
        r.kodeRekeningArkas || '',
        r.uraian,
        r.nominal,
        r.pajakJenis && r.pajakJenis !== 'Tidak Ada' ? `${r.pajakJenis} (${r.pajakNominal || 0})` : '-',
        r.saldoBerjalan,
        r.saldoBankBerjalan,
        r.saldoTunaiBerjalan,
      ])
    );
  }

  function triggerBookPrint(book: BosOfficialBookType) {
    setPrintMode(`book_${book}` as PrintModeType);
    setTimeout(() => window.print(), 100);
  }

  const periodeLabel =
    filterBulan !== 'semua' && filterTahun !== 'semua'
      ? `${getNamaBulan(filterBulan)} ${filterTahun}`
      : filterTahun !== 'semua'
        ? `Tahun ${filterTahun}`
        : 'Semua Periode';

  const criticalCount = auditWarnings.filter((w) => w.tingkat === 'kritis').length;
  const warnCount = auditWarnings.filter((w) => w.tingkat === 'peringatan').length;

  return (
    <div className="space-y-5">
      {notice && (
        <div className="no-print bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium px-4 py-2.5 rounded-xl flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
            <span>{notice}</span>
          </div>
          <button onClick={() => setNotice('')} className="text-emerald-700 hover:text-emerald-950 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Period Filter Header */}
      <div className="no-print bg-white border border-amber-200/80 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-bold text-slate-800">Periode Pembukuan:</span>
          <select
            value={filterTahun}
            onChange={(e) =>
              setFilterTahun(e.target.value === 'semua' ? 'semua' : Number(e.target.value))
            }
            className="px-3 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg"
          >
            <option value="semua">Semua Tahun</option>
            {availableYears.map((y) => (
              <option key={y} value={y}>
                Tahun {y}
              </option>
            ))}
          </select>
          <select
            value={filterBulan}
            onChange={(e) =>
              setFilterBulan(e.target.value === 'semua' ? 'semua' : Number(e.target.value))
            }
            className="px-3 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg"
          >
            <option value="semua">Semua Bulan (Jan–Des)</option>
            {BULAN_ID.map((nama, idx) => (
              <option key={nama} value={idx + 1}>
                {nama}
              </option>
            ))}
          </select>
          <span className="text-[11px] font-mono text-amber-900 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-md">
            Saldo Awal: {formatRupiah(periodSummary.saldoAwalTotal)}
          </span>
          <div className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1">
            <span className="text-[11px] font-semibold text-slate-600">Tgl BKU:</span>
            <div className="inline-flex rounded-md bg-slate-200/70 p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setBkuDateMode('otomatis')}
                className={`px-2 py-0.5 rounded cursor-pointer transition-colors ${
                  bkuDateMode === 'otomatis'
                    ? 'bg-white text-teal-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Otomatis
              </button>
              <button
                type="button"
                onClick={() => {
                  setBaTanggalInput(effectiveClosingDate);
                  setBkuDateMode('manual');
                }}
                className={`px-2 py-0.5 rounded cursor-pointer transition-colors ${
                  bkuDateMode === 'manual'
                    ? 'bg-white text-amber-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Manual
              </button>
            </div>
            {bkuDateMode === 'otomatis' ? (
              <span
                className="text-[11px] font-mono font-semibold text-teal-800 px-1.5"
                title="Tanggal penutupan BKU otomatis mengikuti akhir periode bulan yang dipilih"
              >
                {formatShortDateIndo(effectiveClosingDate)}
              </span>
            ) : (
              <input
                type="date"
                value={baTanggalInput}
                onChange={(e) => setBaTanggalInput(e.target.value)}
                aria-label="Tanggal Penutupan BKU Manual"
                className="text-[11px] font-mono bg-white border border-slate-200 rounded px-1.5 py-0.5"
              />
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setScanMode('nota');
              setScanDrafts([]);
              setScanError('');
              setScanSummary('');
              setScanPreviewImage('');
              setIsScanOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-indigo-700 text-white rounded-lg hover:bg-indigo-800 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" /> Scan Nota / Rekening Koran (AI)
          </button>
          <button
            type="button"
            onClick={() =>
              openNewTxModal({
                jenis: 'Mutasi Kas',
                akunKas: 'Bank',
                mutasiArah: 'Bank ke Tunai',
                komponen: 'Pergeseran Kas Bank ke Tunai',
                uraian: 'Tarik Tunai dari Rekening Bank ke Kas Tunai Bendahara',
                kodeSubKomponen: '00.00.00',
                kodeKegiatanArkas: '00.00.00',
                kodeRekeningArkas: '1.1.01.01.01.0001',
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-sky-700 text-white rounded-lg hover:bg-sky-800 cursor-pointer"
          >
            <ArrowRightLeft className="w-3.5 h-3.5" /> Tarik Tunai
          </button>
          <button
            type="button"
            onClick={() => openNewTxModal()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-amber-700 text-white rounded-lg hover:bg-amber-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Catat Transaksi &amp; Kwitansi
          </button>
        </div>
      </div>

      {/* Top 4 Financial KPIs */}
      <div className="no-print grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-emerald-200/80 rounded-xl p-4">
          <div className="text-xs font-medium text-emerald-800">Penerimaan ({periodeLabel})</div>
          <div className="text-xl font-bold text-emerald-700 mt-1 tabular-nums font-display">
            {formatRupiah(periodSummary.totalMasuk)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Saldo Awal: {formatRupiah(periodSummary.saldoAwalTotal)}
          </div>
        </div>

        <div className="bg-white border border-amber-200/80 rounded-xl p-4">
          <div className="text-xs font-medium text-amber-800">Pengeluaran ({periodeLabel})</div>
          <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums font-display">
            {formatRupiah(periodSummary.totalKeluar)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {periodSummary.periodRows.filter((r) => r.jenis === 'Pengeluaran').length} bukti belanja
          </div>
        </div>

        <div className="bg-white border border-teal-200/80 rounded-xl p-4">
          <div className="text-xs font-medium text-teal-800">Saldo Akhir Kas Umum (BKU)</div>
          <div className="text-xl font-bold text-teal-700 mt-1 tabular-nums font-display">
            {formatRupiah(periodSummary.saldoAkhirTotal)}
          </div>
          <div className="text-[11px] text-slate-600 mt-1 flex flex-wrap gap-x-2">
            <span>Bank: {formatRupiah(periodSummary.saldoAkhirBank)}</span>
            <span>· Tunai: {formatRupiah(periodSummary.saldoAkhirTunai)}</span>
          </div>
        </div>

        <div className="bg-white border border-violet-200/80 rounded-xl p-4">
          <div className="text-xs font-medium text-violet-800">Buku Pajak (PPN / PPh)</div>
          <div className="text-xl font-bold text-violet-800 mt-1 tabular-nums font-display">
            {formatRupiah(periodSummary.totalPajakBelumSetor)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Belum setor (Dipungut: {formatRupiah(periodSummary.totalPajakDipungut)})
          </div>
        </div>
      </div>

      {/* Early-Warning Juknis BOSP Audit Bar */}
      <div
        className={`no-print border rounded-xl p-3.5 ${
          criticalCount > 0
            ? 'bg-red-50/70 border-red-200'
            : warnCount > 0
              ? 'bg-amber-50/70 border-amber-200'
              : 'bg-emerald-50/60 border-emerald-200'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
            <ShieldAlert
              className={`w-4 h-4 shrink-0 ${
                criticalCount > 0
                  ? 'text-red-700'
                  : warnCount > 0
                    ? 'text-amber-700'
                    : 'text-emerald-700'
              }`}
            />
            {auditWarnings.length === 0 ? (
              <span>Pemeriksa Juknis BOSP: Pembukuan BKU rapi &amp; bebas dari temuan kesalahan.</span>
            ) : (
              <span>
                Pemeriksa Juknis BOSP Otomatis: {criticalCount} Kritis · {warnCount} Peringatan ·{' '}
                {auditWarnings.length - criticalCount - warnCount} Info
              </span>
            )}
          </div>
          {auditWarnings.length > 0 && (
            <button
              type="button"
              onClick={() => setShowAuditList((s) => !s)}
              className="text-xs font-semibold text-teal-800 hover:underline cursor-pointer"
            >
              {showAuditList ? 'Sembunyikan Rincian' : 'Lihat Rincian Audit'}
            </button>
          )}
        </div>

        {showAuditList && auditWarnings.length > 0 && (
          <div className="mt-3 pt-3 border-t border-slate-200/70 grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {auditWarnings.map((w) => (
              <div
                key={w.id}
                className={`p-2.5 rounded-lg border text-xs ${
                  w.tingkat === 'kritis'
                    ? 'bg-white border-red-200 text-red-950'
                    : w.tingkat === 'peringatan'
                      ? 'bg-white border-amber-200 text-amber-950'
                      : 'bg-white border-slate-200 text-slate-800'
                }`}
              >
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle
                    className={`w-3.5 h-3.5 shrink-0 ${
                      w.tingkat === 'kritis'
                        ? 'text-red-600'
                        : w.tingkat === 'peringatan'
                          ? 'text-amber-600'
                          : 'text-sky-600'
                    }`}
                  />
                  <span>{w.judul}</span>
                </div>
                <p className="text-[11px] text-slate-600 mt-1">{w.uraian}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 6 Sub-Navigation Tabs */}
      <div className="no-print flex flex-wrap gap-1.5 bg-white border border-slate-200 p-1.5 rounded-xl">
        {[
          { key: 'bku', label: '1. Buku Kas Umum (BKU)', icon: Wallet },
          { key: 'bank_tunai', label: '2. Buku Bank & Kas Tunai', icon: Landmark },
          { key: 'pajak', label: '3. Buku Pajak', icon: Receipt },
          { key: 'rkas', label: `4. Pilihan RKAS (${rkasItems.length})`, icon: ClipboardList },
          { key: 'tutup_buku', label: '5. Tutup Buku & Kas', icon: Lock },
          { key: 'spj', label: '6. Paket SPJ / LPJ', icon: BookCheck },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key as BosTab)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
                active
                  ? 'bg-amber-700 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-amber-50 hover:text-amber-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: BUKU PEMBANTU KAS UMUM (MODEL RESMI 4 BUKU) */}
      {activeTab === 'bku' && (
        <div className="no-print space-y-4">
          <div className="bg-white border border-amber-200/70 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-amber-50/80 border border-amber-100 rounded-lg self-start">
              {(['Semua', 'Penerimaan', 'Pengeluaran', 'Mutasi Kas'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setFilterJenis(st)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    filterJenis === st ? 'bg-white text-amber-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  void exportBosLedgerBookToExcel(db, 'bku', {
                    tahun: filterTahun,
                    bulan: filterBulan,
                    filterJenis,
                    tanggalTutup: effectiveClosingDate,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Unduh Excel BKU (.xlsx)
              </button>
              <button
                type="button"
                onClick={() => exportArkasExcel(db)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-emerald-200 text-emerald-800 rounded-lg hover:bg-emerald-50 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Format Baku ARKAS (.xlsx)
              </button>
              <button
                type="button"
                onClick={() =>
                  void exportBosLedgerBookToWord(db, 'bku', {
                    tahun: filterTahun,
                    bulan: filterBulan,
                    tanggalTutup: effectiveClosingDate,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5 text-teal-700" /> Unduh Word BKU
              </button>
              <button
                type="button"
                onClick={() => triggerBookPrint('bku')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Cetak BKU (PDF)
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
            </div>
          </div>

          <OfficialLedgerSheet
            db={db}
            bookType="bku"
            filterTahun={filterTahun}
            filterBulan={filterBulan}
            filterJenis={filterJenis}
            closingIso={effectiveClosingDate}
            onEditTx={openEditTxModal}
            onOpenReceipt={(tx) => {
              setPrintMode('kwitansi');
              setReceiptTx(tx);
            }}
            onPreviewNota={(url) => setPreviewNotaUrl(url)}
            onDeleteTx={(tx) => {
              if (window.confirm(`Hapus transaksi ${tx.noBukti}?`)) {
                void onDeleteTransaction(tx.id);
              }
            }}
          />
        </div>
      )}

      {/* TAB 2: BUKU PEMBANTU BANK & BUKU PEMBANTU KAS TUNAI (MODEL RESMI) */}
      {activeTab === 'bank_tunai' && (
        <div className="no-print space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg self-start">
              <button
                type="button"
                onClick={() => setBankTunaiView('both')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  bankTunaiView === 'both' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Tampilkan Keduanya
              </button>
              <button
                type="button"
                onClick={() => setBankTunaiView('bank')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  bankTunaiView === 'bank' ? 'bg-white text-teal-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" /> Buku Bank [BANK]
              </button>
              <button
                type="button"
                onClick={() => setBankTunaiView('tunai')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  bankTunaiView === 'tunai' ? 'bg-white text-amber-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                <Wallet className="w-3.5 h-3.5" /> Buku Kas Tunai [TUNAI]
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  void exportBosLedgerBookToExcel(db, 'bank', {
                    tahun: filterTahun,
                    bulan: filterBulan,
                    tanggalTutup: effectiveClosingDate,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Excel Bank
              </button>
              <button
                type="button"
                onClick={() =>
                  void exportBosLedgerBookToWord(db, 'bank', {
                    tahun: filterTahun,
                    bulan: filterBulan,
                    tanggalTutup: effectiveClosingDate,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-teal-200 text-teal-800 rounded-lg hover:bg-teal-50 cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5" /> Word Bank
              </button>
              <button
                type="button"
                onClick={() => triggerBookPrint('bank')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Cetak Bank
              </button>
              <button
                type="button"
                onClick={() =>
                  void exportBosLedgerBookToExcel(db, 'tunai', {
                    tahun: filterTahun,
                    bulan: filterBulan,
                    tanggalTutup: effectiveClosingDate,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Excel Tunai
              </button>
              <button
                type="button"
                onClick={() =>
                  void exportBosLedgerBookToWord(db, 'tunai', {
                    tahun: filterTahun,
                    bulan: filterBulan,
                    tanggalTutup: effectiveClosingDate,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-amber-200 text-amber-900 rounded-lg hover:bg-amber-50 cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5" /> Word Tunai
              </button>
              <button
                type="button"
                onClick={() => triggerBookPrint('tunai')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-amber-700 text-white rounded-lg hover:bg-amber-800 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Cetak Tunai
              </button>
            </div>
          </div>

          {(bankTunaiView === 'both' || bankTunaiView === 'bank') && (
            <OfficialLedgerSheet
              db={db}
              bookType="bank"
              filterTahun={filterTahun}
              filterBulan={filterBulan}
              closingIso={effectiveClosingDate}
              onEditTx={openEditTxModal}
              onOpenReceipt={(tx) => {
                setPrintMode('kwitansi');
                setReceiptTx(tx);
              }}
              onPreviewNota={(url) => setPreviewNotaUrl(url)}
              onDeleteTx={(tx) => {
                if (window.confirm(`Hapus transaksi ${tx.noBukti}?`)) {
                  void onDeleteTransaction(tx.id);
                }
              }}
            />
          )}

          {(bankTunaiView === 'both' || bankTunaiView === 'tunai') && (
            <OfficialLedgerSheet
              db={db}
              bookType="tunai"
              filterTahun={filterTahun}
              filterBulan={filterBulan}
              closingIso={effectiveClosingDate}
              onEditTx={openEditTxModal}
              onOpenReceipt={(tx) => {
                setPrintMode('kwitansi');
                setReceiptTx(tx);
              }}
              onPreviewNota={(url) => setPreviewNotaUrl(url)}
              onDeleteTx={(tx) => {
                if (window.confirm(`Hapus transaksi ${tx.noBukti}?`)) {
                  void onDeleteTransaction(tx.id);
                }
              }}
            />
          )}
        </div>
      )}

      {/* TAB 3: BUKU PEMBANTU PAJAK (MODEL RESMI + NTPN) */}
      {activeTab === 'pajak' && (
        <div className="no-print space-y-4">
          <div className="bg-white border border-violet-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-violet-950 font-display">
                Buku Pembantu Pajak (PPN / PPh 21 / PPh 22 / PPh 23) — {periodeLabel}
              </h3>
              <p className="text-xs text-violet-800 mt-0.5">
                Dipungut: <strong>{formatRupiah(periodSummary.totalPajakDipungut)}</strong> · Sudah
                Disetor: <strong>{formatRupiah(periodSummary.totalPajakDisetor)}</strong> · Belum
                Setor: <strong>{formatRupiah(periodSummary.totalPajakBelumSetor)}</strong>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  void exportBosLedgerBookToExcel(db, 'pajak', {
                    tahun: filterTahun,
                    bulan: filterBulan,
                    tanggalTutup: effectiveClosingDate,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Unduh Excel Pajak (.xlsx)
              </button>
              <button
                type="button"
                onClick={() =>
                  void exportBosLedgerBookToWord(db, 'pajak', {
                    tahun: filterTahun,
                    bulan: filterBulan,
                    tanggalTutup: effectiveClosingDate,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-violet-200 text-violet-900 rounded-lg hover:bg-violet-50 cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5" /> Unduh Word Buku Pajak
              </button>
              <button
                type="button"
                onClick={() => triggerBookPrint('pajak')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-violet-700 text-white rounded-lg hover:bg-violet-800 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Cetak Buku Pajak (PDF)
              </button>
            </div>
          </div>

          <OfficialLedgerSheet
            db={db}
            bookType="pajak"
            filterTahun={filterTahun}
            filterBulan={filterBulan}
            closingIso={effectiveClosingDate}
            onEditTx={openEditTxModal}
            onOpenReceipt={(tx) => {
              setPrintMode('kwitansi');
              setReceiptTx(tx);
            }}
            onPayTax={(tx) => {
              setTaxPayTx(tx);
              setNtpnInput(tx.ntpn || '');
              setNtpnDateInput(tx.tanggalSetorPajak || todayIso());
            }}
          />
        </div>
      )}

      {/* TAB 4: RINCIAN RKAS PERUBAHAN (PILIHAN BELANJA MANUAL KE BKU, TIDAK MASUK OTOMATIS) */}
      {activeTab === 'rkas' && (
        <div className="no-print space-y-5">
          {/* Ringkasan Pendapatan BOS dari RKAS (Jika Terimpor) */}
          {db.rkasPendapatan && (
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                  Pendapatan Dana BOS — RKAS TA {db.rkasPendapatan.tahunAnggaran}
                </div>
                <div className="text-sm font-bold text-slate-900">
                  {db.rkasPendapatan.uraian}{' '}
                  {db.rkasPendapatan.volume > 0 && (
                    <span className="text-xs font-normal text-slate-600">
                      ({db.rkasPendapatan.volume} Siswa ×{' '}
                      {formatRupiah(db.rkasPendapatan.satuanHarga)} ={' '}
                      <strong>{formatRupiah(db.rkasPendapatan.jumlahTotal)}</strong>)
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-3 text-xs text-slate-700 font-mono">
                  <span>
                    Tahap I (Jan–Jun):{' '}
                    <strong className="text-emerald-800">
                      {formatRupiah(db.rkasPendapatan.tahap1)}
                    </strong>
                  </span>
                  <span>
                    · Tahap II (Jul–Des):{' '}
                    <strong className="text-teal-800">
                      {formatRupiah(db.rkasPendapatan.tahap2)}
                    </strong>
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    openNewTxModal({
                      jenis: 'Penerimaan',
                      akunKas: 'Bank',
                      komponen: 'Penerimaan BOS Reguler Tahap I',
                      tahunAnggaran: db.rkasPendapatan?.tahunAnggaran || String(currentYear),
                      uraian: `Penerimaan Dana BOS Reguler Tahap I (Jan–Juni) TA ${db.rkasPendapatan?.tahunAnggaran}`,
                      nominal: db.rkasPendapatan?.tahap1 || 0,
                      kodeSubKomponen: '00.00.00',
                      kodeKegiatanArkas: '00.00.00',
                      kodeRekeningArkas: '4.2.01.01.01.0001',
                    })
                  }
                  className="px-3 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 cursor-pointer"
                >
                  + Pilih Terima Tahap I ke Form BKU
                </button>
                <button
                  type="button"
                  onClick={() =>
                    openNewTxModal({
                      jenis: 'Penerimaan',
                      akunKas: 'Bank',
                      komponen: 'Penerimaan BOS Reguler Tahap II',
                      tahunAnggaran: db.rkasPendapatan?.tahunAnggaran || String(currentYear),
                      uraian: `Penerimaan Dana BOS Reguler Tahap II (Juli–Desember) TA ${db.rkasPendapatan?.tahunAnggaran}`,
                      nominal: db.rkasPendapatan?.tahap2 || 0,
                      kodeSubKomponen: '00.00.00',
                      kodeKegiatanArkas: '00.00.00',
                      kodeRekeningArkas: '4.2.01.01.01.0001',
                    })
                  }
                  className="px-3 py-1.5 text-xs font-semibold bg-teal-700 text-white rounded-lg hover:bg-teal-800 cursor-pointer"
                >
                  + Pilih Terima Tahap II ke Form BKU
                </button>
              </div>
            </div>
          )}

          {/* Komponen Pagu RKAS Overview */}
          <div className="bg-white border border-amber-200/70 rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 font-display">
                  Realisasi Anggaran RKAS per Komponen BOS
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Sinkronisasi hanya menghitung pagu komponen RKAS. Item belanja tidak otomatis masuk ke BKU — pilih item secara manual saat mencatat transaksi.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={saving || rkasItems.length === 0}
                  onClick={() => void handleSyncPaguRkasOnly()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Hitung Ulang Pagu RKAS
                </button>
                <button
                  onClick={() => {
                    setBudgetDraft(db.bosBudgets);
                    setIsBudgetOpen(true);
                  }}
                  className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Atur Pagu RKAS
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {db.bosBudgets.map((b) => {
                const spent = db.bosTransactions
                  .filter((t) => t.jenis === 'Pengeluaran' && t.komponen === b.komponen)
                  .reduce((sum, t) => sum + t.nominal, 0);
                const pct =
                  b.paguAnggaran > 0
                    ? Math.min(100, Math.round((spent / b.paguAnggaran) * 100))
                    : 0;
                const over = b.paguAnggaran > 0 && spent > b.paguAnggaran;
                return (
                  <div
                    key={b.id}
                    className={`p-3.5 rounded-lg border ${
                      over ? 'bg-red-50/50 border-red-200' : 'bg-slate-50 border-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                      <span className="truncate">{b.komponen}</span>
                      <span
                        className={`font-mono tabular-nums ${
                          over ? 'text-red-700' : 'text-teal-700'
                        }`}
                      >
                        {pct}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-200 rounded-full mt-2 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${over ? 'bg-red-600' : 'bg-teal-700'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 mt-2 tabular-nums font-mono">
                      <span>Terpakai: {formatRupiah(spent)}</span>
                      <span>Pagu: {formatRupiah(b.paguAnggaran)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Tabel RKAS Perubahan Resmi + Pilihan Belanja Manual ke Form BKU */}
          <div className="bg-white border border-amber-200/70 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-amber-200/70 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 font-display">
                    Daftar Pilihan Belanja RKAS Perubahan (Tahap I &amp; II)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Impor Excel RKAS untuk menyediakan daftar pilihan belanja. Klik <strong>Pilih ke Form BKU</strong> pada baris yang ingin dicatat, lalu sesuaikan seluruh isian Kwitansi &amp; BKU sebelum menyimpan.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={rkasImportMode}
                    onChange={(e) => setRkasImportMode(e.target.value as 'replace' | 'append')}
                    className="px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                    title="Mode Impor RKAS"
                  >
                    <option value="replace">Impor: Ganti RKAS Lama</option>
                    <option value="append">Impor: Tambahkan ke RKAS</option>
                  </select>
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 cursor-pointer">
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Impor RKAS (Excel / Word / PDF)</span>
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv,.docx,.pdf"
                      onChange={(e) => void handleImportRkasFile(e)}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsRkasModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-amber-700 text-white rounded-lg hover:bg-amber-800 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Tambah Item RKAS
                  </button>
                  {rkasItems.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => exportRkasStructuredExcel(db)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" /> Excel RKAS
                      </button>
                      <button
                        type="button"
                        onClick={() => void exportRkasToWord(db)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        <FileDown className="w-3.5 h-3.5 text-teal-700" /> Word RKAS
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleClearAllRkas()}
                        title="Kosongkan daftar RKAS"
                        className="p-2 text-slate-400 hover:text-red-600 border border-slate-200 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {rkasItems.length > 0 && (
                <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                  <input
                    type="text"
                    value={rkasSearch}
                    onChange={(e) => setRkasSearch(e.target.value)}
                    placeholder="Cari Standar SNP, Kode Rekening, atau uraian belanja..."
                    className="w-72 max-w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50"
                  />
                  <select
                    value=""
                    onChange={(e) => {
                      const picked = rkasItems.find((i) => i.id === e.target.value);
                      if (picked) openRkasItemInForm(picked);
                    }}
                    className="w-full sm:w-96 px-3 py-1.5 border border-teal-200 rounded-lg bg-teal-50/50 text-teal-950 font-medium"
                  >
                    <option value="">-- Pilihan Cepat: Pilih Belanja RKAS ke Form Kwitansi/BKU --</option>
                    {rkasItems.map((item) => {
                      const sisa = item.jumlahAnggaran - getRkasSpent(item.id);
                      return (
                        <option key={item.id} value={item.id}>
                          [{item.kodeKegiatanArkas}] {item.uraian} (Sisa: {formatRupiah(sisa)})
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              {(() => {
                const q = rkasSearch.trim().toLowerCase();
                const filteredRkas = rkasItems.filter((item) => {
                  if (!q) return true;
                  return `${item.standarSnp || ''} ${item.kelompokBelanja || ''} ${item.kodeRekeningArkas} ${item.kodeKegiatanArkas} ${item.uraian} ${item.komponen}`
                    .toLowerCase()
                    .includes(q);
                });

                const grouped: Array<{
                  key: string;
                  standarSnp: string;
                  kodeRekening: string;
                  kodeKegiatan: string;
                  kelompok: string;
                  items: RkasItem[];
                }> = [];
                const groupIndex = new Map<string, number>();

                for (const item of filteredRkas) {
                  const key = `${item.standarSnp || item.komponen}||${item.kodeRekeningArkas}||${
                    item.kelompokBelanja || item.komponen
                  }`;
                  const existingIdx = groupIndex.get(key);
                  if (existingIdx !== undefined) {
                    grouped[existingIdx].items.push(item);
                  } else {
                    groupIndex.set(key, grouped.length);
                    grouped.push({
                      key,
                      standarSnp: item.standarSnp || item.komponen,
                      kodeRekening: item.kodeRekeningArkas,
                      kodeKegiatan: item.kodeKegiatanArkas,
                      kelompok: item.kelompokBelanja || item.komponen,
                      items: [item],
                    });
                  }
                }

                const grandPagu = filteredRkas.reduce((s, i) => s + i.jumlahAnggaran, 0);
                const grandT1 = filteredRkas.reduce(
                  (s, i) => s + (i.paguTahap1 ?? Math.round(i.jumlahAnggaran / 2)),
                  0
                );
                const grandT2 = filteredRkas.reduce(
                  (s, i) =>
                    s +
                    (i.paguTahap2 ??
                      Math.max(0, i.jumlahAnggaran - Math.round(i.jumlahAnggaran / 2))),
                  0
                );
                const grandReal = filteredRkas.reduce((s, i) => s + getRkasSpent(i.id), 0);

                return (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-300 text-slate-800 font-bold text-[11px]">
                        <th rowSpan={2} className="py-2 px-2.5 border-r border-slate-200">
                          Kode Rekening
                        </th>
                        <th rowSpan={2} className="py-2 px-2.5 border-r border-slate-200">
                          Program Kegiatan SNP
                        </th>
                        <th rowSpan={2} className="py-2 px-3 border-r border-slate-200 min-w-[230px]">
                          Uraian Belanja RKAS
                        </th>
                        <th
                          colSpan={3}
                          className="py-1.5 px-2 border-b border-r border-slate-200 text-center bg-amber-50/70"
                        >
                          Rincian Perhitungan
                        </th>
                        <th rowSpan={2} className="py-2 px-3 border-r border-slate-200 text-right">
                          Jumlah BOS (Rp)
                        </th>
                        <th
                          colSpan={2}
                          className="py-1.5 px-2 border-b border-r border-slate-200 text-center bg-emerald-50/70"
                        >
                          Rencana Penarikan
                        </th>
                        <th rowSpan={2} className="py-2 px-3 border-r border-slate-200 text-right">
                          Realisasi &amp; Sisa BKU
                        </th>
                        <th rowSpan={2} className="py-2 px-3 text-right">
                          Pilihan ke BKU
                        </th>
                      </tr>
                      <tr className="bg-slate-50 border-b border-slate-300 text-slate-700 font-semibold text-[11px]">
                        <th className="py-1.5 px-2 border-r border-slate-200 text-center">Vol</th>
                        <th className="py-1.5 px-2 border-r border-slate-200 text-center">Satuan</th>
                        <th className="py-1.5 px-2 border-r border-slate-200 text-right">
                          Harga Satuan
                        </th>
                        <th className="py-1.5 px-2 border-r border-slate-200 text-right bg-emerald-50/40">
                          Tahap I (Jan–Jun)
                        </th>
                        <th className="py-1.5 px-2 border-r border-slate-200 text-right bg-teal-50/40">
                          Tahap II (Jul–Des)
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredRkas.length === 0 ? (
                        <tr>
                          <td colSpan={11} className="py-10 px-4 text-center text-slate-500">
                            {rkasItems.length === 0
                              ? 'Belum ada rincian RKAS. Klik "Impor RKAS (Excel / Word / PDF)" untuk memuat daftar pilihan belanja RKAS Anda.'
                              : 'Tidak ada item RKAS yang cocok dengan kata pencarian.'}
                          </td>
                        </tr>
                      ) : (
                        <>
                          {grouped.map((grp) => {
                            const gPagu = grp.items.reduce((s, i) => s + i.jumlahAnggaran, 0);
                            const gT1 = grp.items.reduce(
                              (s, i) => s + (i.paguTahap1 ?? Math.round(i.jumlahAnggaran / 2)),
                              0
                            );
                            const gT2 = grp.items.reduce(
                              (s, i) =>
                                s +
                                (i.paguTahap2 ??
                                  Math.max(0, i.jumlahAnggaran - Math.round(i.jumlahAnggaran / 2))),
                              0
                            );
                            const gReal = grp.items.reduce((s, i) => s + getRkasSpent(i.id), 0);

                            return (
                              <FragmentRowsGroup
                                key={grp.key}
                                grp={grp}
                                gPagu={gPagu}
                                gT1={gT1}
                                gT2={gT2}
                                gReal={gReal}
                                getSpent={getRkasSpent}
                                onPickItem={(item, sisa) => openRkasItemInForm(item, sisa)}
                                onDeleteItem={(id) => void handleDeleteRkasItem(id)}
                              />
                            );
                          })}
                          <tr className="bg-slate-100 border-t-2 border-slate-300 font-bold text-slate-900">
                            <td colSpan={6} className="py-3 px-4">
                              TOTAL ANGGARAN BELANJA RKAS ({filteredRkas.length} Item Pilihan)
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums">
                              {formatRupiah(grandPagu)}
                            </td>
                            <td className="py-3 px-2 text-right font-mono tabular-nums text-emerald-800">
                              {formatRupiah(grandT1)}
                            </td>
                            <td className="py-3 px-2 text-right font-mono tabular-nums text-teal-800">
                              {formatRupiah(grandT2)}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums">
                              <div className="text-slate-700">Real: {formatRupiah(grandReal)}</div>
                              <div className="text-emerald-700">
                                Sisa: {formatRupiah(grandPagu - grandReal)}
                              </div>
                            </td>
                            <td />
                          </tr>
                        </>
                      )}
                    </tbody>
                  </table>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: TUTUP BUKU BULANAN & BERITA ACARA PEMERIKSAAN KAS */}
      {activeTab === 'tutup_buku' && (
        <div className="no-print grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleSaveClosure}
            className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 font-display">
                  Tutup Buku &amp; Register Pemeriksaan Kas — {getNamaBulan(activeClosureBulan)}{' '}
                  {activeClosureTahun}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Gunakan filter Bulan &amp; Tahun di atas untuk memilih bulan yang akan ditutup.
                </p>
              </div>
              {existingClosure && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-md">
                  <Lock className="w-3 h-3" /> Sudah Tutup Buku
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                <div className="text-slate-500">Saldo Awal</div>
                <div className="font-mono font-bold text-slate-900 mt-0.5">
                  {formatRupiah(closureSummary.saldoAwalTotal)}
                </div>
              </div>
              <div className="p-2.5 bg-emerald-50/70 rounded-lg border border-emerald-200">
                <div className="text-emerald-800">Penerimaan</div>
                <div className="font-mono font-bold text-emerald-700 mt-0.5">
                  {formatRupiah(closureSummary.totalMasuk)}
                </div>
              </div>
              <div className="p-2.5 bg-amber-50/70 rounded-lg border border-amber-200">
                <div className="text-amber-800">Pengeluaran</div>
                <div className="font-mono font-bold text-amber-900 mt-0.5">
                  {formatRupiah(closureSummary.totalKeluar)}
                </div>
              </div>
              <div className="p-2.5 bg-teal-50/70 rounded-lg border border-teal-200">
                <div className="text-teal-800">Saldo Akhir BKU</div>
                <div className="font-mono font-bold text-teal-800 mt-0.5">
                  {formatRupiah(closureSummary.saldoAkhirTotal)}
                </div>
              </div>
            </div>

            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <div className="text-xs font-bold text-slate-900">
                Hitung Fisik Uang Tunai di Brankas (Opsional untuk Register Kas)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                {DENOM_LABELS.map((d) => (
                  <div key={d.key}>
                    <label className="block text-[11px] text-slate-600 mb-0.5">
                      {d.label} (Lembar)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={denomCounts[d.key] || ''}
                      onChange={(e) =>
                        setDenomCounts((prev) => ({
                          ...prev,
                          [d.key]: Math.max(0, Number(e.target.value)),
                        }))
                      }
                      placeholder="0"
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md font-mono bg-white"
                    />
                  </div>
                ))}
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">
                    Uang Logam (Total Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={denomCounts.logam || ''}
                    onChange={(e) =>
                      setDenomCounts((prev) => ({
                        ...prev,
                        logam: Math.max(0, Number(e.target.value)),
                      }))
                    }
                    placeholder="0"
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md font-mono bg-white"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 text-xs">
                <span>
                  Total Tunai Fisik Terhitung:{' '}
                  <strong className="font-mono">{formatRupiah(tunaiFisikHitung)}</strong> (Sistem:{' '}
                  {formatRupiah(closureSummary.saldoAkhirTunai)})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const target = Math.max(0, closureSummary.saldoAkhirTunai);
                    const k100 = Math.floor(target / 100000);
                    const sisa = target - k100 * 100000;
                    setDenomCounts({
                      k100,
                      k50: 0,
                      k20: 0,
                      k10: 0,
                      k5: 0,
                      k2: 0,
                      k1: 0,
                      logam: sisa,
                    });
                    setBankFisikInput(closureSummary.saldoAkhirBank);
                  }}
                  className="text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                >
                  Samakan Otomatis Dengan Saldo Sistem
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-600">Tanggal Pemeriksaan / Tutup BKU</label>
                  <div className="inline-flex rounded-md bg-slate-100 p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setBkuDateMode('otomatis')}
                      className={`px-2 py-0.5 rounded cursor-pointer ${
                        bkuDateMode === 'otomatis'
                          ? 'bg-white text-teal-800 shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      Otomatis
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBaTanggalInput(effectiveClosingDate);
                        setBkuDateMode('manual');
                      }}
                      className={`px-2 py-0.5 rounded cursor-pointer ${
                        bkuDateMode === 'manual'
                          ? 'bg-white text-amber-900 shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      Manual
                    </button>
                  </div>
                </div>
                <input
                  type="date"
                  value={effectiveClosingDate}
                  disabled={bkuDateMode === 'otomatis'}
                  onChange={(e) => {
                    setBkuDateMode('manual');
                    setBaTanggalInput(e.target.value);
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg disabled:bg-slate-50 disabled:text-slate-600"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">
                  Saldo Rekening Bank (Sesuai Rekening Koran)
                </label>
                <input
                  type="number"
                  value={bankFisikInput === '' ? closureSummary.saldoAkhirBank : bankFisikInput}
                  onChange={(e) => setBankFisikInput(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-slate-600 mb-1">Catatan Berita Acara</label>
                <textarea
                  rows={2}
                  value={baCatatanInput}
                  onChange={(e) => setBaCatatanInput(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
              <div className="text-xs">
                Selisih Kas:{' '}
                <strong
                  className={`font-mono ${
                    tunaiFisikHitung +
                      (bankFisikInput === ''
                        ? closureSummary.saldoAkhirBank
                        : Number(bankFisikInput)) -
                      closureSummary.saldoAkhirTotal ===
                    0
                      ? 'text-emerald-700'
                      : 'text-red-700'
                  }`}
                >
                  {formatRupiah(
                    tunaiFisikHitung +
                      (bankFisikInput === ''
                        ? closureSummary.saldoAkhirBank
                        : Number(bankFisikInput)) -
                      closureSummary.saldoAkhirTotal
                  )}
                </strong>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPrintMode('berita_acara');
                    setTimeout(() => window.print(), 100);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Cetak Berita Acara
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-teal-700 text-white rounded-lg hover:bg-teal-800 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" /> Simpan &amp; Kunci Tutup Buku
                </button>
              </div>
            </div>
          </form>

          {/* Riwayat Tutup Buku */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 font-display">
              Riwayat Tutup Buku Bulanan
            </h3>
            {monthlyClosures.length === 0 ? (
              <p className="text-xs text-slate-500">
                Belum ada bulan yang ditutup buku. Pilih bulan di atas lalu klik{' '}
                <strong>Simpan &amp; Kunci Tutup Buku</strong>.
              </p>
            ) : (
              <div className="space-y-2.5">
                {monthlyClosures.map((c) => (
                  <div
                    key={c.id}
                    className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between font-bold text-slate-900">
                      <span>
                        {getNamaBulan(c.bulan)} {c.tahun}
                      </span>
                      <span className="text-emerald-700 font-mono">
                        {formatRupiah(c.saldoAkhirBuku)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600">
                      Bank: {formatRupiah(c.saldoBankFisik)} · Tunai Brankas:{' '}
                      {formatRupiah(c.saldoTunaiBrankas)}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Ditutup tanggal {formatTanggalIndo(c.tanggalPenutupan)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: PAKET SPJ / LPJ LENGKAP SATU KLIK */}
      {activeTab === 'spj' && (
        <div className="no-print bg-white border border-teal-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 font-display">
                Paket Bundel SPJ / LPJ Dana BOS Lengkap ({periodeLabel})
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                Menggabungkan SPTJM Kepala Sekolah, Rekap Komponen RKAS, BKU Periode, Buku
                Pembantu Bank &amp; Tunai, Buku Pajak, Berita Acara Kas, serta seluruh Kwitansi
                resmi ber-Rincian &amp; QR TTE ke dalam satu dokumen siap cetak.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  void exportAllBosBooksToExcel(db, {
                    tahun: filterTahun,
                    bulan: filterBulan,
                    tanggalTutup: effectiveClosingDate,
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" /> Unduh Excel 4 Buku (.xlsx)
              </button>
              <button
                type="button"
                onClick={() =>
                  void exportBosSpjBundleToWord(db, {
                    tahun: filterTahun,
                    bulan: filterBulan,
                    closure: existingClosure,
                    tanggalTutup: effectiveClosingDate,
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-teal-700 text-white rounded-lg hover:bg-teal-800 cursor-pointer"
              >
                <FileDown className="w-4 h-4" /> Unduh Paket SPJ Lengkap (.docx)
              </button>
              <button
                type="button"
                onClick={() => {
                  setPrintMode('spj');
                  setTimeout(() => window.print(), 100);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Cetak SPTJM &amp; Berita Acara (PDF)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {[
              {
                no: '1',
                title: 'SPTJM Kepala Sekolah',
                desc: `Pernyataan Tanggung Jawab Mutlak senilai ${formatRupiah(
                  periodSummary.totalKeluar
                )} (${terbilangRupiah(periodSummary.totalKeluar)})`,
              },
              {
                no: '2',
                title: 'Rekap Realisasi RKAS',
                desc: `${db.bosBudgets.length} komponen penggunaan dana BOSP beserta sisa pagu.`,
              },
              {
                no: '3',
                title: 'Buku Kas Umum (BKU)',
                desc: `${periodSummary.periodRows.length} transaksi (Saldo Awal ${formatRupiah(
                  periodSummary.saldoAwalTotal
                )} → Akhir ${formatRupiah(periodSummary.saldoAkhirTotal)})`,
              },
              {
                no: '4',
                title: 'Buku Pembantu Bank & Tunai',
                desc: `Saldo Bank ${formatRupiah(periodSummary.saldoAkhirBank)} & Kas Tunai ${formatRupiah(
                  periodSummary.saldoAkhirTunai
                )}`,
              },
              {
                no: '5',
                title: 'Buku Pembantu Pajak',
                desc: `${periodSummary.taxRows.length} bukti pajak (${formatRupiah(
                  periodSummary.totalPajakDipungut
                )}) lengkap dengan status NTPN.`,
              },
              {
                no: '6',
                title: 'Berita Acara Kas & Lampiran Kwitansi',
                desc: `${
                  periodSummary.periodRows.filter((r) => r.jenis === 'Pengeluaran').length
                } halaman Kwitansi resmi lengkap dengan Rincian, QR TTE & Stempel Sekolah.`,
              },
            ].map((card) => (
              <div key={card.no} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="font-bold text-slate-900">
                  {card.no}. {card.title}
                </div>
                <p className="text-[11px] text-slate-600 mt-1">{card.desc}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PRINT-ONLY SHEET: 4 BUKU PEMBUKUAN RESMI */}
      {!receiptTx &&
        (printMode === 'book_bku' ||
          printMode === 'book_bank' ||
          printMode === 'book_tunai' ||
          printMode === 'book_pajak') && (
          <div className="hidden print:block print-sheet">
            <OfficialLedgerSheet
              db={db}
              bookType={
                printMode === 'book_bku'
                  ? 'bku'
                  : printMode === 'book_bank'
                    ? 'bank'
                    : printMode === 'book_tunai'
                      ? 'tunai'
                      : 'pajak'
              }
              filterTahun={filterTahun}
              filterBulan={filterBulan}
              filterJenis={printMode === 'book_bku' ? filterJenis : 'Semua'}
              closingIso={effectiveClosingDate}
              printView
            />
          </div>
        )}

      {/* PRINT-ONLY SHEET: BERITA ACARA / SPTJM */}
      {(printMode === 'berita_acara' || printMode === 'spj') && !receiptTx && (
        <div className="hidden print:block print-sheet bg-white p-6 space-y-4 text-xs text-slate-900">
          <KopSurat profile={db.profile} />
          <div className="text-center font-bold text-sm uppercase underline">
            {printMode === 'spj'
              ? `SURAT PERNYATAAN TANGGUNG JAWAB MUTLAK (SPTJM) — ${periodeLabel}`
              : `BERITA ACARA PEMERIKSAAN KAS & PENUTUPAN BKU — ${getNamaBulan(
                  activeClosureBulan
                )} ${activeClosureTahun}`}
          </div>
          <p className="leading-relaxed">
            Yang bertanda tangan di bawah ini menyatakan bahwa pembukuan Dana BOS{' '}
            <strong>{db.profile.namaSekolah}</strong> periode {periodeLabel} tercatat dengan rincian
            Saldo Awal <strong>{formatRupiah(periodSummary.saldoAwalTotal)}</strong>, Penerimaan{' '}
            <strong>{formatRupiah(periodSummary.totalMasuk)}</strong>, Pengeluaran{' '}
            <strong>{formatRupiah(periodSummary.totalKeluar)}</strong>, dan Saldo Akhir Kas sebesar{' '}
            <strong>{formatRupiah(periodSummary.saldoAkhirTotal)}</strong> (
            <em>{terbilangRupiah(periodSummary.saldoAkhirTotal)}</em>), terdiri atas Saldo Rekening
            Bank {formatRupiah(periodSummary.saldoAkhirBank)} dan Kas Tunai{' '}
            {formatRupiah(periodSummary.saldoAkhirTunai)}.
          </p>
          <div className="grid grid-cols-2 gap-6 pt-8 text-center">
            <div>
              <div>Bendahara Dana BOS</div>
              <div className="h-16" />
              <div className="font-semibold underline">{bendaharaNama}</div>
              {bendaharaNip && <div className="font-mono text-[10px]">NIP. {bendaharaNip}</div>}
            </div>
            <div>
              <div>
                {db.profile.kotaTandaTangan || db.profile.kabupaten || 'Tempat'},{' '}
                {formatTanggalIndo(effectiveClosingDate)}
              </div>
              <div>Kepala Sekolah</div>
              <QrTteSignatureMark
                profile={db.profile}
                payload={{
                  jenisDokumen: printMode === 'spj' ? 'SPTJM BOS' : 'Berita Acara Kas BOS',
                  nomorAtauId: db.profile.npsn || db.profile.namaSekolah,
                  penandaTangan: kepsekNama,
                  nip: kepsekNip,
                  tanggal: effectiveClosingDate,
                  extra: formatRupiah(periodSummary.saldoAkhirTotal),
                }}
              />
              <div className="font-semibold underline">{kepsekNama}</div>
              {kepsekNip && <div className="font-mono text-[10px]">NIP. {kepsekNip}</div>}
            </div>
          </div>
        </div>
      )}

      {/* Printable Official Kwitansi Modal (Sesuai Model Gambar 1) */}
      {receiptTx && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl p-8 print-sheet max-h-[92vh] overflow-y-auto text-slate-900">
            <div className="no-print space-y-2.5 mb-4 pb-3 border-b border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-500">
                  Pratinjau Kwitansi Resmi BOS
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const target = receiptTx;
                      setReceiptTx(null);
                      openEditTxModal(target);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-amber-50 border border-amber-200 text-amber-900 rounded-lg hover:bg-amber-100 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit Kwitansi
                  </button>
                  <button
                    type="button"
                    onClick={() => void exportBosReceiptToWord(receiptTx, db)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5 text-teal-700" /> Unduh Word
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPrintMode('kwitansi');
                      setTimeout(() => window.print(), 80);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-teal-700 text-white rounded-lg cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> Cetak Kwitansi
                  </button>
                  <button
                    type="button"
                    onClick={() => setReceiptTx(null)}
                    className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs">
                <span className="font-medium text-slate-700">
                  Penetapan Tanggal Kwitansi (Lunas Bayar):
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-md bg-slate-200/70 p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => {
                        const updated = { ...receiptTx, tanggalKwitansi: undefined };
                        setReceiptTx(updated);
                        void onUpdateTransaction(receiptTx.id, { tanggalKwitansi: undefined });
                      }}
                      className={`px-2.5 py-1 rounded cursor-pointer ${
                        !receiptTx.tanggalKwitansi
                          ? 'bg-white text-teal-800 shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      Otomatis (Ikut Tgl BKU: {formatShortDateIndo(receiptTx.tanggal)})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const nextDate = receiptTx.tanggalKwitansi || receiptTx.tanggal;
                        const updated = { ...receiptTx, tanggalKwitansi: nextDate };
                        setReceiptTx(updated);
                        void onUpdateTransaction(receiptTx.id, { tanggalKwitansi: nextDate });
                      }}
                      className={`px-2.5 py-1 rounded cursor-pointer ${
                        Boolean(receiptTx.tanggalKwitansi)
                          ? 'bg-white text-amber-900 shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      Pilih Tanggal Sendiri (Manual)
                    </button>
                  </div>
                  {Boolean(receiptTx.tanggalKwitansi) && (
                    <input
                      type="date"
                      value={receiptTx.tanggalKwitansi || receiptTx.tanggal}
                      onChange={(e) => {
                        const val = e.target.value || receiptTx.tanggal;
                        const updated = { ...receiptTx, tanggalKwitansi: val };
                        setReceiptTx(updated);
                        void onUpdateTransaction(receiptTx.id, { tanggalKwitansi: val });
                      }}
                      className="px-2 py-1 text-xs font-mono border border-slate-200 rounded bg-white"
                    />
                  )}
                </div>
              </div>
            </div>

            <KopSurat profile={db.profile} />

            {/* Header Metadata + Nomor Box */}
            <div className="mt-3 flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-xs">
              <div className="flex-1 space-y-1">
                <div className="grid grid-cols-12 gap-1">
                  <span className="col-span-5 text-slate-700">Sumber Dana</span>
                  <span className="col-span-7 font-medium">
                    : {receiptTx.sumberDanaBos || 'BOSP Reguler'}
                  </span>
                </div>
                <div className="grid grid-cols-12 gap-1">
                  <span className="col-span-5 text-slate-700">Tahun Anggaran</span>
                  <span className="col-span-7 font-mono">
                    : {receiptTx.tahunAnggaran || receiptTx.tanggal.slice(0, 4)}
                  </span>
                </div>
                <div className="grid grid-cols-12 gap-1">
                  <span className="col-span-5 text-slate-700">Kode Program/Kegiatan</span>
                  <span className="col-span-7">
                    : {[receiptTx.kodeProgramKegiatan, receiptTx.namaProgramKegiatan].filter(Boolean).join('   ') || '-'}
                  </span>
                </div>
                <div className="grid grid-cols-12 gap-1">
                  <span className="col-span-5 text-slate-700">Kode Sub Komponen Pembiayaan BOS</span>
                  <span className="col-span-7">
                    :{' '}
                    {[
                      receiptTx.kodeSubKomponen || receiptTx.kodeKegiatanArkas,
                      receiptTx.namaSubKomponen || receiptTx.komponen,
                    ]
                      .filter(Boolean)
                      .join('   ') || '-'}
                  </span>
                </div>
                <div className="grid grid-cols-12 gap-1">
                  <span className="col-span-5 text-slate-700">Kode Rekening Rincian Objek Belanja</span>
                  <span className="col-span-7">
                    : {[receiptTx.kodeRekeningArkas, receiptTx.namaRekeningObjek].filter(Boolean).join('   ') || '-'}
                  </span>
                </div>
              </div>

              <div className="border border-slate-900 px-3 py-1.5 text-xs font-semibold shrink-0 self-start">
                Nomor : <span className="font-mono ml-1">{receiptTx.noBukti}</span>
              </div>
            </div>

            {/* K W I T A N S I Heading */}
            <div className="my-5 text-center">
              <div
                className="text-2xl font-black tracking-[0.28em] text-blue-700 font-display uppercase select-none"
                style={{ textShadow: '1px 1px 0 #cbd5e1' }}
              >
                KWITANSI
              </div>
            </div>

            {/* Body Lines + Indented Rincian */}
            <div className="space-y-1.5 text-xs">
              <div className="grid grid-cols-12 gap-1">
                <span className="col-span-4 text-slate-700">Sudah Terima Dari</span>
                <span className="col-span-8 font-semibold">
                  : {receiptTx.sudahTerimaDari || `Bendahara Dana BOSP ${db.profile.namaSekolah}`}
                </span>
              </div>
              <div className="grid grid-cols-12 gap-1">
                <span className="col-span-4 text-slate-700">Uang Sebanyak</span>
                <span className="col-span-8 font-bold italic uppercase">
                  : {terbilangRupiah(receiptTx.nominal)}
                </span>
              </div>
              <div className="grid grid-cols-12 gap-1">
                <span className="col-span-4 text-slate-700">Untuk Pembayaran</span>
                <span className="col-span-8">: {receiptTx.uraian}</span>
              </div>

              {/* Rincian : */}
              <div className="grid grid-cols-12 gap-1 pt-3">
                <div className="col-span-4" />
                <div className="col-span-8 space-y-1">
                  <div className="font-semibold">Rincian :</div>
                  {(() => {
                    const items =
                      receiptTx.rincianKwitansi && receiptTx.rincianKwitansi.length > 0
                        ? receiptTx.rincianKwitansi
                        : [
                            {
                              nama: receiptTx.uraian,
                              volume: receiptTx.volume || 1,
                              satuan: receiptTx.satuan || 'Paket',
                              hargaSatuan: receiptTx.hargaSatuan || receiptTx.nominal,
                              subtotal: receiptTx.nominal,
                            },
                          ];
                    return (
                      <table className="w-full text-xs border-collapse">
                        <tbody>
                          {items.map((it, idx) => (
                            <tr key={idx}>
                              <td className="py-0.5 pr-2">- {it.nama}</td>
                              <td className="py-0.5 px-1 text-right font-mono whitespace-nowrap">
                                {it.volume} {it.satuan}
                              </td>
                              <td className="py-0.5 px-1 text-center">x</td>
                              <td className="py-0.5 px-1 text-right font-mono whitespace-nowrap">
                                {formatAngkaRibuan(it.hargaSatuan)}
                              </td>
                              <td className="py-0.5 pl-2 text-right font-mono whitespace-nowrap">
                                = Rp {formatAngkaRibuan(it.subtotal)}
                              </td>
                            </tr>
                          ))}
                          <tr>
                            <td colSpan={4} />
                            <td className="py-1 pl-2 text-right font-mono font-bold border-t border-b border-slate-900 whitespace-nowrap">
                              = Rp {formatAngkaRibuan(receiptTx.nominal)}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    );
                  })()}
                </div>
              </div>
            </div>

            {/* Boxed JUMLAH */}
            <div className="mt-5 flex items-center gap-3 text-xs">
              <span className="w-36 font-bold uppercase tracking-wide">JUMLAH</span>
              <div className="border border-slate-900 px-4 py-1.5 font-mono font-bold text-sm min-w-[190px] flex justify-between">
                <span>: Rp</span>
                <span>{formatAngkaRibuan(receiptTx.nominal)}</span>
              </div>
            </div>

            {/* 3-Column Signatures */}
            <div className="grid grid-cols-3 gap-4 pt-8 text-center text-xs">
              <div>
                <div>Setuju Bayar</div>
                <div>Kepala Sekolah</div>
                <QrTteSignatureMark
                  profile={db.profile}
                  payload={{
                    jenisDokumen: `Kwitansi ${receiptTx.jenis} BOS`,
                    nomorAtauId: receiptTx.noBukti,
                    penandaTangan: kepsekNama,
                    nip: kepsekNip,
                    tanggal: receiptTx.tanggalKwitansi || receiptTx.tanggal,
                    extra: `${receiptTx.komponen} | ${formatRupiah(receiptTx.nominal)}`,
                  }}
                />
                <div className="font-bold underline">{kepsekNama}</div>
                {kepsekNip && <div className="font-mono text-[10px]">NIP. {kepsekNip}</div>}
              </div>

              <div>
                <div>
                  Lunas Bayar,{' '}
                  {formatTanggalIndo(receiptTx.tanggalKwitansi || receiptTx.tanggal)}
                </div>
                <div>Bendahara BOSP</div>
                <div className="h-16" />
                <div className="font-bold underline">{bendaharaNama}</div>
                {bendaharaNip && <div className="font-mono text-[10px]">NIP. {bendaharaNip}</div>}
              </div>

              <div>
                <div>Yang Menerima</div>
                <div className="h-20" />
                <div className="font-bold underline">
                  {receiptTx.namaTokoAtauPenerima || '....................'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Preview Foto Nota */}
      {previewNotaUrl && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <span className="text-xs font-bold text-slate-900">Arsip Foto Nota / Bukti Belanja</span>
              <button
                type="button"
                onClick={() => setPreviewNotaUrl(null)}
                className="p-1 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={previewNotaUrl}
              alt="Bukti Nota Belanja"
              className="w-full max-h-[70vh] object-contain rounded-lg border border-slate-200"
            />
          </div>
        </div>
      )}

      {/* Modal Scan Nota Belanja / PDF Rekening Koran (AI) */}
      {isScanOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[92vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2 text-base font-bold text-slate-900 font-display">
                <Sparkles className="w-4 h-4 text-indigo-700" />
                <span>Scan Foto Nota Belanja / PDF Rekening Koran ke Draf BKU</span>
              </div>
              <button
                type="button"
                onClick={() => setIsScanOpen(false)}
                className="p-1 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setScanMode('nota')}
                className={`py-2 px-3 rounded-md font-semibold cursor-pointer ${
                  scanMode === 'nota' ? 'bg-white text-indigo-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Foto Nota / Struk Belanja
              </button>
              <button
                type="button"
                onClick={() => setScanMode('rekening_koran')}
                className={`py-2 px-3 rounded-md font-semibold cursor-pointer ${
                  scanMode === 'rekening_koran'
                    ? 'bg-white text-indigo-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                PDF Rekening Koran / Mutasi Bank
              </button>
            </div>

            <label className="flex flex-col items-center justify-center border-2 border-dashed border-indigo-200 bg-indigo-50/40 rounded-xl p-6 text-center cursor-pointer hover:bg-indigo-50/70 transition-colors">
              <Upload className="w-7 h-7 text-indigo-700 mb-2" />
              <div className="text-xs font-bold text-slate-900">
                {scanMode === 'nota'
                  ? 'Pilih Foto Nota / Struk dari File Manager atau Kamera HP'
                  : 'Pilih File PDF Rekening Koran Bank dari File Manager'}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Format didukung: JPG, PNG, WEBP, atau PDF (Maks 7 MB)
              </div>
              <input
                type="file"
                accept="image/*,.pdf"
                onChange={(e) => void handleScanFile(e)}
                className="hidden"
              />
            </label>

            {scanLoading && (
              <div className="p-4 bg-indigo-50 border border-indigo-200 rounded-lg text-xs font-semibold text-indigo-900">
                Sedang menganalisis dokumen &amp; menyusun draf BKU otomatis...
              </div>
            )}

            {scanError && (
              <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-900">
                {scanError}
              </div>
            )}

            {scanDrafts.length > 0 && (
              <div className="space-y-3">
                <div className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-lg">
                  {scanSummary} ({scanDrafts.filter((d) => d.selected).length} baris siap masuk BKU)
                </div>

                <div className="space-y-2.5">
                  {scanDrafts.map((draft, idx) => (
                    <div
                      key={idx}
                      className="p-3 border border-slate-200 rounded-xl bg-slate-50/70 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-2 font-bold text-slate-900 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draft.selected}
                            onChange={(e) => {
                              const next = [...scanDrafts];
                              next[idx] = { ...draft, selected: e.target.checked };
                              setScanDrafts(next);
                            }}
                          />
                          <span>Baris #{idx + 1}</span>
                        </label>
                        <div className="flex items-center gap-2">
                          <select
                            value={draft.jenis}
                            onChange={(e) => {
                              const next = [...scanDrafts];
                              next[idx] = {
                                ...draft,
                                jenis: e.target.value as AiDraftRow['jenis'],
                              };
                              setScanDrafts(next);
                            }}
                            className="px-2 py-1 border border-slate-200 rounded bg-white"
                          >
                            <option value="Pengeluaran">Pengeluaran</option>
                            <option value="Penerimaan">Penerimaan</option>
                            <option value="Mutasi Kas">Mutasi Kas</option>
                          </select>
                          <select
                            value={draft.akunKas}
                            onChange={(e) => {
                              const next = [...scanDrafts];
                              next[idx] = {
                                ...draft,
                                akunKas: e.target.value as 'Bank' | 'Tunai',
                              };
                              setScanDrafts(next);
                            }}
                            className="px-2 py-1 border border-slate-200 rounded bg-white"
                          >
                            <option value="Tunai">Kas Tunai</option>
                            <option value="Bank">Kas Bank</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <input
                          type="date"
                          value={draft.tanggal}
                          onChange={(e) => {
                            const next = [...scanDrafts];
                            next[idx] = { ...draft, tanggal: e.target.value };
                            setScanDrafts(next);
                          }}
                          className="px-2.5 py-1.5 border border-slate-200 rounded bg-white"
                        />
                        <input
                          value={draft.uraian}
                          onChange={(e) => {
                            const next = [...scanDrafts];
                            next[idx] = { ...draft, uraian: e.target.value };
                            setScanDrafts(next);
                          }}
                          placeholder="Uraian belanja"
                          className="sm:col-span-2 px-2.5 py-1.5 border border-slate-200 rounded bg-white"
                        />
                        <input
                          type="number"
                          value={draft.nominal}
                          onChange={(e) => {
                            const next = [...scanDrafts];
                            next[idx] = { ...draft, nominal: Number(e.target.value) };
                            setScanDrafts(next);
                          }}
                          className="px-2.5 py-1.5 border border-slate-200 rounded bg-white font-mono text-right"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setIsScanOpen(false)}
                    className="px-4 py-2 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 cursor-pointer"
                  >
                    Tutup
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleCommitScanDrafts()}
                    className="px-4 py-2 text-xs font-semibold bg-indigo-700 text-white rounded-lg hover:bg-indigo-800 cursor-pointer"
                  >
                    {saving ? 'Menyimpan...' : 'Masukkan ke BKU Sekarang'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Catat Setor Pajak / NTPN */}
      {taxPayTx && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onUpdateTransaction(taxPayTx.id, {
                pajakStatus: 'Sudah Disetor',
                ntpn: ntpnInput.trim(),
                tanggalSetorPajak: ntpnDateInput,
              });
              setTaxPayTx(null);
              setNotice(`Setoran pajak ${taxPayTx.noBukti} dicatat (NTPN: ${ntpnInput.trim()}).`);
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900 font-display">
                Catat Setor Pajak ({taxPayTx.pajakJenis})
              </h3>
              <button
                type="button"
                onClick={() => setTaxPayTx(null)}
                className="p-1 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <div className="text-slate-600">Transaksi: {taxPayTx.uraian}</div>
              <div className="font-mono font-bold text-sm text-violet-800 mt-1">
                Nilai Pajak: {formatRupiah(taxPayTx.pajakNominal || 0)}
              </div>
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Nomor NTPN / Kode Billing Setor</label>
              <input
                required
                value={ntpnInput}
                onChange={(e) => setNtpnInput(e.target.value)}
                placeholder="Contoh: 8A9B7C6D5E4F3G2H"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Tanggal Setor Pajak</label>
              <input
                type="date"
                required
                value={ntpnDateInput}
                onChange={(e) => setNtpnDateInput(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div className="pt-2 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTaxPayTx(null)}
                className="px-3 py-2 border border-slate-200 rounded-lg text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 font-semibold bg-violet-700 text-white rounded-lg hover:bg-violet-800 cursor-pointer"
              >
                Simpan Setoran Pajak
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Tambah Item RKAS */}
      {isRkasModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveNewRkasItem}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900 font-display">
                Tambah Rincian Kegiatan RKAS
              </h3>
              <button
                type="button"
                onClick={() => setIsRkasModalOpen(false)}
                className="p-1 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 mb-1">Komponen BOS</label>
                <select
                  value={rkasForm.komponen}
                  onChange={(e) => {
                    const komp = e.target.value;
                    const preset = ARKAS_COMPONENT_PRESETS.find((p) => p.komponen === komp);
                    setRkasForm((prev) => ({
                      ...prev,
                      komponen: komp,
                      kodeKegiatanArkas: preset?.kodeKegiatanArkas || prev.kodeKegiatanArkas,
                      kodeRekeningArkas: preset?.kodeRekeningArkas || prev.kodeRekeningArkas,
                      satuan: preset?.satuanDefault || prev.satuan,
                    }));
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {KOMPONEN_BOS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Sumber Dana</label>
                <select
                  value={rkasForm.sumberDanaBos}
                  onChange={(e) =>
                    setRkasForm({
                      ...rkasForm,
                      sumberDanaBos: e.target.value as RkasItem['sumberDanaBos'],
                    })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="BOSP Reguler">BOSP Reguler</option>
                  <option value="BOSP Kinerja">BOSP Kinerja</option>
                  <option value="Silpa BOS">Silpa BOS</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Kode Sub Komponen / Kegiatan</label>
                <input
                  value={rkasForm.kodeKegiatanArkas}
                  onChange={(e) => setRkasForm({ ...rkasForm, kodeKegiatanArkas: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Kode Rekening Belanja</label>
                <input
                  value={rkasForm.kodeRekeningArkas}
                  onChange={(e) => setRkasForm({ ...rkasForm, kodeRekeningArkas: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-slate-600 mb-1">Uraian Item / Kegiatan RKAS</label>
                <input
                  required
                  value={rkasForm.uraian}
                  onChange={(e) => setRkasForm({ ...rkasForm, uraian: e.target.value })}
                  placeholder="Contoh: Belanja Kertas HVS F4 70gr (10 Rim)"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Volume</label>
                <input
                  type="number"
                  min={1}
                  value={rkasForm.volume}
                  onChange={(e) => {
                    const vol = Math.max(1, Number(e.target.value));
                    setRkasForm({
                      ...rkasForm,
                      volume: vol,
                      jumlahAnggaran: vol * rkasForm.hargaSatuan,
                    });
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Satuan</label>
                <input
                  value={rkasForm.satuan}
                  onChange={(e) => setRkasForm({ ...rkasForm, satuan: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Harga Satuan (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={rkasForm.hargaSatuan || ''}
                  onChange={(e) => {
                    const harga = Math.max(0, Number(e.target.value));
                    setRkasForm({
                      ...rkasForm,
                      hargaSatuan: harga,
                      jumlahAnggaran: Math.max(1, rkasForm.volume) * harga,
                    });
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Total Anggaran RKAS (Rp)</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={rkasForm.jumlahAnggaran || ''}
                  onChange={(e) =>
                    setRkasForm({ ...rkasForm, jumlahAnggaran: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono font-bold"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsRkasModalOpen(false)}
                className="px-3 py-2 border border-slate-200 rounded-lg text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 font-semibold bg-amber-700 text-white rounded-lg hover:bg-amber-800 cursor-pointer"
              >
                Simpan Item RKAS
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Catat / Edit Transaksi & Kwitansi BOS (Semua Kode & Sumber Dana Diisi Manual) */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[92vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900 font-display">
                {editingTxId ? 'Edit Transaksi & Kwitansi BOS' : 'Catat Transaksi & Kwitansi BOS'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsAddOpen(false);
                  setEditingTxId(null);
                }}
                className="p-1 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Pilihan Belanja RKAS (Opsional, Tidak Masuk Otomatis) */}
            {rkasItems.length > 0 && txForm.jenis === 'Pengeluaran' && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-bold text-amber-950">
                    Pilihan Belanja dari RKAS (Opsional — Semua Kolom Tetap Bisa Diubah Manual)
                  </label>
                  {rkasItems.length > 6 && (
                    <input
                      type="text"
                      value={modalRkasSearch}
                      onChange={(e) => setModalRkasSearch(e.target.value)}
                      placeholder="Filter pilihan RKAS..."
                      className="px-2.5 py-1 border border-amber-200 rounded-md bg-white text-[11px]"
                    />
                  )}
                </div>
                <select
                  value={txForm.rkasItemId || ''}
                  onChange={(e) => applyRkasItemToForm(e.target.value)}
                  className="w-full px-3 py-2 border border-amber-200 rounded-lg bg-white"
                >
                  <option value="">-- Isi Manual Sendiri atau Pilih Belanja dari RKAS --</option>
                  {(() => {
                    const qModal = modalRkasSearch.trim().toLowerCase();
                    const filtered = rkasItems.filter(
                      (i) =>
                        !qModal ||
                        `${i.standarSnp || ''} ${i.kodeRekeningArkas} ${i.kodeKegiatanArkas} ${i.uraian}`
                          .toLowerCase()
                          .includes(qModal)
                    );
                    const byStandar = new Map<string, RkasItem[]>();
                    filtered.forEach((item) => {
                      const grpName = item.standarSnp || item.komponen;
                      if (!byStandar.has(grpName)) byStandar.set(grpName, []);
                      byStandar.get(grpName)!.push(item);
                    });
                    return Array.from(byStandar.entries()).map(([standar, list]) => (
                      <optgroup key={standar} label={standar}>
                        {list.map((item) => {
                          const spent = db.bosTransactions
                            .filter(
                              (t) =>
                                t.id !== editingTxId &&
                                t.jenis === 'Pengeluaran' &&
                                t.rkasItemId === item.id
                            )
                            .reduce((s, t) => s + t.nominal, 0);
                          return (
                            <option key={item.id} value={item.id}>
                              [{item.kodeKegiatanArkas}] {item.uraian} ({item.volume} {item.satuan}) — Sisa:{' '}
                              {formatRupiah(item.jumlahAnggaran - spent)}
                            </option>
                          );
                        })}
                      </optgroup>
                    ));
                  })()}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div>
                <label className="block font-medium text-slate-600 mb-1">Jenis Transaksi</label>
                <select
                  value={txForm.jenis}
                  onChange={(e) => {
                    const jenis = e.target.value as BosTransaction['jenis'];
                    setTxForm({
                      ...txForm,
                      jenis,
                      akunKas: jenis === 'Penerimaan' ? 'Bank' : txForm.akunKas || 'Tunai',
                      komponen:
                        jenis === 'Penerimaan'
                          ? 'Penerimaan BOS Reguler'
                          : jenis === 'Mutasi Kas'
                            ? 'Pergeseran Kas Bank ke Tunai'
                            : txForm.komponen || KOMPONEN_BOS[0],
                    });
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Pengeluaran">Pengeluaran / Belanja</option>
                  <option value="Penerimaan">Penerimaan Dana BOS</option>
                  <option value="Mutasi Kas">Mutasi Kas (Tarik / Setor Tunai)</option>
                </select>
              </div>

              <div>
                {txForm.jenis === 'Mutasi Kas' ? (
                  <>
                    <label className="block font-medium text-slate-600 mb-1">Arah Pergeseran Kas</label>
                    <select
                      value={txForm.mutasiArah || 'Bank ke Tunai'}
                      onChange={(e) =>
                        setTxForm({
                          ...txForm,
                          mutasiArah: e.target.value as BosTransaction['mutasiArah'],
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="Bank ke Tunai">Tarik Tunai (Bank → Kas Tunai)</option>
                      <option value="Tunai ke Bank">Setor Tunai (Kas Tunai → Bank)</option>
                    </select>
                  </>
                ) : (
                  <>
                    <label className="block font-medium text-slate-600 mb-1">
                      Akun Kas Pembantu (Bank / Tunai)
                    </label>
                    <select
                      value={txForm.akunKas || 'Tunai'}
                      onChange={(e) =>
                        setTxForm({
                          ...txForm,
                          akunKas: e.target.value as 'Bank' | 'Tunai',
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="Tunai">Kas Tunai Bendahara</option>
                      <option value="Bank">Rekening Bank Sekolah</option>
                    </select>
                  </>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-medium text-slate-600">Tanggal Transaksi BKU</label>
                  <div className="inline-flex rounded bg-slate-100 p-0.5 text-[10px] font-semibold">
                    <button
                      type="button"
                      onClick={() => {
                        setTxBkuDateMode('otomatis');
                        setTxForm((prev) => ({ ...prev, tanggal: computeAutoTxDate() }));
                      }}
                      className={`px-2 py-0.5 rounded cursor-pointer ${
                        txBkuDateMode === 'otomatis'
                          ? 'bg-white text-teal-800 shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      Otomatis
                    </button>
                    <button
                      type="button"
                      onClick={() => setTxBkuDateMode('manual')}
                      className={`px-2 py-0.5 rounded cursor-pointer ${
                        txBkuDateMode === 'manual'
                          ? 'bg-white text-amber-900 shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      Manual
                    </button>
                  </div>
                </div>
                <input
                  type="date"
                  required
                  disabled={txBkuDateMode === 'otomatis'}
                  value={txForm.tanggal}
                  onChange={(e) => {
                    setTxBkuDateMode('manual');
                    setTxForm({ ...txForm, tanggal: e.target.value });
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg disabled:bg-slate-50 disabled:text-slate-600"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-medium text-slate-600">Tanggal Kwitansi (Lunas Bayar)</label>
                  <div className="inline-flex rounded bg-slate-100 p-0.5 text-[10px] font-semibold">
                    <button
                      type="button"
                      onClick={() => {
                        setTxKwitansiDateMode('otomatis');
                        setTxForm((prev) => ({ ...prev, tanggalKwitansi: undefined }));
                      }}
                      className={`px-2 py-0.5 rounded cursor-pointer ${
                        txKwitansiDateMode === 'otomatis'
                          ? 'bg-white text-teal-800 shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      Ikut BKU
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTxKwitansiDateMode('manual');
                        setTxForm((prev) => ({
                          ...prev,
                          tanggalKwitansi: prev.tanggalKwitansi || prev.tanggal,
                        }));
                      }}
                      className={`px-2 py-0.5 rounded cursor-pointer ${
                        txKwitansiDateMode === 'manual'
                          ? 'bg-white text-amber-900 shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      Manual
                    </button>
                  </div>
                </div>
                <input
                  type="date"
                  disabled={txKwitansiDateMode === 'otomatis'}
                  value={
                    txKwitansiDateMode === 'otomatis'
                      ? txForm.tanggal
                      : txForm.tanggalKwitansi || txForm.tanggal
                  }
                  onChange={(e) => {
                    setTxKwitansiDateMode('manual');
                    setTxForm({ ...txForm, tanggalKwitansi: e.target.value });
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg disabled:bg-slate-50 disabled:text-slate-600"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-600 mb-1">
                  Nomor Kwitansi / No. Bukti
                </label>
                <input
                  required
                  value={txForm.noBukti}
                  onChange={(e) => setTxForm({ ...txForm, noBukti: e.target.value })}
                  placeholder="Contoh: BOSP/THP-I/2026"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>

              {/* Bagian Metadata Kwitansi & Kode Belanja — SEMUA DIISI MANUAL */}
              <div className="sm:col-span-2 p-3.5 bg-emerald-50/50 border border-emerald-200 rounded-xl space-y-3">
                <div className="text-xs font-bold text-emerald-950">
                  Isian Manual Header Kwitansi &amp; Kode Pembukuan (Sumber Dana, Tahun, Program, Sub Komponen, Kode Rekening)
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-slate-600 mb-1">Sumber Dana (Isi Manual)</label>
                    <input
                      value={txForm.sumberDanaBos || ''}
                      onChange={(e) => setTxForm({ ...txForm, sumberDanaBos: e.target.value })}
                      list="bos-sumber-dana-list"
                      placeholder="Contoh: BOSP Reguler"
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
                    />
                    <datalist id="bos-sumber-dana-list">
                      <option value="BOSP Reguler" />
                      <option value="BOSP Kinerja" />
                      <option value="Silpa BOS" />
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">Tahun Anggaran (Isi Manual)</label>
                    <input
                      value={txForm.tahunAnggaran || ''}
                      onChange={(e) => setTxForm({ ...txForm, tahunAnggaran: e.target.value })}
                      placeholder="Contoh: 2025 / 2026"
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md font-mono bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-slate-600 mb-1">Kode Program/Kegiatan</label>
                    <input
                      value={txForm.kodeProgramKegiatan || ''}
                      onChange={(e) =>
                        setTxForm({ ...txForm, kodeProgramKegiatan: e.target.value })
                      }
                      placeholder="Contoh: 05"
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md font-mono bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-slate-600 mb-1">Nama Program/Kegiatan</label>
                    <input
                      value={txForm.namaProgramKegiatan || ''}
                      onChange={(e) =>
                        setTxForm({ ...txForm, namaProgramKegiatan: e.target.value })
                      }
                      placeholder="Contoh: Pengembangan Sarana Prasarana"
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-slate-600 mb-1">
                      Kode Sub Komponen Pembiayaan BOS
                    </label>
                    <input
                      value={txForm.kodeSubKomponen || ''}
                      onChange={(e) =>
                        setTxForm({
                          ...txForm,
                          kodeSubKomponen: e.target.value,
                          kodeKegiatanArkas: e.target.value,
                        })
                      }
                      placeholder="Contoh: 05.08.04"
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md font-mono bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-slate-600 mb-1">Nama Sub Komponen Pembiayaan BOS</label>
                    <input
                      value={txForm.namaSubKomponen || ''}
                      onChange={(e) => setTxForm({ ...txForm, namaSubKomponen: e.target.value })}
                      placeholder="Contoh: Pengadaan Perlengkapan kantor"
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-slate-600 mb-1">
                      Kode Rekening Rincian Objek Belanja
                    </label>
                    <input
                      value={txForm.kodeRekeningArkas || ''}
                      onChange={(e) => setTxForm({ ...txForm, kodeRekeningArkas: e.target.value })}
                      placeholder="Contoh: 5.2.02.06.01.0001"
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md font-mono bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-slate-600 mb-1">
                      Uraian Rekening Rincian Objek Belanja
                    </label>
                    <input
                      value={txForm.namaRekeningObjek || ''}
                      onChange={(e) => setTxForm({ ...txForm, namaRekeningObjek: e.target.value })}
                      placeholder="Contoh: Belanja alat/bahan untuk kegiatan kantor-perabot kantor"
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">
                  Kelompok Komponen RKAS (Untuk Rekap Pagu)
                </label>
                {txForm.jenis !== 'Pengeluaran' ? (
                  <input
                    value={txForm.komponen}
                    onChange={(e) => setTxForm({ ...txForm, komponen: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                ) : (
                  <select
                    value={txForm.komponen}
                    onChange={(e) => setTxForm({ ...txForm, komponen: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {KOMPONEN_BOS.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">
                  Yang Menerima (Nama Toko / Penerima)
                </label>
                <input
                  value={txForm.namaTokoAtauPenerima || ''}
                  onChange={(e) =>
                    setTxForm({ ...txForm, namaTokoAtauPenerima: e.target.value })
                  }
                  placeholder="Contoh: Toko Sahabat / PLN / Honor Guru"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-600 mb-1">
                  Sudah Terima Dari (Tertulis di Kwitansi)
                </label>
                <input
                  value={txForm.sudahTerimaDari || ''}
                  onChange={(e) => setTxForm({ ...txForm, sudahTerimaDari: e.target.value })}
                  placeholder={`Bendahara Dana BOSP ${db.profile.namaSekolah}`}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-600 mb-1">
                  Untuk Pembayaran / Uraian BKU
                </label>
                <input
                  required
                  placeholder="Contoh: Belanja Paku dan Tripleks"
                  value={txForm.uraian}
                  onChange={(e) => setTxForm({ ...txForm, uraian: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              {/* Editor Baris Rincian Kwitansi */}
              <div className="sm:col-span-2 p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">
                      Rincian Barang / Jasa di Kwitansi (Opsional — Otomatis Hitung Jumlah)
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Tambahkan item rincian seperti: Tripleks (10 lembar × 60.000 = 600.000), Paku (1 kilo × 41.000 = 41.000).
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateRincianList([
                        ...(txForm.rincianKwitansi || []),
                        { nama: '', volume: 1, satuan: 'buah', hargaSatuan: 0, subtotal: 0 },
                      ])
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-amber-700 text-white rounded-md hover:bg-amber-800 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" /> Tambah Baris Rincian
                  </button>
                </div>

                {(txForm.rincianKwitansi || []).length > 0 && (
                  <div className="space-y-2">
                    {(txForm.rincianKwitansi || []).map((row, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                        <input
                          value={row.nama}
                          onChange={(e) => {
                            const next = [...(txForm.rincianKwitansi || [])];
                            next[idx] = { ...row, nama: e.target.value };
                            updateRincianList(next);
                          }}
                          placeholder="Nama barang/jasa"
                          className="col-span-4 px-2 py-1.5 border border-slate-200 rounded bg-white"
                        />
                        <input
                          type="number"
                          min={1}
                          value={row.volume || ''}
                          onChange={(e) => {
                            const vol = Math.max(0, Number(e.target.value));
                            const next = [...(txForm.rincianKwitansi || [])];
                            next[idx] = {
                              ...row,
                              volume: vol,
                              subtotal: Math.round(vol * (row.hargaSatuan || 0)),
                            };
                            updateRincianList(next);
                          }}
                          placeholder="Qty"
                          className="col-span-2 px-2 py-1.5 border border-slate-200 rounded bg-white font-mono text-center"
                        />
                        <input
                          value={row.satuan}
                          onChange={(e) => {
                            const next = [...(txForm.rincianKwitansi || [])];
                            next[idx] = { ...row, satuan: e.target.value };
                            updateRincianList(next);
                          }}
                          placeholder="Satuan"
                          className="col-span-2 px-2 py-1.5 border border-slate-200 rounded bg-white"
                        />
                        <input
                          type="number"
                          min={0}
                          value={row.hargaSatuan || ''}
                          onChange={(e) => {
                            const harga = Math.max(0, Number(e.target.value));
                            const next = [...(txForm.rincianKwitansi || [])];
                            next[idx] = {
                              ...row,
                              hargaSatuan: harga,
                              subtotal: Math.round((row.volume || 1) * harga),
                            };
                            updateRincianList(next);
                          }}
                          placeholder="Harga"
                          className="col-span-2 px-2 py-1.5 border border-slate-200 rounded bg-white font-mono text-right"
                        />
                        <div className="col-span-1 font-mono text-[11px] font-semibold text-right text-slate-700 truncate">
                          {formatAngkaRibuan(row.subtotal)}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const next = (txForm.rincianKwitansi || []).filter((_, i) => i !== idx);
                            updateRincianList(next);
                          }}
                          className="col-span-1 p-1 text-slate-400 hover:text-red-600 cursor-pointer flex justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">
                  JUMLAH Total Kwitansi / Nominal BKU (Rp)
                </label>
                <input
                  type="number"
                  required
                  min={100}
                  value={txForm.nominal || ''}
                  onChange={(e) => {
                    const nextNom = Number(e.target.value);
                    const nextTax =
                      txForm.pajakJenis && txForm.pajakJenis !== 'Tidak Ada'
                        ? computeSuggestedTax(txForm.pajakJenis, nextNom)
                        : 0;
                    setTxForm({
                      ...txForm,
                      nominal: nextNom,
                      pajakNominal: nextTax,
                    });
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono font-bold"
                />
                {txForm.nominal > 0 && (
                  <div className="text-[10px] text-slate-500 italic mt-0.5 uppercase">
                    {terbilangRupiah(txForm.nominal)}
                  </div>
                )}
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">Penanggung Jawab</label>
                <input
                  value={txForm.ptkNama}
                  onChange={(e) => setTxForm({ ...txForm, ptkNama: e.target.value })}
                  placeholder={db.profile.bendaharaBosNama || 'Nama penanggung jawab'}
                  list="bos-pj-options"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
                <datalist id="bos-pj-options">
                  {db.profile.bendaharaBosNama && <option value={db.profile.bendaharaBosNama} />}
                  {db.ptk.map((p) => (
                    <option key={p.id} value={p.nama} />
                  ))}
                </datalist>
              </div>

              {/* Real-time Over-Budget Warning */}
              {txForm.jenis === 'Pengeluaran' &&
                txForm.nominal > 0 &&
                ((selectedKomponenBudget.pagu > 0 && txForm.nominal > selectedKomponenBudget.sisa) ||
                  (selectedRkasBudget && txForm.nominal > selectedRkasBudget.sisa)) && (
                  <div className="sm:col-span-2 p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-900 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
                    <span>
                      Peringatan Pagu: Nominal melebihi sisa pagu anggaran{' '}
                      {selectedRkasBudget
                        ? `item RKAS (${formatRupiah(selectedRkasBudget.sisa)})`
                        : `komponen (${formatRupiah(selectedKomponenBudget.sisa)})`}
                      .
                    </span>
                  </div>
                )}

              {/* Pajak Otomatis Section */}
              {txForm.jenis === 'Pengeluaran' && (
                <div className="sm:col-span-2 p-3 bg-violet-50/60 border border-violet-200 rounded-lg space-y-2">
                  <div className="font-bold text-violet-950">
                    Hitung Pajak Otomatis (Buku Pembantu Pajak)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-slate-600 mb-1">Jenis Pajak</label>
                      <select
                        value={txForm.pajakJenis || 'Tidak Ada'}
                        onChange={(e) => {
                          const pj = e.target.value as BosPajakJenis;
                          setTxForm({
                            ...txForm,
                            pajakJenis: pj,
                            pajakNominal: computeSuggestedTax(pj, txForm.nominal),
                          });
                        }}
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
                      >
                        <option value="Tidak Ada">Tidak Ada Pajak</option>
                        <option value="PPN 11%">PPN 11% (Barang Kena Pajak)</option>
                        <option value="PPh 21">PPh 21 (Honorarium 5%)</option>
                        <option value="PPh 22">PPh 22 (Pengadaan Barang 1.5%)</option>
                        <option value="PPh 23">PPh 23 (Jasa / Servis 2%)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1">Nominal Pajak (Rp)</label>
                      <input
                        type="number"
                        min={0}
                        disabled={!txForm.pajakJenis || txForm.pajakJenis === 'Tidak Ada'}
                        value={txForm.pajakNominal || ''}
                        onChange={(e) =>
                          setTxForm({ ...txForm, pajakNominal: Number(e.target.value) })
                        }
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md font-mono bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1">Status Setor Pajak</label>
                      <select
                        disabled={!txForm.pajakJenis || txForm.pajakJenis === 'Tidak Ada'}
                        value={txForm.pajakStatus || 'Belum Disetor'}
                        onChange={(e) =>
                          setTxForm({
                            ...txForm,
                            pajakStatus: e.target.value as 'Belum Disetor' | 'Sudah Disetor',
                          })
                        }
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
                      >
                        <option value="Belum Disetor">Belum Disetor</option>
                        <option value="Sudah Disetor">Sudah Disetor</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* Lampiran Foto Nota / Bukti Belanja */}
              <div className="sm:col-span-2 p-3 bg-indigo-50/50 border border-indigo-200 rounded-lg flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-indigo-950">Lampiran Foto Nota / Struk</div>
                  <div className="text-[11px] text-slate-600">
                    {txForm.lampiranNama
                      ? `Terlampir: ${txForm.lampiranNama}`
                      : 'Opsional: simpan foto nota di dalam baris BKU sebagai arsip SPJ.'}
                  </div>
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-indigo-700 text-white rounded-lg hover:bg-indigo-800 cursor-pointer">
                  <Camera className="w-3.5 h-3.5" />
                  <span>{txForm.lampiranNotaDataUrl ? 'Ganti Foto Nota' : 'Pilih Foto Nota'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleAttachNotaFile(e)}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* Cross-module connector to Inventaris */}
            {!editingTxId && txForm.jenis === 'Pengeluaran' && (
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={alsoAddAsset}
                    onChange={(e) => setAlsoAddAsset(e.target.checked)}
                    className="rounded border-slate-300 text-teal-700"
                  />
                  <PackagePlus className="w-4 h-4 text-teal-700" />
                  Sekaligus catat belanja barang ini ke Inventaris &amp; Sarpras (KIB)
                </label>

                {alsoAddAsset && (
                  <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-200">
                    <div>
                      <label className="block text-slate-600 mb-1">Kode Barang</label>
                      <input
                        value={assetForm.kodeBarang}
                        onChange={(e) => setAssetForm({ ...assetForm, kodeBarang: e.target.value })}
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md font-mono bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1">Kategori Aset</label>
                      <select
                        value={assetForm.kategori}
                        onChange={(e) =>
                          setAssetForm({
                            ...assetForm,
                            kategori: e.target.value as InventoryItem['kategori'],
                          })
                        }
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
                      >
                        <option value="Meubelair">Meubelair</option>
                        <option value="Elektronik & TIK">Elektronik &amp; TIK</option>
                        <option value="Buku Perpustakaan">Buku Perpustakaan</option>
                        <option value="Alat Peraga & Olahraga">Alat Peraga &amp; Olahraga</option>
                        <option value="Sarana Ruangan">Sarana Ruangan</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1">Ruangan Penempatan</label>
                      <input
                        value={assetForm.ruangan}
                        onChange={(e) => setAssetForm({ ...assetForm, ruangan: e.target.value })}
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1">Jumlah Unit</label>
                      <input
                        type="number"
                        min={1}
                        value={assetForm.jumlah}
                        onChange={(e) =>
                          setAssetForm({ ...assetForm, jumlah: Number(e.target.value) })
                        }
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md font-mono bg-white"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsAddOpen(false);
                  setEditingTxId(null);
                }}
                className="px-4 py-2 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 cursor-pointer"
              >
                {saving
                  ? 'Menyimpan...'
                  : editingTxId
                    ? 'Simpan Perubahan'
                    : 'Simpan ke Pembukuan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Atur Pagu RKAS */}
      {isBudgetOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/40 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onUpdateBudgets(budgetDraft);
              setIsBudgetOpen(false);
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900 font-display">
                Atur Pagu Anggaran RKAS BOS
              </h3>
              <button
                type="button"
                onClick={() => setIsBudgetOpen(false)}
                className="p-1 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-sm">
              {budgetDraft.map((b, idx) => (
                <div key={b.id} className="grid grid-cols-12 items-center gap-3">
                  <div className="col-span-7 text-xs font-medium text-slate-700">{b.komponen}</div>
                  <div className="col-span-5">
                    <input
                      type="number"
                      min={0}
                      value={b.paguAnggaran}
                      onChange={(e) => {
                        const next = [...budgetDraft];
                        next[idx] = { ...b, paguAnggaran: Number(e.target.value) };
                        setBudgetDraft(next);
                      }}
                      className="w-full px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-lg text-right"
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsBudgetOpen(false)}
                className="px-4 py-2 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 cursor-pointer"
              >
                Simpan Pagu RKAS
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * Lembar Pembukuan Resmi Model Gambar 2 (BKU, Buku Bank, Kas Tunai, Buku Pajak)
 * ============================================================================ */
function OfficialLedgerSheet({
  db,
  bookType,
  filterTahun,
  filterBulan,
  filterJenis = 'Semua',
  closingIso,
  printView = false,
  onEditTx,
  onOpenReceipt,
  onPreviewNota,
  onDeleteTx,
  onPayTax,
}: {
  db: SchoolDatabase;
  bookType: BosOfficialBookType;
  filterTahun: number | 'semua';
  filterBulan: number | 'semua';
  filterJenis?: 'Semua' | 'Penerimaan' | 'Pengeluaran' | 'Mutasi Kas';
  closingIso: string;
  printView?: boolean;
  onEditTx?: (tx: BosTransaction) => void;
  onOpenReceipt?: (tx: BosTransaction) => void;
  onPreviewNota?: (url: string) => void;
  onDeleteTx?: (tx: BosTransaction) => void;
  onPayTax?: (tx: BosTransaction) => void;
}) {
  const summary = useMemo(
    () => computePeriodSummary(db.bosTransactions, filterTahun, filterBulan),
    [db.bosTransactions, filterTahun, filterBulan]
  );

  const bookMeta: Record<BosOfficialBookType, { title: string; badge: string }> = {
    bku: { title: 'BUKU PEMBANTU KAS UMUM', badge: 'BKU' },
    bank: { title: 'BUKU PEMBANTU BANK', badge: 'BANK' },
    tunai: { title: 'BUKU PEMBANTU KAS TUNAI', badge: 'TUNAI' },
    pajak: { title: 'BUKU PEMBANTU PAJAK', badge: 'PAJAK' },
  };
  const meta = bookMeta[bookType];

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

  interface SheetRow {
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

  const rows: SheetRow[] = [];

  if (bookType === 'bku') {
    summary.periodRows
      .filter((r) => filterJenis === 'Semua' || r.jenis === filterJenis)
      .forEach((r) => {
        const masuk = r.jenis === 'Penerimaan' ? r.nominal : 0;
        const keluar = r.jenis === 'Pengeluaran' ? r.nominal : 0;
        totalPenerimaanCol += masuk;
        totalPengeluaranCol += keluar;
        rows.push({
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
        rows.push({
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
        rows.push({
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
      rows.push({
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

  const kepsekNama = db.profile.kepalaSekolahNama || '....................';
  const kepsekNip = db.profile.kepalaSekolahNip || '';
  const bendaharaNama = db.profile.bendaharaBosNama || '....................';
  const bendaharaNip = db.profile.bendaharaBosNip || '';
  const kotaTtd = db.profile.kotaTandaTangan || db.profile.kabupaten || 'Tempat';

  const desaKec =
    [db.profile.desa, db.profile.kecamatan].filter(Boolean).join(' / ') ||
    db.profile.alamat ||
    '-';

  return (
    <div
      className={`bg-white text-slate-900 ${
        printView ? 'p-2' : 'border border-slate-200 rounded-xl p-5 sm:p-7 shadow-xs'
      }`}
    >
      {/* Judul Buku Tengah */}
      <div className="text-center space-y-0.5 mb-4">
        <div className="text-sm sm:text-base font-bold uppercase tracking-wide">
          {meta.title}
        </div>
        <div className="text-xs font-bold uppercase">
          BULAN: {bulanText} &nbsp; TAHUN: {tahunText}
        </div>
      </div>

      {/* Metadata Sekolah + Badge Kanan Atas */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4 text-xs">
        <div className="space-y-0.5 min-w-[280px]">
          <div className="grid grid-cols-12">
            <span className="col-span-5">NPSN</span>
            <span className="col-span-7 font-mono">: {db.profile.npsn || '-'}</span>
          </div>
          <div className="grid grid-cols-12">
            <span className="col-span-5">Nama Sekolah</span>
            <span className="col-span-7 font-semibold">: {db.profile.namaSekolah}</span>
          </div>
          <div className="grid grid-cols-12">
            <span className="col-span-5">Desa/Kecamatan</span>
            <span className="col-span-7">: {desaKec}</span>
          </div>
          <div className="grid grid-cols-12">
            <span className="col-span-5">Kabupaten</span>
            <span className="col-span-7">: {db.profile.kabupaten || '-'}</span>
          </div>
          <div className="grid grid-cols-12">
            <span className="col-span-5">Provinsi</span>
            <span className="col-span-7">: {db.profile.provinsi || '-'}</span>
          </div>
          <div className="grid grid-cols-12">
            <span className="col-span-5">Sumber Dana</span>
            <span className="col-span-7">: BOSP Reguler</span>
          </div>
        </div>

        <div className="border border-slate-900 px-6 py-1.5 text-xs font-bold tracking-wider uppercase text-center self-start">
          {meta.badge}
        </div>
      </div>

      {/* Tabel Resmi 9 Kolom + Baris Indeks 1-8 */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse border border-slate-900 text-[11px]">
          <thead>
            <tr className="bg-slate-100 text-slate-900 font-bold text-center">
              <th className="border border-slate-900 py-1.5 px-1.5 w-8">NO.</th>
              <th className="border border-slate-900 py-1.5 px-2 whitespace-nowrap">TANGGAL</th>
              <th className="border border-slate-900 py-1.5 px-2 whitespace-nowrap">
                KODE KEGIATAN
              </th>
              <th className="border border-slate-900 py-1.5 px-2 whitespace-nowrap">
                KODE REKENING
              </th>
              <th className="border border-slate-900 py-1.5 px-2 whitespace-nowrap">NO. BUKTI</th>
              <th className="border border-slate-900 py-1.5 px-2 min-w-[190px]">URAIAN</th>
              <th className="border border-slate-900 py-1.5 px-2 whitespace-nowrap">PENERIMAAN</th>
              <th className="border border-slate-900 py-1.5 px-2 whitespace-nowrap">PENGELUARAN</th>
              <th className="border border-slate-900 py-1.5 px-2 whitespace-nowrap">SALDO</th>
              {!printView && (
                <th className="no-print border border-slate-900 py-1.5 px-2 text-center">AKSI</th>
              )}
            </tr>
            <tr className="bg-slate-50 text-center font-bold text-[10px]">
              {['1', '2', '3', '3', '4', '5', '6', '7', '8'].map((num, idx) => (
                <th key={idx} className="border border-slate-900 py-0.5 px-1">
                  {num}
                </th>
              ))}
              {!printView && <th className="no-print border border-slate-900 py-0.5 px-1" />}
            </tr>
          </thead>
          <tbody>
            {/* Baris Saldo Awal (kecuali Buku Pajak) */}
            {bookType !== 'pajak' && (
              <tr>
                <td className="border border-slate-900 py-1.5 px-1.5" />
                <td className="border border-slate-900 py-1.5 px-2" />
                <td className="border border-slate-900 py-1.5 px-2" />
                <td className="border border-slate-900 py-1.5 px-2" />
                <td className="border border-slate-900 py-1.5 px-2" />
                <td className="border border-slate-900 py-1.5 px-2 font-medium">
                  {prevMonthLabel}
                </td>
                <td className="border border-slate-900 py-1.5 px-2 font-mono tabular-nums">
                  <div className="flex justify-between gap-2">
                    <span>Rp</span>
                    <span>{formatAngkaRibuan(saldoAwalBuku)}</span>
                  </div>
                </td>
                <td className="border border-slate-900 py-1.5 px-2 font-mono tabular-nums">
                  <div className="flex justify-between gap-2">
                    <span>Rp</span>
                    <span>-</span>
                  </div>
                </td>
                <td className="border border-slate-900 py-1.5 px-2 font-mono tabular-nums">
                  <div className="flex justify-between gap-2">
                    <span>Rp</span>
                    <span>{formatAngkaRibuan(saldoAwalBuku)}</span>
                  </div>
                </td>
                {!printView && <td className="no-print border border-slate-900 py-1.5 px-2" />}
              </tr>
            )}

            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={printView ? 9 : 10}
                  className="border border-slate-900 py-5 px-3 text-center text-slate-500 italic"
                >
                  Belum ada catatan transaksi pada buku ini untuk periode yang dipilih.
                </td>
              </tr>
            ) : (
              rows.map((r, idx) => (
                <tr key={`${r.tx.id}-${idx}`} className="hover:bg-amber-50/40">
                  <td className="border border-slate-900 py-1.5 px-1.5 text-center font-mono">
                    {idx + 1}
                  </td>
                  <td className="border border-slate-900 py-1.5 px-2 text-center font-mono whitespace-nowrap">
                    {r.tanggal}
                  </td>
                  <td className="border border-slate-900 py-1.5 px-2 text-center font-mono">
                    {r.kodeKeg}
                  </td>
                  <td className="border border-slate-900 py-1.5 px-2 text-center font-mono">
                    {r.kodeRek}
                  </td>
                  <td className="border border-slate-900 py-1.5 px-2 text-center font-mono whitespace-nowrap">
                    {r.noBukti}
                  </td>
                  <td className="border border-slate-900 py-1.5 px-2">
                    <div>{r.uraian}</div>
                    <div className="no-print flex flex-wrap items-center gap-2 mt-0.5">
                      {r.tx.rkasItemId && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] text-emerald-700 font-semibold">
                          <Link2 className="w-2.5 h-2.5" /> RKAS
                        </span>
                      )}
                      {r.tx.tanggalKwitansi && r.tx.tanggalKwitansi !== r.tx.tanggal && (
                        <span className="inline-flex items-center text-[10px] font-mono text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded">
                          Tgl Kwitansi: {formatShortDateIndo(r.tx.tanggalKwitansi)}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="border border-slate-900 py-1.5 px-2 font-mono tabular-nums whitespace-nowrap">
                    {r.penerimaan > 0 && (
                      <div className="flex justify-between gap-2">
                        <span>Rp</span>
                        <span>{formatAngkaRibuan(r.penerimaan)}</span>
                      </div>
                    )}
                  </td>
                  <td className="border border-slate-900 py-1.5 px-2 font-mono tabular-nums whitespace-nowrap">
                    {r.pengeluaran > 0 && (
                      <div className="flex justify-between gap-2">
                        <span>Rp</span>
                        <span>{formatAngkaRibuan(r.pengeluaran)}</span>
                      </div>
                    )}
                  </td>
                  <td className="border border-slate-900 py-1.5 px-2 font-mono font-semibold tabular-nums whitespace-nowrap">
                    <div className="flex justify-between gap-2">
                      <span>Rp</span>
                      <span>{formatAngkaRibuan(r.saldo)}</span>
                    </div>
                  </td>
                  {!printView && (
                    <td className="no-print border border-slate-900 py-1 px-1.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {bookType === 'pajak' && onPayTax && (
                          <button
                            type="button"
                            onClick={() => onPayTax(r.tx)}
                            className="px-2 py-0.5 text-[10px] font-semibold bg-violet-700 text-white rounded hover:bg-violet-800 cursor-pointer"
                          >
                            {r.tx.pajakStatus === 'Sudah Disetor' ? 'Edit NTPN' : 'Setor/NTPN'}
                          </button>
                        )}
                        {r.tx.lampiranNotaDataUrl && onPreviewNota && (
                          <button
                            type="button"
                            onClick={() => onPreviewNota(r.tx.lampiranNotaDataUrl || '')}
                            className="px-1.5 py-0.5 text-[10px] font-medium bg-indigo-50 text-indigo-700 rounded hover:bg-indigo-100 cursor-pointer"
                          >
                            Nota
                          </button>
                        )}
                        {onEditTx && (
                          <button
                            type="button"
                            onClick={() => onEditTx(r.tx)}
                            title="Edit Transaksi & Kwitansi"
                            className="p-1 text-amber-700 hover:bg-amber-50 rounded cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {onOpenReceipt && (
                          <button
                            type="button"
                            onClick={() => onOpenReceipt(r.tx)}
                            title="Lihat / Cetak Kwitansi"
                            className="px-2 py-0.5 text-[10px] font-medium bg-teal-50 text-teal-800 rounded hover:bg-teal-100 cursor-pointer"
                          >
                            Kwitansi
                          </button>
                        )}
                        {onDeleteTx && (
                          <button
                            type="button"
                            onClick={() => onDeleteTx(r.tx)}
                            title="Hapus Transaksi"
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}

            {/* Baris JUMLAH */}
            <tr className="bg-slate-100 font-bold">
              <td className="border border-slate-900 py-1.5 px-1.5" />
              <td className="border border-slate-900 py-1.5 px-2" />
              <td className="border border-slate-900 py-1.5 px-2" />
              <td className="border border-slate-900 py-1.5 px-2" />
              <td className="border border-slate-900 py-1.5 px-2" />
              <td className="border border-slate-900 py-1.5 px-2 text-center">JUMLAH</td>
              <td className="border border-slate-900 py-1.5 px-2 font-mono tabular-nums whitespace-nowrap">
                <div className="flex justify-between gap-2">
                  <span>Rp</span>
                  <span>{formatAngkaRibuan(totalPenerimaanCol)}</span>
                </div>
              </td>
              <td className="border border-slate-900 py-1.5 px-2 font-mono tabular-nums whitespace-nowrap">
                <div className="flex justify-between gap-2">
                  <span>Rp</span>
                  <span>{formatAngkaRibuan(totalPengeluaranCol)}</span>
                </div>
              </td>
              <td className="border border-slate-900 py-1.5 px-2 font-mono tabular-nums whitespace-nowrap">
                <div className="flex justify-between gap-2">
                  <span>Rp</span>
                  <span>{formatAngkaRibuan(saldoAkhirBuku)}</span>
                </div>
              </td>
              {!printView && <td className="no-print border border-slate-900 py-1.5 px-2" />}
            </tr>
          </tbody>
        </table>
      </div>

      {/* Kalimat Penutup & Posisi Buku */}
      <div className="mt-4 space-y-2 text-xs">
        <p>
          Pada hari ini {formatHariTanggalIndo(closingIso)}{' '}
          {meta.title.replace('BUKU PEMBANTU ', 'Buku Pembantu ')} Ditutup dengan keadaan/posisi
          buku sebagai berikut :
        </p>

        {bookType === 'pajak' ? (
          <div className="max-w-sm space-y-0.5 text-xs">
            <div className="flex justify-between font-bold">
              <span>Total Pajak Dipungut</span>
              <span className="font-mono">Rp {formatAngkaRibuan(summary.totalPajakDipungut)}</span>
            </div>
            <div className="flex justify-between">
              <span>- Pajak Sudah Disetor (NTPN)</span>
              <span className="font-mono">Rp {formatAngkaRibuan(summary.totalPajakDisetor)}</span>
            </div>
            <div className="flex justify-between font-bold pt-0.5 border-t border-slate-300">
              <span>Saldo Pajak Belum Disetor</span>
              <span className="font-mono">Rp {formatAngkaRibuan(summary.totalPajakBelumSetor)}</span>
            </div>
          </div>
        ) : (
          <div className="max-w-sm space-y-0.5 text-xs">
            <div className="flex justify-between font-bold">
              <span>Saldo {meta.title.replace('BUKU PEMBANTU ', 'Buku Pembantu ')}</span>
              <span className="font-mono">Rp {formatAngkaRibuan(saldoAkhirBuku)}</span>
            </div>
            <div>Terdiri dari :</div>
            <div className="flex justify-between">
              <span>- Saldo Bank</span>
              <span className="font-mono">Rp {formatAngkaRibuan(summary.saldoAkhirBank)}</span>
            </div>
            <div className="flex justify-between">
              <span>- Saldo Kas Tunai</span>
              <span className="font-mono">Rp {formatAngkaRibuan(summary.saldoAkhirTunai)}</span>
            </div>
            <div className="flex justify-between font-bold pt-0.5 border-t border-slate-300">
              <span>Jumlah</span>
              <span className="font-mono">Rp {formatAngkaRibuan(summary.saldoAkhirTotal)}</span>
            </div>
          </div>
        )}
      </div>

      {/* Blok Tanda Tangan 2 Kolom */}
      <div className="grid grid-cols-2 gap-6 pt-8 text-center text-xs">
        <div>
          <div>Mengetahui</div>
          <div>Kepala Sekolah</div>
          <QrTteSignatureMark
            profile={db.profile}
            payload={{
              jenisDokumen: `${meta.title} (${bulanText} ${tahunText})`,
              nomorAtauId: db.profile.npsn || db.profile.namaSekolah,
              penandaTangan: kepsekNama,
              nip: kepsekNip,
              tanggal: closingIso,
              extra: `Saldo Akhir ${formatRupiah(saldoAkhirBuku)}`,
            }}
          />
          <div className="font-bold underline">{kepsekNama}</div>
          {kepsekNip && <div className="font-mono text-[10px]">NIP. {kepsekNip}</div>}
        </div>
        <div>
          <div>
            {kotaTtd}, {formatTanggalIndo(closingIso)}
          </div>
          <div>Bendahara</div>
          <div className="h-16" />
          <div className="font-bold underline">{bendaharaNama}</div>
          {bendaharaNip && <div className="font-mono text-[10px]">NIP. {bendaharaNip}</div>}
        </div>
      </div>
    </div>
  );
}

function FragmentRowsGroup({
  grp,
  gPagu,
  gT1,
  gT2,
  gReal,
  getSpent,
  onPickItem,
  onDeleteItem,
}: {
  grp: {
    key: string;
    standarSnp: string;
    kodeRekening: string;
    kodeKegiatan: string;
    kelompok: string;
    items: RkasItem[];
  };
  gPagu: number;
  gT1: number;
  gT2: number;
  gReal: number;
  getSpent: (id: string) => number;
  onPickItem: (item: RkasItem, sisa: number) => void;
  onDeleteItem: (id: string) => void;
}) {
  return (
    <>
      <tr className="bg-emerald-50/75 border-t border-emerald-200 font-semibold text-slate-900">
        <td className="py-2 px-2.5 border-r border-emerald-200/70 font-mono text-[11px] text-emerald-950 whitespace-nowrap">
          {grp.kodeRekening}
        </td>
        <td className="py-2 px-2.5 border-r border-emerald-200/70 text-[11px] text-emerald-900">
          {grp.standarSnp}
        </td>
        <td colSpan={4} className="py-2 px-3 border-r border-emerald-200/70 text-xs">
          {grp.kelompok}{' '}
          {grp.kodeKegiatan && (
            <span className="font-mono text-[10px] text-emerald-700">({grp.kodeKegiatan})</span>
          )}
        </td>
        <td className="py-2 px-3 border-r border-emerald-200/70 text-right font-mono tabular-nums">
          {formatRupiah(gPagu)}
        </td>
        <td className="py-2 px-2 border-r border-emerald-200/70 text-right font-mono tabular-nums text-emerald-800">
          {formatRupiah(gT1)}
        </td>
        <td className="py-2 px-2 border-r border-emerald-200/70 text-right font-mono tabular-nums text-teal-800">
          {formatRupiah(gT2)}
        </td>
        <td className="py-2 px-3 border-r border-emerald-200/70 text-right font-mono text-[11px] tabular-nums">
          {formatRupiah(gReal)} / <span className="text-emerald-800">{formatRupiah(gPagu - gReal)}</span>
        </td>
        <td />
      </tr>
      {grp.items.map((item) => {
        const used = getSpent(item.id);
        const sisa = item.jumlahAnggaran - used;
        const t1 = item.paguTahap1 ?? Math.round(item.jumlahAnggaran / 2);
        const t2 = item.paguTahap2 ?? Math.max(0, item.jumlahAnggaran - t1);

        return (
          <tr key={item.id} className="hover:bg-slate-50/80">
            <td className="py-2 px-2.5 border-r border-slate-100 font-mono text-[11px] text-slate-500 whitespace-nowrap">
              {item.kodeRekeningArkas}
            </td>
            <td className="py-2 px-2.5 border-r border-slate-100 font-mono text-[11px] text-slate-600">
              <div>{item.kodeKegiatanArkas}</div>
              {item.subKegiatan && (
                <div className="font-sans text-[10px] text-slate-400 line-clamp-1">
                  {item.subKegiatan}
                </div>
              )}
            </td>
            <td className="py-2 px-3 border-r border-slate-100">
              <div className="font-medium text-slate-900">{item.uraian}</div>
              <div className="text-[10px] text-slate-500">{item.komponen}</div>
            </td>
            <td className="py-2 px-2 border-r border-slate-100 text-center font-mono">
              {item.volume}
            </td>
            <td className="py-2 px-2 border-r border-slate-100 text-center text-slate-600">
              {item.satuan}
            </td>
            <td className="py-2 px-2 border-r border-slate-100 text-right font-mono tabular-nums">
              {formatRupiah(item.hargaSatuan)}
            </td>
            <td className="py-2 px-3 border-r border-slate-100 text-right font-mono font-semibold tabular-nums">
              {formatRupiah(item.jumlahAnggaran)}
            </td>
            <td className="py-2 px-2 border-r border-slate-100 text-right font-mono tabular-nums text-emerald-700">
              {t1 > 0 ? formatRupiah(t1) : '-'}
            </td>
            <td className="py-2 px-2 border-r border-slate-100 text-right font-mono tabular-nums text-teal-700">
              {t2 > 0 ? formatRupiah(t2) : '-'}
            </td>
            <td className="py-2 px-3 border-r border-slate-100 text-right font-mono tabular-nums">
              <div className="text-[11px] text-slate-500">
                Real: {formatRupiah(used)}
              </div>
              <div
                className={`font-bold ${
                  sisa < 0 ? 'text-red-700' : sisa === 0 ? 'text-slate-400' : 'text-emerald-700'
                }`}
              >
                {sisa === 0 ? 'Lunas (Rp 0)' : formatRupiah(sisa)}
              </div>
            </td>
            <td className="py-2 px-3 text-right whitespace-nowrap">
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onPickItem(item, sisa > 0 ? sisa : item.jumlahAnggaran)}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-teal-700 text-white rounded-md hover:bg-teal-800 cursor-pointer"
                >
                  Pilih ke Form BKU
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteItem(item.id)}
                  className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </td>
          </tr>
        );
      })}
    </>
  );
}
