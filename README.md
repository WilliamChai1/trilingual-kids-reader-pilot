# Little Sprout — Trilingual Kids Graded-Reader PWA

A standalone, subscription-ready **Trilingual Graded-Reader Progressive Web App (PWA)** for ages **3–8**, optimised for **Xiaomi Android (Chrome)** and **iPad (Safari)** in both portrait and landscape modes.

- **Live PWA URL:** https://williamchai1.github.io/trilingual-kids-reader-pilot/
- **Pilot Access Code (before Supabase keys are pasted):** `READ2026`
- **Languages:** UK British English (`en-GB`), Standard KSSR Bahasa Malaysia (`ms-MY` with toggleable *Suku Kata*), and Simplified Mandarin (`zh-CN` with toggleable Pinyin)
- **Ongoing AI Cost:** **RM 0** — all 69 neural `.mp3` narration clips (`en-GB-MaisieNeural`, `ms-MY-YasminNeural`, `zh-CN-XiaoxiaoNeural`) are pre-generated once at build time.

---

## 1. Enable Supabase Trial Mode (5-Minute Setup — 100% Isolated from ZentaLog)

> **ISOLATION RULE:** Create a **brand-new, separate 2nd Supabase project** (e.g. `trilingual-kids-reader`) — do **not** reuse your ZentaLog project. Supabase Free gives you **2 isolated projects**, each with its own 50,000 MAU / 500 MB DB / 5 GB egress allowance.
>
> **Why your Supabase usage stays near zero:** This PWA uses Supabase **only** for lightweight JSON (Email 6-digit OTP login, 7-day auto-trial / subscription expiry, 2-device anti-sharing checks, and reading progress — `< 2 KB` per session). Heavy `.webp` images and `.mp3` audio stay off Supabase (hosted via `config.js` / future Cloudflare R2).

### Steps
1. Open [Supabase Dashboard](https://supabase.com/dashboard) → **New Project** → name it `trilingual-kids-reader` (Region: **Singapore**).
2. In your new project, open **SQL Editor** → paste the entire contents of [`supabase/schema.sql`](supabase/schema.sql) → click **Run**.
   - Creates `profiles` (automatic 7-day Free Trial on signup), `device_sessions` (2-device limit), `reading_progress`, and strict Row Level Security (RLS).
3. Go to **Authentication → Providers → Email**:
   - Ensure **Enable Email provider** is ON and **Confirm email** is ON.
   - Under **Authentication → Email Templates → Magic Link**, ensure `{{ .Token }}` is displayed cleanly so parents see the **6-digit login code** clearly in their inbox.
4. Go to **Project Settings → API** and copy:
   - **Project URL** (`https://xxxxx.supabase.co`)
   - **Publishable / `anon` public key**
5. Open [`config.js`](config.js) and paste those two values:
   ```js
   supabase: {
     url: 'https://xxxxx.supabase.co',
     anonKey: 'your-public-anon-or-publishable-key',
   },
   ```
6. Commit and push to `main`. GitHub Pages redeploys automatically in ~20 seconds and switches the login screen to **Parent Email 6-Digit OTP + 7-Day Trial + 2-Device Limit**.

### Manually Activating a Paying Parent for 30 Days (Before Adding Stripe/Curlec)
Run this in your new Supabase project's **SQL Editor**:
```sql
update public.profiles
set subscription_status = 'active',
    plan_name = 'Monthly Family Pass',
    expires_at = greatest(expires_at, now()) + interval '30 days',
    updated_at = now()
where email = 'parent@example.com';
```

---

## 2. How to Change the Pilot Code or Swap Media Hosting Later

Open [`config.js`](config.js):
- **Pilot code fallback:** Change `accessCode: 'READ2026'` (active whenever `supabase.url` is blank).
- **Cloudflare R2 / CDN media swap:** Update `mediaBaseUrl` (e.g. `'https://media.yourdomain.com'`) without touching user accounts or reader code.

---

## 3. How to Add Book #2 (Same Template & RM 0 Pipeline)

1. Copy `data/story.json` to `data/book-02.json` and update the 12 pages following Level 1A/1B rules.
2. Add your optimised `.webp` illustrations (`1024×768`, `4:3`).
3. **Validate Trilingual Grammar & Storyline Rules:**
   ```bash
   python3 scripts/validate_story.py data/book-02.json
   ```
4. **Pre-Generate Neural `.mp3` Narration (One-Time, RM 0):**
   ```bash
   pip install edge-tts mutagen
   python3 scripts/generate_audio.py --story data/book-02.json --out assets/book-02/audio
   ```
5. **Build Private Archival EPUB3 (Optional Backup):**
   ```bash
   python3 scripts/build_epub.py --story data/book-02.json --out archive/book-02-trilingual.epub
   ```
6. Register Book #2 in [`data/catalog.json`](data/catalog.json) with `"status": "available"`, bump `CACHE_NAME` in `sw.js`, commit, and push to `main`.

---

## 4. Isolation & Anti-Leak Confirmation

- **Standalone Repository & Backend Only:** Exclusively `WilliamChai1/trilingual-kids-reader-pilot`. Zero other GitHub repositories (including ZentaLog) were touched or modified.
- **Zero Google Drive Exposure:** Zero `drive.google.com` URLs anywhere in the frontend, `config.js`, `catalog.json`, `story.json`, or service worker.
- **Private Archive Excluded from Web:** `.github/workflows/deploy-pages.yml` deploys only public PWA files and strictly excludes `/archive/`, `/scripts/`, and `/supabase/`.
