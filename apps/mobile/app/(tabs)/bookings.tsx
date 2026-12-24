import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ACTIVE_BOOKING_STATUSES, formatEpochTime, RADII } from '@nearslot/shared';
import { CountdownRing } from '@/components/CountdownRing';
import { DEMO_USER_ID } from '@/data/mockProviders';
import { useTheme } from '@/lib/useTheme';
import { useAppStore } from '@/store/useAppStore';

export default function BookingsScreen() {
  const t = useTheme();
  const router = useRouter();
  const bookings = useAppStore((s) => s.bookings);
  const providers = useAppStore((s) => s.providers);
  const cancelBooking = useAppStore((s) => s.cancelBooking);
  const showToast = useAppStore((s) => s.showToast);

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const myBookings = bookings
    .filter((b) => b.customerId === DEMO_USER_ID && b.status !== 'HELD')
    .sort((a, b) => a.startMs - b.startMs);

  const upcoming = myBookings.filter((b) => ACTIVE_BOOKING_STATUSES.has(b.status) && b.endMs > nowMs);
  const history = myBookings.filter((b) => !upcoming.includes(b));
  const nextBooking = upcoming[0];
  const nextProvider = nextBooking ? providers.find((p) => p.id === nextBooking.providerId) : undefined;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: t.bg }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={[styles.title, { color: t.ink }]}>My Bookings</Text>

        {nextBooking && nextProvider ? (
          <View style={[styles.passCard, { backgroundColor: t.surface, borderColor: t.border }]}>
            <View style={styles.passHeader}>
              <View style={[styles.statusBadge, { backgroundColor: t.successSoft }]}>
                <Text style={[styles.statusText, { color: t.success }]}>● {nextBooking.status}</Text>
              </View>
              <Text style={[styles.reminderTag, { color: t.muted }]}>
                T-{nextBooking.reminderOffsetMin}m alert set
              </Text>
            </View>

            <View style={styles.ringWrap}>
              <CountdownRing
                remainingSeconds={Math.max(0, Math.round((nextBooking.startMs - nowMs) / 1000))}
                totalSeconds={Math.max(600, nextBooking.reminderOffsetMin * 60)}
              />
            </View>

            <View style={styles.passInfo}>
              <Text style={[styles.providerName, { color: t.ink }]}>{nextProvider.name}</Text>
              <Text style={[styles.serviceMeta, { color: t.muted }]}>
                {nextBooking.serviceName} · {formatEpochTime(nextBooking.startMs, nextProvider.timezone)}
                {nextBooking.bookedForName ? ` · For ${nextBooking.bookedForName}` : ''}
              </Text>
              {nextProvider.delayOffsetMin > 0 && (
                <View style={[styles.delayNote, { backgroundColor: t.warningSoft }]}>
                  <Text style={[styles.delayText, { color: t.warning }]}>
                    Running +{nextProvider.delayOffsetMin}m behind — reminder updated
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.actionRow}>
              <Pressable
                onPress={() =>
                  showToast(
                    'Dual Reminder Preview',
                    `You & ${nextProvider.name} get pinged ${nextBooking.reminderOffsetMin} min before start.`,
                    'info',
                  )
                }
                style={[styles.primaryBtn, { backgroundColor: t.primary }]}
              >
                <Text style={[styles.primaryBtnText, { color: t.primaryFg }]}>Test T-{nextBooking.reminderOffsetMin}m</Text>
              </Pressable>
              <Pressable
                onPress={() => cancelBooking(nextBooking.id)}
                style={[styles.secondaryBtn, { borderColor: t.danger, backgroundColor: t.dangerSoft }]}
              >
                <Text style={[styles.secondaryBtnText, { color: t.danger }]}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={[styles.emptyCard, { backgroundColor: t.surface, borderColor: t.border }]}>
            <Text style={[styles.providerName, { color: t.ink }]}>No upcoming slot</Text>
            <Text style={[styles.serviceMeta, { color: t.muted }]}>Book a nearby barber or doctor in 3 taps.</Text>
            <Pressable
              onPress={() => router.push('/(tabs)')}
              style={[styles.primaryBtn, { backgroundColor: t.primary, marginTop: 8, paddingHorizontal: 20 }]}
            >
              <Text style={[styles.primaryBtnText, { color: t.primaryFg }]}>Explore Nearby</Text>
            </Pressable>
          </View>
        )}

        {upcoming.length > 1 && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: t.ink }]}>Later Upcoming</Text>
            {upcoming.slice(1).map((b) => {
              const p = providers.find((pr) => pr.id === b.providerId);
              return (
                <View key={b.id} style={[styles.rowCard, { backgroundColor: t.surface, borderColor: t.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: t.ink }]}>{p?.name ?? 'Provider'}</Text>
                    <Text style={[styles.serviceMeta, { color: t.muted }]}>
                      {b.serviceName} · {formatEpochTime(b.startMs, p?.timezone ?? 'Asia/Kolkata')}
                    </Text>
                  </View>
                  <Pressable onPress={() => cancelBooking(b.id)}>
                    <Text style={[styles.linkDanger, { color: t.danger }]}>Cancel</Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        )}

        {history.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: t.ink }]}>History</Text>
            {history.map((b) => {
              const p = providers.find((pr) => pr.id === b.providerId);
              return (
                <View key={b.id} style={[styles.rowCard, { backgroundColor: t.surface, borderColor: t.border, opacity: 0.72 }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: t.ink }]}>{p?.name ?? 'Provider'}</Text>
                    <Text style={[styles.serviceMeta, { color: t.muted }]}>{b.serviceName} · {b.status}</Text>
                  </View>
                  {p && (
                    <Pressable onPress={() => router.push(`/provider/${p.id}`)}>
                      <Text style={[styles.linkPrimary, { color: t.primary }]}>Book Again</Text>
                    </Pressable>
                  )}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { padding: 16, gap: 16, paddingBottom: 28 },
  title: { fontSize: 22, fontWeight: '800' },
  passCard: { borderWidth: 1, borderRadius: 24, padding: 18, gap: 14 },
  passHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  statusText: { fontSize: 12, fontWeight: '800' },
  reminderTag: { fontSize: 12, fontWeight: '600' },
  ringWrap: { alignItems: 'center', paddingVertical: 4 },
  passInfo: { alignItems: 'center', gap: 4 },
  providerName: { fontSize: 17, fontWeight: '800' },
  serviceMeta: { fontSize: 13, textAlign: 'center' },
  delayNote: { marginTop: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  delayText: { fontSize: 12, fontWeight: '700' },
  actionRow: { flexDirection: 'row', gap: 10 },
  primaryBtn: { flex: 1, borderRadius: RADII.button, paddingVertical: 12, alignItems: 'center' },
  primaryBtnText: { fontSize: 13, fontWeight: '800' },
  secondaryBtn: { flex: 1, borderRadius: RADII.button, borderWidth: 1, paddingVertical: 12, alignItems: 'center' },
  secondaryBtnText: { fontSize: 13, fontWeight: '800' },
  emptyCard: { borderWidth: 1, borderRadius: RADII.card, padding: 24, alignItems: 'center', gap: 6 },
  section: { gap: 10 },
  sectionTitle: { fontSize: 14, fontWeight: '800' },
  rowCard: { borderWidth: 1, borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowTitle: { fontSize: 14, fontWeight: '800' },
  linkPrimary: { fontSize: 12, fontWeight: '800' },
  linkDanger: { fontSize: 12, fontWeight: '700' },
});
