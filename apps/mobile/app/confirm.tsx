import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { formatEpochTime, RADII } from '@nearslot/shared';
import { useTheme } from '@/lib/useTheme';
import { useAppStore } from '@/store/useAppStore';

const REMINDER_CHOICES = [5, 10, 15, 30];
const BOOK_FOR_CHOICES = ['Myself', 'Mom', 'Kid'];

export default function ConfirmScreen() {
  const router = useRouter();
  const t = useTheme();
  const draft = useAppStore((s) => s.draft);
  const providers = useAppStore((s) => s.providers);
  const defaultReminderMin = useAppStore((s) => s.defaultReminderMin);
  const confirmDraftBooking = useAppStore((s) => s.confirmDraftBooking);
  const releaseHold = useAppStore((s) => s.releaseHold);

  const [bookedFor, setBookedFor] = useState('Myself');
  const [reminderMin, setReminderMin] = useState<number>(defaultReminderMin);
  const [note, setNote] = useState('');
  const [remainingSec, setRemainingSec] = useState(120);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!draft?.holdExpiresAtMs) return;
    const tick = () => {
      const left = Math.max(0, Math.round((draft.holdExpiresAtMs! - Date.now()) / 1000));
      setRemainingSec(left);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [draft?.holdExpiresAtMs]);

  if (!draft) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: t.bg, justifyContent: 'center', alignItems: 'center', padding: 24 }]}>
        <Text style={[styles.title, { color: t.ink }]}>No slot selected</Text>
        <Pressable onPress={() => router.back()} style={[styles.primaryBtn, { backgroundColor: t.primary, marginTop: 14, paddingHorizontal: 20 }]}>
          <Text style={[styles.primaryBtnText, { color: t.primaryFg }]}>Go Back</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const provider = providers.find((p) => p.id === draft.providerId);
  const service = provider?.services.find((s) => s.id === draft.serviceId);
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  const expired = remainingSec <= 0;

  const handleConfirm = async () => {
    setSubmitting(true);
    const res = await confirmDraftBooking({
      bookedForName: bookedFor,
      reminderOffsetMin: reminderMin,
      note,
    });
    setSubmitting(false);
    if (res.ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      router.replace('/(tabs)/bookings');
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: t.bg }]} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.headerRow}>
          <Pressable
            onPress={() => {
              releaseHold();
              router.back();
            }}
          >
            <Text style={[styles.cancelLink, { color: t.muted }]}>← Release slot</Text>
          </Pressable>
          <View style={[styles.holdBadge, { backgroundColor: expired ? t.dangerSoft : t.accentSoft }]}>
            <Text style={[styles.holdText, { color: expired ? t.danger : t.accent }]}>
              {expired ? 'Hold expired' : `Held · ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`}
            </Text>
          </View>
        </View>

        <Text style={[styles.title, { color: t.ink }]}>Confirm Appointment</Text>

        {provider && service && (
          <View style={[styles.summaryCard, { backgroundColor: t.surface, borderColor: t.border }]}>
            <Text style={[styles.catLabel, { color: t.primary }]}>{provider.category} Appointment</Text>
            <Text style={[styles.provName, { color: t.ink }]}>{provider.name}</Text>
            <Text style={[styles.meta, { color: t.muted }]}>
              {service.name} · {service.durationMin} min · ₹{service.price}
            </Text>
            <View style={[styles.timeStrip, { borderTopColor: t.border }]}>
              <Text style={[styles.timeText, { color: t.ink }]}>
                {formatEpochTime(draft.slotStartMs, provider.timezone)} – {formatEpochTime(draft.slotEndMs, provider.timezone)}
              </Text>
              <Text style={[styles.lockText, { color: t.success }]}>Protected lock ✓</Text>
            </View>
          </View>
        )}

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: t.ink }]}>Booking For</Text>
          <View style={styles.pillRow}>
            {BOOK_FOR_CHOICES.map((who) => {
              const active = bookedFor === who;
              return (
                <Pressable
                  key={who}
                  onPress={() => setBookedFor(who)}
                  style={[
                    styles.pill,
                    { backgroundColor: active ? t.primary : t.surface, borderColor: active ? t.primary : t.border },
                  ]}
                >
                  <Text style={[styles.pillText, { color: active ? t.primaryFg : t.ink }]}>{who}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={[styles.summaryCard, { backgroundColor: t.surface, borderColor: t.border }]}>
          <View style={styles.remHeader}>
            <Text style={[styles.sectionTitle, { color: t.ink }]}>Notify BOTH of us before</Text>
            <Text style={[styles.freeTag, { color: t.success }]}>Free Push</Text>
          </View>
          <View style={styles.pillRow}>
            {REMINDER_CHOICES.map((m) => {
              const active = reminderMin === m;
              return (
                <Pressable
                  key={m}
                  onPress={() => setReminderMin(m)}
                  style={[
                    styles.pill,
                    { backgroundColor: active ? t.primary : t.surface2, borderColor: active ? t.primary : t.border },
                  ]}
                >
                  <Text style={[styles.pillText, { color: active ? t.primaryFg : t.ink }]}>{m}m</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[styles.meta, { color: t.muted }]}>
            ✓ Includes offline local backup alarm on your phone
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: t.ink }]}>Optional Note (non-sensitive)</Text>
          <TextInput
            value={note}
            onChangeText={setNote}
            maxLength={240}
            placeholder="e.g. Low fade, or follow-up check"
            placeholderTextColor={t.muted}
            style={[styles.input, { backgroundColor: t.surface, borderColor: t.border, color: t.ink }]}
          />
        </View>

        <Pressable
          disabled={expired || submitting}
          onPress={handleConfirm}
          style={[styles.primaryBtn, { backgroundColor: expired ? t.surface2 : t.primary }]}
        >
          <Text style={[styles.primaryBtnText, { color: expired ? t.muted : t.primaryFg }]}>
            {expired ? 'Hold expired — go back to pick again' : submitting ? 'Confirming…' : 'Confirm Booking (Zero Fees) →'}
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { padding: 16, gap: 16 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cancelLink: { fontSize: 13, fontWeight: '700' },
  holdBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  holdText: { fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'] },
  title: { fontSize: 22, fontWeight: '800' },
  summaryCard: { borderWidth: 1, borderRadius: RADII.card, padding: 16, gap: 6 },
  catLabel: { fontSize: 12, fontWeight: '800' },
  provName: { fontSize: 18, fontWeight: '800' },
  meta: { fontSize: 12 },
  timeStrip: { borderTopWidth: 1, marginTop: 8, paddingTop: 10, flexDirection: 'row', justifyContent: 'space-between' },
  timeText: { fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  lockText: { fontSize: 12, fontWeight: '700' },
  section: { gap: 8 },
  sectionTitle: { fontSize: 14, fontWeight: '800' },
  pillRow: { flexDirection: 'row', gap: 8 },
  pill: { flex: 1, borderWidth: 1, borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  pillText: { fontSize: 13, fontWeight: '700' },
  remHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  freeTag: { fontSize: 12, fontWeight: '800' },
  input: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14 },
  primaryBtn: { borderRadius: RADII.button, paddingVertical: 15, alignItems: 'center', marginTop: 4 },
  primaryBtnText: { fontSize: 14, fontWeight: '800' },
});
