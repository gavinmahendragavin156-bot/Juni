import { GoogleGenAI, Type } from '@google/genai';
import express from 'express';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT) || 3000;

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'text/plain',
]);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));
  const httpServer = http.createServer(app);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.post('/api/bos/parse-document', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY belum terpasang di Settings > Secrets pada server. Anda tetap dapat menginput transaksi manual atau impor tabel Excel/CSV.',
      });
      return;
    }

    const body = req.body as {
      mimeType?: unknown;
      base64Data?: unknown;
      extractedText?: unknown;
      fileName?: unknown;
      docMode?: unknown;
    };

    const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim() : '';
    const base64Data = typeof body.base64Data === 'string' ? body.base64Data.trim() : '';
    const extractedText = typeof body.extractedText === 'string' ? body.extractedText.trim() : '';
    const fileName = typeof body.fileName === 'string' ? body.fileName.slice(0, 120) : 'dokumen';
    const docMode = body.docMode === 'rekening_koran' ? 'rekening_koran' : 'nota';

    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      res.status(400).json({
        error: 'Format berkas tidak didukung. Gunakan foto JPG/PNG/WEBP atau dokumen PDF.',
      });
      return;
    }

    if (!base64Data && !extractedText) {
      res.status(400).json({ error: 'Isi berkas kosong atau gagal dibaca.' });
      return;
    }

    if (base64Data.length > 10 * 1024 * 1024) {
      res.status(413).json({ error: 'Ukuran berkas terlalu besar (maksimal 7 MB).' });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const promptText =
        docMode === 'rekening_koran'
          ? `Anda adalah asisten pembukuan Bendahara Dana BOS Sekolah Dasar di Indonesia.
Analisislah rekening koran / mutasi bank sekolah berikut (${fileName}) dan ubah setiap baris mutasi kredit/debet menjadi daftar draf transaksi BKU.
Aturan pemetaan:
- tanggal: format YYYY-MM-DD (jika tahun tidak tertulis, gunakan tahun berjalan).
- jenis: "Penerimaan" untuk dana masuk/kredit (seperti penyaluran BOSP/BOS/bunga), "Pengeluaran" untuk belanja/transfer/biaya admin keluar, "Mutasi Kas" jika tertulis tarik tunai/penarikan ATM/teller ke kas tunai.
- akunKas: "Bank" untuk transaksi rekening bank (untuk "Mutasi Kas" tarik tunai gunakan mutasiArah "Bank ke Tunai").
- komponen: pilih salah satu dari: "Pengembangan Perpustakaan", "Kegiatan Pembelajaran & Ekskul", "Pemeliharaan Sarpras", "Langganan Daya & Jasa", "Honorarium Guru/Tendik", "Administrasi Sekolah", atau "Penerimaan BOS Reguler" jika penerimaan.
- uraian: ringkasan jelas sesuai keterangan mutasi.
- namaTokoAtauPenerima: nama toko/pihak penerima/pengirim jika terlihat.
- volume: angka bulat >= 1, satuan: "Paket" / "Unit" / "Bulan" / "OB", hargaSatuan: angka rupiah per satuan, nominal: total rupiah bulat (tanpa titik/koma).
- pajakJenis: pilih salah satu "Tidak Ada", "PPN 11%", "PPh 21", "PPh 22", "PPh 23" sesuai jenis belanja bila relevan.
- pajakNominal: angka perkiraan pajak jika relevan, atau 0.`
          : `Anda adalah asisten pembukuan Bendahara Dana BOS Sekolah Dasar di Indonesia.
Bacalah foto nota / struk / kuitansi belanja berikut (${fileName}) dan ekstrak menjadi 1 transaksi BKU utama (atau beberapa item bila memang terpisah kategori belanjanya, namun untuk satu struk belanja toko yang sama lebih baik diringkas menjadi 1 transaksi BKU dengan uraian barang lengkap).
Aturan pemetaan:
- tanggal: format YYYY-MM-DD.
- jenis: "Pengeluaran" (kecuali bukti setoran/penerimaan dana BOS maka "Penerimaan").
- akunKas: "Tunai" jika dibayar tunai/cash, "Bank" jika transfer/QRIS/debit rekening.
- komponen: pilih yang paling sesuai dari: "Pengembangan Perpustakaan", "Kegiatan Pembelajaran & Ekskul", "Pemeliharaan Sarpras", "Langganan Daya & Jasa", "Honorarium Guru/Tendik", "Administrasi Sekolah".
- uraian: deskripsi singkat barang/jasa yang dibeli beserta rincian jumlahnya.
- namaTokoAtauPenerima: nama toko/penyedia di kepala struk.
- volume: jumlah total barang (atau 1 jika gabungan), satuan: "Paket" / "Unit" / "Rim" / "Set" / "Bulan", hargaSatuan: total dibagi volume, nominal: grand total rupiah bulat yang dibayarkan.
- pajakJenis: sarankan "PPN 11%" jika belanja barang kena pajak/nota PKP, "PPh 23" jika jasa/servis, "PPh 22" jika pengadaan barang bernilai besar, "PPh 21" jika honorarium, atau "Tidak Ada".
- pajakNominal: angka perkiraan pajak sesuai pajakJenis (atau 0 jika Tidak Ada).`;

      const parts: Array<
        | { text: string }
        | { inlineData: { mimeType: string; data: string } }
      > = [];

      if (base64Data && mimeType !== 'text/plain') {
        parts.push({
          inlineData: {
            mimeType,
            data: base64Data,
          },
        });
      }
      if (extractedText) {
        parts.push({
          text: `Teks dokumen yang diekstrak:\n${extractedText.slice(0, 24000)}`,
        });
      }
      parts.push({ text: promptText });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              ringkasanDokumen: { type: Type.STRING },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    tanggal: { type: Type.STRING },
                    jenis: { type: Type.STRING },
                    akunKas: { type: Type.STRING },
                    komponen: { type: Type.STRING },
                    uraian: { type: Type.STRING },
                    namaTokoAtauPenerima: { type: Type.STRING },
                    volume: { type: Type.NUMBER },
                    satuan: { type: Type.STRING },
                    hargaSatuan: { type: Type.NUMBER },
                    nominal: { type: Type.NUMBER },
                    pajakJenis: { type: Type.STRING },
                    pajakNominal: { type: Type.NUMBER },
                  },
                },
              },
            },
          },
        },
      });

      const rawJson = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawJson) as {
        ringkasanDokumen?: string;
        items?: Array<Record<string, unknown>>;
      };

      res.json({
        ringkasanDokumen: parsed.ringkasanDokumen || 'Dokumen berhasil dianalisis.',
        items: Array.isArray(parsed.items) ? parsed.items : [],
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal menganalisis dokumen.';
      res.status(502).json({
        error: `Analisis dokumen otomatis gagal: ${message}`,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server Administrasi Sekolah Interaktif berjalan di http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Gagal menjalankan server:', err);
  process.exit(1);
});
