// Supabase Edge Function: send-reminders
// Dispatches due dual-party (customer + provider) push notifications via the
// 100% FREE Expo Push Service / FCM API. Zero Redis, zero paid SMS required.
//
// Deploy: supabase functions deploy send-reminders --no-verify-jwt

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

Deno.serve(async (req: Request) => {
  const cronSecret = Deno.env.get('CRON_SECRET');
  if (cronSecret) {
    const auth = req.headers.get('Authorization');
    if (auth !== `Bearer ${cronSecret}`) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
    }
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  // 1. Fetch due pending jobs joined with live booking state + push token
  const { data: jobs, error } = await supabase
    .from('notification_jobs')
    .select(`
      id, booking_id, schedule_version, recipient_role, kind, title, body, attempts,
      bookings!inner ( status, schedule_version ),
      profiles ( expo_push_token )
    `)
    .eq('status', 'PENDING')
    .lte('fire_at', new Date().toISOString())
    .lt('attempts', 3)
    .order('fire_at', { ascending: true })
    .limit(100);

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  let sent = 0;
  let cancelled = 0;
  let failed = 0;

  for (const job of jobs ?? []) {
    const liveBooking = Array.isArray(job.bookings) ? job.bookings[0] : job.bookings;
    const profile = Array.isArray(job.profiles) ? job.profiles[0] : job.profiles;

    // Edge case guard: if booking was cancelled or rescheduled (version bumped), silently cancel stale alert!
    const validStatus = ['CONFIRMED', 'PENDING_APPROVAL', 'REMINDER_SENT'].includes(liveBooking?.status);
    if (!validStatus || liveBooking?.schedule_version !== job.schedule_version) {
      await supabase.from('notification_jobs').update({ status: 'CANCELLED' }).eq('id', job.id);
      cancelled++;
      continue;
    }

    const pushToken = profile?.expo_push_token;
    if (!pushToken) {
      // Recipient hasn't granted push yet (local device backup alarm still protects them)
      await supabase.from('notification_jobs').update({
        status: 'FAILED',
        attempts: job.attempts + 1,
        last_error: 'Missing expo_push_token',
      }).eq('id', job.id);
      failed++;
      continue;
    }

    try {
      const res = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          to: pushToken,
          sound: 'default',
          priority: 'high',
          channelId: 'reminders_urgent',
          title: job.title,
          body: job.body,
          data: { bookingId: job.booking_id, role: job.recipient_role, kind: job.kind },
        }),
      });

      if (!res.ok) throw new Error(`Expo Push HTTP ${res.status}`);

      await supabase.from('notification_jobs').update({ status: 'SENT', attempts: job.attempts + 1 }).eq('id', job.id);
      if (job.kind === 'REMINDER') {
        await supabase.from('bookings').update({ status: 'REMINDER_SENT' }).eq('id', job.booking_id).eq('status', 'CONFIRMED');
      }
      sent++;
    } catch (err) {
      await supabase.from('notification_jobs').update({
        attempts: job.attempts + 1,
        last_error: err instanceof Error ? err.message : String(err),
        status: job.attempts + 1 >= 3 ? 'FAILED' : 'PENDING',
      }).eq('id', job.id);
      failed++;
    }
  }

  return new Response(JSON.stringify({ ok: true, sent, cancelled, failed }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
