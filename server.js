const express = require('express');
const mysql = require('mysql2');
const path = require('path');
const nodemailer = require('nodemailer');
require('dotenv').config();

const app = express();

// Middleware wajib untuk membaca data dari form input dan JSON
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Menghubungkan folder 'public' (Tempat file index.html, scan.html, style.css, dll)
app.use(express.static(path.join(__dirname, 'public')));

// ==========================================
// 1. KONFIGURASI DATABASE MYSQL AIVEN
// ==========================================
const pool = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 3306,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    ssl: {
        rejectUnauthorized: false // WAJIB AKTIF: Biar gak diblokir sama sistem keamanan cloud Aiven
    }
});

// Tes koneksi database di background
pool.getConnection((err, connection) => {
    if (err) {
        console.error('❌ Gagal menyambung ke MySQL Aiven:', err.message);
    } else {
        console.log('✅ Koneksi aman ke MySQL Aiven Berhasil!');
        connection.release();
    }
});

// ==========================================
// 2. KONFIGURASI PENGIRIM EMAIL (NODEMAILER)
// ==========================================
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: 'balikinme@gmail.com',         // Email kamu langsung terpasang
        pass: 'ekfzgamvwrfzrwmo'             // App Password kamu langsung terpasang
    }
});

// ==========================================
// 3. JALUR API (ENDPOINT FITUR APLIKASI)
// ==========================================

// Endpoint jika ada yang input data barang hilang / ketemu
app.post('/api/laporkan', (req, res) => {
    const { nama_barang, deskripsi, lokasi, kontak_pemilik, tipe_laporan } = req.body;
    
    const query = 'INSERT INTO laporan (nama_barang, deskripsi, lokasi, kontak_pemilik, tipe_laporan) VALUES (?, ?, ?, ?, ?)';
    pool.query(query, [nama_barang, deskripsi, lokasi, kontak_pemilik, tipe_laporan], (err, result) => {
        if (err) {
            console.error(err);
            return res.status(500).json({ success: false, message: 'Gagal menyimpan data ke database.' });
        }
        res.json({ success: true, message: 'Laporan berhasil disimpan!' });
    });
});

// Endpoint Fitur KIRIM EMAIL Notifikasi otomatis
app.post('/api/kirim-email', (req, res) => {
    const { email_tujuan, subjek, pesan } = req.body;

    const mailOptions = {
        from: 'balikinme@gmail.com',
        to: email_tujuan,
        subject: subjek,
        text: pesan
    };

    transporter.sendMail(mailOptions, (err, info) => {
        if (err) {
            console.error(err);
            return res.status(500).json({ success: false, message: 'Gagal mengirim email notifikasi.' });
        }
        res.json({ success: true, message: 'Email notifikasi berhasil dikirim!' });
    });
});

// Jalur Cadangan: Jika user mengakses URL langsung, arahkan ke halaman utama aplikasi
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ==========================================
// 4. MANAGEMENT PORT (BYPASS UNTUK VERCEL)
// ==========================================
if (process.env.NODE_ENV !== 'production') {
    const PORT = process.env.PORT || 3000;
    app.listen(PORT, () => {
        console.log(`🚀 Server lokal berjalan lancar di http://localhost:${PORT}`);
    });
}

// WAJIB UNTUK VERCEL: Mengekspor aplikasi agar seluruh fitur di atas bisa berjalan sebagai Serverless
module.exports = app;
