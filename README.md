# FlipPress — a minimal WordPress-style CMS

A full-stack mini CMS: **Laravel 13 + JWT API** backend (`backend/`) and a pure **HTML/CSS/JS** frontend (`frontend/`) styled after Apple's design language.

Admins publish posts (with cover uploads, categories, draft/published) from a protected Studio panel. Guests read the public site. Logged-in members comment on posts.

![Home](screenshots/home.png)

## Screenshots

| Public home | Post + comments |
|---|---|
| ![Home](screenshots/home.png) | ![Post](screenshots/post.png) |

| Login (demo chips) | Admin Studio |
|---|---|
| ![Login](screenshots/login.png) | ![Studio](screenshots/studio.png) |

## Tech stack

| Layer | Tech |
|---|---|
| Backend | Laravel 13, `tymon/jwt-auth`, PHP 8.x |
| Database | SQLite (`backend/database/database.sqlite`) — swappable to MySQL via `.env` |
| Frontend | Vanilla HTML/CSS/JS — no build step, `fetch` + `FormData` |
| Auth | JWT (register/login/me/logout), RBAC (`admin` \| `user`) |
| Validation | Form Requests → uniform 422 JSON field errors |
| Media | `public` disk, `/storage/covers/…` served via `storage:link` |

## Architecture

[![Interactive architecture diagram](screenshots/architecture.png)](docs/architecture.html)

*Generated with [Archify](https://github.com/tt-a1i/archify) — open [`docs/architecture.html`](docs/architecture.html) locally for the interactive version with source citations, Focus mode and node index.*

```
Browser (frontend/, port 5600)            Laravel API (backend/, port 8002)
┌────────────────────────────┐   fetch    ┌──────────────────────────────┐
│ index.html  — public grid  │ ─────────▶ │ GET  /api/posts (published)  │
│ post.html   — article+cmts │            │ GET  /api/posts/{slug}       │
│ login.html  — JWT login    │            │ POST /api/auth/login         │
│ register.html              │            │ POST /api/auth/register      │
│ admin.html  — Studio       │ ─────────▶ │ /api/admin/*  (role:admin)   │
└────────────────────────────┘            └──────────────┬───────────────┘
          config.js → FLIPPRESS_API_BASE_URL             │
                                              SQLite database.sqlite
                                          users · posts · categories · comments
```

- **JWT flow:** `login` → `{ user, token }` → token in `localStorage` → every request sends `Authorization: Bearer <token>` → `auth:api` middleware verifies → `role:admin` middleware guards the Studio endpoints → `logout` invalidates the token server-side.
- **Roles:** guests read; `user` comments; `admin` does everything + Studio panel. The frontend **redirects** non-admins away from `admin.html` (guests → login with `?next=`, members → home) — and the API still rejects them with 401/403 regardless.
- **Uploads:** `multipart/form-data` + `cover` field. Updates use `POST` + `_method=PATCH` (Laravel method spoofing — PHP can't parse multipart on PATCH).

## Folder structure

```
flippress/
├── backend/                  # Laravel API
│   ├── app/Http/Controllers  # Auth, Post, AdminPost, Comment, Category
│   ├── app/Http/Requests     # Validation (422 JSON errors)
│   ├── app/Http/Resources    # PostResource, CommentResource, CategoryResource, UserResource
│   ├── app/Http/Middleware   # RoleMiddleware ('role:admin')
│   ├── app/Services          # PostCoverService (upload/replace/remove/delete lifecycle)
│   ├── routes/api.php        # All endpoints (+ rate limiting)
│   └── database/seeders      # Demo accounts, categories, sample posts
├── frontend/
│   ├── index.html            # Public site: featured + grid + filters + search
│   ├── post.html             # Article page + comments
│   ├── login.html            # Login + tap-to-fill demo credentials
│   ├── register.html
│   ├── admin.html            # Admin Studio (posts table + editor) — redirects non-admins
│   ├── config.js             # Centralized API base URL
│   ├── .env.example
│   └── js/                   # api.js · ui.js · site.js · post.js · admin.js · auth-pages.js
├── docs/
│   └── architecture.html     # Interactive Archify diagram (source-cited)
├── screenshots/              # README screenshots
└── postman/
    └── FlipPress_API.postman_collection.json
```

## Run it locally

```bash
# 1. Backend
cd backend
composer install
cp .env.example .env
php artisan key:generate
php artisan jwt:secret
php artisan migrate --seed
php artisan storage:link
php artisan serve --port=8002        # -> http://127.0.0.1:8002

# 2. Frontend (new terminal, from repo root)
php -S 127.0.0.1:5600 -t frontend    # or VS Code Live Server on port 5600
```

Open `http://127.0.0.1:5600`. If ports differ, update `frontend/config.js` (API side) and `FRONTEND_URLS` in `backend/.env` (CORS side), then `php artisan config:clear`.

### Seeded accounts

| Role | Email | Password | Can |
|---|---|---|---|
| admin | `admin@flippress.test` | `admin1234` | Studio panel, posts CRUD, moderate comments |
| user | `user@flippress.test` | `password123` | Read + comment |

The login page has tap-to-fill chips for both accounts (demo feature).

## Database

SQLite file: `backend/database/database.sqlite`

| Table | Key columns | Notes |
|---|---|---|
| `users` | id, name, email, password, **role** (`admin`\|`user`), timestamps | `role` is **not** mass-assignable — set explicitly, never from request input |
| `posts` | id, user_id→users, category_id→categories, title, **slug** (unique), excerpt, body, cover_path, status (`draft`\|`published`), published_at | slugs auto-generated from title with collision-retry |
| `categories` | id, name, slug | seeded: Technology, Design, Tutorials, News |
| `comments` | id, post_id→posts, user_id→users, body, timestamps | author or admin may delete |

Seed data: 4 posts (3 published + 1 draft), 4 categories, 2 accounts, 1 comment.

## API endpoint documentation

Base URL: `http://127.0.0.1:8002/api`

| Method | Endpoint | Auth | Role | Description |
|---|---|---|---|---|
| POST | `/api/auth/register` | No | — | Register a reader (always `user` role) · throttled 10/min |
| POST | `/api/auth/login` | No | — | Returns `{ user, token }` JWT · throttled 5/min |
| GET | `/api/auth/me` · `/api/me` | Yes (Bearer) | any | Current user (`id`, `name`, `email`, `role`) |
| POST | `/api/auth/logout` | Yes (Bearer) | any | Invalidate the JWT server-side |
| GET | `/api/posts` | No | — | Published posts, paginated ×9 (`?search=`, `?category=`, `?page=`) |
| GET | `/api/posts/{slug}` | No | — | Post detail + latest 50 comments (drafts → 404) |
| GET | `/api/categories` | No | — | Categories with **published-only** post counts |
| POST | `/api/posts/{post}/comments` | Yes (Bearer) | any | Add comment `{"body": "…"}` · throttled 20/min |
| DELETE | `/api/comments/{id}` | Yes (Bearer) | any* | Own comments — or any if admin |
| GET | `/api/admin/stats` | Yes (Bearer) | admin | Dashboard counts `{ total, published, drafts, comments }` — unfiltered |
| GET | `/api/admin/posts` | Yes (Bearer) | admin | All posts incl. drafts, paginated ×10 (`?status=`, `?search=`) |
| POST | `/api/admin/posts` | Yes (Bearer) | admin | Create post · `multipart/form-data` + optional `cover` |
| GET | `/api/admin/posts/{id}` | Yes (Bearer) | admin | Single post (admin view) |
| PUT/PATCH | `/api/admin/posts/{id}` | Yes (Bearer) | admin | Update — file upload via `POST` + `_method=PATCH`; `cover_remove=1` deletes the cover |
| DELETE | `/api/admin/posts/{id}` | Yes (Bearer) | admin | Delete post + its cover file |

### Response shapes

```jsonc
// GET /api/posts/{slug}
{
  "data": {
    "id": 3, "title": "…", "slug": "…", "excerpt": "…", "body": "…",
    "status": "published",
    "cover_url": "http://127.0.0.1:8002/storage/covers/xxx.jpg",
    "category": { "id": 3, "name": "Tutorials", "slug": "tutorials" },
    "author":   { "id": 1, "name": "FlipPress Admin" },
    "comments": [ { "id": 1, "body": "…", "author": {…}, "created_at": "…" } ],
    "comments_count": 1,
    "published_at": "…", "created_at": "…", "updated_at": "…"
  }
}
```

Validation errors are Laravel-standard `422` → `{ "message": "…", "errors": { "field": ["msg"] } }` — the frontend maps each field's first message under its input.

## Features

**Public site**
- Featured post + paginated card grid, category chips, debounced live search
- Post page: cover, meta, comment thread; guests see a sign-in gate that returns them to the post after login (`?next=`)
- Safe rendering everywhere — all user content passes through `escapeHtml`

**Accounts**
- Register / login / logout with JWT; navbar reflects verified session on every page (`/api/auth/me` checked per load, fail-closed)
- Tap-to-fill demo chips on the login page (`?demo=admin` / `?demo=user` deep-links, whitelisted values only)

**Studio (`admin` only)**
- Dashboard stats from a dedicated unfiltered `/api/admin/stats` endpoint
- Posts table: status filter chips, search, pagination, edit / publish-toggle / delete
- Editor: create + edit in one form; category select, draft/published status
- Cover uploads: **drag & drop** zone, instant local preview, client-side type/size validation, replace on edit, explicit **Remove cover** (with Undo)
- Comment moderation: authors delete their own; admins delete any

## Hardening & polish pass

What was audited and fixed on top of the base feature set:

| Area | Fix |
|---|---|
| CSS | `[hidden]` was overridden by `display` classes → global `[hidden]{display:none!important}` guard (denied card, empty error boxes, comment form, pagination all leaked) |
| Routing | `admin.html` lock — guests redirect to `login?next=admin.html`, members to `index.html`; `location.replace` prevents back-button loops |
| Security | Rate limiting: login 5/min, register 10/min, comments 20/min |
| Security | LIKE search escapes `%`/`_`/`!` wildcards (`ESCAPE '!'`) — no pattern injection |
| Security | `posts_count` on public categories counts **published only** — drafts no longer leak |
| Security | `role` removed from `$fillable`; auth responses use `UserResource` (id/name/email/role only); `cover_path` (internal path) dropped from `PostResource` |
| Stability | Slug unique-index race → `QueryException` catch + retry with fresh slug (uploaded file cleaned on failure) |
| Stability | Bounded comment eager-load (latest 50); `comments_count` still reports the true total |
| Stability | Stale-response race in list loading → request-sequence guard (last call wins) |
| Stability | Session verify fails **closed** — unreachable API shows a retry panel instead of trusting stale roles |
| UX | `post.html` without `?slug` → friendly empty state; `?next=` return after login; invalid `?demo=` can no longer crash the page |
| UX | Blob-URL preview revoked on re-pick; edit waits for categories before populating; deleting the last row of the last page steps back one page |
| A11y | `:focus-visible` rings, `prefers-reduced-motion`, `aria-busy`/`aria-live` states, `scroll-margin` under the sticky navbar |

## Postman

`postman/FlipPress_API.postman_collection.json` — run in order; login steps auto-capture `admin_token` / `user_token` into collection variables and assert 401/403/201/422 where expected.

## Security notes

- Public registration never self-assigns `admin` — the role column is seeded only.
- All user-generated text renders through `escapeHtml` (no raw `innerHTML`) — the JWT sits in `localStorage`, so an XSS hole would leak it.
- `cover` uploads validate type (jpg/jpeg/png/webp) and size (≤ 5 MB) on **both** client and server.
- Secrets live in `backend/.env` (`APP_KEY`, `JWT_SECRET`, DB path) — never committed.
- Demo accounts/chips are for the local demo — change/remove before deploying anywhere public.
