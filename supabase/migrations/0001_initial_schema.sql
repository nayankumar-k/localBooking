-- ============================================================================
-- NearSlot — Zero-Infra-Cost Supabase Schema (PostgreSQL + PostGIS + pg_cron)
-- Run in Supabase SQL Editor on a FREE tier project ($0/month).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- ----------------------------------------------------------------------------
-- 1. User Profiles (synced with Supabase Auth: Google / Email Magic Link)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT 'Guest',
  role TEXT NOT NULL DEFAULT 'USER' CHECK (role IN ('USER', 'PROVIDER', 'ADMIN')),
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  default_reminder_min INT NOT NULL DEFAULT 10 CHECK (default_reminder_min BETWEEN 1 AND 120),
  expo_push_token TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 2. Providers (supports Fixed Shop, Mobile/Home Visit, and Hybrid)
--    Includes full Registration Open/Close Timing controls.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS providers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Barber', 'Doctor', 'Wellness', 'Repair', 'Other')),
  badge TEXT NOT NULL DEFAULT 'Local Pro',
  location_mode TEXT NOT NULL DEFAULT 'FIXED' CHECK (location_mode IN ('FIXED', 'MOBILE', 'HYBRID')),
  location GEOGRAPHY(Point, 4326) NOT NULL,
  service_radius_m INT NOT NULL DEFAULT 5000 CHECK (service_radius_m BETWEEN 500 AND 50000),
  area_label TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  rating NUMERIC(2,1) NOT NULL DEFAULT 4.8,
  reviews_count INT NOT NULL DEFAULT 0,
  instant_book BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  -- Live Queue Controls
  delay_offset_min INT NOT NULL DEFAULT 0 CHECK (delay_offset_min BETWEEN 0 AND 240),
  emergency_paused_until TIMESTAMPTZ,
  -- Registration Open / Close Timing Controls
  registration_mode TEXT NOT NULL DEFAULT 'ROLLING_DAYS' CHECK (registration_mode IN ('SAME_DAY_ONLY', 'ROLLING_DAYS')),
  registration_opens_at TIME NOT NULL DEFAULT '08:00',
  registration_closes_at TIME NOT NULL DEFAULT '20:30',
  cutoff_before_close_min INT NOT NULL DEFAULT 30 CHECK (cutoff_before_close_min BETWEEN 0 AND 240),
  min_notice_min INT NOT NULL DEFAULT 10 CHECK (min_notice_min BETWEEN 0 AND 1440),
  max_advance_days INT NOT NULL DEFAULT 7 CHECK (max_advance_days BETWEEN 0 AND 90),
  daily_window_applies_to_future BOOLEAN NOT NULL DEFAULT FALSE,
  is_registration_paused BOOLEAN NOT NULL DEFAULT FALSE,
  pause_reason TEXT,
  slot_step_min INT NOT NULL DEFAULT 15 CHECK (slot_step_min BETWEEN 5 AND 120),
  max_active_bookings_per_user INT NOT NULL DEFAULT 2 CHECK (max_active_bookings_per_user BETWEEN 1 AND 10),
  tags TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT valid_registration_hours CHECK (registration_closes_at > registration_opens_at)
);

CREATE INDEX IF NOT EXISTS idx_providers_location_gist ON providers USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_providers_category_active ON providers (category, is_active);

-- ----------------------------------------------------------------------------
-- 3. Services (duration + buffer + price snapshotted on booking)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id UUID NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  duration_min INT NOT NULL CHECK (duration_min BETWEEN 5 AND 360),
  buffer_after_min INT NOT NULL DEFAULT 5 CHECK (buffer_after_min BETWEEN 0 AND 60),
  price INT NOT NULL CHECK (price >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- ----------------------------------------------------------------------------
-- 4. Working Shifts (supports split shifts: e.g. morning + evening clinic)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS shift_windows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id UUID NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
  day_of_week INT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  CONSTRAINT valid_shift_times CHECK (end_time > start_time)
);

CREATE TABLE IF NOT EXISTS daily_breaks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id UUID NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  label TEXT NOT NULL DEFAULT 'Break',
  CONSTRAINT valid_break_times CHECK (end_time > start_time)
);

-- ----------------------------------------------------------------------------
-- 5. Date Exceptions (holidays, extended hours, registration overrides)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS time_exceptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id UUID NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
  exception_date DATE NOT NULL,
  is_closed BOOLEAN NOT NULL DEFAULT FALSE,
  reason TEXT,
  override_shifts JSONB, -- [{"start":"10:00","end":"16:00"}]
  override_registration_open TIME,
  override_registration_close TIME,
  UNIQUE (provider_id, exception_date)
);

-- ----------------------------------------------------------------------------
-- 6. Bookings (Mathematical Zero Double-Booking via EXCLUDE USING gist)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id UUID NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  booked_for_name TEXT,
  service_id UUID REFERENCES services(id) ON DELETE SET NULL,
  service_name_snapshot TEXT NOT NULL,
  duration_min_snapshot INT NOT NULL,
  buffer_after_min_snapshot INT NOT NULL DEFAULT 0,
  price_snapshot INT NOT NULL,
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  -- Buffer-inclusive range prevents back-to-back sanitization overlaps!
  busy_range TSTZRANGE NOT NULL,
  status TEXT NOT NULL DEFAULT 'CONFIRMED' CHECK (status IN (
    'HELD', 'PENDING_APPROVAL', 'CONFIRMED', 'REMINDER_SENT',
    'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED',
    'CANCELLED_BY_USER', 'CANCELLED_BY_PROVIDER', 'REJECTED', 'EXPIRED', 'NO_SHOW'
  )),
  schedule_version INT NOT NULL DEFAULT 1,
  reminder_offset_min INT NOT NULL DEFAULT 10,
  is_walk_in BOOLEAN NOT NULL DEFAULT FALSE,
  note TEXT CHECK (char_length(note) <= 240),
  hold_expires_at TIMESTAMPTZ,
  idempotency_key TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Zero double-booking guarantee across active bookings & walk-ins
ALTER TABLE bookings
  DROP CONSTRAINT IF EXISTS no_overlapping_active_bookings;

ALTER TABLE bookings
  ADD CONSTRAINT no_overlapping_active_bookings
  EXCLUDE USING gist (
    provider_id WITH =,
    busy_range WITH &&
  )
  WHERE (status IN ('HELD', 'PENDING_APPROVAL', 'CONFIRMED', 'REMINDER_SENT', 'CHECKED_IN', 'IN_PROGRESS'));

CREATE INDEX IF NOT EXISTS idx_bookings_provider_time ON bookings (provider_id, start_time);
CREATE INDEX IF NOT EXISTS idx_bookings_customer ON bookings (customer_id, start_time DESC);

-- ----------------------------------------------------------------------------
-- 7. Notification Jobs (Replaces Redis/BullMQ for $0/month!)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notification_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  schedule_version INT NOT NULL,
  recipient_role TEXT NOT NULL CHECK (recipient_role IN ('CUSTOMER', 'PROVIDER')),
  recipient_user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('REMINDER', 'IMMINENT_CONFIRM', 'DELAY_RIPPLE', 'BOOKING_CREATED')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  fire_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'SENT', 'CANCELLED', 'FAILED')),
  attempts INT NOT NULL DEFAULT 0,
  last_error TEXT,
  dedupe_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notification_jobs_due
  ON notification_jobs (fire_at)
  WHERE status = 'PENDING';

-- ----------------------------------------------------------------------------
-- 8. Waitlist Entries (Smart Gap Filler)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS waitlist_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id UUID NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  desired_date DATE NOT NULL,
  notified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (provider_id, user_id, desired_date)
);

-- ----------------------------------------------------------------------------
-- 9. Hyperlocal Radius Search RPC (handles FIXED & MOBILE service radius!)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION discover_providers_nearby(
  p_lat DOUBLE PRECISION,
  p_lon DOUBLE PRECISION,
  p_radius_m INT DEFAULT 3000,
  p_category TEXT DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  name TEXT,
  category TEXT,
  badge TEXT,
  area_label TEXT,
  location_mode TEXT,
  rating NUMERIC,
  reviews_count INT,
  distance_m DOUBLE PRECISION,
  delay_offset_min INT,
  registration_opens_at TIME,
  registration_closes_at TIME,
  registration_mode TEXT,
  is_registration_paused BOOLEAN,
  emergency_paused_until TIMESTAMPTZ
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    p.id, p.name, p.category, p.badge, p.area_label, p.location_mode,
    p.rating, p.reviews_count,
    ST_Distance(p.location, ST_SetSRID(ST_MakePoint(p_lon, p_lat), 4326)::geography) AS distance_m,
    p.delay_offset_min, p.registration_opens_at, p.registration_closes_at,
    p.registration_mode, p.is_registration_paused, p.emergency_paused_until
  FROM providers p
  WHERE p.is_active = TRUE
    AND (p_category IS NULL OR p.category = p_category)
    AND ST_DWithin(
      p.location,
      ST_SetSRID(ST_MakePoint(p_lon, p_lat), 4326)::geography,
      CASE
        WHEN p.location_mode = 'MOBILE' THEN LEAST(p_radius_m, p.service_radius_m)
        ELSE p_radius_m
      END
    )
  ORDER BY distance_m ASC
  LIMIT 30;
$$;

-- ----------------------------------------------------------------------------
-- 10. Atomic Booking RPC (Registration gate + Cap + Exclude Lock + Reminders)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION create_booking_atomic(
  p_provider_id UUID,
  p_service_id UUID,
  p_start_time TIMESTAMPTZ,
  p_booked_for_name TEXT DEFAULT NULL,
  p_reminder_offset_min INT DEFAULT 10,
  p_note TEXT DEFAULT NULL,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_user_name TEXT;
  v_provider providers%ROWTYPE;
  v_service services%ROWTYPE;
  v_exc time_exceptions%ROWTYPE;
  v_now TIMESTAMPTZ := now();
  v_local_now TIMESTAMP;
  v_local_slot TIMESTAMP;
  v_open_time TIME;
  v_close_time TIME;
  v_days_ahead INT;
  v_active_count INT;
  v_end_time TIMESTAMPTZ;
  v_busy_end TIMESTAMPTZ;
  v_booking bookings%ROWTYPE;
  v_reminder_fire TIMESTAMPTZ;
  v_kind TEXT;
  v_cust_title TEXT;
  v_prov_title TEXT;
  v_existing bookings%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED';
  END IF;

  -- Idempotency check (safe retries on flaky mobile data)
  IF p_idempotency_key IS NOT NULL THEN
    SELECT * INTO v_existing FROM bookings WHERE idempotency_key = p_idempotency_key;
    IF FOUND THEN
      RETURN jsonb_build_object('ok', TRUE, 'booking', to_jsonb(v_existing), 'idempotent', TRUE);
    END IF;
  END IF;

  SELECT * INTO v_provider FROM providers WHERE id = p_provider_id AND is_active = TRUE;
  IF NOT FOUND THEN RAISE EXCEPTION 'PROVIDER_NOT_FOUND'; END IF;

  SELECT * INTO v_service FROM services WHERE id = p_service_id AND provider_id = p_provider_id AND is_active = TRUE;
  IF NOT FOUND THEN RAISE EXCEPTION 'SERVICE_NOT_FOUND'; END IF;

  SELECT COALESCE(full_name, 'Guest') INTO v_user_name FROM profiles WHERE id = v_user_id;

  -- Clean up expired holds so they never block real bookings
  UPDATE bookings SET status = 'EXPIRED'
  WHERE provider_id = p_provider_id AND status = 'HELD' AND hold_expires_at <= v_now;

  -- 1. Emergency / manual pause checks
  IF v_provider.emergency_paused_until IS NOT NULL AND v_now < v_provider.emergency_paused_until THEN
    RAISE EXCEPTION 'EMERGENCY_PAUSED: Bookings paused until %', v_provider.emergency_paused_until;
  END IF;
  IF v_provider.is_registration_paused THEN
    RAISE EXCEPTION 'PAUSED_BY_PROVIDER: %', COALESCE(v_provider.pause_reason, 'Registration paused');
  END IF;

  -- 2. Registration open/close & advance horizon checks (in provider timezone!)
  v_local_now := v_now AT TIME ZONE v_provider.timezone;
  v_local_slot := p_start_time AT TIME ZONE v_provider.timezone;
  v_days_ahead := v_local_slot::date - v_local_now::date;

  IF v_days_ahead < 0 THEN RAISE EXCEPTION 'CLOSED_DAY: Date is in the past'; END IF;
  IF v_provider.registration_mode = 'SAME_DAY_ONLY' AND v_days_ahead > 0 THEN
    RAISE EXCEPTION 'NOT_OPEN_YET: Same-day registration opens on % at %', v_local_slot::date, v_provider.registration_opens_at;
  END IF;
  IF v_days_ahead > v_provider.max_advance_days THEN
    RAISE EXCEPTION 'EXCEEDS_ADVANCE_WINDOW: Max % days ahead', v_provider.max_advance_days;
  END IF;

  SELECT * INTO v_exc FROM time_exceptions
  WHERE provider_id = p_provider_id AND exception_date = v_local_slot::date;
  IF FOUND AND v_exc.is_closed THEN
    RAISE EXCEPTION 'CLOSED_DAY: %', COALESCE(v_exc.reason, 'Holiday closure');
  END IF;

  v_open_time := COALESCE(v_exc.override_registration_open, v_provider.registration_opens_at);
  v_close_time := COALESCE(v_exc.override_registration_close, v_provider.registration_closes_at);

  IF v_days_ahead = 0 OR v_provider.daily_window_applies_to_future THEN
    IF v_local_now::time < v_open_time THEN
      RAISE EXCEPTION 'NOT_OPEN_YET: Registration opens at %', v_open_time;
    END IF;
    IF v_local_now::time >= v_close_time THEN
      RAISE EXCEPTION 'CLOSED_FOR_TODAY: Registration closed at %', v_close_time;
    END IF;
  END IF;

  -- 3. Minimum lead time
  IF p_start_time < v_now + make_interval(mins => v_provider.min_notice_min) THEN
    RAISE EXCEPTION 'MIN_NOTICE_VIOLATION: Must book at least % min ahead', v_provider.min_notice_min;
  END IF;

  -- 4. Abuse guard: max active bookings per user at this provider
  SELECT COUNT(*) INTO v_active_count FROM bookings
  WHERE provider_id = p_provider_id
    AND customer_id = v_user_id
    AND status IN ('PENDING_APPROVAL', 'CONFIRMED', 'REMINDER_SENT', 'CHECKED_IN', 'IN_PROGRESS')
    AND end_time > v_now;
  IF v_active_count >= v_provider.max_active_bookings_per_user THEN
    RAISE EXCEPTION 'MAX_ACTIVE_BOOKINGS: Limit of % reached', v_provider.max_active_bookings_per_user;
  END IF;

  -- 5. Compute end/busy range & insert (EXCLUDE constraint rejects races with 23P01!)
  v_end_time := p_start_time + make_interval(mins => v_service.duration_min);
  v_busy_end := v_end_time + make_interval(mins => v_service.buffer_after_min);

  INSERT INTO bookings (
    provider_id, customer_id, customer_name, booked_for_name,
    service_id, service_name_snapshot, duration_min_snapshot, buffer_after_min_snapshot, price_snapshot,
    start_time, end_time, busy_range, status, reminder_offset_min, note, idempotency_key
  ) VALUES (
    p_provider_id, v_user_id, v_user_name, NULLIF(trim(p_booked_for_name), ''),
    p_service_id, v_service.name, v_service.duration_min, v_service.buffer_after_min, v_service.price,
    p_start_time, v_end_time, tstzrange(p_start_time, v_busy_end, '[)'),
    CASE WHEN v_provider.instant_book THEN 'CONFIRMED' ELSE 'PENDING_APPROVAL' END,
    GREATEST(1, LEAST(120, COALESCE(p_reminder_offset_min, 10))),
    LEFT(p_note, 240), p_idempotency_key
  )
  RETURNING * INTO v_booking;

  -- 6. Transactional Outbox: enqueue dual-party T-10m (or imminent!) reminders
  v_reminder_fire := p_start_time - make_interval(mins => v_booking.reminder_offset_min);
  IF v_reminder_fire <= v_now THEN
    v_reminder_fire := v_now;
    v_kind := 'IMMINENT_CONFIRM';
    v_cust_title := format('Confirmed — starts soon at %s', v_provider.name);
    v_prov_title := format('Last-minute booking: %s', COALESCE(v_booking.booked_for_name, v_user_name));
  ELSE
    v_kind := 'REMINDER';
    v_cust_title := format('%s min to %s', v_booking.reminder_offset_min, v_provider.name);
    v_prov_title := format('Next up in %s min: %s', v_booking.reminder_offset_min, COALESCE(v_booking.booked_for_name, v_user_name));
  END IF;

  INSERT INTO notification_jobs (booking_id, schedule_version, recipient_role, recipient_user_id, kind, title, body, fire_at, dedupe_key)
  VALUES
    (
      v_booking.id, v_booking.schedule_version, 'CUSTOMER', v_user_id, v_kind,
      v_cust_title,
      format('%s (%s min). Tap for directions.', v_service.name, v_service.duration_min),
      v_reminder_fire,
      format('%s:%s:v%s:customer', lower(v_kind), v_booking.id, v_booking.schedule_version)
    ),
    (
      v_booking.id, v_booking.schedule_version, 'PROVIDER', v_provider.owner_id, v_kind,
      v_prov_title,
      format('%s (%s min) booked.', v_service.name, v_service.duration_min),
      v_reminder_fire,
      format('%s:%s:v%s:provider', lower(v_kind), v_booking.id, v_booking.schedule_version)
    )
  ON CONFLICT (dedupe_key) DO NOTHING;

  RETURN jsonb_build_object('ok', TRUE, 'booking', to_jsonb(v_booking));
EXCEPTION
  WHEN exclusion_violation THEN
    RETURN jsonb_build_object('ok', FALSE, 'error_code', 'SLOT_TAKEN', 'message', 'That slot was just booked. Please pick another time.');
END;
$$;

-- ----------------------------------------------------------------------------
-- 11. Row Level Security (Least Privilege)
-- ----------------------------------------------------------------------------
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE shift_windows ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_breaks ENABLE ROW LEVEL SECURITY;
ALTER TABLE time_exceptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE waitlist_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read active providers" ON providers FOR SELECT USING (is_active = TRUE);
CREATE POLICY "Owners manage own provider" ON providers FOR ALL USING (owner_id = auth.uid());
CREATE POLICY "Public read services" ON services FOR SELECT USING (is_active = TRUE);
CREATE POLICY "Public read shifts" ON shift_windows FOR SELECT USING (TRUE);
CREATE POLICY "Public read breaks" ON daily_breaks FOR SELECT USING (TRUE);
CREATE POLICY "Public read exceptions" ON time_exceptions FOR SELECT USING (TRUE);
CREATE POLICY "Users read own profile" ON profiles FOR SELECT USING (id = auth.uid());
CREATE POLICY "Users update own profile" ON profiles FOR UPDATE USING (id = auth.uid());
CREATE POLICY "Users read own bookings" ON bookings FOR SELECT USING (
  customer_id = auth.uid() OR EXISTS (
    SELECT 1 FROM providers p WHERE p.id = bookings.provider_id AND p.owner_id = auth.uid()
  )
);
CREATE POLICY "Users manage own waitlist" ON waitlist_entries FOR ALL USING (user_id = auth.uid());
-- notification_jobs is mutated strictly by SECURITY DEFINER RPCs and Edge Function service role.

-- ----------------------------------------------------------------------------
-- 12. pg_cron Scheduler (Runs every minute inside Postgres — ZERO Redis cost!)
--     Uncomment after deploying Edge Function & setting app.edge_url / secret.
-- ----------------------------------------------------------------------------
-- SELECT cron.schedule(
--   'nearslot-dispatch-reminders',
--   '* * * * *',
--   $$
--   SELECT net.http_post(
--     url := current_setting('app.settings.edge_function_url') || '/send-reminders',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'Authorization', 'Bearer ' || current_setting('app.settings.cron_secret')
--     ),
--     body := '{}'::jsonb
--   );
--   $$
-- );
