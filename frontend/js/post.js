// Post detail page: article by slug + comments (protected endpoints).
(() => {
  const api = window.flippressApi;
  const ui = window.flippressUi;
  const { escapeHtml, fmtDate } = ui;

  const slot = document.querySelector('#article-slot');
  const postError = document.querySelector('#post-error');
  const postErrorText = document.querySelector('#post-error-text');
  const commentsSection = document.querySelector('#comments');
  const commentList = document.querySelector('#comment-list');
  const commentCount = document.querySelector('#comment-count');
  const commentGate = document.querySelector('#comment-gate');
  const commentForm = document.querySelector('#comment-form');
  const commentSubmit = document.querySelector('#comment-submit');
  const commentsError = document.querySelector('#comments-error');
  const commentsErrorText = document.querySelector('#comments-error-text');
  const bodyError = document.querySelector('#comment-body-error');

  const slug = new URLSearchParams(window.location.search).get('slug') || '';
  let currentUser = null;
  let post = null;

  function renderArticle() {
    const cover = post.cover_url
      ? `<div class="article-cover"><img src="${escapeHtml(post.cover_url)}" alt="Cover of ${escapeHtml(post.title)}"></div>`
      : '';
    slot.innerHTML = `
      <div class="article-hero">
        ${post.category ? `<div class="eyebrow">${escapeHtml(post.category.name)}</div>` : ''}
        <h1>${escapeHtml(post.title)}</h1>
        <div class="byline">
          ${post.author ? `<span>${escapeHtml(post.author.name)}</span>` : ''}
          <span>${fmtDate(post.published_at)}</span>
          <span>${post.comments_count ?? post.comments?.length ?? 0} comment${(post.comments_count ?? post.comments?.length ?? 0) === 1 ? '' : 's'}</span>
        </div>
      </div>
      ${cover}
      <div class="article-body">${(post.body || '').split(/\n{2,}/).map((p) => `<p>${escapeHtml(p)}</p>`).join('')}</div>`;
    document.title = `${post.title} — FlipPress`;
    slot.setAttribute('aria-busy', 'false');
    commentsSection.hidden = false;
  }

  function canDelete(comment) {
    return currentUser && (
      currentUser.role === 'admin' ||
      comment.author?.id === currentUser.id
    );
  }

  function renderComments() {
    const items = post.comments || [];
    commentCount.textContent = post.comments_count ?? items.length;
    commentList.innerHTML = items.length
      ? items.map((c) => `
          <div class="comment">
            <span class="comment-avatar" aria-hidden="true">${escapeHtml((c.author?.name || '?').slice(0, 1).toUpperCase())}</span>
            <div class="comment-body">
              <div class="comment-head">
                <strong>${escapeHtml(c.author?.name || 'Member')}</strong>
                <time>${fmtDate(c.created_at)}</time>
                ${canDelete(c) ? `<button class="btn btn-sm btn-danger" type="button" data-del="${c.id}">Delete</button>` : ''}
              </div>
              <p>${escapeHtml(c.body)}</p>
            </div>
          </div>`).join('')
      : '<p style="color:var(--muted)">No comments yet — be the first.</p>';

    // Comment form only for logged-in users; guests get the gate panel —
    // and its Log in link carries ?next= back to THIS post.
    const loggedIn = Boolean(currentUser && api.getToken());
    commentForm.hidden = !loggedIn;
    commentGate.hidden = loggedIn;
    const backHere = encodeURIComponent(`post.html?slug=${slug}`);
    commentGate.querySelector('a[href^="login.html"]')?.setAttribute('href', `login.html?next=${backHere}`);
    commentGate.querySelector('a[href^="register.html"]')?.setAttribute('href', `register.html?next=${backHere}`);
  }

  async function loadPost() {
    slot.setAttribute('aria-busy', 'true');
    if (!slug) {
      // No ?slug= in the URL — /api/posts/ would return the LIST and the
      // renderer would crash on an array. Show the friendly state instead.
      slot.setAttribute('aria-busy', 'false');
      slot.innerHTML = '';
      postErrorText.textContent = 'No post selected.';
      postError.hidden = false;
      return;
    }
    try {
      const result = await api.apiFetch(`/api/posts/${encodeURIComponent(slug)}`);
      post = result.data;
      if (!post || typeof post.slug !== 'string') throw new Error('Post not found.');
      renderArticle();
      renderComments();
    } catch (error) {
      slot.innerHTML = '';
      postErrorText.textContent = slug ? error.message : 'No post selected.';
      postError.hidden = false;
      commentsSection.hidden = true;
    }
  }

  commentForm.addEventListener('input', (event) => {
    if (event.target.name === 'body') {
      bodyError.textContent = '';
      event.target.removeAttribute('aria-invalid');
      commentsError.hidden = true;
    }
  });

  commentForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    bodyError.textContent = '';
    commentsError.hidden = true;
    commentSubmit.disabled = true;
    commentSubmit.textContent = 'Posting…';
    try {
      await api.apiFetch(`/api/posts/${post.id}/comments`, {
        method: 'POST',
        data: { body: commentForm.elements.body.value },
      });
      commentForm.reset();
      await loadPost();
      document.querySelector('#comments').scrollIntoView({ behavior: 'smooth', block: 'end' });
    } catch (error) {
      if (error.status === 401) { api.clearSession(); window.location.reload(); return; }
      if (error.status === 422 && error.errors?.body?.length) {
        commentForm.elements.body.setAttribute('aria-invalid', 'true');
        bodyError.textContent = error.errors.body[0];
      } else {
        commentsErrorText.textContent = error.message;
        commentsError.hidden = false;
      }
    } finally {
      commentSubmit.disabled = false;
      commentSubmit.textContent = 'Post comment';
    }
  });

  commentList.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-del]');
    if (!button) return;
    if (!window.confirm('Delete this comment?')) return;
    button.disabled = true;
    button.textContent = '…';
    try {
      await api.apiFetch(`/api/comments/${button.dataset.del}`, { method: 'DELETE' });
      await loadPost();
    } catch (error) {
      if (error.status === 401) { api.clearSession(); window.location.reload(); return; }
      commentsErrorText.textContent = error.message;
      commentsError.hidden = false;
      button.disabled = false;
      button.textContent = 'Delete';
    }
  });

  (async () => {
    currentUser = await ui.resolveUser();
    ui.renderAuthArea(document.querySelector('#auth-area'), currentUser);
    ui.markActiveNav();
    loadPost();
  })();
})();
