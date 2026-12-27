// Centralized API base URL — the single place the Laravel address lives.
// A pure static frontend can't read .env at runtime, so this file plays that
// role: change it once (local -> production) and every request follows.
// The same variable is documented in .env.example.
window.FLIPPRESS_API_BASE_URL = 'http://127.0.0.1:8002';
