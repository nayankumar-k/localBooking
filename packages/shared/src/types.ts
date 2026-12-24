export type ProviderCategory = 'Barber' | 'Doctor' | 'Wellness' | 'Repair' | 'Other';

export type LocationMode = 'FIXED' | 'MOBILE' | 'HYBRID';

export type BookingStatus =
  | 'HELD'
  | 'PENDING_APPROVAL'
  | 'CONFIRMED'
  | 'REMINDER_SENT'
  | 'CHECKED_IN'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED_BY_USER'
  | 'CANCELLED_BY_PROVIDER'
  | 'REJECTED'
  | 'EXPIRED'
  | 'NO_SHOW';

export type RegistrationMode = 'SAME_DAY_ONLY' | 'ROLLING_DAYS';

export type RegistrationState =
  | 'OPEN'
  | 'NOT_OPEN_YET'
  | 'CLOSED_FOR_TODAY'
  | 'CLOSED_DAY'
  | 'EXCEEDS_ADVANCE_WINDOW'
  | 'PAUSED_BY_PROVIDER'
  | 'EMERGENCY_PAUSED';

export interface ShiftWindow {
  /** 0 = Sunday, 1 = Monday, ..., 6 = Saturday */
  dayOfWeek: number;
  /** Wall-clock start in provider timezone, e.g. "09:00" */
  start: string;
  /** Wall-clock end in provider timezone, e.g. "13:00" or "21:00" */
  end: string;
}

export interface TimeBreak {
  /** Wall-clock start in provider timezone, e.g. "13:30" */
  start: string;
  /** Wall-clock end in provider timezone, e.g. "14:30" */
  end: string;
  label?: string;
}

export interface TimeException {
  /** YYYY-MM-DD in provider timezone */
  date: string;
  isClosed: boolean;
  reason?: string;
  /** Optional replacement shifts for a special day (e.g. extended festival hours) */
  overrideShifts?: Array<{ start: string; end: string }>;
  /** Optional extra breaks for this specific date */
  extraBreaks?: TimeBreak[];
  /** Optional registration open/close override for this specific date */
  overrideRegistrationOpen?: string;
  overrideRegistrationClose?: string;
}

export interface RegistrationWindowConfig {
  /** 'SAME_DAY_ONLY' (e.g. clinic opens token booking at 7 AM for today only) or 'ROLLING_DAYS' */
  mode: RegistrationMode;
  /** Daily time when booking registration opens, e.g. "07:00" */
  opensAt: string;
  /** Daily time when booking registration closes, e.g. "20:30" */
  closesAt: string;
  /** Stop accepting new bookings X minutes before the last shift ends */
  cutoffBeforeCloseMin: number;
  /** Minimum lead time before slot start (prevents booking a slot starting in 2 min) */
  minNoticeMin: number;
  /** Max days ahead a user can book (0 = today only, 7 = next 7 days) */
  maxAdvanceDays: number;
  /** If true, daily opensAt..closesAt also gates future-day bookings */
  dailyWindowAppliesToFutureDays?: boolean;
  /** Manual instant kill-switch for registration */
  isPausedManually?: boolean;
  pauseReason?: string;
  /** Step size between selectable start times (e.g. 15 min) */
  slotStepMin: number;
  /** Max simultaneous active bookings one customer may hold with this provider */
  maxActiveBookingsPerUser: number;
}

export interface Service {
  id: string;
  name: string;
  durationMin: number;
  bufferAfterMin: number;
  price: number;
  currency: string;
}

export interface Provider {
  id: string;
  name: string;
  category: ProviderCategory;
  badge: string;
  locationMode: LocationMode;
  lat: number;
  lon: number;
  /** Used when locationMode is MOBILE or HYBRID */
  serviceRadiusM: number;
  areaLabel: string;
  timezone: string;
  rating: number;
  reviewsCount: number;
  instantBook: boolean;
  /** Live operational delay in minutes (+10, +20, etc.) */
  delayOffsetMin: number;
  /** Epoch ms until which provider is under an emergency pause */
  emergencyPausedUntil?: number;
  tags: string[];
  accentGradient: [string, string];
  initials: string;
  shifts: ShiftWindow[];
  dailyBreaks: TimeBreak[];
  exceptions: TimeException[];
  registration: RegistrationWindowConfig;
  services: Service[];
}

export interface ExistingBooking {
  id: string;
  providerId: string;
  customerId: string;
  customerName: string;
  serviceId: string;
  serviceName: string;
  /** UTC epoch ms when session begins */
  startMs: number;
  /** UTC epoch ms when session ends (without buffer) */
  endMs: number;
  /** Buffer minutes snapshotted at booking time */
  bufferAfterMin: number;
  /** Snapshotted price at booking time */
  price: number;
  status: BookingStatus;
  scheduleVersion: number;
  reminderOffsetMin: number;
  isWalkIn?: boolean;
  bookedForName?: string;
  note?: string;
  /** For HELD status: UTC epoch ms when soft hold expires */
  holdExpiresAtMs?: number;
}

export interface RegistrationStatusResult {
  state: RegistrationState;
  isOpen: boolean;
  closingSoon: boolean;
  message: string;
  opensAtMs?: number;
  closesAtMs?: number;
  opensAtLabel?: string;
  closesAtLabel?: string;
}

export interface ComputedSlot {
  startMs: number;
  endMs: number;
  busyEndMs: number;
  label: string;
  endLabel: string;
  status: 'AVAILABLE' | 'HELD' | 'BOOKED' | 'BREAK' | 'PAST' | 'REGISTRATION_CLOSED' | 'EXCEEDS_CLOSING';
  reason?: string;
}

export interface PlannedNotificationJob {
  bookingId: string;
  scheduleVersion: number;
  recipientRole: 'CUSTOMER' | 'PROVIDER';
  kind: 'REMINDER' | 'IMMINENT_CONFIRM' | 'DELAY_RIPPLE';
  fireAtMs: number;
  title: string;
  body: string;
  dedupeKey: string;
}

export interface DelayRippleResult {
  providerId: string;
  addedDelayMin: number;
  totalDelayMin: number;
  affectedBookings: Array<{
    bookingId: string;
    customerName: string;
    previousStartMs: number;
    newStartMs: number;
    newScheduleVersion: number;
    notifications: PlannedNotificationJob[];
  }>;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}
