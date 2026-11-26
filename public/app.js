let allQuestions = [];
let allScores = [];

// Inisialisasi ikon Lucide & cek sesi login
document.addEventListener('DOMContentLoaded', () => {
  lucide.createIcons();
  const savedUser = localStorage.getItem('jw_teacher');
  if (savedUser) {
    showDashboard(JSON.parse(savedUser));
  }
});

// ================= NOTIFIKASI TOAST =================
function showToast(message, type = 'success') {
  const toast = document.getElementById('toast');
  toast.className = `fixed top-5 right-5 z-50 flex items-center gap-3 px-5 py-3.5 rounded-2xl shadow-xl border text-sm font-semibold fade-in ${
    type === 'success'
      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
      : 'bg-red-50 border-red-200 text-red-700'
  }`;
  toast.innerHTML = `<i data-lucide="${type === 'success' ? 'check-circle-2' : 'alert-circle'}" class="w-4 h-4"></i><span>${message}</span>`;
  toast.classList.remove('hidden');
  lucide.createIcons();
  setTimeout(() => toast.classList.add('hidden'), 3000);
}

function hideLoginAlert() {
  document.getElementById('login-alert').classList.add('hidden');
}

function goToRegisterWithUsername(username) {
  hideLoginAlert();
  toggleAuthMode('register');
  document.getElementById('reg-username').value = username;
  document.getElementById('reg-name').focus();
}

document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  hideLoginAlert();

  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value;
  const alertBox = document.getElementById('login-alert');
  const alertContent = document.getElementById('login-alert-content');

  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();

    if (data.status === 'success') {
      localStorage.setItem('jw_teacher', JSON.stringify(data.user));
      showDashboard(data.user);
      showToast('Berhasil masuk ke Portal Guru!');
    } else if (data.code === 'USER_NOT_FOUND') {
      alertContent.innerHTML = `
        <p class="font-bold">Akun belum terdaftar!</p>
        <p class="mt-0.5 text-red-600/90">Username <b>"${escapeHTML(username)}"</b> tidak ditemukan. 
          <button type="button" onclick="goToRegisterWithUsername('${escapeHTML(username)}')" class="underline font-extrabold text-terracotta hover:text-orange-700 ml-1">
            Daftar sekarang →
          </button>
        </p>
      `;
      alertBox.classList.remove('hidden');
      lucide.createIcons();
    } else {
      alertContent.innerHTML = `<p class="font-bold">${escapeHTML(data.message || 'Login gagal')}</p>`;
      alertBox.classList.remove('hidden');
      lucide.createIcons();
    }
  } catch (err) {
    showToast('Gagal terhubung ke server backend', 'error');
  }
});

function showDashboard(user) {
  document.getElementById('login-view').classList.add('hidden');
  document.getElementById('dashboard-view').classList.remove('hidden');
  document.getElementById('teacher-name').textContent = user.name;
  document.getElementById('teacher-school').textContent = user.school;
  loadAllData();
}

function logout() {
  localStorage.removeItem('jw_teacher');
  document.getElementById('dashboard-view').classList.add('hidden');
  document.getElementById('login-view').classList.remove('hidden');
  showToast('Anda telah keluar dari Portal Guru');
}

// ================= NAVIGASI TAB =================
function switchTab(tabName) {
  document.querySelectorAll('.tab-content').forEach((el) => el.classList.add('hidden'));
  document.querySelectorAll('.nav-item').forEach((el) => el.classList.remove('active'));
  document.getElementById(`tab-${tabName}`).classList.remove('hidden');
  document.getElementById(`nav-${tabName}`).classList.add('active');
  lucide.createIcons();
}

// ================= LOAD DATA =================
async function loadAllData() {
  await Promise.all([fetchQuestions(), fetchScores()]);
  updateStats();
}

async function fetchQuestions() {
  const res = await fetch('/api/questions');
  allQuestions = await res.json();
  renderQuestions();
}

async function fetchScores() {
  const res = await fetch('/api/scores');
  allScores = await res.json();
  renderScores();
}

function updateStats() {
  document.getElementById('stat-questions').textContent = allQuestions.length;
  document.getElementById('stat-attempts').textContent = allScores.length;

  if (allScores.length > 0) {
    const avg = Math.round(allScores.reduce((acc, s) => acc + s.score, 0) / allScores.length);
    const max = Math.max(...allScores.map((s) => s.score));
    document.getElementById('stat-avg').textContent = avg;
    document.getElementById('stat-max').textContent = max;

    const recentHTML = allScores.slice(0, 5).map((s) => `
      <div class="flex items-center justify-between p-3.5 rounded-2xl bg-cream border border-orange-100/80">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl ${s.score >= 75 ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'} flex items-center justify-center font-extrabold text-sm">
            ${s.score}
          </div>
          <div>
            <p class="text-sm font-bold text-cocoa">${escapeHTML(s.student_name)}</p>
            <p class="text-xs text-muted">${escapeHTML(s.student_class)} • ${formatDate(s.created_at)}</p>
          </div>
        </div>
        <span class="text-xs font-bold px-3 py-1 rounded-full ${s.score >= 75 ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'}">
          ${s.score >= 75 ? 'Tuntas' : 'Perlu Bimbingan'}
        </span>
      </div>
    `).join('');
    document.getElementById('recent-scores-list').innerHTML = recentHTML;
  } else {
    document.getElementById('stat-avg').textContent = '0';
    document.getElementById('stat-max').textContent = '0';
    document.getElementById('recent-scores-list').innerHTML =
      '<p class="text-sm text-muted text-center py-8">Belum ada siswa yang mengumpulkan kuis dari aplikasi Jejak Wangsa.</p>';
  }
}

// ================= RENDER BANK SOAL =================
function renderQuestions() {
  const search = document.getElementById('search-question').value.toLowerCase();
  const cat = document.getElementById('filter-category').value;
  const diff = document.getElementById('filter-difficulty').value;

  const filtered = allQuestions.filter((q) => {
    const matchText = q.question_text.toLowerCase().includes(search);
    const matchCat = !cat || q.category === cat;
    const matchDiff = !diff || q.difficulty === diff;
    return matchText && matchCat && matchDiff;
  });

  const container = document.getElementById('questions-list');
  if (filtered.length === 0) {
    container.innerHTML = `<div class="bg-white p-10 rounded-3xl border border-orange-100 text-center text-muted text-sm">Tidak ada soal yang ditemukan.</div>`;
    return;
  }

 container.innerHTML = filtered.map((q, idx) => `
    <div class="bg-white p-6 rounded-3xl border border-orange-100 shadow-sm hover:shadow-md transition">
      <div class="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-xs font-extrabold px-3 py-1 rounded-full bg-sand text-cocoa">#${idx + 1}</span>
          <span class="text-xs font-bold px-3 py-1 rounded-full bg-tealbrand/15 text-teal-700">Topik: ${escapeHTML(q.category)}</span>
          <span class="text-xs font-bold px-3 py-1 rounded-full ${
            q.difficulty === 'Analisis HOTS' ? 'bg-purple-100 text-purple-700' :
            q.difficulty === 'Sedang' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
          }">${escapeHTML(q.difficulty)}</span>
        </div>
        <div class="flex items-center gap-2">
          <button onclick="editQuestion(${q.id})" class="p-2 rounded-xl bg-cream hover:bg-amber-100 text-amber-700 transition" title="Edit Soal">
            <i data-lucide="pencil" class="w-4 h-4"></i>
          </button>
          <button onclick="deleteQuestion(${q.id})" class="p-2 rounded-xl bg-cream hover:bg-red-100 text-red-600 transition" title="Hapus Soal">
            <i data-lucide="trash-2" class="w-4 h-4"></i>
          </button>
        </div>
      </div>

      <p class="font-bold text-cocoa text-base leading-relaxed mb-4">${escapeHTML(q.question_text)}</p>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-sm">
        ${['A', 'B', 'C', 'D'].map((opt) => {
          const val = q[`option_${opt.toLowerCase()}`];
          const isCorrect = q.correct_answer === opt;
          return `
            <div class="flex items-center gap-2.5 p-3 rounded-xl border ${
              isCorrect ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-bold' : 'bg-cream/60 border-orange-100 text-cocoa/80'
            }">
              <span class="w-6 h-6 rounded-lg flex items-center justify-center text-xs font-extrabold ${
                isCorrect ? 'bg-emerald-500 text-white' : 'bg-white text-muted border border-orange-100'
              }">${opt}</span>
              <span>${escapeHTML(val)}</span>
            </div>
          `;
        }).join('')}
      </div>

      ${q.explanation ? `
        <div class="mt-4 p-3.5 rounded-xl bg-sand/50 text-xs text-cocoa/85">
          <span class="font-bold text-terracotta">Pembahasan:</span> ${escapeHTML(q.explanation)}
        </div>
      ` : ''}
    </div>
  `).join('');

  lucide.createIcons();
}

// ================= MODAL CRUD SOAL =================
function openModal(isEdit = false) {
  document.getElementById('question-modal').classList.remove('hidden');
  document.getElementById('modal-title').textContent = isEdit ? 'Edit Soal Kuis' : 'Tambah Soal Baru';
  if (!isEdit) {
    document.getElementById('question-form').reset();
    document.getElementById('q-id').value = '';
  }
  lucide.createIcons();
}

function closeModal() {
  document.getElementById('question-modal').classList.add('hidden');
}

function editQuestion(id) {
  const q = allQuestions.find((item) => item.id === id);
  if (!q) return;
  document.getElementById('q-id').value = q.id;
  document.getElementById('q-category').value = q.category;
  document.getElementById('q-difficulty').value = q.difficulty;
  document.getElementById('q-text').value = q.question_text;
  document.getElementById('q-a').value = q.option_a;
  document.getElementById('q-b').value = q.option_b;
  document.getElementById('q-c').value = q.option_c;
  document.getElementById('q-d').value = q.option_d;
  document.getElementById('q-correct').value = q.correct_answer;
  document.getElementById('q-hint').value = q.hint || '';
  document.getElementById('q-explanation').value = q.explanation || '';
  openModal(true);
}

document.getElementById('question-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('q-id').value;
  const payload = {
    category: document.getElementById('q-category').value,
    difficulty: document.getElementById('q-difficulty').value,
    question_text: document.getElementById('q-text').value.trim(),
    option_a: document.getElementById('q-a').value.trim(),
    option_b: document.getElementById('q-b').value.trim(),
    option_c: document.getElementById('q-c').value.trim(),
    option_d: document.getElementById('q-d').value.trim(),
    correct_answer: document.getElementById('q-correct').value,
    hint: document.getElementById('q-hint').value.trim(),
    explanation: document.getElementById('q-explanation').value.trim()
  };

  const url = id ? `/api/questions/${id}` : '/api/questions';
  const method = id ? 'PUT' : 'POST';

  await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  closeModal();
  await loadAllData();
  showToast(id ? 'Soal berhasil diperbarui!' : 'Soal baru berhasil ditambahkan!');
});

async function deleteQuestion(id) {
  if (!confirm('Yakin ingin menghapus soal ini dari Bank Soal?')) return;
  await fetch(`/api/questions/${id}`, { method: 'DELETE' });
  await loadAllData();
  showToast('Soal berhasil dihapus');
}

// ================= REKAP NILAI & EXPORT CSV =================
function renderScores() {
  const search = document.getElementById('search-student').value.toLowerCase();
  const filtered = allScores.filter(
    (s) => s.student_name.toLowerCase().includes(search) || s.student_class.toLowerCase().includes(search)
  );

  const tbody = document.getElementById('scores-table-body');
  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="py-10 text-center text-muted">Belum ada data nilai siswa.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map((s) => `
    <tr class="hover:bg-cream/80 transition">
      <td class="py-4 px-6 font-bold text-cocoa">${escapeHTML(s.student_name)}</td>
      <td class="py-4 px-6 text-muted font-medium">${escapeHTML(s.student_class)}</td>
      <td class="py-4 px-6"><span class="text-base font-extrabold text-cocoa">${s.score}</span> <span class="text-xs text-muted">/ 100</span></td>
      <td class="py-4 px-6">
        <span class="text-xs font-bold px-3 py-1 rounded-full ${s.score >= 75 ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'}">
          ${s.score >= 75 ? 'Tuntas' : 'Remedial'}
        </span>
      </td>
      <td class="py-4 px-6 text-xs text-muted">${formatDate(s.created_at)}</td>
      <td class="py-4 px-6 text-right">
        <button onclick="deleteScore(${s.id})" class="p-2 rounded-xl hover:bg-red-50 text-red-500 transition" title="Hapus Nilai">
          <i data-lucide="trash-2" class="w-4 h-4"></i>
        </button>
      </td>
    </tr>
  `).join('');

  lucide.createIcons();
}

async function deleteScore(id) {
  if (!confirm('Hapus catatan nilai siswa ini?')) return;
  await fetch(`/api/scores/${id}`, { method: 'DELETE' });
  await loadAllData();
  showToast('Catatan nilai dihapus');
}

function exportScoresCSV() {
  if (allScores.length === 0) return showToast('Belum ada data nilai untuk diexport', 'error');
  let csv = 'Nama Siswa,Kelas,Nilai,Total Soal,Waktu Pengerjaan\n';
  allScores.forEach((s) => {
    csv += `"${s.student_name}","${s.student_class}",${s.score},${s.total_questions},"${s.created_at}"\n`;
  });
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'Rekap_Nilai_Jejak_Wangsa.csv';
  link.click();
  showToast('File CSV berhasil diunduh!');
}

// ================= TESTER GEMINI AI =================
async function testGeminiAI() {
  const prasasti = document.getElementById('ai-prasasti').value;
  const question = document.getElementById('ai-question').value.trim();
  if (!question) return showToast('Tulis pertanyaan dulu ya!', 'error');

  const btn = document.getElementById('btn-ask-ai');
  const box = document.getElementById('ai-response-box');
  const textEl = document.getElementById('ai-response-text');

  btn.disabled = true;
  btn.innerHTML = '<span>Memproses...</span>';
  box.classList.remove('hidden');
  textEl.textContent = 'Sedang menghubungi Gemini Flash AI...';

  try {
    const res = await fetch(`/api/ai/ask?prasasti=${encodeURIComponent(prasasti)}&question=${encodeURIComponent(question)}`);
    const data = await res.json();
    textEl.textContent = data.status === 'success' ? data.answer : (data.message || 'Gagal mendapat jawaban.');
  } catch (err) {
    textEl.textContent = 'Terjadi kesalahan saat menghubungi server.';
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i data-lucide="send" class="w-4 h-4"></i><span>Tanya</span>';
    lucide.createIcons();
  }
}

// ================= HELPER =================
function escapeHTML(str = '') {
  return String(str).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

function formatDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr.replace(' ', 'T') + 'Z');
  return d.toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// ================= FITUR CLEAR INPUT & SHOW PASSWORD =================
function toggleClearBtn(inputId, btnId) {
  const input = document.getElementById(inputId);
  const btn = document.getElementById(btnId);
  if (input.value.length > 0) {
    btn.classList.remove('hidden');
  } else {
    btn.classList.add('hidden');
  }
}

function clearInput(inputId, btnId) {
  const input = document.getElementById(inputId);
  input.value = '';
  input.focus();
  toggleClearBtn(inputId, btnId);
}

function togglePasswordVisibility() {
  const passInput = document.getElementById('login-password');
  const toggleBtn = document.getElementById('toggle-password');
  const isHidden = passInput.type === 'password';

  passInput.type = isHidden ? 'text' : 'password';
  toggleBtn.innerHTML = `<i data-lucide="${isHidden ? 'eye-off' : 'eye'}" class="w-4 h-4"></i>`;
  lucide.createIcons();
}

// ================= SIDEBAR MOBILE =================
function toggleMobileSidebar() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebar-overlay');
  sidebar.classList.toggle('-translate-x-full');
  overlay.classList.toggle('hidden');
}

// Ganti fungsi switchTab yang lama dengan ini:
function switchTab(tabName) {
  document.querySelectorAll('.tab-content').forEach((el) => el.classList.add('hidden'));
  document.querySelectorAll('.nav-item').forEach((el) => el.classList.remove('active'));
  document.getElementById(`tab-${tabName}`).classList.remove('hidden');
  document.getElementById(`nav-${tabName}`).classList.add('active');

  // Tutup sidebar otomatis jika sedang di layar HP
  if (window.innerWidth < 1024) {
    document.getElementById('sidebar').classList.add('-translate-x-full');
    document.getElementById('sidebar-overlay').classList.add('hidden');
  }
  lucide.createIcons();
}

// ================= SWITCH MODE LOGIN / REGISTER =================
function toggleAuthMode(mode) {
  const loginForm = document.getElementById('login-form');
  const regForm = document.getElementById('register-form');
  const subtitle = document.getElementById('auth-subtitle');
  const switchText = document.getElementById('auth-switch-text');

  if (mode === 'register') {
    loginForm.classList.add('hidden');
    regForm.classList.remove('hidden');
    subtitle.textContent = 'Pendaftaran Akun Guru Baru';
    switchText.innerHTML = `Sudah punya akun guru? <button type="button" onclick="toggleAuthMode('login')" class="font-bold text-terracotta hover:underline ml-1">Masuk di sini</button>`;
  } else {
    regForm.classList.add('hidden');
    loginForm.classList.remove('hidden');
    subtitle.textContent = 'Masuk ke Portal Guru Sejarah';
    switchText.innerHTML = `Belum punya akun guru? <button type="button" onclick="toggleAuthMode('register')" class="font-bold text-terracotta hover:underline ml-1">Daftar di sini</button>`;
  }
}

document.getElementById('register-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    name: document.getElementById('reg-name').value.trim(),
    school: document.getElementById('reg-school').value.trim(),
    username: document.getElementById('reg-username').value.trim(),
    password: document.getElementById('reg-password').value
  };

  try {
    const res = await fetch('/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.status === 'success') {
      showToast(data.message);
      document.getElementById('register-form').reset();
      toggleAuthMode('login');
      document.getElementById('login-username').value = payload.username;
      toggleClearBtn('login-username', 'clear-username');
    } else {
      showToast(data.message || 'Gagal mendaftar', 'error');
    }
  } catch (err) {
    showToast('Gagal terhubung ke server', 'error');
  }
});