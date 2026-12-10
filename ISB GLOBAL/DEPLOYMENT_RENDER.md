# Isbank Global — Render.com Production Deployment Guide

## 1. Quick Deploy on Render
1. Download the full source code `.zip` directly from `/admin/` (**Export Render Source (.zip)**) or push this repository to GitHub/GitLab.
2. On [Render Dashboard](https://dashboard.render.com), choose **New + -> Blueprint** (auto-reads `render.yaml`) or **New + -> Web Service**:
   - **Root Directory**: Leave blank when pushing the contents of the downloaded `.zip` directly to the top level of your GitHub repository (where `package.json` sits at root). If your GitHub repo puts the files inside a subfolder (such as `ISB GLOBAL`), set **Root Directory** to `ISB GLOBAL` (otherwise Render fails with `ENOENT: open '/opt/render/project/src/package.json'`).
   - **Runtime**: Node (22.x / 24.x)
   - **Build Command**: `npm install --include=dev && npm run build`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/api/health`
3. Attach a **Persistent Disk** mounted at `/var/data` and set `DATA_DIR=/var/data` so your SQLite banking database (`isbank.db`) persists across deploys and restarts.

## 2. Environment Variables (Render -> Environment)
- `NODE_ENV`: `production`
- `DATA_DIR`: `/var/data`
- `RESEND_API_KEY`: Your Resend.com API key (`re_...`)
- `RESEND_FROM`: `Isbank Global <support@isbglobal.online>` (verify your domain in Resend -> Domains so emails deliver from `@isbglobal.online`)
- `ADMIN_USERNAME` & `ADMIN_PASSWORD`: Optional. If omitted, visit `/admin/` on first launch to claim your admin username and password directly in the UI (stored hashed in SQLite; changeable anytime inside `/admin/`).

## 3. Connect Your Custom Domain
1. In Render Web Service -> **Settings -> Custom Domains**, add your owned domain (e.g. `isbglobal.online` and `www.isbglobal.online`).
2. Add the DNS A / CNAME records provided by Render at your domain registrar.
3. Render provisions automatic TLS/HTTPS certificates globally.
