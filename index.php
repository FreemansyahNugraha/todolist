<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>TodoList Pro</title>
<script>
  // Terapkan tema sebelum halaman dirender agar tidak berkedip
  (function () {
    var t = null;
    try { t = localStorage.getItem('theme'); } catch (e) {}
    if (!t) t = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
  })();
</script>
<link rel="stylesheet" href="style.css">
</head>
<body>
<div class="app">

  <header class="top">
    <div class="brand">
      <span class="logo">✓</span>
      <div>
        <h1>TodoList</h1>
        <p id="today" class="muted"></p>
      </div>
    </div>
    <div class="top-actions">
      <div class="menu">
        <button class="btn ghost" id="dataBtn" aria-haspopup="true">Data ▾</button>
        <div class="menu-list" id="dataMenu" hidden>
          <button data-act="export-json">Ekspor JSON</button>
          <button data-act="export-csv">Ekspor CSV</button>
          <button data-act="import">Impor JSON…</button>
          <button data-act="clear-done" class="danger-text">Hapus semua yang selesai</button>
        </div>
      </div>
      <button class="btn icon" id="themeBtn" title="Ganti tema (D)" aria-label="Ganti tema">🌙</button>
      <input type="file" id="importFile" accept="application/json" hidden>
    </div>
  </header>

  <section class="stats" aria-label="Statistik">
    <div class="stat"><span class="num" id="stTotal">0</span><span class="lbl">Total</span></div>
    <div class="stat"><span class="num" id="stActive">0</span><span class="lbl">Aktif</span></div>
    <div class="stat"><span class="num" id="stDone">0</span><span class="lbl">Selesai</span></div>
    <div class="stat warn"><span class="num" id="stOverdue">0</span><span class="lbl">Terlambat</span></div>
  </section>
  <div class="progress" title="Progres penyelesaian"><div id="progressBar"></div></div>
  <p class="muted small center" id="progressText"></p>

  <form class="card add" id="addForm" autocomplete="off">
    <div class="row">
      <input type="text" id="newTitle" placeholder="Apa yang ingin kamu kerjakan?" maxlength="255" required>
      <button class="btn primary" type="submit">Tambah</button>
    </div>
    <div class="row wrap">
      <label class="field">Prioritas
        <select id="newPriority">
          <option value="low">Rendah</option>
          <option value="medium" selected>Sedang</option>
          <option value="high">Tinggi</option>
        </select>
      </label>
      <label class="field">Kategori
        <input type="text" id="newCategory" list="catList" placeholder="Umum" maxlength="50">
      </label>
      <label class="field">Tenggat
        <input type="date" id="newDue">
      </label>
    </div>
    <textarea id="newDesc" rows="2" placeholder="Catatan (opsional)"></textarea>
    <datalist id="catList"></datalist>
  </form>

  <section class="card toolbar">
    <div class="row wrap">
      <input type="search" id="search" class="grow" placeholder="Cari tugas… (tekan /)">
      <select id="fPriority" aria-label="Filter prioritas">
        <option value="">Semua prioritas</option>
        <option value="high">Tinggi</option>
        <option value="medium">Sedang</option>
        <option value="low">Rendah</option>
      </select>
      <select id="fCategory" aria-label="Filter kategori"><option value="">Semua kategori</option></select>
      <select id="fSort" aria-label="Urutkan">
        <option value="manual">Urutan manual (seret)</option>
        <option value="due">Tenggat terdekat</option>
        <option value="priority">Prioritas tertinggi</option>
        <option value="newest">Terbaru</option>
        <option value="az">Judul A–Z</option>
      </select>
    </div>
    <div class="row between wrap">
      <div class="tabs" id="tabs" role="tablist">
        <button class="tab active" data-status="all">Semua</button>
        <button class="tab" data-status="active">Aktif</button>
        <button class="tab" data-status="done">Selesai</button>
        <button class="tab" data-status="overdue">Terlambat</button>
        <button class="tab" data-status="today">Hari ini</button>
      </div>
      <div class="bulk" id="bulk" hidden>
        <span id="bulkCount" class="muted small"></span>
        <button class="btn small" data-bulk="done">Selesaikan</button>
        <button class="btn small" data-bulk="undone">Batal selesai</button>
        <button class="btn small danger" data-bulk="delete">Hapus</button>
      </div>
      <label class="check small muted" id="selectAllWrap"><input type="checkbox" id="selectAll"> Pilih semua</label>
    </div>
  </section>

  <ul class="list" id="list" aria-live="polite"></ul>
  <div class="empty" id="empty" hidden></div>

  <footer class="muted small center">
    Pintasan: <kbd>N</kbd> tugas baru · <kbd>/</kbd> cari · <kbd>D</kbd> ganti tema · <kbd>Esc</kbd> tutup dialog
  </footer>
</div>

<dialog id="editDialog">
  <form id="editForm" method="dialog">
    <h2>Edit tugas</h2>
    <input type="hidden" id="eId">
    <label class="field">Judul
      <input type="text" id="eTitle" maxlength="255" required>
    </label>
    <div class="row wrap">
      <label class="field">Prioritas
        <select id="ePriority">
          <option value="low">Rendah</option>
          <option value="medium">Sedang</option>
          <option value="high">Tinggi</option>
        </select>
      </label>
      <label class="field">Kategori
        <input type="text" id="eCategory" list="catList" maxlength="50">
      </label>
      <label class="field">Tenggat
        <input type="date" id="eDue">
      </label>
    </div>
    <label class="field">Catatan
      <textarea id="eDesc" rows="3"></textarea>
    </label>
    <div class="row end">
      <button type="button" class="btn ghost" id="eCancel">Batal</button>
      <button type="submit" class="btn primary">Simpan</button>
    </div>
  </form>
</dialog>

<div class="toasts" id="toasts"></div>
<script src="app.js"></script>
</body>
</html>
