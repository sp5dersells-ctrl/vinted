# Vinted Steal Radar

Production-style web app for resellers: it polls **live Vinted catalog search** on a timer, normalizes listing fields, and serves a purple/black dashboard + installable PWA.

## What “production ready” means here

- **Session-aware Vinted requests**: Vinted’s catalog JSON returns `401` without cookies. The server loads the regional homepage first, keeps cookies in memory, renews on `401/403`, and refreshes the session periodically.
- **Correct regional hosts**: e.g. `COUNTRY=uk` → `https://www.vinted.co.uk` (not `vinted.uk`).
- **Pricing fields**: **Listing** price vs **total** (what the buyer pays, including buyer protection) and estimated **buyer protection** delta when available.
- **Hardening**: safe static paths, security headers in production, manual refresh rate limiting, `POST`-only refresh, `/healthz` probe.
- **Deploy**: Dockerfile included; [Render](#deploy-on-render) blueprint + any Node 18+ host behind **HTTPS** (required for PWA install).

## Deploy on Render

Render gives you **HTTPS** and a public URL automatically. This app needs a **Web Service** (long‑running Node), not a static site.

### Option A — Blueprint (fastest)

1. Push this project to **GitHub** (or GitLab / Bitbucket).
2. In [Render](https://dashboard.render.com): **New** → **Blueprint**.
3. Connect the repo; Render reads [`render.yaml`](render.yaml).
4. After deploy, open the `*.onrender.com` URL.

### Option B — Web Service (manual)

1. **New** → **Web Service** → connect the repo.
2. **Runtime:** Node  
3. **Build command:** `npm install`  
4. **Start command:** `npm start`  
5. **Health check path:** `/healthz`  
6. Add the same variables as in `render.yaml` (or copy from [`.env.example`](.env.example)).  
   **Do not** set `PORT` yourself — Render injects it.

### Free tier note

On the **free** plan the service **spins down after ~15 minutes without HTTP traffic**. While it’s asleep, the in‑process timer does not run, so listings won’t refresh until something wakes the service.

**Mitigation (optional):** use a free external uptime ping (e.g. [UptimeRobot](https://uptimerobot.com) or [cron-job.org](https://cron-job.org)) on `GET https://YOUR-SERVICE.onrender.com/healthz` every **10 minutes** so the instance stays warm and your **5‑minute** refresh loop can keep running. For always‑on behavior, use a **paid** instance.

### Optional secrets on Render

- **`REFRESH_SECRET`** — set in the dashboard; then `POST /api/refresh` needs `Authorization: Bearer <your-secret>`.
- **`SEARCH_TEXT`**, **`CATALOG_IDS`**, **`VINTED_BASE_URL`** — add in **Environment** if you need them.

## Run locally

```bash
cp .env.example .env
npm run dev
```

Open `http://localhost:3000`.

### Environment highlights

| Variable | Purpose |
|----------|---------|
| `COUNTRY` | Region code: `uk`, `fr`, `de`, `us`, `nl`, … (see `lib/vinted.js`) |
| `VINTED_BASE_URL` | Override full origin, e.g. `https://www.vinted.co.uk` |
| `MAX_PRICE` / `PRICE_FROM` | Catalog price filters |
| `SEARCH_TEXT` | Free-text search |
| `ITEMS_PER_PAGE` | `5`–`96` |
| `REFRESH_MINUTES` | Server polling interval (`1`–`120`) |
| `REFRESH_SECRET` | If set, manual refresh requires `Authorization: Bearer <secret>` |
| `ALLOW_DEMO` | `true` to show sample cards when Vinted is unreachable (`false` default in production) |

## Docker

```bash
docker build -t steal-radar .
docker run -p 3000:3000 \
  -e NODE_ENV=production \
  -e COUNTRY=uk \
  -e CURRENCY=GBP \
  -e MAX_PRICE=80 \
  steal-radar
```

## PWA / “install app”

- **Chrome / Edge (desktop)**: install prompt when criteria are met; site must be served over **HTTPS** (localhost is exempt).
- **Safari**: install UX differs by OS version; use **Add to Dock / Home Screen** where available.

## Deal score (honest)

Vinted’s catalog payload does **not** include original retail MSRP. The **deal score** blends:

- How much of the buyer’s total goes to the listing (vs fees)
- Light boosts from favourites/views as demand signals

Tune sorting in `lib/vinted.js` if you want pure “cheapest first”.

## Legal / ToS

Vinted may change endpoints, rate-limit, or block automated access. This software is **not** affiliated with Vinted. Before going public at scale, review [Vinted’s Terms](https://www.vinted.co.uk/terms_and_conditions) and seek legal advice if needed.

## TLS / certificate errors

If Node logs `unable to get local issuer certificate` while `curl` works, your OS/Node CA store may be incomplete (common behind corporate proxies). Fix the trust store or set `NODE_EXTRA_CA_CERTS` to your PEM bundle — **do not** disable TLS verification in production.

## API

- `GET /api/listings` — cached feed (+ `error`, `errorCode` when upstream fails; stale data is kept when possible).
- `POST /api/refresh` — trigger refresh (rate limited; optional bearer secret).
- `GET /healthz` — load balancer probe.
