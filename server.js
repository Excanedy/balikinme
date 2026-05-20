const express = require('express');
const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config();
const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

let dbPool;
const getPool = () => {
    if (!dbPool) dbPool = mysql.createPool({ host: process.env.DB_HOST, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME, ssl: { rejectUnauthorized: false } });
    return dbPool;
};

app.post('/api/laporkan', async (req, res) => {
    const [result] = await getPool().execute('INSERT INTO laporan_barang (nama_barang, kontak_pemilik) VALUES (?, ?)', [req.body.nama_barang, req.body.kontak_pemilik]);
    res.json({ success: true, data: { entryId: result.insertId } });
});

app.get('/api/barang/:id', async (req, res) => {
    const [rows] = await getPool().execute('SELECT * FROM laporan_barang WHERE id = ?', [req.params.id]);
    rows.length ? res.json({ success: true, data: rows[0] }) : res.status(404).json({ success: false });
});

app.get(/^(?!\/api).*$/, (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

const PORT = process.env.PORT || 3000;
if (process.env.NODE_ENV !== 'production') app.listen(PORT);
module.exports = app;
