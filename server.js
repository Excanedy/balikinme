const express = require('express');
const mysql = require('mysql2/promise');
const path = require('path');
const nodemailer = require('nodemailer');
require('dotenv').config();

const app = express();

// Middleware parsing incoming request body
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Serve static UI assets from the public directory
app.use(express.static(path.join(__dirname, 'public')));

// ==========================================
// 1. DATABASE CONNECTION MANAGEMENT (OPTIMIZED FOR SERVERLESS ENVIRONMENT)
// ==========================================
// Reusing a single pool instance across multiple invocations when the serverless container stays warm.
let dbPool;

const getDatabaseConnection = () => {
    if (!dbPool) {
        // Core environment variable validation to intercept connection crashes early
        const requiredEnvVars = ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME'];
        const missingVars = requiredEnvVars.filter(envVar => !process.env[envVar]);

        if (missingVars.length > 0) {
            throw new Error(`Critical deployment failure: Missing required database configuration environment variables (${missingVars.join(', ')}).`);
        }

        dbPool = mysql.createPool({
            host: process.env.DB_HOST,
            user: process.env.DB_USER,
            password: process.env.DB_PASSWORD,
            database: process.env.DB_NAME,
            port: parseInt(process.env.DB_PORT, 10) || 3306,
            waitForConnections: true,
            connectionLimit: 4, // Low ceiling to avoid exhausting cloud connection thresholds on fast concurrent cold starts
            queueLimit: 0,
            ssl: {
                rejectUnauthorized: false // Required configuration alignment for remote relational databases like Aiven
            },
            connectTimeout: 12000 // Graceful 12-second execution timeout before network route failure
        });
    }
    return dbPool;
};

// ==========================================
// 2. STABLE MAIL DELIVERY ARCHITECTURE (NODEMAILER)
// ==========================================
const mailTransporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: 'balikinme@gmail.com',
        pass: 'ekfzgamvwrfzrwmo'
    }
});

// ==========================================
// 3. API ENDPOINTS & GRANULAR EXCEPTION HANDLING
// ==========================================

// Endpoint: Process and persist lost/found item log entries
app.post('/api/laporkan', async (req, res) => {
    const { nama_barang, deskripsi, lokasi, kontak_pemilik, tipe_laporan } = req.body;

    // Schema Validation Guard
    if (!nama_barang || !lokasi || !kontak_pemilik || !tipe_laporan) {
        return res.status(400).json({
            success: false,
            message: 'Bad Request: Required transactional arguments missing (nama_barang, lokasi, kontak_pemilik, and tipe_laporan are mandatory).'
        });
    }

    try {
        const poolInstance = getDatabaseConnection();
        const sqlStatement = 'INSERT INTO laporan (nama_barang, deskripsi, lokasi, kontak_pemilik, tipe_laporan) VALUES (?, ?, ?, ?, ?)';
        
        const [executionResult] = await poolInstance.execute(sqlStatement, [
            nama_barang, 
            deskripsi || null, 
            lokasi, 
            kontak_pemilik, 
            tipe_laporan
        ]);

        return res.status(201).json({
            success: true,
            message: 'Transaction persistent: Record inserted and indexed successfully.',
            data: { entryId: executionResult.insertId }
        });

    } catch (dbError) {
        console.error('❌ [Database Engine Exception]:', dbError.stack || dbError.message);
        
        // Obfuscate strict runtime exceptions from the final surface client in staging/production contexts
        return res.status(500).json({
            success: false,
            message: 'Internal Database Interface Failure: Transaction state aborted.',
            error: process.env.NODE_ENV === 'production' ? 'Internal transaction pipeline fault.' : dbError.message
        });
    }
});

// Endpoint: Dispatch atomic notification templates via SMTP
app.post('/api/kirim-email', async (req, res) => {
    const { email_tujuan, subjek, pesan } = req.body;

    // Contract Validation Guard
    if (!email_tujuan || !subjek || !pesan) {
        return res.status(400).json({
            success: false,
            message: 'Bad Request: Required mail configuration arguments missing (email_tujuan, subjek, and pesan are mandatory).'
        });
    }

    const contextualMailPayload = {
        from: '"Balikin.me System" <balikinme@gmail.com>',
        to: email_tujuan,
        subject: subjek,
        text: pesan
    };

    try {
        await mailTransporter.sendMail(contextualMailPayload);

        return res.status(200).json({
            success: true,
            message: 'Transport operation acknowledged: Message successfully accepted by SMTP server relay.'
        });

    } catch (smtpError) {
        console.error('❌ [SMTP Relay Gateway Exception]:', smtpError.stack || smtpError.message);
        
        return res.status(500).json({
            success: false,
            message: 'Internal Mail Layer Failure: Message state dropped.',
            error: process.env.NODE_ENV === 'production' ? 'Mail dispatch failure.' : smtpError.message
        });
    }
});

// Catch-All Wildcard Handler for Single Page Application client-side routing structures
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ==========================================
// 4. EMBEDDED APPLICATION RUNTIME LISTENER
// ==========================================
// Explicit conditional verification avoiding active long-lived process configurations inside automated Serverless workflows.
if (process.env.NODE_ENV !== 'production') {
    const LOCAL_RUN_PORT = process.env.PORT || 3000;
    app.listen(LOCAL_RUN_PORT, () => {
        console.log(`🚀 Dedicated sandbox execution context live at http://localhost:${LOCAL_RUN_PORT}`);
    });
}

// Module export registration structure matching serverless functional routing demands natively
module.exports = app;
