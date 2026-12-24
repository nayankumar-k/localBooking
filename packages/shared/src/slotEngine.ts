import type {
  BookingStatus,
  ComputedSlot,
  DelayRippleResult,
  ExistingBooking,
  PlannedNotificationJob,
  Provider,
  RegistrationStatusResult,
  RegistrationWindowConfig,
  Service,
  ValidationResult,
} from './types.ts';

const MS_PER_MIN = 60_000;
const MS_PER_DAY = 86_400_000;

export const ACTIVE_BOOKING_STATUSES: ReadonlySet<BookingStatus> = new Set<BookingStatus>([
  'HELD',
  'PENDING_APPROVAL',
  'CONFIRMED',
  'REMINDER_SENT',
  'CHECKED_IN',
  'IN_PROGRESS',
]);

export const BOOKING_TRANSITIONS: Record<BookingStatus, readonly BookingStatus[]> = {
  HELD: ['EXPIRED', 'PENDING_APPROVAL', 'CONFIRMED', 'CANCELLED_BY_USER'],
  PENDING_APPROVAL: ['CONFIRMED', 'REJECTED', 'CANCELLED_BY_USER', 'CANCELLED_BY_PROVIDER'],
  CONFIRMED: ['REMINDER_SENT', 'CHECKED_IN', 'CANCELLED_BY_USER', 'CANCELLED_BY_PROVIDER', 'NO_SHOW'],
  REMINDER_SENT: ['CHECKED_IN', 'CANCELLED_BY_USER', 'CANCELLED_BY_PROVIDER', 'NO_SHOW'],
  CHECKED_IN: ['IN_PROGRESS', 'CANCELLED_BY_PROVIDER', 'NO_SHOW'],
  IN_PROGRESS: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED_BY_USER: [],
  CANCELLED_BY_PROVIDER: [],
  REJECTED: [],
  EXPIRED: [],
  NO_SHOW: [],
};

// ---------------------------------------------------------------------------
// Timezone & Wall-Clock Helpers (zero deps, DST & half-hour offset safe)
// ---------------------------------------------------------------------------

export function parseHHMM(value: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) throw new Error(`Invalid HH:mm time: "${value}"`);
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh === 24 && mm === 0) return 1440;
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    throw new Error(`Out-of-range HH:mm time: "${value}"`);
  }
  return hh * 60 + mm;
}

export function formatMinutesTo12h(totalMin: number): string {
  const normalized = ((totalMin % 1440) + 1440) % 1440;
  const h24 = Math.floor(normalized / 60);
  const m = normalized % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

function getTimeZoneParts(epochMs: number, timeZone: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(new Date(epochMs));
  const map: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== 'literal') map[part.type] = Number(part.value);
  }
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === 24 ? 0 : map.hour,
    minute: map.minute,
    second: map.second,
  };
}

function getTimeZoneOffsetMs(epochMs: number, timeZone: string): number {
  const p = getTimeZoneParts(epochMs, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const roundedEpoch = Math.floor(epochMs / 1000) * 1000;
  return asUtc - roundedEpoch;
}

export function epochToLocalYmd(epochMs: number, timeZone: string): string {
  const p = getTimeZoneParts(epochMs, timeZone);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

export function formatEpochTime(epochMs: number, timeZone: string): string {
  const p = getTimeZoneParts(epochMs, timeZone);
  return formatMinutesTo12h(p.hour * 60 + p.minute);
}

export function localDateTimeToEpochMs(dateYmd: string, hhmm: string, timeZone: string): number {
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateYmd);
  if (!dm) throw new Error(`Invalid YYYY-MM-DD date: "${dateYmd}"`);
  const year = Number(dm[1]);
  const month = Number(dm[2]);
  const day = Number(dm[3]);
  const totalMin = parseHHMM(hhmm);
  const hour = Math.floor(totalMin / 60);
  const minute = totalMin % 60;
  const guess = Date.UTC(year, month - 1, day, hour, minute, 0);
  const offset1 = getTimeZoneOffsetMs(guess, timeZone);
  const candidate = guess - offset1;
  const offset2 = getTimeZoneOffsetMs(candidate, timeZone);
  return guess - offset2;
}

export function localDateMinutesToEpochMs(dateYmd: string, minutesFromMidnight: number, timeZone: string): number {
  const hh = Math.floor(minutesFromMidnight / 60);
  const mm = minutesFromMidnight % 60;
  return localDateTimeToEpochMs(
    dateYmd,
    `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
    timeZone,
  );
}

export function getWeekdayOfYmd(dateYmd: string): number {
  const [y, m, d] = dateYmd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function diffDaysYmd(fromYmd: string, toYmd: string): number {
  const [fy, fm, fd] = fromYmd.split('-').map(Number);
  const [ty, tm, td] = toYmd.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / MS_PER_DAY);
}

export function addDaysYmd(dateYmd: string, days: number): string {
  const [y, m, d] = dateYmd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// Config Validation
// ---------------------------------------------------------------------------

export function validateRegistrationWindow(cfg: RegistrationWindowConfig): ValidationResult {
  const errors: string[] = [];
  let openMin = -1;
  let closeMin = -1;

  try {
    openMin = parseHHMM(cfg.opensAt);
  } catch {
    errors.push(`opensAt must be HH:mm (got "${cfg.opensAt}")`);
  }
  try {
    closeMin = parseHHMM(cfg.closesAt);
  } catch {
    errors.push(`closesAt must be HH:mm (got "${cfg.closesAt}")`);
  }

  if (openMin >= 0 && closeMin >= 0 && openMin >= closeMin) {
    errors.push('closesAt must be strictly after opensAt');
  }
  if (cfg.cutoffBeforeCloseMin < 0 || cfg.cutoffBeforeCloseMin > 240) {
    errors.push('cutoffBeforeCloseMin must be between 0 and 240');
  }
  if (cfg.minNoticeMin < 0 || cfg.minNoticeMin > 1440) {
    errors.push('minNoticeMin must be between 0 and 1440');
  }
  if (cfg.maxAdvanceDays < 0 || cfg.maxAdvanceDays > 90) {
    errors.push('maxAdvanceDays must be between 0 and 90');
  }
  if (cfg.slotStepMin < 5 || cfg.slotStepMin > 120) {
    errors.push('slotStepMin must be between 5 and 120');
  }
  if (cfg.maxActiveBookingsPerUser < 1 || cfg.maxActiveBookingsPerUser > 10) {
    errors.push('maxActiveBookingsPerUser must be between 1 and 10');
  }

  return { valid: errors.length === 0, errors };
}

// ---------------------------------------------------------------------------
// Shift & Registration Open/Close Timing Evaluation
// ---------------------------------------------------------------------------

function resolveDayShiftsAndBreaks(provider: Provider, dateYmd: string) {
  const exception = provider.exceptions.find((e) => e.date === dateYmd);
  if (exception?.isClosed) {
    return { isClosed: true as const, reason: exception.reason ?? 'Closed for holiday / leave', shifts: [], breaks: [], exception };
  }

  const weekday = getWeekdayOfYmd(dateYmd);
  const rawShifts = exception?.overrideShifts ?? provider.shifts.filter((s) => s.dayOfWeek === weekday);
  if (rawShifts.length === 0) {
    return { isClosed: true as const, reason: 'Weekly off day', shifts: [], breaks: [], exception };
  }

  const shifts = rawShifts
    .map((s) => ({ startMin: parseHHMM(s.start), endMin: parseHHMM(s.end) }))
    .filter((s) => s.endMin > s.startMin)
    .sort((a, b) => a.startMin - b.startMin);

  if (shifts.length === 0) {
    return { isClosed: true as const, reason: 'No valid working hours', shifts: [], breaks: [], exception };
  }

  const breaks = [...provider.dailyBreaks, ...(exception?.extraBreaks ?? [])]
    .map((b) => ({ startMin: parseHHMM(b.start), endMin: parseHHMM(b.end), label: b.label ?? 'Break' }))
    .filter((b) => b.endMin > b.startMin);

  return { isClosed: false as const, reason: undefined, shifts, breaks, exception };
}

export function evaluateRegistrationWindow(
  provider: Provider,
  targetDateYmd: string,
  nowMs: number,
): RegistrationStatusResult {
  const reg = provider.registration;
  const tz = provider.timezone;

  // 1. Emergency pause takes highest priority
  if (provider.emergencyPausedUntil && nowMs < provider.emergencyPausedUntil) {
    const resumeLabel = formatEpochTime(provider.emergencyPausedUntil, tz);
    return {
      state: 'EMERGENCY_PAUSED',
      isOpen: false,
      closingSoon: false,
      opensAtMs: provider.emergencyPausedUntil,
      opensAtLabel: resumeLabel,
      message: `Bookings temporarily paused until ${resumeLabel}`,
    };
  }

  // 2. Manual kill switch
  if (reg.isPausedManually) {
    return {
      state: 'PAUSED_BY_PROVIDER',
      isOpen: false,
      closingSoon: false,
      message: reg.pauseReason || 'Registration is temporarily paused by provider',
    };
  }

  const todayYmd = epochToLocalYmd(nowMs, tz);
  const daysAhead = diffDaysYmd(todayYmd, targetDateYmd);

  // 3. Past date
  if (daysAhead < 0) {
    return {
      state: 'CLOSED_DAY',
      isOpen: false,
      closingSoon: false,
      message: 'This date has already passed',
    };
  }

  // 4. Advance booking horizon
  const effectiveMaxDays = reg.mode === 'SAME_DAY_ONLY' ? 0 : reg.maxAdvanceDays;
  if (daysAhead > effectiveMaxDays) {
    if (reg.mode === 'SAME_DAY_ONLY') {
      const targetOpenMs = localDateTimeToEpochMs(targetDateYmd, reg.opensAt, tz);
      const openLabel = formatEpochTime(targetOpenMs, tz);
      return {
        state: 'NOT_OPEN_YET',
        isOpen: false,
        closingSoon: false,
        opensAtMs: targetOpenMs,
        opensAtLabel: openLabel,
        message: `Same-day registration opens on ${targetDateYmd} at ${openLabel}`,
      };
    }
    return {
      state: 'EXCEEDS_ADVANCE_WINDOW',
      isOpen: false,
      closingSoon: false,
      message: `Bookings open up to ${reg.maxAdvanceDays} day${reg.maxAdvanceDays === 1 ? '' : 's'} in advance`,
    };
  }

  // 5. Working day / holiday / weekly off
  const daySchedule = resolveDayShiftsAndBreaks(provider, targetDateYmd);
  if (daySchedule.isClosed) {
    return {
      state: 'CLOSED_DAY',
      isOpen: false,
      closingSoon: false,
      message: daySchedule.reason,
    };
  }

  // 6. Registration daily open & close timing
  const openStr = daySchedule.exception?.overrideRegistrationOpen ?? reg.opensAt;
  const closeStr = daySchedule.exception?.overrideRegistrationClose ?? reg.closesAt;
  const shouldGateByDailyWindow = daysAhead === 0 || Boolean(reg.dailyWindowAppliesToFutureDays);

  if (!shouldGateByDailyWindow) {
    return {
      state: 'OPEN',
      isOpen: true,
      closingSoon: false,
      message: `Booking open for ${targetDateYmd}`,
    };
  }

  const openMs = localDateTimeToEpochMs(todayYmd, openStr, tz);
  const configuredCloseMs = localDateTimeToEpochMs(todayYmd, closeStr, tz);

  // For today, never keep registration open past (lastShiftEnd - cutoffBeforeCloseMin)
  let effectiveCloseMs = configuredCloseMs;
  if (daysAhead === 0) {
    const lastShiftEndMin = daySchedule.shifts[daySchedule.shifts.length - 1].endMin;
    const shiftCutoffMs = localDateMinutesToEpochMs(todayYmd, Math.max(0, lastShiftEndMin - reg.cutoffBeforeCloseMin), tz);
    effectiveCloseMs = Math.min(configuredCloseMs, shiftCutoffMs);
  }

  const openLabel = formatEpochTime(openMs, tz);
  const closeLabel = formatEpochTime(effectiveCloseMs, tz);

  // Edge case: misconfigured cutoff pushed effective close at or before open
  if (effectiveCloseMs <= openMs) {
    return {
      state: 'CLOSED_FOR_TODAY',
      isOpen: false,
      closingSoon: false,
      opensAtMs: openMs,
      closesAtMs: effectiveCloseMs,
      opensAtLabel: openLabel,
      closesAtLabel: closeLabel,
      message: 'Registration window closed for today',
    };
  }

  if (nowMs < openMs) {
    return {
      state: 'NOT_OPEN_YET',
      isOpen: false,
      closingSoon: false,
      opensAtMs: openMs,
      closesAtMs: effectiveCloseMs,
      opensAtLabel: openLabel,
      closesAtLabel: closeLabel,
      message: `Registration opens at ${openLabel}`,
    };
  }

  if (nowMs >= effectiveCloseMs) {
    return {
      state: 'CLOSED_FOR_TODAY',
      isOpen: false,
      closingSoon: false,
      opensAtMs: openMs,
      closesAtMs: effectiveCloseMs,
      opensAtLabel: openLabel,
      closesAtLabel: closeLabel,
      message: `Registration closed at ${closeLabel}`,
    };
  }

  const remainingMin = Math.ceil((effectiveCloseMs - nowMs) / MS_PER_MIN);
  const closingSoon = remainingMin <= 30;
  return {
    state: 'OPEN',
    isOpen: true,
    closingSoon,
    opensAtMs: openMs,
    closesAtMs: effectiveCloseMs,
    opensAtLabel: openLabel,
    closesAtLabel: closeLabel,
    message: closingSoon ? `Closes in ${remainingMin} min (${closeLabel})` : `Open · closes ${closeLabel}`,
  };
}

// ---------------------------------------------------------------------------
// Dynamic Slot Engine (split shifts, breaks, duration+buffer, holds, cutoff)
// ---------------------------------------------------------------------------

export function isBookingBlockingAt(booking: ExistingBooking, nowMs: number): boolean {
  if (!ACTIVE_BOOKING_STATUSES.has(booking.status)) return false;
  if (booking.status === 'HELD' && booking.holdExpiresAtMs !== undefined && booking.holdExpiresAtMs <= nowMs) {
    return false;
  }
  return true;
}

export function rangesOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function computeAvailableSlots(params: {
  provider: Provider;
  service: Service;
  dateYmd: string;
  nowMs: number;
  existingBookings: ExistingBooking[];
}): { registrationStatus: RegistrationStatusResult; slots: ComputedSlot[] } {
  const { provider, service, dateYmd, nowMs, existingBookings } = params;
  const tz = provider.timezone;
  const regStatus = evaluateRegistrationWindow(provider, dateYmd, nowMs);
  const daySchedule = resolveDayShiftsAndBreaks(provider, dateYmd);

  if (daySchedule.isClosed) {
    return { registrationStatus: regStatus, slots: [] };
  }

  const stepMin = provider.registration.slotStepMin;
  const minStartMs = nowMs + provider.registration.minNoticeMin * MS_PER_MIN;
  const totalBlockMin = service.durationMin + service.bufferAfterMin;

  const activeBookings = existingBookings.filter(
    (b) => b.providerId === provider.id && isBookingBlockingAt(b, nowMs),
  );

  const slots: ComputedSlot[] = [];

  for (const shift of daySchedule.shifts) {
    for (let startMin = shift.startMin; startMin + service.durationMin <= shift.endMin; startMin += stepMin) {
      const endMin = startMin + service.durationMin;
      const busyEndMin = startMin + totalBlockMin;

      const startMs = localDateMinutesToEpochMs(dateYmd, startMin, tz);
      const endMs = localDateMinutesToEpochMs(dateYmd, endMin, tz);
      const busyEndMs = localDateMinutesToEpochMs(dateYmd, busyEndMin, tz);

      // Base label pair
      const label = formatMinutesTo12h(startMin);
      const endLabel = formatMinutesTo12h(endMin);

      // 1. Check if service + buffer overflows this shift's closing time
      if (endMin > shift.endMin) {
        slots.push({ startMs, endMs, busyEndMs, label, endLabel, status: 'EXCEEDS_CLOSING', reason: 'Exceeds closing time' });
        continue;
      }

      // 2. Check break overlap
      const hitsBreak = daySchedule.breaks.find((br) => rangesOverlap(startMin, endMin, br.startMin, br.endMin));
      if (hitsBreak) {
        slots.push({ startMs, endMs, busyEndMs, label, endLabel, status: 'BREAK', reason: hitsBreak.label });
        continue;
      }

      // 3. Check if slot already started or violates minNoticeMin
      if (startMs < minStartMs) {
        slots.push({ startMs, endMs, busyEndMs, label, endLabel, status: 'PAST', reason: 'Past minimum booking notice' });
        continue;
      }

      // 4. Check overlap with confirmed/walk-in/active-hold bookings (using buffer-inclusive range)
      const conflict = activeBookings.find((b) => {
        const bBusyEnd = b.endMs + b.bufferAfterMin * MS_PER_MIN;
        return rangesOverlap(startMs, busyEndMs, b.startMs, bBusyEnd);
      });

      if (conflict) {
        slots.push({
          startMs,
          endMs,
          busyEndMs,
          label,
          endLabel,
          status: conflict.status === 'HELD' ? 'HELD' : 'BOOKED',
          reason: conflict.status === 'HELD' ? 'Temporarily held by another user' : conflict.isWalkIn ? 'Walk-in slot' : 'Already booked',
        });
        continue;
      }

      // 5. Check registration open/close gate (show slots visually as locked if not open yet / closed)
      if (!regStatus.isOpen) {
        slots.push({
          startMs,
          endMs,
          busyEndMs,
          label,
          endLabel,
          status: 'REGISTRATION_CLOSED',
          reason: regStatus.message,
        });
        continue;
      }

      slots.push({ startMs, endMs, busyEndMs, label, endLabel, status: 'AVAILABLE' });
    }
  }

  return { registrationStatus: regStatus, slots };
}

// ---------------------------------------------------------------------------
// Atomic Booking Validation (Mirrors Postgres RPC + EXCLUDE Constraint)
// ---------------------------------------------------------------------------

export function canTransition(from: BookingStatus, to: BookingStatus): boolean {
  return BOOKING_TRANSITIONS[from].includes(to);
}

export function validateBookingAttempt(params: {
  provider: Provider;
  service: Service;
  customerId: string;
  slotStartMs: number;
  nowMs: number;
  existingBookings: ExistingBooking[];
  note?: string;
}): ValidationResult & { errorCode?: string; suggestedSlots?: ComputedSlot[] } {
  const { provider, service, customerId, slotStartMs, nowMs, existingBookings, note } = params;
  const dateYmd = epochToLocalYmd(slotStartMs, provider.timezone);

  const regStatus = evaluateRegistrationWindow(provider, dateYmd, nowMs);
  if (!regStatus.isOpen) {
    return {
      valid: false,
      errorCode: regStatus.state,
      errors: [regStatus.message],
    };
  }

  if (note && note.length > 240) {
    return { valid: false, errorCode: 'NOTE_TOO_LONG', errors: ['Note must be 240 characters or fewer'] };
  }

  // Abuse guard: cap active concurrent bookings per user at this provider
  const userActiveCount = existingBookings.filter(
    (b) =>
      b.providerId === provider.id &&
      b.customerId === customerId &&
      b.status !== 'HELD' &&
      isBookingBlockingAt(b, nowMs) &&
      b.endMs > nowMs,
  ).length;

  if (userActiveCount >= provider.registration.maxActiveBookingsPerUser) {
    return {
      valid: false,
      errorCode: 'MAX_ACTIVE_BOOKINGS',
      errors: [`You already have ${userActiveCount} active booking(s) with ${provider.name}`],
    };
  }

  // Recompute slots to verify shift bounds, breaks, minNotice, and overlap
  const { slots } = computeAvailableSlots({ provider, service, dateYmd, nowMs, existingBookings });
  const matched = slots.find((s) => s.startMs === slotStartMs);

  if (!matched) {
    const suggestedSlots = slots.filter((s) => s.status === 'AVAILABLE').slice(0, 2);
    return {
      valid: false,
      errorCode: 'INVALID_SLOT',
      errors: ['Selected time does not fit inside working hours'],
      suggestedSlots,
    };
  }

  if (matched.status !== 'AVAILABLE') {
    const suggestedSlots = slots
      .filter((s) => s.status === 'AVAILABLE' && s.startMs >= slotStartMs)
      .slice(0, 2);
    return {
      valid: false,
      errorCode: matched.status === 'HELD' ? 'SLOT_HELD' : matched.status === 'BOOKED' ? 'SLOT_TAKEN' : matched.status,
      errors: [matched.reason ?? 'Selected slot is no longer available'],
      suggestedSlots,
    };
  }

  return { valid: true, errors: [] };
}

// ---------------------------------------------------------------------------
// Dual-Party Reminder Planner (T-10m + <10m imminent edge case!)
// ---------------------------------------------------------------------------

export function planReminders(params: {
  booking: ExistingBooking;
  provider: Provider;
  nowMs: number;
}): PlannedNotificationJob[] {
  const { booking, provider, nowMs } = params;
  if (!ACTIVE_BOOKING_STATUSES.has(booking.status) || booking.status === 'HELD') {
    return [];
  }

  const offsetMin = Math.max(1, booking.reminderOffsetMin || 10);
  const reminderFireMs = booking.startMs - offsetMin * MS_PER_MIN;
  const startLabel = formatEpochTime(booking.startMs, provider.timezone);
  const displayCustomer = booking.bookedForName?.trim() || booking.customerName;
  const durationMin = Math.round((booking.endMs - booking.startMs) / MS_PER_MIN);

  // Edge case: booked with less than `offsetMin` remaining (e.g., 3:55 PM for 4:00 PM slot)
  if (reminderFireMs <= nowMs) {
    const minsLeft = Math.max(1, Math.ceil((booking.startMs - nowMs) / MS_PER_MIN));
    return [
      {
        bookingId: booking.id,
        scheduleVersion: booking.scheduleVersion,
        recipientRole: 'CUSTOMER',
        kind: 'IMMINENT_CONFIRM',
        fireAtMs: nowMs,
        title: `Confirmed — starts in ${minsLeft} min`,
        body: `${provider.name} · ${booking.serviceName} (${durationMin}m) at ${startLabel}.`,
        dedupeKey: `imminent:${booking.id}:v${booking.scheduleVersion}:customer`,
      },
      {
        bookingId: booking.id,
        scheduleVersion: booking.scheduleVersion,
        recipientRole: 'PROVIDER',
        kind: 'IMMINENT_CONFIRM',
        fireAtMs: nowMs,
        title: `Last-minute booking (${minsLeft}m away)`,
        body: `${displayCustomer} · ${booking.serviceName} (${durationMin}m) at ${startLabel}.`,
        dedupeKey: `imminent:${booking.id}:v${booking.scheduleVersion}:provider`,
      },
    ];
  }

  return [
    {
      bookingId: booking.id,
      scheduleVersion: booking.scheduleVersion,
      recipientRole: 'CUSTOMER',
      kind: 'REMINDER',
      fireAtMs: reminderFireMs,
      title: `${offsetMin} min to ${provider.name}`,
      body: `${booking.serviceName} (${durationMin}m) starts at ${startLabel}. Tap for directions.`,
      dedupeKey: `reminder:${booking.id}:v${booking.scheduleVersion}:t${offsetMin}:customer`,
    },
    {
      bookingId: booking.id,
      scheduleVersion: booking.scheduleVersion,
      recipientRole: 'PROVIDER',
      kind: 'REMINDER',
      fireAtMs: reminderFireMs,
      title: `Next up in ${offsetMin} min: ${displayCustomer}`,
      body: `${booking.serviceName} (${durationMin}m) at ${startLabel}.`,
      dedupeKey: `reminder:${booking.id}:v${booking.scheduleVersion}:t${offsetMin}:provider`,
    },
  ];
}

// ---------------------------------------------------------------------------
// Live Delay Ripple Engine (+10m shifts queue & regenerates reminders)
// ---------------------------------------------------------------------------

export function applyDelayRipple(params: {
  provider: Provider;
  bookings: ExistingBooking[];
  addDelayMin: number;
  nowMs: number;
}): DelayRippleResult {
  const { provider, bookings, addDelayMin, nowMs } = params;
  const totalDelayMin = Math.max(0, provider.delayOffsetMin + addDelayMin);
  const deltaMs = addDelayMin * MS_PER_MIN;
  const todayYmd = epochToLocalYmd(nowMs, provider.timezone);

  const affectedBookings: DelayRippleResult['affectedBookings'] = [];

  for (const b of bookings) {
    if (b.providerId !== provider.id) continue;
    if (b.status !== 'CONFIRMED' && b.status !== 'REMINDER_SENT') continue;
    if (epochToLocalYmd(b.startMs, provider.timezone) !== todayYmd) continue;
    if (b.endMs <= nowMs) continue;

    const newStartMs = b.startMs + deltaMs;
    const newEndMs = b.endMs + deltaMs;
    const newScheduleVersion = b.scheduleVersion + 1;
    const updatedBooking: ExistingBooking = {
      ...b,
      startMs: newStartMs,
      endMs: newEndMs,
      scheduleVersion: newScheduleVersion,
    };

    const delayAlert: PlannedNotificationJob = {
      bookingId: b.id,
      scheduleVersion: newScheduleVersion,
      recipientRole: 'CUSTOMER',
      kind: 'DELAY_RIPPLE',
      fireAtMs: nowMs,
      title: `${provider.name} is running +${totalDelayMin} min behind`,
      body: `Updated arrival time: ${formatEpochTime(newStartMs, provider.timezone)}. Your reminder was automatically shifted.`,
      dedupeKey: `delay:${b.id}:v${newScheduleVersion}:customer`,
    };

    const shiftedReminders = planReminders({
      booking: updatedBooking,
      provider,
      nowMs,
    });

    affectedBookings.push({
      bookingId: b.id,
      customerName: b.bookedForName || b.customerName,
      previousStartMs: b.startMs,
      newStartMs,
      newScheduleVersion,
      notifications: [delayAlert, ...shiftedReminders],
    });
  }

  return {
    providerId: provider.id,
    addedDelayMin: addDelayMin,
    totalDelayMin,
    affectedBookings,
  };
}

// ---------------------------------------------------------------------------
// Geospatial Distance & Range Helpers
// ---------------------------------------------------------------------------

export function haversineDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${meters} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function estimateEtaLabel(meters: number): string {
  if (meters <= 1100) {
    const walkMin = Math.max(1, Math.round(meters / 80));
    return `${walkMin} min walk`;
  }
  const driveMin = Math.max(3, Math.round(meters / 350));
  return `${driveMin} min drive`;
}

export function isWithinDiscoveryRange(
  provider: Provider,
  userLat: number,
  userLon: number,
  userSearchRadiusM: number,
): { inRange: boolean; distanceM: number } {
  const distanceM = haversineDistanceMeters(userLat, userLon, provider.lat, provider.lon);
  if (provider.locationMode === 'MOBILE') {
    return {
      inRange: distanceM <= Math.min(userSearchRadiusM, provider.serviceRadiusM),
      distanceM,
    };
  }
  return { inRange: distanceM <= userSearchRadiusM, distanceM };
}
