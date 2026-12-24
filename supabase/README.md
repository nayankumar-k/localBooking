# NearSlot — \$0/Month Supabase Setup

1. Create a **Free** project at https://supabase.com (no credit card required).
2. Open **SQL Editor** and run `migrations/0001_initial_schema.sql`.
3. Optionally run `seed.sql` to populate sample barbers, doctors, and wellness providers.
4. Enable **Google** and **Email** under **Authentication → Providers** (free up to 50,000 MAU — do **not** enable paid SMS OTP).
5. Deploy the free reminder worker:
   ```bash
   npx supabase functions deploy send-reminders --no-verify-jwt
   npx supabase secrets set CRON_SECRET=your-random-secret
   ```
6. Uncomment the `pg_cron` block at the bottom of `0001_initial_schema.sql` with your Edge Function URL and `CRON_SECRET`.
7. Copy your project URL and `anon` key into `apps/mobile/.env` (see `.env.example`).

> **Note:** Supabase Free projects pause after 7 days of zero traffic and can be unpaused in one click. Every booking also schedules an **on-device local OS notification** backup at T-10m so reminders work even offline.
