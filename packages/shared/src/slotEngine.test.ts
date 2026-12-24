import test from 'node:test';
import assert from 'node:assert/strict';

import {
  applyDelayRipple,
  canTransition,
  computeAvailableSlots,
  evaluateRegistrationWindow,
  isWithinDiscoveryRange,
  localDateTimeToEpochMs,
  planReminders,
  validateBookingAttempt,
  validateRegistrationWindow,
} from './slotEngine.ts';
import type { ExistingBooking, Provider, Service } from './types.ts';

const TZ = 'Asia/Kolkata';
const DATE = '2026-12-24'; // Thursday (dayOfWeek = 4)

function makeProvider(overrides: Partial<Provider> = {}): Provider {
  return {
    id: 'fade-studio',
    name: 'Fade Studio',
    category: 'Barber',
    badge: 'Verified Shop',
    locationMode: 'FIXED',
    lat: 12.9716,
    lon: 77.5946,
    serviceRadiusM: 5000,
    areaLabel: 'Indiranagar',
    timezone: TZ,
    rating: 4.9,
    reviewsCount: 184,
    instantBook: true,
    delayOffsetMin: 0,
    tags: ['Sanitized Tools'],
    accentGradient: ['#292524', '#78350F'],
    initials: 'FS',
    shifts: [
      { dayOfWeek: 4, start: '09:00', end: '13:00' },
      { dayOfWeek: 4, start: '15:00', end: '21:00' },
      { dayOfWeek: 5, start: '09:00', end: '21:00' },
    ],
    dailyBreaks: [{ start: '17:00', end: '17:30', label: 'Tea Break' }],
    exceptions: [],
    registration: {
      mode: 'ROLLING_DAYS',
      opensAt: '08:00',
      closesAt: '20:45',
      cutoffBeforeCloseMin: 30,
      minNoticeMin: 10,
      maxAdvanceDays: 7,
      slotStepMin: 15,
      maxActiveBookingsPerUser: 2,
    },
    services: [
      { id: 'haircut', name: 'Haircut', durationMin: 30, bufferAfterMin: 5, price: 350, currency: 'INR' },
      { id: 'combo', name: 'Hair + Beard', durationMin: 45, bufferAfterMin: 5, price: 450, currency: 'INR' },
    ],
    ...overrides,
  };
}

const haircut: Service = { id: 'haircut', name: 'Haircut', durationMin: 30, bufferAfterMin: 5, price: 350, currency: 'INR' };
const combo: Service = { id: 'combo', name: 'Hair + Beard', durationMin: 45, bufferAfterMin: 5, price: 450, currency: 'INR' };

test('registration window: NOT_OPEN_YET before daily opensAt', () => {
  const provider = makeProvider();
  const nowMs = localDateTimeToEpochMs(DATE, '07:30', TZ);
  const status = evaluateRegistrationWindow(provider, DATE, nowMs);
  assert.equal(status.state, 'NOT_OPEN_YET');
  assert.equal(status.isOpen, false);
  assert.equal(status.opensAtLabel, '8:00 AM');
});

test('registration window: OPEN and closingSoon within 30 min of cutoff', () => {
  const provider = makeProvider();
  // Shift ends at 21:00, cutoffBeforeCloseMin = 30 -> effective close = 20:30 (earlier than closesAt 20:45!)
  const nowMs = localDateTimeToEpochMs(DATE, '20:10', TZ);
  const status = evaluateRegistrationWindow(provider, DATE, nowMs);
  assert.equal(status.state, 'OPEN');
  assert.equal(status.isOpen, true);
  assert.equal(status.closingSoon, true);
  assert.equal(status.closesAtLabel, '8:30 PM');
});

test('registration window: CLOSED_FOR_TODAY after shift cutoff even before closesAt', () => {
  const provider = makeProvider();
  const nowMs = localDateTimeToEpochMs(DATE, '20:30', TZ);
  const status = evaluateRegistrationWindow(provider, DATE, nowMs);
  assert.equal(status.state, 'CLOSED_FOR_TODAY');
  assert.equal(status.isOpen, false);
  assert.match(status.message, /8:30 PM/);
});

test('registration window: SAME_DAY_ONLY rejects tomorrow until opensAt', () => {
  const provider = makeProvider({
    registration: {
      mode: 'SAME_DAY_ONLY',
      opensAt: '07:00',
      closesAt: '20:00',
      cutoffBeforeCloseMin: 15,
      minNoticeMin: 10,
      maxAdvanceDays: 0,
      slotStepMin: 15,
      maxActiveBookingsPerUser: 2,
    },
  });
  const nowMs = localDateTimeToEpochMs(DATE, '10:00', TZ);
  const tomorrow = evaluateRegistrationWindow(provider, '2026-12-25', nowMs);
  assert.equal(tomorrow.state, 'NOT_OPEN_YET');
  assert.equal(tomorrow.isOpen, false);
  assert.equal(tomorrow.opensAtLabel, '7:00 AM');
});

test('registration window: EXCEEDS_ADVANCE_WINDOW rejects beyond maxAdvanceDays', () => {
  const provider = makeProvider();
  const nowMs = localDateTimeToEpochMs(DATE, '10:00', TZ);
  const far = evaluateRegistrationWindow(provider, '2027-01-05', nowMs);
  assert.equal(far.state, 'EXCEEDS_ADVANCE_WINDOW');
  assert.equal(far.isOpen, false);
});

test('registration window: emergency pause overrides open window', () => {
  const nowMs = localDateTimeToEpochMs(DATE, '11:00', TZ);
  const provider = makeProvider({
    emergencyPausedUntil: localDateTimeToEpochMs(DATE, '13:30', TZ),
  });
  const status = evaluateRegistrationWindow(provider, DATE, nowMs);
  assert.equal(status.state, 'EMERGENCY_PAUSED');
  assert.equal(status.isOpen, false);
  assert.equal(status.opensAtLabel, '1:30 PM');
});

test('registration window: manual pause & holiday exception & weekly off', () => {
  const nowMs = localDateTimeToEpochMs(DATE, '11:00', TZ);
  const paused = makeProvider({
    registration: { ...makeProvider().registration, isPausedManually: true, pauseReason: 'Full for today' },
  });
  assert.equal(evaluateRegistrationWindow(paused, DATE, nowMs).state, 'PAUSED_BY_PROVIDER');

  const holiday = makeProvider({
    exceptions: [{ date: DATE, isClosed: true, reason: 'Festival Holiday' }],
  });
  const holStatus = evaluateRegistrationWindow(holiday, DATE, nowMs);
  assert.equal(holStatus.state, 'CLOSED_DAY');
  assert.equal(holStatus.message, 'Festival Holiday');

  // Saturday (2026-12-26) has no shift defined -> weekly off
  const satStatus = evaluateRegistrationWindow(makeProvider(), '2026-12-26', nowMs);
  assert.equal(satStatus.state, 'CLOSED_DAY');
  assert.match(satStatus.message, /Weekly off/);
});

test('slot engine: split shifts, break exclusion, duration closing boundary', () => {
  const provider = makeProvider();
  const nowMs = localDateTimeToEpochMs(DATE, '08:15', TZ);
  const { slots } = computeAvailableSlots({
    provider,
    service: combo, // 45 min duration + 5 min buffer
    dateYmd: DATE,
    nowMs,
    existingBookings: [],
  });

  // Gap between 13:00 and 15:00 must have zero slots starting inside it
  const inGap = slots.find((s) => s.label === '2:00 PM');
  assert.equal(inGap, undefined);

  // Break 17:00-17:30 marks overlapping slots as BREAK
  const hitsBreak = slots.find((s) => s.label === '5:00 PM');
  assert.equal(hitsBreak?.status, 'BREAK');

  // Last 45-min combo starting at 20:15 ends exactly at 21:00 -> allowed
  const lastValid = slots.find((s) => s.label === '8:15 PM');
  assert.equal(lastValid?.status, 'AVAILABLE');

  // 20:30 cannot fit a 45-min combo before 21:00 closing
  const overflow = slots.find((s) => s.label === '8:30 PM');
  assert.equal(overflow, undefined);
});

test('slot engine: buffer blocks overlapping next slot & expired HELD auto-releases', () => {
  const provider = makeProvider();
  const nowMs = localDateTimeToEpochMs(DATE, '10:00', TZ);
  const confirmed: ExistingBooking = {
    id: 'b1',
    providerId: provider.id,
    customerId: 'u1',
    customerName: 'Rohan',
    serviceId: haircut.id,
    serviceName: haircut.name,
    startMs: localDateTimeToEpochMs(DATE, '15:00', TZ),
    endMs: localDateTimeToEpochMs(DATE, '15:30', TZ),
    bufferAfterMin: 5, // busy until 15:35
    price: 350,
    status: 'CONFIRMED',
    scheduleVersion: 1,
    reminderOffsetMin: 10,
  };
  const expiredHold: ExistingBooking = {
    ...confirmed,
    id: 'h-expired',
    customerId: 'u2',
    startMs: localDateTimeToEpochMs(DATE, '16:00', TZ),
    endMs: localDateTimeToEpochMs(DATE, '16:30', TZ),
    status: 'HELD',
    holdExpiresAtMs: nowMs - 1000, // already expired!
  };
  const activeHold: ExistingBooking = {
    ...confirmed,
    id: 'h-active',
    customerId: 'u3',
    startMs: localDateTimeToEpochMs(DATE, '18:00', TZ),
    endMs: localDateTimeToEpochMs(DATE, '18:30', TZ),
    status: 'HELD',
    holdExpiresAtMs: nowMs + 60_000,
  };

  const { slots } = computeAvailableSlots({
    provider,
    service: haircut,
    dateYmd: DATE,
    nowMs,
    existingBookings: [confirmed, expiredHold, activeHold],
  });

  assert.equal(slots.find((s) => s.label === '3:30 PM')?.status, 'BOOKED'); // blocked by 5m buffer!
  assert.equal(slots.find((s) => s.label === '3:45 PM')?.status, 'AVAILABLE');
  assert.equal(slots.find((s) => s.label === '4:00 PM')?.status, 'AVAILABLE'); // expired hold freed!
  assert.equal(slots.find((s) => s.label === '6:00 PM')?.status, 'HELD');
});

test('validateBookingAttempt: enforces maxActiveBookingsPerUser & returns suggestions on conflict', () => {
  const provider = makeProvider();
  const nowMs = localDateTimeToEpochMs(DATE, '10:00', TZ);
  const existing: ExistingBooking[] = [
    {
      id: 'b1',
      providerId: provider.id,
      customerId: 'u1',
      customerName: 'Aarav',
      serviceId: haircut.id,
      serviceName: haircut.name,
      startMs: localDateTimeToEpochMs(DATE, '15:00', TZ),
      endMs: localDateTimeToEpochMs(DATE, '15:30', TZ),
      bufferAfterMin: 5,
      price: 350,
      status: 'CONFIRMED',
      scheduleVersion: 1,
      reminderOffsetMin: 10,
    },
    {
      id: 'b2',
      providerId: provider.id,
      customerId: 'u1',
      customerName: 'Aarav',
      serviceId: haircut.id,
      serviceName: haircut.name,
      startMs: localDateTimeToEpochMs(DATE, '16:00', TZ),
      endMs: localDateTimeToEpochMs(DATE, '16:30', TZ),
      bufferAfterMin: 5,
      price: 350,
      status: 'CONFIRMED',
      scheduleVersion: 1,
      reminderOffsetMin: 10,
    },
  ];

  // u1 hit limit of 2 active bookings
  const capped = validateBookingAttempt({
    provider,
    service: haircut,
    customerId: 'u1',
    slotStartMs: localDateTimeToEpochMs(DATE, '18:00', TZ),
    nowMs,
    existingBookings: existing,
  });
  assert.equal(capped.valid, false);
  assert.equal(capped.errorCode, 'MAX_ACTIVE_BOOKINGS');

  // u2 racing for taken slot gets suggested alternatives
  const taken = validateBookingAttempt({
    provider,
    service: haircut,
    customerId: 'u2',
    slotStartMs: localDateTimeToEpochMs(DATE, '15:00', TZ),
    nowMs,
    existingBookings: existing,
  });
  assert.equal(taken.valid, false);
  assert.equal(taken.errorCode, 'SLOT_TAKEN');
  assert.ok((taken.suggestedSlots?.length ?? 0) > 0);
});

test('planReminders: T-10m dual alerts normally & IMMINENT_CONFIRM when <10m away', () => {
  const provider = makeProvider();
  const baseBooking: ExistingBooking = {
    id: 'bk-9',
    providerId: provider.id,
    customerId: 'u9',
    customerName: 'Aarav',
    serviceId: haircut.id,
    serviceName: haircut.name,
    startMs: localDateTimeToEpochMs(DATE, '16:00', TZ),
    endMs: localDateTimeToEpochMs(DATE, '16:30', TZ),
    bufferAfterMin: 5,
    price: 350,
    status: 'CONFIRMED',
    scheduleVersion: 1,
    reminderOffsetMin: 10,
  };

  // Normal: booked at 14:00 -> fires at 15:50
  const normal = planReminders({
    booking: baseBooking,
    provider,
    nowMs: localDateTimeToEpochMs(DATE, '14:00', TZ),
  });
  assert.equal(normal.length, 2);
  assert.equal(normal[0].kind, 'REMINDER');
  assert.equal(normal[0].fireAtMs, localDateTimeToEpochMs(DATE, '15:50', TZ));
  assert.notEqual(normal[0].dedupeKey, normal[1].dedupeKey);

  // Short-notice: booked at 15:55 (5m left) -> immediate IMMINENT_CONFIRM
  const imminent = planReminders({
    booking: baseBooking,
    provider,
    nowMs: localDateTimeToEpochMs(DATE, '15:55', TZ),
  });
  assert.equal(imminent.length, 2);
  assert.equal(imminent[0].kind, 'IMMINENT_CONFIRM');
  assert.equal(imminent[1].recipientRole, 'PROVIDER');
  assert.match(imminent[0].title, /5 min/);
});

test('applyDelayRipple: shifts upcoming bookings, bumps version, regenerates alerts', () => {
  const provider = makeProvider();
  const nowMs = localDateTimeToEpochMs(DATE, '15:20', TZ);
  const bUpcoming: ExistingBooking = {
    id: 'u10',
    providerId: provider.id,
    customerId: 'c10',
    customerName: 'Priya',
    serviceId: haircut.id,
    serviceName: haircut.name,
    startMs: localDateTimeToEpochMs(DATE, '16:00', TZ),
    endMs: localDateTimeToEpochMs(DATE, '16:30', TZ),
    bufferAfterMin: 5,
    price: 350,
    status: 'CONFIRMED',
    scheduleVersion: 1,
    reminderOffsetMin: 10,
  };

  const result = applyDelayRipple({ provider, bookings: [bUpcoming], addDelayMin: 10, nowMs });
  assert.equal(result.totalDelayMin, 10);
  assert.equal(result.affectedBookings.length, 1);
  assert.equal(result.affectedBookings[0].newScheduleVersion, 2);
  assert.equal(result.affectedBookings[0].newStartMs, localDateTimeToEpochMs(DATE, '16:10', TZ));
  // Delay alert + shifted customer T-10m + shifted provider T-10m = 3 jobs
  assert.equal(result.affectedBookings[0].notifications.length, 3);
  assert.equal(result.affectedBookings[0].notifications[0].kind, 'DELAY_RIPPLE');
});

test('validateRegistrationWindow catches inverted & invalid windows', () => {
  const bad = validateRegistrationWindow({
    mode: 'ROLLING_DAYS',
    opensAt: '21:00',
    closesAt: '09:00',
    cutoffBeforeCloseMin: 300,
    minNoticeMin: 10,
    maxAdvanceDays: 7,
    slotStepMin: 15,
    maxActiveBookingsPerUser: 2,
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.length >= 2);
});

test('mobile provider discovery honors provider serviceRadiusM', () => {
  const mobileBarber = makeProvider({
    locationMode: 'MOBILE',
    lat: 12.9716,
    lon: 77.5946,
    serviceRadiusM: 2000,
  });
  // ~4 km away: inside user's 5 km filter, but outside provider's 2 km service radius!
  const check = isWithinDiscoveryRange(mobileBarber, 13.008, 77.5946, 5000);
  assert.equal(check.inRange, false);
  assert.ok(check.distanceM > 2000);
});

test('booking state machine forbids invalid resurrection transitions', () => {
  assert.equal(canTransition('CONFIRMED', 'CHECKED_IN'), true);
  assert.equal(canTransition('CANCELLED_BY_USER', 'CONFIRMED'), false);
  assert.equal(canTransition('COMPLETED', 'IN_PROGRESS'), false);
});
