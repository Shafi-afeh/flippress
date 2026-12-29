// Quiz page — "guess the title from the synopsis".
//
// How it works, mapped to the assignment rules:
//  - Rule 1 (take a question): GET /api/quiz/question creates a NEW question
//    server-side; pressing "Next question" always works, even mid-question.
//  - Rules 5+6 (backend decides): the question payload has NO correct flag —
//    only {id, title} options. Clicking an option POSTs its media id and the
//    SERVER returns {correct, correct_title}; we just paint the verdict.
//  - Rule 7 (answer once): the server rejects a second submission with 409;
//    locally we also lock the option buttons after the first click.
//  - Rule 13 (no covers): nothing but the synopsis text and title buttons
//    is rendered — cover_url is never requested or shown.
(() => {
  const api = window.flippressApi;
  const ui = window.flippressUi;

  // Elements — all user-visible strings go through textContent/escapeHtml.
  const scoreCorrect = document.getElementById('score-correct');
  const scoreAnswered = document.getElementById('score-answered');
  const card = document.getElementById('quiz-card');
  const idle = document.getElementById('quiz-idle');
  const synopsisEl = document.getElementById('quiz-synopsis');
  const optionsEl = document.getElementById('quiz-options');
  const verdictEl = document.getElementById('quiz-verdict');
  const nextBtn = document.getElementById('quiz-next');
  const nextLabel = document.getElementById('quiz-next-label');
  const errorBox = document.getElementById('quiz-error');
  const errorText = document.getElementById('quiz-error-text');

  // The question currently on screen — needed to POST the answer.
  let current = null;

  const showError = (message) => {
    errorText.textContent = message;
    errorBox.hidden = false;
  };

  // Guests get bounced to login and come straight back here after it.
  async function guard() {
    if (!api.getToken()) {
      location.replace('login.html?next=quiz.html');
      return false;
    }
    const user = await ui.resolveUser();
    if (!user) { location.replace('login.html?next=quiz.html'); return false; }
    ui.renderAuthArea(document.getElementById('auth-area'), user);
    ui.markActiveNav();
    return true;
  }

  // Refresh the score strip (own score only — the API scopes it to the JWT).
  async function loadScore() {
    try {
      const s = await api.apiFetch('/api/quiz/score');
      scoreCorrect.textContent = s.correct;
      scoreAnswered.textContent = s.answered;
    } catch { /* stale score is harmless — next render retries */ }
  }

  // GET a fresh question and paint it. Server picks the correct post,
  // shuffles the four options — we trust the payload as-is.
  async function loadQuestion() {
    errorBox.hidden = true;
    nextBtn.disabled = true;
    nextLabel.textContent = 'Loading…';
    try {
      current = await api.apiFetch('/api/quiz/question');
      synopsisEl.textContent = current.synopsis;
      verdictEl.hidden = true;
      verdictEl.textContent = '';
      optionsEl.innerHTML = '';
      current.options.forEach((opt) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'quiz-option';
        btn.textContent = opt.title;
        btn.addEventListener('click', () => submitAnswer(opt, btn));
        optionsEl.appendChild(btn);
      });
      idle.hidden = true;
      card.hidden = false;
      nextLabel.textContent = 'Skip question';
    } catch (err) {
      showError(err.message || 'Could not load a question.');
      nextLabel.textContent = 'Try again';
    } finally {
      nextBtn.disabled = false;
    }
  }

  // POST the picked media id. The server grades it; we lock the buttons,
  // colour the result and reveal the correct title.
  async function submitAnswer(option, clickedBtn) {
    if (!current || clickedBtn.disabled) return;
    optionsEl.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    try {
      const res = await api.apiFetch(`/api/quiz/questions/${current.question_id}/answer`, {
        method: 'POST',
        data: { media_id: option.id },
      });
      clickedBtn.classList.add(res.correct ? 'is-correct' : 'is-wrong');
      optionsEl.querySelectorAll('button').forEach((b) => {
        if (b.textContent === res.correct_title) b.classList.add('is-correct');
      });
      verdictEl.hidden = false;
      verdictEl.textContent = res.correct
        ? `Correct — it was “${res.correct_title}”.`
        : `Wrong — the right answer was “${res.correct_title}”.`;
      verdictEl.className = `quiz-verdict ${res.correct ? 'ok' : 'bad'}`;
      nextLabel.textContent = 'Next question';
      loadScore();
    } catch (err) {
      // 409 = already answered on the server; 403 = not your question.
      showError(err.message || 'Could not submit the answer.');
      optionsEl.querySelectorAll('button').forEach((b) => { b.disabled = false; });
    }
  }

  nextBtn.addEventListener('click', loadQuestion);

  // Boot: verify the session, then paint score + idle state.
  (async () => { if (await guard()) loadScore(); })();
})();
