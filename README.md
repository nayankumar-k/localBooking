# NearSlot — Hyperlocal Appointment Booking App (\$0/Month Stack)

Mobile-first native booking platform for barbers, doctors, wellness pros, and local appointment services—built to run at **\$0/month infrastructure cost** using **Expo (React Native + TypeScript)** + **Supabase Free Tier** (PostgreSQL + PostGIS + `btree_gist` + `pg_cron` + free Expo Push/FCM).

## Repository Layout

- `packages/shared/` — Zero-dependency domain engine & theme tokens:
  - `src/slotEngine.ts` — **Registration open/close timing**, split shifts, breaks, duration+buffer boundaries, advance booking horizon, `SAME_DAY_ONLY` token mode, manual & emergency pause, expired hold cleanup, concurrent active booking caps, **dual-party T-10m reminder planner** (`IMMINENT_CONFIRM` when `< 10 min` left!), live **`+10m` delay ripple**, Haversine + mobile service-radius check, and state machine validator.
  - `src/theme.ts` — **Botanical Teal**, **Warm Studio**, **Clear Sky**, and **Modern Violet** (Light & Dark modes) + category tinting.
  - `src/slotEngine.test.ts` — Automated edge-case suite (runs on Node 22+ with zero installs).
- `supabase/` — Ready-to-deploy **\$0/month backend**:
  - `migrations/0001_initial_schema.sql` — PostGIS radius search, **`EXCLUDE USING gist`** zero double-booking lock, `create_booking_atomic` RPC with registration open/close enforcement & transactional outbox, RLS policies, and `pg_cron` reminder trigger.
  - `functions/send-reminders/index.ts` — Free Expo Push / FCM dispatcher with `schedule_version` staleness guard.
  - `seed.sql` — Sample barbers, doctor clinic (`SAME_DAY_ONLY`), and mobile physio.
- `apps/mobile/` — **Expo Router native app** (works out of the box in 100% local demo mode OR connected to Supabase):
  - **Explore** (`1/3/5 km` range, category filter, live registration status pills, 1-tap slot hold)
  - **Provider Detail & Slot Picker** (live registration banner, service durations + buffers, day picker, Available / Held / Booked grid)
  - **Confirm Modal** (2-min hold countdown, Myself/Family selector, T-5/10/15/30m dual-party reminder picker + offline local backup alarm)
  - **Bookings / Live Pass** (animated countdown ring, delay ripple notice, cancel with local alarm cleanup)
  - **Provider Today Console** (`+ Walk-in`, `+10m` delay ripple, live **Registration Open/Close hours editor**, `SAME_DAY_ONLY` toggle, manual close, emergency 1-hr pause)
  - **Theme Studio** (live switch across all 4 palettes + Light/Dark mode + default alert offset)

## Quick Start

### 1. Run the Edge-Case Test Suite (Works Immediately)
```bash
npm test
```

### 2. Run the Mobile App (Local Interactive Demo Mode — \$0)
```bash
npm install
npm run mobile
```
Scan the QR code with **Expo Go** on Android/iOS (or press `a` for Android emulator).

### 3. Deploy Web / PWA to Vercel via GitHub Actions (\$0)
The repo includes [vercel.json](vercel.json) and [.github/workflows/vercel-deploy.yml](.github/workflows/vercel-deploy.yml), which runs `npm test` on every PR/push and automatically deploys **Preview** builds (PRs) and **Production** builds (`main`).

1. Push this repo to **GitHub**.
2. Run once locally to link your project and read your IDs:
   ```bash
   npx vercel link
   ```
   Open the generated `.vercel/project.json` (git-ignored) and copy `orgId` and `projectId`.
3. Create a Vercel token at [vercel.com/account/tokens](https://vercel.com/account/tokens).
4. In your GitHub repo go to **Settings → Secrets and variables → Actions** and add:
   - `VERCEL_TOKEN` *(required)*
   - `VERCEL_ORG_ID` *(required — `orgId` from `.vercel/project.json`)*
   - `VERCEL_PROJECT_ID` *(required — `projectId` from `.vercel/project.json`)*
   - `EXPO_PUBLIC_SUPABASE_URL` *(optional — blank keeps demo mode)*
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY` *(optional — blank keeps demo mode)*
5. Push to `main` (or trigger **Actions → Test & Deploy to Vercel → Run workflow**).

> **Tip:** To avoid duplicate deploys when using GitHub Actions, turn off automatic Git deployments in **Vercel → Project Settings → Git**.
> **Preview web build locally:** `npm install && npm run web` (or `npm run build:web`).

### 4. Connect Your Free Supabase Backend (Optional)
Follow [supabase/README.md](supabase/README.md) (~5 minutes, no credit card required).

## Edge Cases Covered
- Daily **registration open & close times** (`NOT_OPEN_YET`, `OPEN`, `closingSoon <= 30m`, `CLOSED_FOR_TODAY`)
- `cutoffBeforeCloseMin` clamping effective close before shift end
- **`SAME_DAY_ONLY`** mode (e.g., clinics opening daily tokens at 7:00 AM) vs **`ROLLING_DAYS`** horizon (`maxAdvanceDays`)
- Split shifts (morning + evening clinic), daily breaks, weekly off days, holiday exceptions, and registration time overrides
- Manual pause & **emergency 1-hr pause** overriding open registration
- Service **duration + buffer** overflow prevention against closing time and back-to-back bookings
- Expired 2-min checkout holds (`HELD`) automatically releasing slots
- Database-level **`EXCLUDE USING gist`** lock preventing simultaneous double-bookings
- Booking `< 10 min` before start skips T-10m and sends immediate `IMMINENT_CONFIRM` to **both** user and provider
- Live **`+10m` delay ripple** shifts upcoming bookings, increments `schedule_version`, and cancels stale reminder jobs
- **Mobile/home-visit** providers respecting both user search radius AND provider `serviceRadiusM`
- Per-user concurrent active booking cap (`maxActiveBookingsPerUser`) and note length validation
