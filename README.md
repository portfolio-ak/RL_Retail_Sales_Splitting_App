# Raltherin Commission Checkout

A checkout screen for the sales floor where **each item is credited to the salesperson who sold it**, and teammates who helped can be **recognized without earning commission**.

| Feature | How it works |
|---|---|
| **Ringing up** | Who runs the register. New items are credited to them by default. |
| **Sold by** (each item) | Tap the name, then tap a teammate: two taps. *Give all items to …* reassigns the whole cart. |
| **Commission split** | Live per-salesperson totals. Each product has its own commission rate. |
| **Also helped** | Dropdown of names, recognition only. Anyone already earning commission on the sale is left out automatically. |
| **Reports** | Managers see commission by associate and helper recognition for any date range. |
| **Sign-in** | Each device signs in with a *register* code (checkout) or *manager* code (checkout + reports). |

---

## Folder structure

```
raltherin-commission/
├── client/                  Everything the browser loads
│   ├── html/                Pages: index.html (checkout), reports.html, login.html
│   ├── css/                 theme.css (shared), checkout.css, login.css
│   ├── js/                  utils.js, api.js, checkout.js, reports.js, login.js
│   └── images/              favicon + products/ (sample illustrated product photos)
├── server/                  Everything that runs on the server (Node.js + Express)
│   ├── server.js            Entry point: connects to MongoDB, starts listening
│   ├── app.js               Builds the app: security → static files → API → errors
│   ├── config/              index.js (settings from .env), db.js (MongoDB connection)
│   ├── middleware/          auth.js (sign-in/roles), security.js (headers, limits, CSRF), errorHandler.js
│   ├── models/              Associate, Product, Sale (MongoDB schemas)
│   ├── routes/              One file per API area: auth, settings, associates, products, sales, reports
│   └── utils/               validate.js (input-checking helpers)
├── shared/
│   └── commission.js        The commission + tax math, used by BOTH server and browser
├── scripts/                 seed.js (sample data), build-demo.js (standalone preview)
├── tests/                   Automated tests (no database needed)
├── docs/                    ARCHITECTURE.md (how it works, with pseudocode)
├── .github/                 CI workflow (tests + security audit) and Dependabot
├── .env.example             Template for your secrets. Copy it to .env.
├── SECURITY.md              Security measures and a pre-launch checklist
└── package.json             Dependencies and npm scripts
```

Every code file starts with a comment block explaining its **purpose** and its main logic in **pseudocode**. For the big picture, start with [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

---

## Run it on your computer

**You need:** [Node.js 20+](https://nodejs.org) and MongoDB, either [installed locally](https://www.mongodb.com/try/download/community) or a free [MongoDB Atlas](https://www.mongodb.com/atlas) database.

```bash
# 1. Open a terminal in this folder, then install dependencies
npm install

# 2. Create your secrets file and fill it in (see comments inside)
cp .env.example .env          # Windows PowerShell: copy .env.example .env

# 3. Load sample associates and products
npm run seed

# 4. Start the app
npm start                     # → http://localhost:3000
```

Sign in with the `REGISTER_CODE` or `MANAGER_CODE` you put in `.env`.

| Command | What it does |
|---|---|
| `npm start` | Run the app |
| `npm run dev` | Run and auto-restart when you edit server files |
| `npm run seed` | Load or refresh sample associates and products (safe to re-run) |
| `npm test` | Run the 23 automated tests (no database needed) |
| `npm run audit` | Check dependencies for known vulnerabilities |
| `npm run build:demo` | Build `dist/demo.html`, a no-server preview with sample data |

To use your real staff and catalog, edit the lists in `scripts/seed.js` and run `npm run seed` again. `imageUrl` can be a file in `client/images/products/` or any `https://` photo URL.

---

## Upload to GitHub

> ⚠️ **Never upload your `.env` file.** It holds your access codes and database password. `.gitignore` already excludes it, along with `node_modules/`. Don't remove those lines.

**Option A: GitHub Desktop (no command line)**
1. Install [GitHub Desktop](https://desktop.github.com) and sign in.
2. **File → Add local repository…** → choose this folder → click **create a repository** when asked.
3. Review the file list: you should **not** see `.env` or `node_modules`.
4. Write a summary (e.g. "Initial commit") → **Commit to main** → **Publish repository**. Keep **"Keep this code private"** ticked.

**Option B: command line**
```bash
git init
git add .
git status                    # double-check .env and node_modules are NOT listed
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/raltherin-commission.git
git push -u origin main
```
(Create the empty **private** repository on github.com first, without a README, so the push doesn't conflict.)

After the first push, GitHub runs the tests automatically (the **Actions** tab), and Dependabot opens pull requests when a dependency needs a security update.

---

## API reference

All endpoints are under `/api`, accept and return JSON, and require sign-in except `POST /auth/login`.

| Method | Path | Role | Notes |
|---|---|---|---|
| POST | `/auth/login` | none | `{ code }` → sets the session cookie |
| POST | `/auth/logout` | none | clears the cookie |
| GET | `/auth/me` | any | `{ role }` |
| GET | `/settings` | register | `{ taxRate, role }` |
| GET | `/associates` | register | active associates (`?all=true` for managers includes inactive) |
| POST | `/associates` | manager | `{ name, employeeId }` |
| PATCH | `/associates/:id` | manager | `{ name?, active? }` (deactivate when someone leaves) |
| GET | `/products?q=` | register | search SKU, style # or name |
| POST | `/products` | manager | `{ sku, name, priceCents, commissionRate, color?, size?, style?, imageUrl? }` |
| POST | `/sales` | register | `{ primaryAssociateId, items:[{productId, qty, associateId}], helperIds:[] }` |
| GET | `/sales`, `/sales/:id` | manager | recent sales / one sale |
| GET | `/reports/commissions?from=&to=` | manager | per-associate totals (dates as `YYYY-MM-DD`) |
| GET | `/reports/helpers?from=&to=` | manager | helper recognition counts |

---

## Known gaps before real payroll use
- **Per-person sign-in:** devices sign in with a shared code, so an associate could still ring a sale under someone else's name. Next step: a personal PIN per associate.
- **Returns and exchanges:** commission clawback on returns isn't built yet.

See [`SECURITY.md`](SECURITY.md) for the full security notes and launch checklist.
