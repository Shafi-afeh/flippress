// Admin Studio: posts table, stats, create/edit/delete with FormData upload.
// The page mounts ONLY when /api/auth/me confirms role === 'admin'.
(() => {
  const api = window.flippressApi;
  const ui = window.flippressUi;
  const { escapeHtml, fmtDate } = ui;

  const studio = document.querySelector('#studio');
  const list = document.querySelector('#studio-list');
  const studioError = document.querySelector('#studio-error');
  const studioErrorText = document.querySelector('#studio-error-text');
  const form = document.querySelector('#post-form');
  const submit = document.querySelector('#post-submit');
  const submitLabel = submit.querySelector('span');
  const cancelBtn = document.querySelector('#post-cancel');
  const editorTitle = document.querySelector('#editor-title');
  const editorDesc = document.querySelector('#editor-desc');
  const formStatus = document.querySelector('#form-status');
  const currentCover = document.querySelector('#current-cover');
  const categorySelect = document.querySelector('#p-category');
  const statusChips = document.querySelectorAll('[data-status]');

  // Cover upload zone: drag & drop + instant local preview before upload.
  const fileDrop = document.querySelector('#file-drop');
  const fileInput = form.elements.cover;
  const dropEmpty = document.querySelector('#file-drop-empty');
  const dropPreview = document.querySelector('#file-drop-preview');
  const dropThumb = document.querySelector('#file-drop-thumb');
  const dropName = document.querySelector('#file-drop-name');
  const dropSize = document.querySelector('#file-drop-size');
  const dropClear = document.querySelector('#file-drop-clear');
  const coverErrorEl = document.querySelector('#p-cover-error');
  const COVER_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  const COVER_MAX = 5 * 1024 * 1024;

  const fields = ['title', 'excerpt', 'body', 'category_id', 'status', 'cover'];
  const fieldIds = { title: 'p-title', excerpt: 'p-excerpt', body: 'p-body', category_id: 'p-category', status: 'p-status', cover: 'p-cover' };

  const state = { posts: [], page: 1, lastPage: 1, status: '', editingId: null, stats: null, coverRemoved: false, editingCoverUrl: null };

  const loadingMarkup = (label) =>
    `<div class="loading-state"><span class="spinner" aria-hidden="true"></span><span>${label}</span></div>`;

  // ---------------- Stats ----------------
  // Numbers come from /api/admin/stats — a dedicated count endpoint — so
  // filtering the table or paging never distorts them.
  function renderStats() {
    const s = state.stats;
    document.querySelector('#stat-total').textContent = s?.total ?? '—';
    document.querySelector('#stat-published').textContent = s?.published ?? '—';
    document.querySelector('#stat-drafts').textContent = s?.drafts ?? '—';
    document.querySelector('#stat-comments').textContent = s?.comments ?? '—';
  }

  async function loadStats() {
    try {
      const result = await api.apiFetch('/api/admin/stats');
      state.stats = result.data || null;
      renderStats();
    } catch { /* stat cards keep their last values — the list is what matters */ }
  }

  // ---------------- Table ----------------
  function renderList() {
    list.setAttribute('aria-busy', 'false');
    if (!state.posts.length) {
      list.innerHTML = `<div class="empty-state"><h3>No posts here.</h3><p>Write the first one with the form.</p></div>`;
      return;
    }
    list.innerHTML = `
      <table class="post-table">
        <thead><tr><th>Post</th><th>Status</th><th></th></tr></thead>
        <tbody>${state.posts.map((p) => `
          <tr>
            <td>
              <div class="post-cell">
                <span class="post-thumb">${p.cover_url ? `<img src="${escapeHtml(p.cover_url)}" alt="">` : '—'}</span>
                <span>
                  <span class="post-cell-title">${escapeHtml(p.title)}</span><br>
                  <span class="post-cell-sub">${p.category ? escapeHtml(p.category.name) + ' · ' : ''}${fmtDate(p.published_at || p.created_at)} · ${p.comments_count ?? 0} 💬${p.cover_url ? ` · <a href="${escapeHtml(p.cover_url)}" target="_blank" rel="noopener">file ↗</a>` : ''}</span>
                </span>
              </div>
            </td>
            <td><span class="status-pill status-${escapeHtml(p.status)}">${escapeHtml(p.status)}</span></td>
            <td>
              <div class="row-actions">
                <button class="btn btn-sm" type="button" data-action="edit" data-id="${p.id}">Edit</button>
                <button class="btn btn-sm" type="button" data-action="toggle" data-id="${p.id}">${p.status === 'published' ? 'Unpublish' : 'Publish'}</button>
                <button class="btn btn-sm btn-danger" type="button" data-action="delete" data-id="${p.id}">Delete</button>
              </div>
            </td>
          </tr>`).join('')}
        </tbody>
      </table>`;
  }

  async function loadPosts(page = 1) {
    list.setAttribute('aria-busy', 'true');
    list.innerHTML = loadingMarkup('Loading posts…');
    studioError.hidden = true;
    try {
      const query = new URLSearchParams({ page: String(page) });
      if (state.status) query.set('status', state.status);
      const result = await api.apiFetch(`/api/admin/posts?${query}`);
      const items = Array.isArray(result.data) ? result.data : [];
      const lastPage = Number(result.meta?.last_page || 1);
      // Deleted the last row of the last page? Step back one page instead
      // of showing an empty table while earlier pages still have posts.
      if (!items.length && page > lastPage && lastPage >= 1) return loadPosts(lastPage);
      state.posts = items;
      state.page = Number(result.meta?.current_page || 1);
      state.lastPage = lastPage;
      renderList();
      const pag = document.querySelector('#studio-pagination');
      pag.hidden = state.lastPage <= 1;
      document.querySelector('#studio-page-label').textContent = `Page ${state.page} of ${state.lastPage}`;
      document.querySelector('#studio-prev').disabled = state.page <= 1;
      document.querySelector('#studio-next').disabled = state.page >= state.lastPage;
    } catch (error) {
      list.setAttribute('aria-busy', 'false');
      list.innerHTML = '';
      if (error.status === 401) { api.clearSession(); mountDenied(); return; }
      if (error.status === 403) { mountDenied(); return; }
      studioErrorText.textContent = error.message;
      studioError.hidden = false;
    }
  }

  // ---------------- Editor form ----------------
  function clearFieldErrors() {
    for (const name of fields) {
      form.elements[name]?.removeAttribute('aria-invalid');
      const el = document.querySelector(`#${fieldIds[name]}-error`);
      if (el) el.textContent = '';
    }
  }

  function showFieldErrors(errors) {
    clearFieldErrors();
    let first = null;
    for (const name of fields) {
      const messages = errors?.[name];
      if (messages?.length) {
        const input = form.elements[name];
        input?.setAttribute('aria-invalid', 'true');
        const el = document.querySelector(`#${fieldIds[name]}-error`);
        if (el) el.textContent = messages[0];
        first ||= input;
      }
    }
    first?.focus();
  }

  function showStatus(message, kind) {
    formStatus.textContent = message;
    formStatus.className = `form-status is-${kind}`;
    formStatus.hidden = false;
  }

  // ---------------- Cover drop zone ----------------
  function setCoverError(message) {
    coverErrorEl.textContent = message || '';
    fileInput.toggleAttribute('aria-invalid', Boolean(message));
  }

  function showCoverPreview(file) {
    if (dropThumb.src.startsWith('blob:')) URL.revokeObjectURL(dropThumb.src); // free the previous pick
    dropThumb.src = URL.createObjectURL(file); // local preview — nothing uploaded yet
    dropName.textContent = file.name;
    dropSize.textContent = file.size >= 1024 * 1024
      ? `${(file.size / 1024 / 1024).toFixed(1)} MB`
      : `${Math.max(1, Math.round(file.size / 1024))} KB`;
    dropEmpty.hidden = true;
    dropPreview.hidden = false;
  }

  function clearCoverFile() {
    fileInput.value = '';
    if (dropThumb.src.startsWith('blob:')) URL.revokeObjectURL(dropThumb.src);
    dropThumb.removeAttribute('src');
    dropPreview.hidden = true;
    dropEmpty.hidden = false;
    fileDrop.classList.remove('is-dragover');
    setCoverError('');
  }

  fileInput.addEventListener('change', () => {
    const file = fileInput.files[0];
    if (!file) return clearCoverFile();
    if (!COVER_TYPES.includes(file.type)) {
      clearCoverFile();
      return setCoverError('Only JPG, PNG or WEBP images.');
    }
    if (file.size > COVER_MAX) {
      clearCoverFile();
      return setCoverError('Cover image size must not exceed 5 MB.');
    }
    setCoverError('');
    if (state.coverRemoved) {
      state.coverRemoved = false; // a fresh file replaces — the remove flag is moot
      renderCurrentCover();
    }
    showCoverPreview(file);
  });

  fileDrop.addEventListener('dragover', (event) => {
    event.preventDefault();
    fileDrop.classList.add('is-dragover');
  });
  fileDrop.addEventListener('dragleave', () => fileDrop.classList.remove('is-dragover'));
  fileDrop.addEventListener('drop', (event) => {
    event.preventDefault();
    fileDrop.classList.remove('is-dragover');
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    // Dropped files must be injected into input.files — that is what
    // FormData reads on submit. DataTransfer ctor is the clean way;
    // falling back to assigning the raw FileList for older browsers.
    try {
      const dt = new DataTransfer();
      dt.items.add(file);
      fileInput.files = dt.files;
    } catch {
      fileInput.files = event.dataTransfer.files;
    }
    fileInput.dispatchEvent(new Event('change'));
  });
  dropClear.addEventListener('click', clearCoverFile);

  // Reflects the ACTUAL flag — picking a file cancels a pending removal and
  // undo is always one click away, so the bar can never lie.
  function renderCurrentCover() {
    if (!state.editingCoverUrl) {
      currentCover.hidden = true;
      currentCover.innerHTML = '';
      return;
    }
    currentCover.hidden = false;
    if (state.coverRemoved) {
      currentCover.innerHTML = `<span style="color:var(--muted)">Cover will be removed on save.</span><button type="button" class="btn btn-sm" id="cover-undo">Undo</button>`;
      currentCover.querySelector('#cover-undo').addEventListener('click', () => {
        state.coverRemoved = false;
        renderCurrentCover();
      });
      return;
    }
    currentCover.innerHTML = `<img src="${escapeHtml(state.editingCoverUrl)}" alt="Current cover"><a href="${escapeHtml(state.editingCoverUrl)}" target="_blank" rel="noopener">Current file ↗</a><button type="button" class="btn btn-sm" id="cover-remove">Remove</button>`;
    currentCover.querySelector('#cover-remove').addEventListener('click', () => {
      state.coverRemoved = true;
      renderCurrentCover();
    });
  }

  function resetEditor() {
    state.editingId = null;
    state.coverRemoved = false;
    state.editingCoverUrl = null;
    form.reset();
    clearCoverFile();
    clearFieldErrors();
    formStatus.hidden = true;
    currentCover.hidden = true;
    currentCover.innerHTML = '';
    editorTitle.textContent = 'New post';
    editorDesc.textContent = 'Write it, attach a cover, publish.';
    submitLabel.textContent = 'Publish post';
    cancelBtn.hidden = true;
  }

  function startEdit(post) {
    state.editingId = post.id;
    state.coverRemoved = false;
    form.elements.title.value = post.title || '';
    form.elements.excerpt.value = post.excerpt || '';
    form.elements.body.value = post.body || '';
    form.elements.category_id.value = post.category?.id ?? '';
    form.elements.status.value = post.status || 'published';
    clearCoverFile(); // back to the empty drop zone; existing cover shows below
    clearFieldErrors();
    formStatus.hidden = true;
    state.editingCoverUrl = post.cover_url || null;
    renderCurrentCover();
    editorTitle.textContent = 'Edit post';
    editorDesc.textContent = `Editing “${post.title}”. Pick a new file only to replace the cover.`;
    submitLabel.textContent = 'Save changes';
    cancelBtn.hidden = false;
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  // Create/update via FormData (multipart). For edits we keep POST and add
  // _method=PATCH — Laravel method spoofing — since PHP can't parse
  // multipart bodies on PATCH/PUT requests.
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFieldErrors();
    formStatus.hidden = true;

    const formData = new FormData(form);
    if (!form.elements.cover.files.length) {
      formData.delete('cover'); // keep the existing cover on update…
      if (state.coverRemoved) formData.set('cover_remove', '1'); // …unless asked to drop it
    }

    let url = '/api/admin/posts';
    if (state.editingId) {
      url += `/${state.editingId}`;
      formData.set('_method', 'PATCH');
    }

    submit.disabled = true;
    submitLabel.textContent = state.editingId ? 'Saving…' : 'Publishing…';
    try {
      const result = await api.apiFetch(url, { method: 'POST', formData });
      const wasEditing = state.editingId !== null;
      const saved = result.data;
      resetEditor();
      await Promise.all([loadPosts(wasEditing ? state.page : 1), loadStats()]);
      showStatus(
        wasEditing ? 'Changes saved.' : `Published — live at post.html?slug=${saved?.slug ?? ''}`,
        'success'
      );
    } catch (error) {
      if (error.status === 401) { api.clearSession(); mountDenied(); return; }
      if (error.status === 403) { mountDenied(); return; }
      if (error.status === 422) {
        showFieldErrors(error.errors);
        showStatus(error.message || 'Please fix the highlighted fields.', 'error');
      } else {
        showStatus(error.message, 'error');
      }
    } finally {
      submit.disabled = false;
      submitLabel.textContent = state.editingId ? 'Save changes' : 'Publish post';
    }
  });

  form.addEventListener('input', (event) => {
    const name = event.target.name;
    if (fields.includes(name)) {
      event.target.removeAttribute('aria-invalid');
      const el = document.querySelector(`#${fieldIds[name]}-error`);
      if (el) el.textContent = '';
      formStatus.hidden = true;
    }
  });

  // ---------------- Row actions ----------------
  list.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-action][data-id]');
    if (!button) return;
    const post = state.posts.find((p) => String(p.id) === button.dataset.id);
    if (!post) return;

    if (button.dataset.action === 'edit') return startEdit(post);

    if (button.dataset.action === 'delete') {
      if (!window.confirm(`Delete “${post.title}” permanently?`)) return;
      button.disabled = true;
      try {
        await api.apiFetch(`/api/admin/posts/${post.id}`, { method: 'DELETE' });
        if (state.editingId === post.id) resetEditor();
        await Promise.all([loadPosts(state.page), loadStats()]);
      } catch (error) {
        if (error.status === 401) { api.clearSession(); return mountDenied(); }
        studioErrorText.textContent = error.message;
        studioError.hidden = false;
        button.disabled = false;
      }
      return;
    }

    if (button.dataset.action === 'toggle') {
      button.disabled = true;
      const next = post.status === 'published' ? 'draft' : 'published';
      try {
        const fd = new FormData();
        fd.set('_method', 'PATCH');
        fd.set('status', next);
        await api.apiFetch(`/api/admin/posts/${post.id}`, { method: 'POST', formData: fd });
        await Promise.all([loadPosts(state.page), loadStats()]);
      } catch (error) {
        if (error.status === 401) { api.clearSession(); return mountDenied(); }
        studioErrorText.textContent = error.message;
        studioError.hidden = false;
        button.disabled = false;
      }
    }
  });

  statusChips.forEach((chip) => chip.addEventListener('click', () => {
    statusChips.forEach((c) => c.classList.toggle('is-active', c === chip));
    state.status = chip.dataset.status;
    loadPosts(1);
  }));

  cancelBtn.addEventListener('click', resetEditor);
  document.querySelector('#server-retry').addEventListener('click', () => window.location.reload());
  document.querySelector('#studio-prev').addEventListener('click', () => loadPosts(state.page - 1));
  document.querySelector('#studio-next').addEventListener('click', () => loadPosts(state.page + 1));

  // ---------------- Role guard ----------------
  // The Studio is locked, not masked: guests bounce to login (and land back
  // here after signing in via ?next=), signed-in non-admins go to the public
  // site. replace() keeps admin.html out of history so Back can't loop.
  function mountDenied(user) {
    // Verified non-admin → public site. Guest → login (returns here after).
    // Stored admin that could NOT be verified (API down) → retry panel, not
    // a silent bounce off their own dashboard.
    if (api.getToken() && !user && api.getStoredUser()?.role === 'admin') {
      document.querySelector('#server-down').hidden = false;
      return;
    }
    const target = api.getToken() && (user || api.getStoredUser())
      ? 'index.html'
      : 'login.html?next=admin.html';
    window.location.replace(target);
  }

  function mountStudio() {
    studio.hidden = false;
    loadStats();
    loadPosts();
  }

  async function loadCategories() {
    try {
      const result = await api.apiFetch('/api/categories');
      for (const c of result.data || []) {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = c.name;
        categorySelect.appendChild(opt);
      }
    } catch { /* optional field — ignore */ }
  }

  // Boot: verify the token + role against the server before mounting anything.
  (async () => {
    const user = await ui.resolveUser();
    ui.renderAuthArea(document.querySelector('#auth-area'), user);
    ui.markActiveNav();
    if (user?.role === 'admin' && api.getToken()) {
      // Wait for the categories so a quick "Edit" click never saves a
      // blank category select over an existing value.
      await loadCategories();
      mountStudio();
    } else {
      mountDenied(user);
    }
  })();
})();
