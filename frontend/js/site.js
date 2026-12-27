// Public site: featured post + post grid + category filter + search.
// All requests go through apiFetch — loading & error states everywhere.
(() => {
  const api = window.flippressApi;
  const ui = window.flippressUi;
  const { escapeHtml, fmtDate } = ui;

  const grid = document.querySelector('#post-grid');
  const count = document.querySelector('#post-count');
  const catalogError = document.querySelector('#catalog-error');
  const catalogErrorText = document.querySelector('#catalog-error-text');
  const pagination = document.querySelector('#pagination');
  const featuredSlot = document.querySelector('#featured-slot');
  const chipsWrap = document.querySelector('#category-chips');
  const searchInput = document.querySelector('#search-input');

  const state = {
    page: 1,
    lastPage: 1,
    category: '',
    search: '',
    posts: [],
    featuredDone: false,
  };

  const loadingMarkup = (label) =>
    `<div class="loading-state"><span class="spinner" aria-hidden="true"></span><span>${label}</span></div>`;

  const coverMarkup = (post, cls = 'post-cover') => {
    const cat = post.category ? `<span class="cat-chip">${escapeHtml(post.category.name)}</span>` : '';
    if (post.cover_url) {
      return `<div class="${cls}"><img src="${escapeHtml(post.cover_url)}" alt="Cover of ${escapeHtml(post.title)}" loading="lazy">${cat}</div>`;
    }
    const initial = escapeHtml((post.title || '?').trim().slice(0, 1).toUpperCase());
    return `<div class="${cls}"><div class="cover-fallback" aria-hidden="true">${initial}</div>${cat}</div>`;
  };

  function renderFeatured(post) {
    if (!post) { featuredSlot.innerHTML = ''; return; }
    featuredSlot.innerHTML = `
      <a class="featured" href="post.html?slug=${encodeURIComponent(post.slug)}" aria-label="Featured: ${escapeHtml(post.title)}">
        ${coverMarkup(post, 'featured-cover')}
        <div class="featured-body">
          <span class="eyebrow">Featured</span>
          <h2>${escapeHtml(post.title)}</h2>
          <p>${escapeHtml(post.excerpt || '')}</p>
          <span class="byline">
            ${post.author ? `<span>${escapeHtml(post.author.name)}</span>` : ''}
            <span>${fmtDate(post.published_at)}</span>
          </span>
          <span class="read-more">Read the story →</span>
        </div>
      </a>`;
    featuredSlot.querySelector('a').style.textDecoration = 'none';
  }

  function renderGrid() {
    grid.setAttribute('aria-busy', 'false');
    if (!state.posts.length) {
      grid.innerHTML = `<div class="empty-state"><h3>No posts found.</h3><p>Try another search, or check back after the admin publishes.</p></div>`;
      return;
    }
    grid.innerHTML = state.posts.map((post) => `
      <article class="post-card">
        ${coverMarkup(post)}
        <div class="post-body">
          <h3><a href="post.html?slug=${encodeURIComponent(post.slug)}">${escapeHtml(post.title)}</a></h3>
          <p class="post-excerpt">${escapeHtml(post.excerpt || '')}</p>
          <div class="post-meta">
            <span>${fmtDate(post.published_at)}${post.comments_count !== undefined ? ` · ${post.comments_count} comment${post.comments_count === 1 ? '' : 's'}` : ''}</span>
            <a class="post-link" href="post.html?slug=${encodeURIComponent(post.slug)}">Read →</a>
          </div>
        </div>
      </article>`).join('');
  }

  // Concurrent calls (chip click + debounced search + pager) race — a slower
  // stale response must not overwrite a newer one. Last call wins.
  let loadSeq = 0;

  async function loadPosts(page = 1) {
    const seq = ++loadSeq;
    grid.setAttribute('aria-busy', 'true');
    grid.innerHTML = loadingMarkup('Loading posts…');
    catalogError.hidden = true;

    try {
      const query = new URLSearchParams({ page: String(page) });
      if (state.category) query.set('category', state.category);
      if (state.search) query.set('search', state.search);
      const result = await api.apiFetch(`/api/posts?${query}`);
      if (seq !== loadSeq) return; // a newer request is already in flight
      const items = Array.isArray(result.data) ? result.data : [];
      const meta = result.meta || {};
      const lastPage = Number(meta.last_page || 1);
      if (page > lastPage && lastPage >= 1) return loadPosts(lastPage);

      state.posts = items;
      state.page = Number(meta.current_page || 1);
      state.lastPage = lastPage;
      count.textContent = meta.total ?? items.length;

      // First unfiltered load also feeds the featured slot.
      if (!state.featuredDone && !state.category && !state.search) {
        renderFeatured(items[0]);
        state.featuredDone = true;
      }
      renderGrid();
      pagination.hidden = state.lastPage <= 1;
      document.querySelector('#page-label').textContent = `Page ${state.page} of ${state.lastPage}`;
      document.querySelector('#prev-page').disabled = state.page <= 1;
      document.querySelector('#next-page').disabled = state.page >= state.lastPage;
    } catch (error) {
      if (seq !== loadSeq) return;
      grid.setAttribute('aria-busy', 'false');
      grid.innerHTML = '';
      pagination.hidden = true;
      count.textContent = '—';
      catalogErrorText.textContent = error.message;
      catalogError.hidden = false;
    }
  }

  async function loadCategories() {
    try {
      const result = await api.apiFetch('/api/categories');
      const cats = Array.isArray(result.data) ? result.data : [];
      const all = [{ slug: '', name: 'All' }, ...cats];
      chipsWrap.innerHTML = all.map((c) =>
        `<button class="chip${c.slug === state.category ? ' is-active' : ''}" type="button" data-slug="${escapeHtml(c.slug)}">${escapeHtml(c.name)}</button>`
      ).join('');
    } catch { /* categories are decorative — grid error state already covers failures */ }
  }

  chipsWrap.addEventListener('click', (event) => {
    const chip = event.target.closest('[data-slug]');
    if (!chip) return;
    state.category = chip.dataset.slug;
    chipsWrap.querySelectorAll('.chip').forEach((c) => c.classList.toggle('is-active', c === chip));
    loadPosts(1);
  });

  // Debounced live search.
  let searchTimer;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.search = searchInput.value.trim();
      loadPosts(1);
    }, 350);
  });

  document.querySelector('#catalog-retry').addEventListener('click', () => loadPosts(state.page));
  document.querySelector('#prev-page').addEventListener('click', () => loadPosts(state.page - 1));
  document.querySelector('#next-page').addEventListener('click', () => loadPosts(state.page + 1));

  // Boot: paint navbar from the verified session, then load content.
  (async () => {
    const user = await ui.resolveUser();
    ui.renderAuthArea(document.querySelector('#auth-area'), user);
    ui.markActiveNav();
    loadCategories();
    loadPosts();
  })();
})();
