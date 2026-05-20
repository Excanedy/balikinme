const express = require('express');
const path = require('path');
const nodemailer = require('nodemailer');
const mysql = require('mysql2');

const app = express();

// Mengatur port dinamis (otomatis menyesuaikan saat di internet / localhost)
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static('public'));

// ==========================================
// KONEKSI DATABASE (OTOMATIS DETEKSI CLOUD/LOKAL)
// ==========================================
const db = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'balikin_db',
    port: process.env.DB_PORT || 3306,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
}).promise();

// ==========================================
// KONFIGURASI PENGIRIM EMAIL (NODEMAILER)
// ==========================================
const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true, 
    auth: {
        user: 'balikinme@gmail.com',     
        pass: 'ekfzgamvwrfzrwmo' // <-- Pastikan ini pakai App Password terbaru kamu
    }
});

// ==========================================
// RUTE 1: MENDAFTARKAN BARANG BARU
// ==========================================
app.post('/api/register-item', async (req, res) => {
    const { itemName, ownerEmail } = req.body;
    
    if (!itemName || !ownerEmail) {
        return res.status(400).json({ success: false, message: 'Data tidak lengkap' });
    }

    // Generate ID unik untuk QR Code
    const qrId = 'BALIKIN-' + Math.random().toString(36).substr(2, 9).toUpperCase();

    try {
        // Simpan ke tabel MySQL
        const query = 'INSERT INTO items (qr_id, item_name, owner_email) VALUES (?, ?, ?)';
        await db.execute(query, [qrId, itemName, ownerEmail]);

        // URL QR otomatis menyesuaikan domain internet atau localhost secara dinamis
        const protocol = req.secure ? 'https' : 'http';
        const scanUrl = `${protocol}://${req.headers.host}/scan.html?id=${qrId}`;
        
        res.json({ success: true, qrId: qrId, scanUrl: scanUrl });
    } catch (error) {
        console.error("Error MySQL Register:", error);
        res.status(500).json({ success: false, message: 'Gagal menyimpan data barang.' });
    }
});

// ==========================================
// RUTE 2: AMBIL DATA BARANG SAAT QR SCAN
// ==========================================
app.get('/api/item/:id', async (req, res) => {
    try {
        const query = 'SELECT item_name FROM items WHERE qr_id = ?';
        const [rows] = await db.execute(query, [req.params.id]);

        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Barang tidak terdaftar' });
        }

        res.json({ success: true, itemName: rows[0].item_name });
    } catch (error) {
        console.error("Error MySQL Fetch Item:", error);
        res.status(500).json({ success: false, message: 'Gagal mengambil data barang.' });
    }
});

// ==========================================
// RUTE 3: KIRIM EMAIL NOTIFIKASI KE PEMILIK
// ==========================================
app.post('/api/notify-owner', async (req, res) => {
    const { qrId, messageFromFinder } = req.body;

    try {
        // Ambil info pemilik berdasarkan QR ID
        const query = 'SELECT item_name, owner_email FROM items WHERE qr_id = ?';
        const [rows] = await db.execute(query, [qrId]);

        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Sistem Gagal Memverifikasi ID' });
        }

        const item = rows[0];

        // Tampilan log cadangan di terminal server
        console.log(`\n📬 === [NOTIFIKASI BALIKIN.ME MASUK] ===`);
        console.log(`Kepada Pemilik : ${item.owner_email}`);
        console.log(`Nama Barang    : ${item.item_name} (${qrId})`);
        console.log(`Pesan Penemu   : "${messageFromFinder}"`);
        console.log(`=========================================\n`);

        const mailOptions = {
            from: '"Sistem Balikin.me" <balikinme@gmail.com>', 
            to: item.owner_email, 
            subject: `🚨 Kabar Baik! ${item.item_name} Kamu Menemukan Titik Terang!`,
            html: `
                <div style="font-family: sans-serif; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px; max-width: 500px; margin: 0 auto;">
                    <h2 style="color: #059669; margin-top: 0;">Halo Pemilik ${item.item_name},</h2>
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

        // Eksekusi kirim email
        transporter.sendMail(mailOptions, (error, info) => {
            if (error) {
                console.error("Detail Error Nodemailer:", error);
                return res.status(500).json({ success: false, message: 'Gagal mengirimkan email ke pemilik.' });
            }
            res.json({ success: true, message: 'Pesan aman berhasil dikirim ke email pemilik!' });
        });

    } catch (error) {
        console.error("Error MySQL Notify Owner:", error);
        res.status(500).json({ success: false, message: 'Gagal memproses notifikasi.' });
    }
});

// Menjalankan server aplikasi
app.listen(PORT, () => {
    console.log(`Sistem Balikin.me aktif di port ${PORT}`);
});