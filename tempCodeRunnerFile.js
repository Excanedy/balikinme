const express = require('express');
const path = require('path');
const nodemailer = require('nodemailer');

const app = express();
const PORT = 3000;

app.use(express.json());
app.use(express.static('public'));

// ==========================================
// CONFIGURATION NODEMAILER (EMAIL SENDER)
// ==========================================
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: 'balikinme@gmail.com',     // GANTI dengan Gmail kamu
        pass: 'rjicbecmraekgeth'       // GANTI dengan 16 digit App Password dari Google
    }
});

// Database sementara menggunakan Memory Array
let itemsDatabase = [];

// ==========================================
// rute 1: MENDAFTARKAN BARANG (GENERATOR)
// ==========================================
app.post('/api/register-item', (req, res) => {
    const { itemName, ownerEmail } = req.body;
    
    if (!itemName || !ownerEmail) {
        return res.status(400).json({ success: false, message: 'Data tidak lengkap' });
    }

    // Buat ID Unik Balikin.me
    const qrId = 'BALIKIN-' + Math.random().toString(36).substr(2, 9).toUpperCase();

    const newItem = {
        qrId: qrId,
        itemName: itemName,
        ownerEmail: ownerEmail,
        createdAt: new Date()
    };

    itemsDatabase.push(newItem);
    
    const scanUrl = `http://localhost:${PORT}/scan.html?id=${qrId}`;
    res.json({ success: true, qrId: qrId, scanUrl: scanUrl });
});

// ==========================================
// rute 2: MENGAMBIL DETAIL BARANG UNTUK SCAN
// ==========================================
app.get('/api/item/:id', (req, res) => {
    const item = itemsDatabase.find(i => i.qrId === req.params.id);
    
    if (!item) {
        return res.status(404).json({ success: false, message: 'Barang tidak terdaftar' });
    }

    // Proteksi data: hanya kirim nama barang, sembunyikan email pemilik!
    res.json({ success: true, itemName: item.itemName });
});

// ==========================================
// rute 3: HUBUNGI PEMILIK (KIRIM EMAIL NYATA)
// ==========================================
app.post('/api/notify-owner', (req, res) => {
    const { qrId, messageFromFinder } = req.body;
    const item = itemsDatabase.find(i => i.qrId === qrId);

    if (!item) {
        return res.status(404).json({ success: false, message: 'Sistem Gagal Memverifikasi ID' });
    }

    // Tampilan log cadangan di terminal server kamu
    console.log(`\n📬 === [NOTIFIKASI BALIKIN.ME MASUK] ===`);
    console.log(`Kepada Pemilik : ${item.ownerEmail}`);
    console.log(`Nama Barang    : ${item.itemName} (${qrId})`);
    console.log(`Pesan Penemu   : "${messageFromFinder}"`);
    console.log(`=========================================\n`);

    // Konfigurasi pesan email nyata
    const mailOptions = {
        from: '"Balikin.me 🟢" <balikinme@gmail.com>', // Sesuaikan dengan user auth di atas
        to: item.ownerEmail, // Email pemilik barang yang tersimpan di memori
        subject: `🚨 Kabar Baik! ${item.itemName} Kamu Menemukan Titik Terang!`,
        html: `
            <div style="font-family: sans-serif; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px; max-width: 500px; margin: 0 auto;">
                <h2 style="color: #059669; margin-top: 0;">Halo Pemilik ${item.itemName},</h2>
                <p style="color: #334155;">Seseorang telah memindai kode QR barang hilangmu dan meninggalkan pesan aman untukmu:</p>
                <blockquote style="background: #f8fafc; padding: 15px; border-left: 4px solid #059669; font-style: italic; border-radius: 4px; color: #0f172a; margin: 15px 0;">
                    "${messageFromFinder}"
                </blockquote>
                <p style="font-size: 13px; color: #64748b; margin-top: 20px; line-height: 1.5;">
                    Silakan hubungi kontak penemu jika mereka mencantumkannya pada pesan di atas. Tetap waspada terhadap segala bentuk penipuan ya!
                </p>
                <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;">
                <p style="font-size: 11px; color: #94a3b8; text-align: center; margin: 0;">Layanan ini otomatis dikirim oleh Balikin.me</p>
            </div>
        `
    };

    // Eksekusi pengiriman email lewat Google SMTP
    transporter.sendMail(mailOptions, (error, info) => {
        if (error) {
            console.error("Detail Error Nodemailer:", error);
            return res.status(500).json({ success: false, message: 'Gagal mengirimkan email ke pemilik.' });
        }
        res.json({ success: true, message: 'Pesan aman berhasil dikirim ke email pemilik!' });
    });
});

app.listen(PORT, () => {
    console.log(`Sistem Balikin.me aktif di http://localhost:${PORT}`);
});