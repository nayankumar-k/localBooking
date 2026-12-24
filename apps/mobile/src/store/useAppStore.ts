import { create } from 'zustand';
import {
  applyDelayRipple,
  canTransition,
  planReminders,
  validateBookingAttempt,
  validateRegistrationWindow,
  type AppearanceMode,
  type BookingStatus,
  type ExistingBooking,
  type Provider,
  type ProviderCategory,
  type RegistrationWindowConfig,
  type ThemeId,
} from '@nearslot/shared';
import { createMockProviders, createSeedBookings, DEMO_USER_ID, DEMO_USER_NAME } from '@/data/mockProviders';
import { cancelLocalAlarms, scheduleLocalBackupAlarms } from '@/lib/notifications';

export interface ToastMessage {
  id: string;
  title: string;
  body: string;
  tone: 'info' | 'success' | 'warning' | 'danger';
}

export interface DraftSelection {
  providerId: string;
  serviceId: string;
  slotStartMs: number;
  slotEndMs: number;
  holdBookingId?: string;
  holdExpiresAtMs?: number;
}

interface AppState {
  themeId: ThemeId;
  appearance: AppearanceMode;
  mode: 'customer' | 'provider';
  activeProviderId: string;
  categoryFilter: ProviderCategory | 'All';
  radiusKm: 1 | 3 | 5;
  searchQuery: string;
  defaultReminderMin: 5 | 10 | 15 | 30;
  providers: Provider[];
  bookings: ExistingBooking[];
  draft: DraftSelection | null;
  toast: ToastMessage | null;
  localAlarmIds: Record<string, string[]>;

  setThemeId: (id: ThemeId) => void;
  setAppearance: (a: AppearanceMode) => void;
  setMode: (m: 'customer' | 'provider') => void;
  setCategoryFilter: (c: ProviderCategory | 'All') => void;
  setRadiusKm: (r: 1 | 3 | 5) => void;
  setSearchQuery: (q: string) => void;
  setDefaultReminderMin: (m: 5 | 10 | 15 | 30) => void;
  showToast: (title: string, body: string, tone?: ToastMessage['tone']) => void;
  clearToast: () => void;

  startHold: (providerId: string, serviceId: string, slotStartMs: number) => { ok: boolean; error?: string };
  releaseHold: () => void;
  confirmDraftBooking: (params: {
    bookedForName: string;
    reminderOffsetMin: number;
    note?: string;
  }) => Promise<{ ok: boolean; bookingId?: string; error?: string }>;
  cancelBooking: (bookingId: string) => Promise<void>;
  updateBookingStatus: (bookingId: string, nextStatus: BookingStatus) => void;
  addWalkInBlock: (providerId: string, durationMin?: number) => void;
  triggerProviderDelay: (providerId: string, addMin: number) => Promise<void>;
  resetProviderDelay: (providerId: string) => void;
  toggleEmergencyPause: (providerId: string, hours?: number) => void;
  updateRegistrationWindow: (
    providerId: string,
    patch: Partial<RegistrationWindowConfig>,
  ) => { ok: boolean; errors: string[] };
}

export const useAppStore = create<AppState>((set, get) => ({
  themeId: 'botanical',
  appearance: 'light',
  mode: 'customer',
  activeProviderId: 'fade-studio',
  categoryFilter: 'All',
  radiusKm: 3,
  searchQuery: '',
  defaultReminderMin: 10,
  providers: createMockProviders(),
  bookings: createSeedBookings(Date.now()),
  draft: null,
  toast: null,
  localAlarmIds: {},

  setThemeId: (themeId) => set({ themeId }),
  setAppearance: (appearance) => set({ appearance }),
  setMode: (mode) => set({ mode }),
  setCategoryFilter: (categoryFilter) => set({ categoryFilter }),
  setRadiusKm: (radiusKm) => set({ radiusKm }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setDefaultReminderMin: (defaultReminderMin) => set({ defaultReminderMin }),
  showToast: (title, body, tone = 'info') =>
    set({ toast: { id: `${Date.now()}`, title, body, tone } }),
  clearToast: () => set({ toast: null }),

  startHold: (providerId, serviceId, slotStartMs) => {
    const state = get();
    const provider = state.providers.find((p) => p.id === providerId);
    const service = provider?.services.find((s) => s.id === serviceId);
    if (!provider || !service) return { ok: false, error: 'Provider or service missing' };

    const nowMs = Date.now();
    // Release any previous draft hold from this device
    const cleaned = state.bookings.filter((b) => b.id !== state.draft?.holdBookingId);

    const check = validateBookingAttempt({
      provider,
      service,
      customerId: DEMO_USER_ID,
      slotStartMs,
      nowMs,
      existingBookings: cleaned,
    });
    if (!check.valid) {
      get().showToast('Cannot hold slot', check.errors[0] ?? 'Unavailable', 'warning');
      return { ok: false, error: check.errors[0] };
    }

    const holdId = `hold-${nowMs}`;
    const holdExpiresAtMs = nowMs + 120_000; // 2-min UX soft hold
    const endMs = slotStartMs + service.durationMin * 60_000;

    const holdBooking: ExistingBooking = {
      id: holdId,
      providerId,
      customerId: DEMO_USER_ID,
      customerName: DEMO_USER_NAME,
      serviceId,
      serviceName: service.name,
      startMs: slotStartMs,
      endMs,
      bufferAfterMin: service.bufferAfterMin,
      price: service.price,
      status: 'HELD',
      scheduleVersion: 1,
      reminderOffsetMin: state.defaultReminderMin,
      holdExpiresAtMs,
    };

    set({
      bookings: [...cleaned, holdBooking],
      draft: { providerId, serviceId, slotStartMs, slotEndMs: endMs, holdBookingId: holdId, holdExpiresAtMs },
    });
    return { ok: true };
  },

  releaseHold: () => {
    const { draft, bookings } = get();
    if (!draft?.holdBookingId) {
      set({ draft: null });
      return;
    }
    set({
      bookings: bookings.filter((b) => b.id !== draft.holdBookingId),
      draft: null,
    });
  },

  confirmDraftBooking: async ({ bookedForName, reminderOffsetMin, note }) => {
    const state = get();
    if (!state.draft) return { ok: false, error: 'No slot selected' };

    const provider = state.providers.find((p) => p.id === state.draft!.providerId);
    const service = provider?.services.find((s) => s.id === state.draft!.serviceId);
    if (!provider || !service) return { ok: false, error: 'Provider not found' };

    const nowMs = Date.now();
    // Validate excluding this user's own hold
    const others = state.bookings.filter((b) => b.id !== state.draft?.holdBookingId);
    const check = validateBookingAttempt({
      provider,
      service,
      customerId: DEMO_USER_ID,
      slotStartMs: state.draft.slotStartMs,
      nowMs,
      existingBookings: others,
      note,
    });

    if (!check.valid) {
      get().showToast('Slot unavailable', check.errors[0] ?? 'Please choose another time.', 'danger');
      return { ok: false, error: check.errors[0] };
    }

    const booking: ExistingBooking = {
      id: `bk-${nowMs}`,
      providerId: provider.id,
      customerId: DEMO_USER_ID,
      customerName: DEMO_USER_NAME,
      bookedForName: bookedForName === 'Myself' ? undefined : bookedForName,
      serviceId: service.id,
      serviceName: service.name,
      startMs: state.draft.slotStartMs,
      endMs: state.draft.slotEndMs,
      bufferAfterMin: service.bufferAfterMin,
      price: service.price,
      status: provider.instantBook ? 'CONFIRMED' : 'PENDING_APPROVAL',
      scheduleVersion: 1,
      reminderOffsetMin,
      note: note?.trim() || undefined,
    };

    const jobs = planReminders({ booking, provider, nowMs });
    const scheduledIds = await scheduleLocalBackupAlarms(jobs, 'CUSTOMER');

    set({
      bookings: [...others, booking],
      draft: null,
      localAlarmIds: { ...state.localAlarmIds, [booking.id]: scheduledIds },
    });

    const firstCustJob = jobs.find((j) => j.recipientRole === 'CUSTOMER');
    get().showToast(
      firstCustJob?.kind === 'IMMINENT_CONFIRM' ? 'Booked! Starting soon' : 'Booking Confirmed',
      `Both you & ${provider.name} will be notified ${firstCustJob?.kind === 'IMMINENT_CONFIRM' ? 'immediately' : `${reminderOffsetMin} min before`}.`,
      'success',
    );
    return { ok: true, bookingId: booking.id };
  },

  cancelBooking: async (bookingId) => {
    const state = get();
    const target = state.bookings.find((b) => b.id === bookingId);
    if (!target || !canTransition(target.status, 'CANCELLED_BY_USER')) return;

    const alarmIds = state.localAlarmIds[bookingId] ?? [];
    await cancelLocalAlarms(alarmIds);

    set({
      bookings: state.bookings.map((b) =>
        b.id === bookingId ? { ...b, status: 'CANCELLED_BY_USER', scheduleVersion: b.scheduleVersion + 1 } : b,
      ),
    });
    get().showToast('Booking Cancelled', 'Local reminder cancelled and slot freed for waitlist.', 'info');
  },

  updateBookingStatus: (bookingId, nextStatus) => {
    const state = get();
    const target = state.bookings.find((b) => b.id === bookingId);
    if (!target || !canTransition(target.status, nextStatus)) return;
    set({
      bookings: state.bookings.map((b) => (b.id === bookingId ? { ...b, status: nextStatus } : b)),
    });
  },

  addWalkInBlock: (providerId, durationMin = 15) => {
    const state = get();
    const provider = state.providers.find((p) => p.id === providerId);
    if (!provider) return;
    const nowMs = Date.now();
    const startMs = Math.ceil(nowMs / (5 * 60_000)) * (5 * 60_000);
    const walkIn: ExistingBooking = {
      id: `walkin-${nowMs}`,
      providerId,
      customerId: 'walk-in',
      customerName: 'Walk-in Guest',
      serviceId: 'walk-in',
      serviceName: 'Express Walk-in',
      startMs,
      endMs: startMs + durationMin * 60_000,
      bufferAfterMin: 5,
      price: 250,
      status: 'CHECKED_IN',
      scheduleVersion: 1,
      reminderOffsetMin: 10,
      isWalkIn: true,
    };
    set({ bookings: [...state.bookings, walkIn] });
    get().showToast('Walk-in Added', `${durationMin}m blocked immediately so online users see live availability.`, 'success');
  },

  triggerProviderDelay: async (providerId, addMin) => {
    const state = get();
    const provider = state.providers.find((p) => p.id === providerId);
    if (!provider) return;
    const nowMs = Date.now();
    const ripple = applyDelayRipple({ provider, bookings: state.bookings, addDelayMin: addMin, nowMs });

    const shiftedMap = new Map(ripple.affectedBookings.map((a) => [a.bookingId, a]));
    const nextBookings = state.bookings.map((b) => {
      const hit = shiftedMap.get(b.id);
      if (!hit) return b;
      const dur = b.endMs - b.startMs;
      return {
        ...b,
        startMs: hit.newStartMs,
        endMs: hit.newStartMs + dur,
        scheduleVersion: hit.newScheduleVersion,
      };
    });

    set({
      providers: state.providers.map((p) =>
        p.id === providerId ? { ...p, delayOffsetMin: ripple.totalDelayMin } : p,
      ),
      bookings: nextBookings,
    });

    get().showToast(
      `Ripple Delay (+${addMin}m)`,
      `Shifted ${ripple.affectedBookings.length} upcoming booking(s) and updated T-10m reminders.`,
      'warning',
    );
  },

  resetProviderDelay: (providerId) => {
    set({
      providers: get().providers.map((p) => (p.id === providerId ? { ...p, delayOffsetMin: 0 } : p)),
    });
    get().showToast('Back On Time', 'Live delay banner cleared.', 'success');
  },

  toggleEmergencyPause: (providerId, hours = 1) => {
    const state = get();
    const provider = state.providers.find((p) => p.id === providerId);
    if (!provider) return;
    const isCurrentlyPaused = Boolean(provider.emergencyPausedUntil && provider.emergencyPausedUntil > Date.now());
    set({
      providers: state.providers.map((p) =>
        p.id === providerId
          ? { ...p, emergencyPausedUntil: isCurrentlyPaused ? undefined : Date.now() + hours * 3_600_000 }
          : p,
      ),
    });
    get().showToast(
      isCurrentlyPaused ? 'Emergency Pause Lifted' : 'Emergency Pause Active',
      isCurrentlyPaused ? 'Online booking registration resumed.' : `New bookings blocked for ${hours} hour(s).`,
      isCurrentlyPaused ? 'success' : 'warning',
    );
  },

  updateRegistrationWindow: (providerId, patch) => {
    const state = get();
    const provider = state.providers.find((p) => p.id === providerId);
    if (!provider) return { ok: false, errors: ['Provider not found'] };
    const nextCfg = { ...provider.registration, ...patch };
    const validation = validateRegistrationWindow(nextCfg);
    if (!validation.valid) {
      get().showToast('Invalid Registration Hours', validation.errors[0], 'danger');
      return { ok: false, errors: validation.errors };
    }
    set({
      providers: state.providers.map((p) => (p.id === providerId ? { ...p, registration: nextCfg } : p)),
    });
    get().showToast('Registration Updated', `Bookings open ${nextCfg.opensAt} – ${nextCfg.closesAt} (${nextCfg.mode}).`, 'success');
    return { ok: true, errors: [] };
  },
}));
