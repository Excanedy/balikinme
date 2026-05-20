const express = require('express');
const mysql = require('mysql2/promise');
const path = require('path');
const nodemailer = require('nodemailer');
require('dotenv').config();

const app = express();

// ==========================================
// KONSOLIDASI MIDDLEWARE & ASSET STATIS
// ==========================================
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Menyambungkan folder public (tempat index.html, style.css, dll)
app.use(express.static(path.join(__dirname, 'public')));

// ==========================================
// 1. MANAJEMEN KONEKSI DATABASE (SERVERLESS OPTIMIZED)
// ==========================================
let dbPool;

const getDatabaseConnection = () => {
    if (!dbPool) {
        // Validasi dini variabel lingkungan agar tidak silent crash
        if (!process.env.DB_HOST || !process.env.DB_USER || !process.env.DB_PASSWORD || !process.env.DB_NAME) {
            throw new Error("Missing critical Database Environment Variables in Vercel Settings!");
        }

        dbPool = mysql.createPool({
            host: process.env.DB_HOST,
            user: process.env.DB_USER,
            password: process.env.DB_PASSWORD,
            database: process.env.DB_NAME,
            port: parseInt(process.env.DB_PORT, 10) || 3306,
            waitForConnections: true,
            connectionLimit: 4, // Batas ideal untuk menahan cold start serverless
            queueLimit: 0,
            ssl: {
                rejectUnauthorized: false // Wajib diaktifkan untuk cluster cloud Aiven
            },
            connectTimeout: 10000 // Timeout 10 detik jika jaringan cloud terhambat
        });
    }
    return dbPool;
};

// ==========================================
// 2. SISTEM TRANSPORTASI EMAIL (NODEMAILER)
// ==========================================
const mailTransporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: 'balikinme@gmail.com',         // Email operasional terpasang langsung
        pass: 'ekfzgamvwrfzrwmo'             // App Password terpasang langsung
    }
});

// ==========================================
// 3. JALUR API & PENANGANAN EROR GRANULAR
// ==========================================

// PASTIKAN STRUKTUR BARIS 64 SEPERTI INI (Tidak ada tanda '...' atau '=> {' ganda di ujung)
app.post('/api/laporkan', async (req, res) => {
    try {
        const { nama_barang, deskripsi, lokasi, kontak_pemilik, tipe_laporan } = req.body;
        
        // Di sini kode query INSERT INTO database kamu
        const query = `INSERT INTO laporan_barang (nama_barang, deskripsi, lokasi, kontak_pemilik, tipe_laporan) VALUES (?, ?, ?, ?, ?)`;
        
        db.query(query, [nama_barang, deskripsi, lokasi, kontak_pemilik, tipe_laporan], (err, result) => {
            if (err) {
                console.error(err);
                return res.status(500).json({ error: err.message });
            }
            res.status(200).json({ message: "Data berhasil disimpan!", id: result.insertId });
        });

    } catch (error) {
        res.status(500).json({ error: error.message });
    }
}); // Penutup rute harus rapi seperti ini

    try {
        const pool = getDatabaseConnection();
        const sqlQuery = 'INSERT INTO laporan (nama_barang, deskripsi, lokasi, kontak_pemilik, tipe_laporan) VALUES (?, ?, ?, ?, ?)';
        
        const [executionResult] = await pool.execute(sqlQuery, [
            nama_barang,
            deskripsi || null,
            lokasi,
            kontak_pemilik,
            tipe_laporan
        ]);

        return res.status(201).json({
            success: true,
            message: 'Laporan berhasil disimpan ke database!',
            data: { entryId: executionResult.insertId }
        });

    } catch (dbError) {
        console.error('❌ [Database Exception Error]:', dbError.stack || dbError.message);
        
        return res.status(500).json({
            success: false,
            message: 'Gagal berinteraksi dengan database server.',
            error: process.env.NODE_ENV === 'production' ? 'Internal server fault.' : dbError.message
        });
    }
});

// Endpoint: Mengirim notifikasi email otomatis lewat SMTP Relay Gmail
app.post('/api/kirim-email', async (req, res) => {
    const { email_tujuan, subjek, pesan } = req.body;

    // Validasi payload parameter email
    if (!email_tujuan || !subjek || !pesan) {
        return res.status(400).json({
            success: false,
            message: 'Gagal memproses: Parameter email_tujuan, subjek, dan pesan wajib disertakan.'
        });
    }

    const mailOptions = {
        from: '"Balikin.me System" <balikinme@gmail.com>',
        to: email_tujuan,
        subject: subjek,
        text: pesan
    };

    try {
        await mailTransporter.sendMail(mailOptions);

        return res.status(200).json({
            success: true,
            message: 'Email notifikasi berhasil dilempar ke server tujuan.'
        });

    } catch (smtpError) {
        console.error('❌ [SMTP Gateway Exception Error]:', smtpError.stack || smtpError.message);
        
        return res.status(500).json({
            success: false,
            message: 'Gagal memproses pengiriman email via SMTP.',
            error: process.env.NODE_ENV === 'production' ? 'Mail delivery failed.' : smtpError.message
        });
    }
});

// Wildcard Route: Menyajikan antarmuka file HTML jika user mengakses rute acak
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ==========================================
// 4. MANAGEMENT PORT (BYPASS UNTUK VERCEL PRODUCTION)
// ==========================================
if (process.env.NODE_ENV !== 'production') {
    const LOCAL_PORT = process.env.PORT || 3000;
    app.listen(LOCAL_PORT, () => {
        console.log(`🚀 Lingkungan sandbox lokal menyala di http://localhost:${LOCAL_PORT}`);
    });
}

// EKSPOR UTAMA: Wajib diekspor sebagai fungsi agar bisa dibungkus oleh Vercel Serverless Architecture
module.exports = app;
