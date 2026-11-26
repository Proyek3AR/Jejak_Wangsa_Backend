require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const crypto = require('crypto');
const db = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Helper Enkripsi & Verifikasi Password
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, key] = stored.split(':');
  const hashBuffer = crypto.scryptSync(password, salt, 64);
  const keyBuffer = Buffer.from(key, 'hex');
  return crypto.timingSafeEqual(hashBuffer, keyBuffer);
}

// 1A. DAFTAR AKUN GURU BARU
app.post('/api/register', (req, res) => {
  const { name, school, username, password } = req.body;
  if (!name || !school || !username || !password) {
    return res.status(400).json({ status: 'error', message: 'Semua kolom wajib diisi!' });
  }
  if (password.length < 6) {
    return res.status(400).json({ status: 'error', message: 'Kata sandi minimal 6 karakter!' });
  }

  const hashed = hashPassword(password);
  const sql = `INSERT INTO users (name, school, username, password) VALUES (?, ?, ?, ?)`;
  db.run(sql, [name.trim(), school.trim(), username.trim().toLowerCase(), hashed], function (err) {
    if (err) {
      if (err.message.includes('UNIQUE')) {
        return res.status(400).json({ status: 'error', message: 'Username sudah dipakai, pilih yang lain.' });
      }
      return res.status(500).json({ status: 'error', message: err.message });
    }
    res.json({ status: 'success', message: 'Akun guru berhasil dibuat! Silakan masuk.' });
  });
});

// 1B. LOGIN GURU
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  const cleanUser = (username || '').trim().toLowerCase();

  db.get(
    `SELECT id, username, password, name, school FROM users WHERE username = ?`,
    [cleanUser],
    (err, user) => {
      if (err) return res.status(500).json({ status: 'error', message: err.message });

      // Cek 1: Jika username belum ada di database
      if (!user) {
        return res.status(404).json({
          status: 'error',
          code: 'USER_NOT_FOUND',
          message: `Username "${cleanUser}" belum terdaftar di database.`
        });
      }

      // Cek 2: Jika username ada, tapi kata sandi salah
      if (!verifyPassword(password, user.password)) {
        return res.status(401).json({
          status: 'error',
          code: 'WRONG_PASSWORD',
          message: 'Kata sandi yang Anda masukkan salah.'
        });
      }

      res.json({
        status: 'success',
        user: { id: user.id, username: user.username, name: user.name, school: user.school }
      });
    }
  );
});

// 2. API UNTUK APLIKASI GODOT
app.get('/api/quiz/random', (req, res) => {
  const limit = parseInt(req.query.limit) || 10;
  db.all(`SELECT * FROM questions ORDER BY RANDOM() LIMIT ?`, [limit], (err, rows) => {
    if (err) return res.status(500).json({ status: 'error', message: err.message });
    res.json({ status: 'success', data: rows });
  });
});

app.post('/api/quiz/submit', (req, res) => {
  const { student_name, student_class, score, total_questions } = req.body;
  const sql = `INSERT INTO scores (student_name, student_class, score, total_questions) VALUES (?, ?, ?, ?)`;
  db.run(sql, [student_name, student_class, score, total_questions], function (err) {
    if (err) return res.status(500).json({ status: 'error', message: err.message });
    res.json({ status: 'success', id: this.lastID, message: 'Nilai berhasil disimpan' });
  });
});

async function askGemini(question, prasasti) {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY belum diisi di file .env');
  }

  const prompt = `Kamu adalah pemandu sejarah ahli untuk aplikasi edukasi 'Jejak Wangsa' (materi Sejarah Kerajaan Hindu-Buddha di Jawa Barat: Tarumanagara & Candi Cangkuang).
  Konteks artefak: ${prasasti || 'Sejarah Hindu-Buddha Jawa Barat'}.
  Jawab pertanyaan siswa ini dengan bahasa Indonesia yang ramah, akurat secara historis, dan ringkas (maksimal 2 paragraf): "${question}"`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${process.env.GEMINI_API_KEY.trim()}`;
  const maxRetries = 3;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
    });

    const data = await response.json();

    if (response.ok && !data.error) {
      return data.candidates?.[0]?.content?.parts?.[0]?.text || 'AI tidak mengembalikan teks jawaban.';
    }

    const errMsg = data.error?.message || '';
    const isTemporaryBusy =
      response.status === 503 ||
      response.status === 429 ||
      errMsg.toLowerCase().includes('high demand');

    if (isTemporaryBusy && attempt < maxRetries) {
      console.warn(`Gemini sedang sibuk (percobaan ${attempt}/${maxRetries}), mencoba ulang...`);
      await new Promise((resolve) => setTimeout(resolve, 1500));
      continue;
    }

    console.error('Detail Error Gemini API:', JSON.stringify(data, null, 2));
    if (isTemporaryBusy) {
      throw new Error('Server AI sedang sibuk sementara. Silakan klik Tanya lagi beberapa detik lagi.');
    }
    throw new Error(errMsg || 'Gemini API mengembalikan error.');
  }
}

app.get('/api/ai/ask', async (req, res) => {
  const { question, prasasti } = req.query;
  if (!question) return res.status(400).json({ status: 'error', message: 'Pertanyaan tidak boleh kosong' });
  try {
    const answer = await askGemini(question, prasasti);
    res.json({ status: 'success', answer });
  } catch (error) {
  console.error('Error /api/ai/ask:', error.message);
  res.status(500).json({ status: 'error', message: error.message });
  } 
});

app.post('/api/ai/ask', async (req, res) => {
  const { question, context_prasasti } = req.body;
  if (!question) return res.status(400).json({ status: 'error', message: 'Pertanyaan tidak boleh kosong' });
  try {
    const answer = await askGemini(question, context_prasasti);
    res.json({ status: 'success', answer });
 } catch (error) {
  console.error('Error /api/ai/ask:', error.message);
  res.status(500).json({ status: 'error', message: error.message });
 }
});

// 3. API CRUD BANK SOAL & REKAP NILAI GURU
app.get('/api/questions', (req, res) => {
  db.all(`SELECT * FROM questions ORDER BY id DESC`, [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.post('/api/questions', (req, res) => {
  const { question_text, option_a, option_b, option_c, option_d, correct_answer, category, difficulty, explanation, hint } = req.body;
  const sql = `INSERT INTO questions (question_text, option_a, option_b, option_c, option_d, correct_answer, category, difficulty, explanation, hint) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
  db.run(sql, [question_text, option_a, option_b, option_c, option_d, correct_answer, category || 'Tarumanagara', difficulty || 'Mudah', explanation || '', hint || ''], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ status: 'success', id: this.lastID });
  });
});

app.put('/api/questions/:id', (req, res) => {
  const { question_text, option_a, option_b, option_c, option_d, correct_answer, category, difficulty, explanation, hint } = req.body;
  const sql = `UPDATE questions SET question_text=?, option_a=?, option_b=?, option_c=?, option_d=?, correct_answer=?, category=?, difficulty=?, explanation=?, hint=? WHERE id=?`;
  db.run(sql, [question_text, option_a, option_b, option_c, option_d, correct_answer, category, difficulty, explanation, hint, req.params.id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ status: 'success', updated: this.changes });
  });
});

app.delete('/api/questions/:id', (req, res) => {
  db.run(`DELETE FROM questions WHERE id = ?`, [req.params.id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ status: 'success', deleted: this.changes });
  });
});

app.get('/api/scores', (req, res) => {
  db.all(`SELECT * FROM scores ORDER BY created_at DESC`, [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.delete('/api/scores/:id', (req, res) => {
  db.run(`DELETE FROM scores WHERE id = ?`, [req.params.id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ status: 'success', deleted: this.changes });
  });
});

app.listen(PORT, () => {
  console.log(`Server Jejak Wangsa berjalan di http://localhost:${PORT}`);
});