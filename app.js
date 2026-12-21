(() => {
  'use strict';

  const API = 'api.php';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const PRIORITY_LABEL = { low: 'Rendah', medium: 'Sedang', high: 'Tinggi' };
  const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };
  const DEFAULT_CATS = ['Umum', 'Pekerjaan', 'Pribadi', 'Belajar', 'Belanja'];

  const state = {
    tasks: [],
    selected: new Set(),
    filters: { q: '', status: 'all', priority: '', category: '', sort: 'manual' },
  };

  // ---------- Util ----------
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const todayStr = () => ymd(new Date());
  const dayDiff = (dateStr) => {
    const [y, m, d] = dateStr.split('-').map(Number);
    const a = new Date(y, m - 1, d);
    const b = new Date(); b.setHours(0, 0, 0, 0);
    return Math.round((a - b) / 86400000);
  };

  const hueOf = (str) => {
    let h = 0;
    for (const c of str) h = (h * 31 + c.charCodeAt(0)) % 360;
    return h;
  };

  async function api(action, body) {
    const res = await fetch(`${API}?action=${action}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    let data = null;
    try { data = await res.json(); } catch (e) { /* ignore */ }
    if (!res.ok) throw new Error((data && data.error) || 'Terjadi kesalahan');
    return data;
  }

  function toast(msg, actionLabel, actionFn, isError = false) {
    const el = document.createElement('div');
    el.className = 'toast' + (isError ? ' error' : '');
    el.innerHTML = `<span>${esc(msg)}</span>`;
    if (actionLabel) {
      const b = document.createElement('button');
      b.textContent = actionLabel;
      b.onclick = () => { actionFn(); el.remove(); };
      el.appendChild(b);
    }
    $('#toasts').appendChild(el);
    setTimeout(() => el.remove(), actionLabel ? 6000 : 3000);
  }
  const fail = (e) => toast(e.message || 'Gagal', null, null, true);

  // ---------- Theme ----------
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('theme', t); } catch (e) { /* ignore */ }
    $('#themeBtn').textContent = t === 'dark' ? '☀️' : '🌙';
  }
  function toggleTheme() {
    applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  }

  // ---------- Data ----------
  async function load() {
    try {
      state.tasks = await api('list');
      render();
    } catch (e) {
      $('#empty').hidden = false;
      $('#empty').innerHTML = `<span class="big">⚠️</span>Tidak dapat terhubung ke database.<br><small>${esc(e.message)}</small><br><small>Pastikan MySQL di Laragon sudah berjalan (Start All).</small>`;
    }
  }

  // ---------- Filtering & sorting ----------
  function visibleTasks() {
    const { q, status, priority, category, sort } = state.filters;
    const t0 = todayStr();
    let list = state.tasks.filter((t) => {
      if (q) {
        const hay = `${t.title} ${t.description || ''} ${t.category}`.toLowerCase();
        if (!hay.includes(q.toLowerCase())) return false;
      }
      if (priority && t.priority !== priority) return false;
      if (category && t.category !== category) return false;
      if (status === 'active' && t.is_done) return false;
      if (status === 'done' && !t.is_done) return false;
      if (status === 'overdue' && !(t.due_date && !t.is_done && t.due_date < t0)) return false;
      if (status === 'today' && !(t.due_date === t0)) return false;
      return true;
    });

    const cmp = {
      manual: (a, b) => a.position - b.position,
      due: (a, b) => (a.due_date || '9999') .localeCompare(b.due_date || '9999') || a.position - b.position,
      priority: (a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || a.position - b.position,
      newest: (a, b) => b.id - a.id,
      az: (a, b) => a.title.localeCompare(b.title, 'id'),
    }[sort];
    list = [...list].sort(cmp);
    return list;
  }

  // ---------- Rendering ----------
  function dueBadge(t) {
    if (!t.due_date) return '';
    const diff = dayDiff(t.due_date);
    const nice = new Date(t.due_date + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
    if (t.is_done) return `<span class="badge">📅 ${nice}</span>`;
    if (diff < 0) return `<span class="badge late">⚠ Terlambat ${-diff} hari · ${nice}</span>`;
    if (diff === 0) return `<span class="badge soon">⏰ Hari ini</span>`;
    if (diff === 1) return `<span class="badge soon">⏰ Besok</span>`;
    return `<span class="badge">📅 ${nice}</span>`;
  }

  function renderItem(t, canDrag) {
    const sel = state.selected.has(t.id);
    return `
      <li class="item p-${t.priority} ${t.is_done ? 'done' : ''}" data-id="${t.id}" draggable="${canDrag}">
        <span class="handle ${canDrag ? '' : 'off'}" title="Seret untuk mengurutkan">⋮⋮</span>
        <input type="checkbox" class="sel" ${sel ? 'checked' : ''} title="Pilih untuk aksi massal" aria-label="Pilih">
        <input type="checkbox" class="done" ${t.is_done ? 'checked' : ''} title="Tandai selesai" aria-label="Selesai" style="accent-color: var(--success)">
        <div class="content">
          <div class="title">${esc(t.title)}</div>
          ${t.description ? `<div class="desc">${esc(t.description)}</div>` : ''}
          <div class="badges">
            <span class="badge">${PRIORITY_LABEL[t.priority]}</span>
            <span class="badge cat" style="--h:${hueOf(t.category)}">${esc(t.category)}</span>
            ${dueBadge(t)}
          </div>
        </div>
        <div class="actions">
          <button class="edit" title="Edit" aria-label="Edit">✏️</button>
          <button class="del" title="Hapus" aria-label="Hapus">🗑️</button>
        </div>
      </li>`;
  }

  function renderStats() {
    const t0 = todayStr();
    const total = state.tasks.length;
    const done = state.tasks.filter((t) => t.is_done).length;
    const overdue = state.tasks.filter((t) => !t.is_done && t.due_date && t.due_date < t0).length;
    $('#stTotal').textContent = total;
    $('#stActive').textContent = total - done;
    $('#stDone').textContent = done;
    $('#stOverdue').textContent = overdue;
    const pct = total ? Math.round((done / total) * 100) : 0;
    $('#progressBar').style.width = pct + '%';
    $('#progressText').textContent = total ? `${pct}% selesai (${done} dari ${total} tugas)` : '';
  }

  function renderCategories() {
    const cats = [...new Set([...DEFAULT_CATS, ...state.tasks.map((t) => t.category)])].sort((a, b) => a.localeCompare(b, 'id'));
    $('#catList').innerHTML = cats.map((c) => `<option value="${esc(c)}">`).join('');
    const used = [...new Set(state.tasks.map((t) => t.category))].sort((a, b) => a.localeCompare(b, 'id'));
    const sel = $('#fCategory');
    const cur = state.filters.category;
    sel.innerHTML = '<option value="">Semua kategori</option>' + used.map((c) => `<option value="${esc(c)}" ${c === cur ? 'selected' : ''}>${esc(c)}</option>`).join('');
    if (cur && !used.includes(cur)) { state.filters.category = ''; sel.value = ''; }
  }

  function renderBulk() {
    // buang pilihan yang sudah tidak ada
    const ids = new Set(state.tasks.map((t) => t.id));
    state.selected = new Set([...state.selected].filter((id) => ids.has(id)));
    const n = state.selected.size;
    $('#bulk').hidden = n === 0;
    $('#bulkCount').textContent = `${n} dipilih`;
  }

  function render() {
    const list = visibleTasks();
    const canDrag = state.filters.sort === 'manual';
    $('#list').innerHTML = list.map((t) => renderItem(t, canDrag)).join('');

    const empty = $('#empty');
    if (!list.length) {
      empty.hidden = false;
      empty.innerHTML = state.tasks.length
        ? '<span class="big">🔍</span>Tidak ada tugas yang cocok dengan filter.'
        : '<span class="big">🎉</span>Belum ada tugas. Tambahkan yang pertama di atas!';
    } else {
      empty.hidden = true;
    }

    const allSel = list.length > 0 && list.every((t) => state.selected.has(t.id));
    $('#selectAll').checked = allSel;
    renderStats();
    renderCategories();
    renderBulk();
  }

  // ---------- Actions ----------
  const byId = (id) => state.tasks.find((t) => t.id === id);

  async function addTask(e) {
    e.preventDefault();
    const payload = {
      title: $('#newTitle').value,
      priority: $('#newPriority').value,
      category: $('#newCategory').value,
      due_date: $('#newDue').value || null,
      description: $('#newDesc').value,
    };
    try {
      const t = await api('create', payload);
      state.tasks.push(t);
      $('#newTitle').value = '';
      $('#newDesc').value = '';
      $('#newDue').value = '';
      render();
      $('#newTitle').focus();
    } catch (err) { fail(err); }
  }

  async function toggle(id) {
    try {
      const t = await api('toggle', { id });
      Object.assign(byId(id), t);
      render();
    } catch (err) { fail(err); }
  }

  async function remove(id) {
    const t = byId(id);
    if (!t) return;
    try {
      await api('delete', { id });
      state.tasks = state.tasks.filter((x) => x.id !== id);
      state.selected.delete(id);
      render();
      toast('Tugas dihapus', 'Urungkan', async () => {
        try {
          const restored = await api('create', { ...t });
          state.tasks.push(restored);
          render();
        } catch (err) { fail(err); }
      });
    } catch (err) { fail(err); }
  }

  const dlg = $('#editDialog');
  function openEdit(id) {
    const t = byId(id);
    if (!t) return;
    $('#eId').value = t.id;
    $('#eTitle').value = t.title;
    $('#ePriority').value = t.priority;
    $('#eCategory').value = t.category;
    $('#eDue').value = t.due_date || '';
    $('#eDesc').value = t.description || '';
    dlg.showModal();
    $('#eTitle').focus();
  }

  async function saveEdit(e) {
    e.preventDefault();
    const id = Number($('#eId').value);
    try {
      const t = await api('update', {
        id,
        title: $('#eTitle').value,
        priority: $('#ePriority').value,
        category: $('#eCategory').value,
        due_date: $('#eDue').value || null,
        description: $('#eDesc').value,
      });
      Object.assign(byId(id), t);
      dlg.close();
      render();
      toast('Perubahan disimpan');
    } catch (err) { fail(err); }
  }

  async function bulk(op) {
    const ids = [...state.selected];
    if (!ids.length) return;
    if (op === 'delete' && !confirm(`Hapus ${ids.length} tugas terpilih?`)) return;
    try {
      await api('bulk', { ids, op });
      state.selected.clear();
      await load();
      toast('Aksi massal berhasil');
    } catch (err) { fail(err); }
  }

  async function clearDone() {
    const n = state.tasks.filter((t) => t.is_done).length;
    if (!n) return toast('Tidak ada tugas selesai');
    if (!confirm(`Hapus ${n} tugas yang sudah selesai?`)) return;
    try {
      await api('clear_completed', {});
      await load();
      toast(`${n} tugas dihapus`);
    } catch (err) { fail(err); }
  }

  // ---------- Export / Import ----------
  function download(name, content, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function exportJson() {
    const data = state.tasks.map(({ title, description, priority, category, due_date, is_done }) => ({ title, description, priority, category, due_date, is_done }));
    download(`todolist-${todayStr()}.json`, JSON.stringify(data, null, 2), 'application/json');
  }

  function exportCsv() {
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [['Judul', 'Catatan', 'Prioritas', 'Kategori', 'Tenggat', 'Selesai']];
    state.tasks.forEach((t) => rows.push([t.title, t.description, PRIORITY_LABEL[t.priority], t.category, t.due_date, t.is_done ? 'Ya' : 'Tidak']));
    download(`todolist-${todayStr()}.csv`, '\ufeff' + rows.map((r) => r.map(q).join(',')).join('\n'), 'text/csv;charset=utf-8');
  }

  async function importJson(file) {
    try {
      const data = JSON.parse(await file.text());
      const tasks = Array.isArray(data) ? data : data.tasks;
      if (!Array.isArray(tasks)) throw new Error('Format file tidak valid');
      const res = await api('import', { tasks });
      await load();
      toast(`${res.imported} tugas diimpor`);
    } catch (err) { fail(err); }
  }

  // ---------- Drag & drop ----------
  let dragId = null;
  function setupDnd() {
    const list = $('#list');
    list.addEventListener('dragstart', (e) => {
      const li = e.target.closest('.item');
      if (!li || state.filters.sort !== 'manual') return e.preventDefault();
      dragId = Number(li.dataset.id);
      li.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(dragId));
    });
    list.addEventListener('dragend', () => {
      dragId = null;
      $$('.item', list).forEach((x) => x.classList.remove('dragging', 'drag-over'));
    });
    list.addEventListener('dragover', (e) => {
      const li = e.target.closest('.item');
      if (!li || dragId === null) return;
      e.preventDefault();
      $$('.item.drag-over', list).forEach((x) => x.classList.remove('drag-over'));
      if (Number(li.dataset.id) !== dragId) li.classList.add('drag-over');
    });
    list.addEventListener('drop', async (e) => {
      const li = e.target.closest('.item');
      if (!li || dragId === null) return;
      e.preventDefault();
      const targetId = Number(li.dataset.id);
      if (targetId === dragId) return;
      const from = state.tasks.findIndex((t) => t.id === dragId);
      const [moved] = state.tasks.splice(from, 1);
      const to = state.tasks.findIndex((t) => t.id === targetId);
      state.tasks.splice(to, 0, moved);
      state.tasks.forEach((t, i) => { t.position = i + 1; });
      render();
      try { await api('reorder', { ids: state.tasks.map((t) => t.id) }); } catch (err) { fail(err); }
    });
  }

  // ---------- Events ----------
  function bind() {
    $('#themeBtn').onclick = toggleTheme;
    $('#addForm').addEventListener('submit', addTask);
    $('#editForm').addEventListener('submit', saveEdit);
    $('#eCancel').onclick = () => dlg.close();
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });

    $('#search').addEventListener('input', (e) => { state.filters.q = e.target.value.trim(); render(); });
    $('#fPriority').onchange = (e) => { state.filters.priority = e.target.value; render(); };
    $('#fCategory').onchange = (e) => { state.filters.category = e.target.value; render(); };
    $('#fSort').onchange = (e) => { state.filters.sort = e.target.value; render(); };

    $('#tabs').addEventListener('click', (e) => {
      const b = e.target.closest('.tab');
      if (!b) return;
      $$('.tab').forEach((x) => x.classList.toggle('active', x === b));
      state.filters.status = b.dataset.status;
      render();
    });

    $('#list').addEventListener('click', (e) => {
      const li = e.target.closest('.item');
      if (!li) return;
      const id = Number(li.dataset.id);
      if (e.target.classList.contains('done')) toggle(id);
      else if (e.target.classList.contains('sel')) {
        e.target.checked ? state.selected.add(id) : state.selected.delete(id);
        renderBulk();
        $('#selectAll').checked = visibleTasks().every((t) => state.selected.has(t.id));
      } else if (e.target.closest('.edit')) openEdit(id);
      else if (e.target.closest('.del')) remove(id);
    });
    $('#list').addEventListener('dblclick', (e) => {
      const li = e.target.closest('.item');
      if (li && e.target.closest('.content')) openEdit(Number(li.dataset.id));
    });

    $('#selectAll').addEventListener('change', (e) => {
      visibleTasks().forEach((t) => (e.target.checked ? state.selected.add(t.id) : state.selected.delete(t.id)));
      render();
    });
    $('#bulk').addEventListener('click', (e) => {
      const b = e.target.closest('[data-bulk]');
      if (b) bulk(b.dataset.bulk);
    });

    // Menu Data
    const menu = $('#dataMenu');
    $('#dataBtn').onclick = (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; };
    document.addEventListener('click', () => { menu.hidden = true; });
    menu.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'export-json') exportJson();
      else if (act === 'export-csv') exportCsv();
      else if (act === 'import') $('#importFile').click();
      else if (act === 'clear-done') clearDone();
    });
    $('#importFile').addEventListener('change', (e) => {
      const f = e.target.files[0];
      if (f) importJson(f);
      e.target.value = '';
    });

    // Pintasan keyboard
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
      if (typing || dlg.open) return;
      if (e.key === 'n' || e.key === 'N') { e.preventDefault(); $('#newTitle').focus(); }
      else if (e.key === '/') { e.preventDefault(); $('#search').focus(); }
      else if (e.key === 'd' || e.key === 'D') toggleTheme();
    });
  }

  // ---------- Init ----------
  $('#today').textContent = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  applyTheme(document.documentElement.getAttribute('data-theme') || 'light');
  bind();
  setupDnd();
  load();
})();
