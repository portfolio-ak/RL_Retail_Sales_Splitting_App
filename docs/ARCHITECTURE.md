# How the app works

This guide explains the moving parts in plain language, with pseudocode for the main flows. Each source file also has its own header comment.

## 1. The big picture

```
 ┌───────────────── Browser (store tablet / phone) ─────────────────┐
 │  client/html/index.html   ← structure                            │
 │  client/css/*.css         ← looks                                │
 │  client/js/checkout.js    ← behaviour                            │
 │  shared/commission.js     ← money math (preview)                 │
 └───────────────▲───────────────────────────────┬──────────────────┘
                 │ JSON over HTTPS + session cookie
 ┌───────────────┴───────────────────────────────▼──────────────────┐
 │  server/app.js  security headers → static files → /api routes     │
 │  server/middleware/   auth (roles), security (limits, CSRF), errors│
 │  server/routes/       sales, products, associates, reports, auth  │
 │  shared/commission.js ← SAME money math (authoritative)           │
 └───────────────┬──────────────────────────────────────────────────┘
                 │ Mongoose
           ┌─────▼─────┐
           │  MongoDB  │  associates · products · sales
           └───────────┘
```

**Why separate folders?** `client/` is public: anything in it can be downloaded by a browser. `server/` is private and never served. Keeping them apart makes it impossible to leak server code or secrets by accident. Inside `client/`, HTML (structure), CSS (looks) and JS (behaviour) live in their own folders, so each can change without touching the others.

**Why `shared/`?** The commission math runs in two places: the browser shows a live preview, and the server calculates what's actually saved. Both load the same file, so they can never disagree.

## 2. Data model

```
Associate   { name, employeeId, active }
Product     { sku, style, name, color, size, priceCents, commissionRate, imageUrl, active }
Sale        { receiptNo, primaryAssociate,
              lines[]       { product, qty, priceCents, commissionRate, associate, commissionCents, … },
              commissions[] { associate, salesCents, commissionCents, itemCount },
              helpers[]     { associate },             ← recognition only
              subtotalCents, taxCents, totalCents, createdByRole, createdAt }
```

* Money is always **whole cents** (`17250` = $172.50) to avoid rounding errors.
* A sale **copies** prices, rates and names at the moment of sale, so later price changes never rewrite old commission.
* Associates are **deactivated**, never deleted, so history stays readable.

## 3. Sign-in flow

```
device opens any page
  page script calls /api/...  → server replies 401 (no cookie)
  api.js redirects to /login?next=<page>

login page
  user types access code → POST /api/auth/login { code }
  server:
      IF code == MANAGER_CODE  (constant-time) → role = manager
      ELSE IF code == REGISTER_CODE           → role = register
      ELSE → 401 (and count toward the 10-tries limit)
      set signed, httpOnly, SameSite=Strict cookie { role, expires }
  browser goes back to <page> (only if it's a page on this site)

every later API call
  requireRole(minimum):
      cookie missing / tampered / expired → 401
      role too low (register asking for reports) → 403
      otherwise continue
```

## 4. Checkout flow

```
on load
  GET /api/settings, GET /api/associates
  "Ringing up" = remembered person on this device, else first associate

scan or search
  typing  → wait 180 ms → GET /api/products?q=…  → show results with photos
  Enter   → exact SKU/style match → add to cart

add to cart
  IF same product already in cart for the same seller → qty + 1
  ELSE new line { product, qty: 1, seller: "Ringing up", followsPrimary: true }

"Sold by" on a line
  tap pill → tap a name → line.seller = that person, followsPrimary = false
  "Give all items to X" → every line.seller = X

change "Ringing up"
  lines still marked followsPrimary move to the new person

render (after every change)
  result = calculateSale(cart, taxRate)          ← shared/commission.js
  draw each line, commission split, helper menu (minus anyone selling), totals

Complete sale
  POST /api/sales { primaryAssociateId, items:[{productId, qty, associateId}], helperIds }
  ↳ no prices sent
  show receipt dialog → clear cart
```

## 5. Saving a sale on the server

```
POST /api/sales
  requireRole(register)
  validate: ids are real ids · 1–100 lines · qty 1–99 · ≤ 20 helpers
  load products + associates from MongoDB (active only)
  IF any missing → 400 with a friendly message
  result = calculateSale(lines using DATABASE prices and rates, TAX_RATE)
  helpers = unique(helperIds) − anyone already earning commission
  save Sale { random receipt number, lines, commissions, helpers, totals, createdByRole }
  return the saved sale
```

## 6. Commission math (`shared/commission.js`)

```
subtotal = 0; perPerson = {}
FOR each line
    lineTotal  = price × qty
    commission = round(lineTotal × rate)
    subtotal  += lineTotal
    perPerson[seller] += lineTotal, commission, qty
tax   = round(subtotal × taxRate)
total = subtotal + tax
RETURN lines, subtotal, tax, total, perPerson sorted by commission (high → low)
```

Worked example (the three items from the mock-up, coat sold by Jordan):

| Item | Price | Rate | Seller | Commission |
|---|---|---|---|---|
| Wide-Leg Pant | $172.50 | 6% | Maya | $10.35 |
| Wool Twill Vest | $112.50 | 6% | Maya | $6.75 |
| Long Wool Coat | $349.00 | 8% | Jordan | $27.92 |

Subtotal $634.00 · Tax (8.25%) $52.31 · **Total $686.31** → Maya $17.10, Jordan $27.92, Priya recognized as helper.

## 7. Request pipeline (`server/app.js`)

```
request
 → helmet security headers (CSP, no framing, nosniff …)
 → static files?  /css /js /images /vendor /(pages)   → send file
 → /api/*
     → rate limit (600 / 15 min / IP)
     → same-origin check on POST/PATCH/DELETE
     → JSON-only bodies, max 20 KB
     → signed-cookie parser
     → route → requireRole(...) → handler
 → unknown /api path → 404 JSON
 → any thrown error → errorHandler → short safe message
```

## 8. Tests

`npm test` runs four files with Node's built-in test runner. The database is replaced by in-memory fakes (`tests/helpers.js`), so tests run anywhere, including GitHub Actions.

| File | Covers |
|---|---|
| `commission.test.js` | money math, rounding, validation |
| `sales.test.js` | saving a sale, helper rules, ignoring client prices, limits |
| `security.test.js` | sign-in, roles, cookie tampering, CSRF, headers, injection, file exposure, escaping |
| `ratelimit.test.js` | lock-out after 10 failed sign-ins |
