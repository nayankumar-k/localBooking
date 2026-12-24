import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  epochToLocalYmd,
  evaluateRegistrationWindow,
  formatEpochTime,
  RADII,
} from '@nearslot/shared';
import { RegistrationBadge } from '@/components/RegistrationBadge';
import { useTheme } from '@/lib/useTheme';
import { useAppStore } from '@/store/useAppStore';

export default function ProviderConsoleScreen() {
  const t = useTheme();
  const providers = useAppStore((s) => s.providers);
  const activeProviderId = useAppStore((s) => s.activeProviderId);
  const bookings = useAppStore((s) => s.bookings);
  const addWalkInBlock = useAppStore((s) => s.addWalkInBlock);
  const triggerProviderDelay = useAppStore((s) => s.triggerProviderDelay);
  const resetProviderDelay = useAppStore((s) => s.resetProviderDelay);
  const toggleEmergencyPause = useAppStore((s) => s.toggleEmergencyPause);
  const updateBookingStatus = useAppStore((s) => s.updateBookingStatus);
  const updateRegistrationWindow = useAppStore((s) => s.updateRegistrationWindow);

  const provider = providers.find((p) => p.id === activeProviderId) ?? providers[0];
  const [opensAt, setOpensAt] = useState(provider.registration.opensAt);
  const [closesAt, setClosesAt] = useState(provider.registration.closesAt);

  useEffect(() => {
    setOpensAt(provider.registration.opensAt);
    setClosesAt(provider.registration.closesAt);
  }, [provider.id, provider.registration.opensAt, provider.registration.closesAt]);

  const nowMs = Date.now();
  const todayYmd = epochToLocalYmd(nowMs, provider.timezone);
  const regStatus = evaluateRegistrationWindow(provider, todayYmd, nowMs);
  const isEmergencyPaused = Boolean(provider.emergencyPausedUntil && provider.emergencyPausedUntil > nowMs);

  const queue = bookings
    .filter(
      (b) =>
        b.providerId === provider.id &&
        b.status !== 'HELD' &&
        epochToLocalYmd(b.startMs, provider.timezone) === todayYmd,
    )
    .sort((a, b) => a.startMs - b.startMs);

  const saveRegWindow = () => {
    updateRegistrationWindow(provider.id, { opensAt: opensAt.trim(), closesAt: closesAt.trim() });
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: t.bg }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.overline, { color: t.muted }]}>Provider Mode · {provider.name}</Text>
            <Text style={[styles.title, { color: t.ink }]}>Today Console</Text>
          </View>
          <Pressable
            onPress={() => addWalkInBlock(provider.id, 15)}
            style={[styles.walkInBtn, { backgroundColor: t.primary }]}
          >
            <Text style={[styles.walkInText, { color: t.primaryFg }]}>+ Walk-in</Text>
          </Pressable>
        </View>

        {/* Live Queue Delay Ripple Control */}
        <View
          style={[
            styles.bannerCard,
            {
              backgroundColor: provider.delayOffsetMin > 0 ? t.warningSoft : t.successSoft,
              borderColor: provider.delayOffsetMin > 0 ? t.warning : t.border,
            },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.bannerTitle, { color: provider.delayOffsetMin > 0 ? t.warning : t.success }]}>
              {provider.delayOffsetMin > 0 ? `Running +${provider.delayOffsetMin}m behind` : '● Queue On Time'}
            </Text>
            <Text style={[styles.bannerSub, { color: t.muted }]}>
              {provider.delayOffsetMin > 0
                ? 'Customers notified & reminders shifted'
                : 'One tap shifts all upcoming alerts'}
            </Text>
          </View>
          <View style={styles.bannerActions}>
            {provider.delayOffsetMin > 0 && (
              <Pressable
                onPress={() => resetProviderDelay(provider.id)}
                style={[styles.smallBtn, { backgroundColor: t.surface, borderColor: t.border, borderWidth: 1 }]}
              >
                <Text style={[styles.smallBtnText, { color: t.ink }]}>Reset</Text>
              </Pressable>
            )}
            <Pressable
              onPress={() => triggerProviderDelay(provider.id, 10)}
              style={[styles.smallBtn, { backgroundColor: t.warning }]}
            >
              <Text style={[styles.smallBtnText, { color: '#FFFFFF' }]}>+10m</Text>
            </Pressable>
          </View>
        </View>

        {/* Registration Open / Close Timing Controls */}
        <View style={[styles.regCard, { backgroundColor: t.surface, borderColor: t.border }]}>
          <View style={styles.regHeader}>
            <Text style={[styles.cardTitle, { color: t.ink }]}>Registration Open / Close</Text>
            <RegistrationBadge status={regStatus} compact />
          </View>

          <View style={styles.timeRow}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[styles.inputLabel, { color: t.muted }]}>Opens At (HH:mm)</Text>
              <TextInput
                value={opensAt}
                onChangeText={setOpensAt}
                placeholder="08:00"
                placeholderTextColor={t.muted}
                style={[styles.input, { borderColor: t.border, color: t.ink, backgroundColor: t.bg }]}
              />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[styles.inputLabel, { color: t.muted }]}>Closes At (HH:mm)</Text>
              <TextInput
                value={closesAt}
                onChangeText={setClosesAt}
                placeholder="21:30"
                placeholderTextColor={t.muted}
                style={[styles.input, { borderColor: t.border, color: t.ink, backgroundColor: t.bg }]}
              />
            </View>
          </View>

          <View style={styles.regActions}>
            <Pressable onPress={saveRegWindow} style={[styles.flexBtn, { backgroundColor: t.primary }]}>
              <Text style={[styles.flexBtnText, { color: t.primaryFg }]}>Save Hours</Text>
            </Pressable>
            <Pressable
              onPress={() =>
                updateRegistrationWindow(provider.id, {
                  mode: provider.registration.mode === 'SAME_DAY_ONLY' ? 'ROLLING_DAYS' : 'SAME_DAY_ONLY',
                })
              }
              style={[styles.flexBtn, { backgroundColor: t.surface2, borderColor: t.border, borderWidth: 1 }]}
            >
              <Text style={[styles.flexBtnText, { color: t.ink }]}>
                {provider.registration.mode === 'SAME_DAY_ONLY' ? 'Same-Day Only' : 'Rolling Days'}
              </Text>
            </Pressable>
          </View>

          <View style={styles.regActions}>
            <Pressable
              onPress={() =>
                updateRegistrationWindow(provider.id, {
                  isPausedManually: !provider.registration.isPausedManually,
                  pauseReason: 'Registration closed manually by provider',
                })
              }
              style={[styles.flexBtn, { backgroundColor: t.surface2, borderColor: t.border, borderWidth: 1 }]}
            >
              <Text style={[styles.flexBtnText, { color: t.ink }]}>
                {provider.registration.isPausedManually ? 'Resume Registration' : 'Close Reg Now'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => toggleEmergencyPause(provider.id, 1)}
              style={[styles.flexBtn, { backgroundColor: isEmergencyPaused ? t.successSoft : t.dangerSoft }]}
            >
              <Text style={[styles.flexBtnText, { color: isEmergencyPaused ? t.success : t.danger }]}>
                {isEmergencyPaused ? 'Lift Emergency' : 'Pause 1 Hr'}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Today's Timeline */}
        <View style={styles.section}>
          <Text style={[styles.cardTitle, { color: t.ink }]}>Today’s Queue ({queue.length})</Text>
          {queue.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: t.surface, borderColor: t.border }]}>
              <Text style={[styles.bannerSub, { color: t.muted }]}>No appointments yet today.</Text>
            </View>
          ) : (
            queue.map((b) => {
              const isConfirmed = b.status === 'CONFIRMED' || b.status === 'REMINDER_SENT';
              const isDone = b.status === 'COMPLETED' || b.status.startsWith('CANCELLED');
              return (
                <View
                  key={b.id}
                  style={[
                    styles.queueCard,
                    {
                      backgroundColor: isConfirmed ? t.primarySoft : t.surface,
                      borderColor: isConfirmed ? t.primarySoftBorder : t.border,
                      opacity: isDone ? 0.6 : 1,
                    },
                  ]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[styles.queueTime, { color: t.primary }]}>
                      {formatEpochTime(b.startMs, provider.timezone)} · {b.status}
                    </Text>
                    <Text style={[styles.queueClient, { color: t.ink }]}>
                      {b.bookedForName || b.customerName}
                      {b.isWalkIn ? ' (Walk-in)' : ''}
                    </Text>
                    <Text style={[styles.bannerSub, { color: t.muted }]}>
                      {b.serviceName} · {Math.round((b.endMs - b.startMs) / 60_000)}m
                    </Text>
                  </View>
                  {isConfirmed && (
                    <Pressable
                      onPress={() => updateBookingStatus(b.id, 'CHECKED_IN')}
                      style={[styles.smallBtn, { backgroundColor: t.primary }]}
                    >
                      <Text style={[styles.smallBtnText, { color: t.primaryFg }]}>Check In</Text>
                    </Pressable>
                  )}
                  {b.status === 'CHECKED_IN' && (
                    <Pressable
                      onPress={() => updateBookingStatus(b.id, 'IN_PROGRESS')}
                      style={[styles.smallBtn, { backgroundColor: t.accent }]}
                    >
                      <Text style={[styles.smallBtnText, { color: '#FFFFFF' }]}>Start</Text>
                    </Pressable>
                  )}
                  {b.status === 'IN_PROGRESS' && (
                    <Pressable
                      onPress={() => updateBookingStatus(b.id, 'COMPLETED')}
                      style={[styles.smallBtn, { backgroundColor: t.success }]}
                    >
                      <Text style={[styles.smallBtnText, { color: '#FFFFFF' }]}>Done</Text>
                    </Pressable>
                  )}
                </View>
              );
            })
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { padding: 16, gap: 14, paddingBottom: 28 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  overline: { fontSize: 12, fontWeight: '600' },
  title: { fontSize: 22, fontWeight: '800' },
  walkInBtn: { borderRadius: RADII.button, paddingHorizontal: 14, paddingVertical: 10 },
  walkInText: { fontSize: 13, fontWeight: '800' },
  bannerCard: { borderWidth: 1, borderRadius: 18, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  bannerTitle: { fontSize: 13, fontWeight: '800' },
  bannerSub: { fontSize: 12, marginTop: 1 },
  bannerActions: { flexDirection: 'row', gap: 6 },
  smallBtn: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  smallBtnText: { fontSize: 12, fontWeight: '800' },
  regCard: { borderWidth: 1, borderRadius: RADII.card, padding: 14, gap: 10 },
  regHeader: { gap: 6 },
  cardTitle: { fontSize: 14, fontWeight: '800' },
  timeRow: { flexDirection: 'row', gap: 10 },
  inputLabel: { fontSize: 11, fontWeight: '700' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14, fontVariant: ['tabular-nums'] },
  regActions: { flexDirection: 'row', gap: 8 },
  flexBtn: { flex: 1, borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  flexBtnText: { fontSize: 12, fontWeight: '700' },
  section: { gap: 10 },
  queueCard: { borderWidth: 1, borderRadius: 18, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  queueTime: { fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'] },
  queueClient: { fontSize: 15, fontWeight: '800' },
  emptyCard: { borderWidth: 1, borderRadius: 16, padding: 20, alignItems: 'center' },
});
