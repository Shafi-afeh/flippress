// Login & register pages: submit -> store JWT -> go home.
// The demo credential chips type themselves into the inputs on tap.
(() => {
  const api = window.flippressApi;

  const form = document.querySelector('#login-form') || document.querySelector('#register-form');
  if (!form) return;
  const isRegister = form.id === 'register-form';
  const submitButton = document.querySelector('#submit-button');
  const submitLabel = submitButton.querySelector('span');
  const formStatus = document.querySelector('#form-status');
  const fieldNames = isRegister ? ['name', 'email', 'password'] : ['email', 'password'];

  const errorEl = (name) => document.querySelector(`#${name}-error`);

  function clearErrors() {
    for (const name of fieldNames) {
      form.elements[name]?.removeAttribute('aria-invalid');
      const el = errorEl(name);
      if (el) el.textContent = '';
    }
    formStatus.hidden = true;
  }

  function showStatus(message, kind) {
    formStatus.textContent = message;
    formStatus.className = `form-status is-${kind}`;
    formStatus.hidden = false;
  }

  // Per-field 422 validation errors from Laravel's Form Requests.
  function showFieldErrors(errors, fallback) {
    clearErrors();
    let firstInvalid = null;
    for (const name of fieldNames) {
      const messages = errors?.[name];
      if (messages?.length) {
        const input = form.elements[name];
        input?.setAttribute('aria-invalid', 'true');
        const el = errorEl(name);
        if (el) el.textContent = messages[0];
        firstInvalid ||= input;
      }
    }
    showStatus(fallback || 'Please fix the highlighted fields.', 'error');
    firstInvalid?.focus();
  }

  // A session can already exist — the login page then acts as an account
  // switcher instead of bouncing the visitor back to the site.
  const existingUser = api.getStoredUser();
  if (api.getToken() && existingUser && !isRegister) {
    const note = document.querySelector('.auth-card > p');
    if (note) note.textContent = `Signed in as ${existingUser.name} — pick a chip or enter other credentials to switch.`;
  }

  const params = new URLSearchParams(window.location.search);
  // ?next=<local page> returns the visitor where they came from after login
  // (the comment gate links here). Only plain local .html targets allowed —
  // anything else (external URL, javascript:) falls back to the default.
  const nextParam = params.get('next');
  const safeNext = nextParam && /^[\w-]+\.html(\?[^\s]*)?$/.test(nextParam) ? nextParam : null;

  // Chip-driven logins use location.replace so the login page leaves the
  // history stack — otherwise Back lands here and the chip re-logs them in.
  let autoSubmitted = false;

  // Demo credential chips: type the email & password into the inputs,
  // then submit the form automatically — one tap and you're inside.
  // The busy flag stops a second chip from racing the typing animation.
  let typing = false;
  document.querySelectorAll('.demo-chip').forEach((chip) => {
    chip.addEventListener('click', async () => {
      if (typing) return;
      typing = true;
      const emailInput = form.elements.email;
      const passwordInput = form.elements.password;
      const type = async (el, text) => {
        el.value = '';
        for (const ch of text) {
          el.value += ch;
          await new Promise((r) => setTimeout(r, 18));
        }
      };
      chip.disabled = true;
      clearErrors();
      await type(emailInput, chip.dataset.email);
      await type(passwordInput, chip.dataset.password);
      chip.disabled = false;
      typing = false;
      emailInput.dispatchEvent(new Event('input', { bubbles: true }));
      passwordInput.dispatchEvent(new Event('input', { bubbles: true }));
      autoSubmitted = true;
      form.requestSubmit(); // auto-login after the credentials are typed
    });
  });

  // Deep-link support: login.html?demo=admin pre-clicks the matching chip
  // (used by the "Log in as admin" button on the Studio guard page).
  // Whitelisted values only — an arbitrary ?demo= string would throw inside
  // querySelector and kill the whole page script.
  const demo = params.get('demo');
  if (['admin', 'user'].includes(demo)) {
    document.querySelector(`.demo-chip.is-${demo}`)?.click();
  }

  form.addEventListener('input', (event) => {
    if (fieldNames.includes(event.target.name)) {
      event.target.removeAttribute('aria-invalid');
      const el = errorEl(event.target.name);
      if (el) el.textContent = '';
      formStatus.hidden = true;
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearErrors();
    submitButton.disabled = true;
    submitLabel.textContent = 'Please wait…';

    try {
      if (isRegister) {
        // Register returns the user but no token — log in right after so
        // the JWT lands in storage in the same click.
        const payload = Object.fromEntries(new FormData(form).entries());
        await api.register(payload);
        const { user, token } = await api.login(payload.email, payload.password);
        api.setToken(token);
        api.setStoredUser(user);
      } else {
        const { user, token } = await api.login(
          form.elements.email.value,
          form.elements.password.value
        );
        api.setToken(token);
        api.setStoredUser(user);
      }
      // ?next= wins, then admins land in the Studio, readers on the site.
      const target = safeNext || (api.getStoredUser()?.role === 'admin' ? 'admin.html' : 'index.html');
      if (autoSubmitted) {
        window.location.replace(target);
      } else {
        window.location.assign(target);
      }
    } catch (error) {
      if (error.status === 422) {
        showFieldErrors(error.errors, error.message);
      } else {
        showStatus(error.message, 'error'); // 401 bad credentials, CORS, etc.
      }
      submitButton.disabled = false;
      submitLabel.textContent = isRegister ? 'Create account' : 'Log in';
    }
  });
})();
