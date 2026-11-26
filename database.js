const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const crypto = require('crypto');

const dbPath = path.resolve(__dirname, 'jejak_wangsa.db');
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Gagal koneksi SQLite:', err.message);
  } else {
    console.log('Terhubung ke database SQLite (jejak_wangsa.db)');
  }
});

// Fungsi enkripsi password
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

db.serialize(() => {
  // 1. Tabel Guru
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    name TEXT NOT NULL,
    school TEXT NOT NULL
  )`);

  // 2. Tabel Bank Soal
  db.run(`CREATE TABLE IF NOT EXISTS questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    question_text TEXT NOT NULL,
    option_a TEXT NOT NULL,
    option_b TEXT NOT NULL,
    option_c TEXT NOT NULL,
    option_d TEXT NOT NULL,
    correct_answer TEXT NOT NULL,
    category TEXT DEFAULT 'Tarumanagara',
    difficulty TEXT DEFAULT 'Mudah',
    explanation TEXT DEFAULT '',
    hint TEXT DEFAULT ''
  )`);

  // 3. Tabel Rekap Nilai Siswa
  db.run(`CREATE TABLE IF NOT EXISTS scores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_name TEXT NOT NULL,
    student_class TEXT NOT NULL,
    score INTEGER NOT NULL,
    total_questions INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Akun cadangan awal (password terenkripsi) jika tabel users masih kosong
  db.get(`SELECT COUNT(*) AS count FROM users`, (err, row) => {
    if (!err && row.count === 0) {
      const defaultPass = hashPassword('guru123');
      db.run(
        `INSERT INTO users (username, password, name, school) VALUES (?, ?, ?, ?)`,
        ['guru', defaultPass, 'Jusmadewi, S.Pd.', 'MAN 3 Pesisir Selatan']
      );
    }
  });

  // 3 Soal Contoh Awal
  db.get(`SELECT COUNT(*) AS count FROM questions`, (err, row) => {
    if (!err && row.count === 0) {
      const stmt = db.prepare(`INSERT INTO questions 
        (question_text, option_a, option_b, option_c, option_d, correct_answer, category, difficulty, explanation, hint) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

      stmt.run(
        'Candi Cangkuang merupakan peninggalan bersejarah di Jawa Barat yang memadukan unsur kebudayaan Hindu dan Islam. Di manakah lokasi candi ini berada?',
        'Pulau Situ Cangkuang, Leles, Garut',
        'Kepulauan Seribu, Jakarta',
        'Ciampea, Kabupaten Bogor',
        'Tugu, Jakarta Utara',
        'A', 'Candi Cangkuang', 'Mudah',
        'Candi Cangkuang terletak di Kampung Pulo, di tengah Situ Cangkuang, Kecamatan Leles, Kabupaten Garut, Jawa Barat.',
        'Ingat nama danau (situ) yang sama dengan nama candinya.'
      );

      stmt.run(
        'Pada Prasasti Ciaruteun terdapat pahatan sepasang telapak kaki Raja Purnawarman yang diibaratkan sebagai telapak kaki dewa pelindung dunia, yaitu...',
        'Dewa Siwa',
        'Dewa Brahma',
        'Dewa Wisnu',
        'Dewa Indra',
        'C', 'Prasasti Ciaruteun', 'Sedang',
        'Dalam aksara Pallawa berbahasa Sanskerta, telapak kaki Raja Purnawarman disamakan dengan telapak kaki Dewa Wisnu (visnor-iva padadvayam).',
        'Dewa ini dikenal sebagai pemelihara dan pelindung alam semesta dalam Trimurti.'
      );

      stmt.run(
        'Prasasti Tugu mencatat penggalian Sungai Candrabhaga dan Sungai Gomati sepanjang 6.122 tumbak (±11–12 km) pada masa Raja Purnawarman. Apa tujuan utama proyek tersebut bagi masyarakat Tarumanagara?',
        'Sebagai benteng pertahanan laut dari serangan luar',
        'Mitigasi banjir dan sistem irigasi pertanian rakyat',
        'Jalur pelayaran kapal dagang antar benua',
        'Batas wilayah resmi dengan Kerajaan Sriwijaya',
        'B', 'Prasasti Tugu', 'Analisis HOTS',
        'Penggalian sungai tersebut bertujuan mengatasi banjir musiman sekaligus mengairi lahan pertanian agar kesejahteraan rakyat meningkat.',
        'Perhatikan dampak ekologis dan ekonomis dari pembuatan saluran air bagi kerajaan agraris.'
      );

      stmt.finalize();
    }
  });
});

module.exports = db;