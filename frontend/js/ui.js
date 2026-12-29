// Shared UI helpers: HTML escaping, navbar auth state, logout flow.
// Every CMS page loads this so the navbar always reflects the session.
(() => {
  const api = window.flippressApi;

  // User content is ALWAYS escaped — the token sits in localStorage,
  // so an XSS hole in a rendered title/comment would leak it.
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);

  const fmtDate = (iso) => {
    if (!iso) return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return ''; // never print "Invalid Date"
    return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  };

  const initials = (name) => escapeHtml((name || '?').trim().slice(0, 1).toUpperCase());

  // Navbar: guests see Log in / Register; members see chip + logout.
  function renderAuthArea(container, currentUser) {
    if (!container) return;
    if (currentUser && api.getToken()) {
      const role = escapeHtml(currentUser.role || 'user');
      const adminLink = role === 'admin'
        ? '<a class="nav-link" href="admin.html">Studio</a>' : '';
      container.innerHTML = `
        ${adminLink}
        <a class="nav-link" href="index.html">Posts</a>
        <a class="nav-link" href="quiz.html">Quiz</a>
        <span class="user-chip">
          <span class="user-avatar" aria-hidden="true">${initials(currentUser.name)}</span>
          <span class="user-name">${escapeHtml(currentUser.name)}</span>
          <span class="role-badge role-${role}">${role}</span>
        </span>
        <button id="logout-button" class="btn btn-sm" type="button">Log out</button>`;
      container.querySelector('#logout-button').addEventListener('click', () => logoutAndReload());
    } else {
      container.innerHTML = `
        <a class="nav-link" href="index.html">Posts</a>
        <a class="nav-link" href="login.html">Log in</a>
        <a class="nav-cta" href="register.html">Register</a>`;
    }
  }

  // Logout: call the endpoint (invalidates the JWT server-side), then clear
  // local storage — removing the token alone leaves it valid until expiry.
  async function logoutAndReload() {
    try { await api.logout(); } catch { /* session still ends locally */ }
    api.clearSession();
    window.location.assign('index.html');
  }

  // Highlight the nav link matching the current page (Studio/Posts/Log in).
  function markActiveNav() {
    const here = location.pathname.split('/').pop() || 'index.html';
    document.querySelectorAll('.nav-link, .nav-cta').forEach((link) => {
      const href = link.getAttribute('href') || '';
      link.classList.toggle('is-active', href.split('?')[0] === here);
    });
  }

  // Verify the stored token against /api/auth/me on page load so the role
  // badge and admin guard trust the server, not stale localStorage data.
  async function resolveUser() {
    if (!api.getToken()) return null;
    try {
      const { user } = await api.me();
      api.setStoredUser(user);
      return user;
    } catch (error) {
      if (error.status === 401) api.clearSession();
      // Fail closed on ANY verification failure — a stale role must never
      // unlock the Studio while the server can't confirm it.
      return null;
    }
  }

  window.flippressUi = { escapeHtml, fmtDate, renderAuthArea, logoutAndReload, resolveUser, markActiveNav };
})();
