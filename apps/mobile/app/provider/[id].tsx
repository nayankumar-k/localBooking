import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import {
  addDaysYmd,
  computeAvailableSlots,
  epochToLocalYmd,
  estimateEtaLabel,
  formatDistance,
  haversineDistanceMeters,
  RADII,
} from '@nearslot/shared';
import { RegistrationBadge } from '@/components/RegistrationBadge';
import { DEMO_USER_LOC } from '@/data/mockProviders';
import { useTheme } from '@/lib/useTheme';
import { useAppStore } from '@/store/useAppStore';

export default function ProviderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const t = useTheme();
  const providers = useAppStore((s) => s.providers);
  const bookings = useAppStore((s) => s.bookings);
  const startHold = useAppStore((s) => s.startHold);

  const provider = providers.find((p) => p.id === id) ?? providers[0];
  const [selectedServiceId, setSelectedServiceId] = useState(provider.services[0].id);
  const [dayOffset, setDayOffset] = useState(0);
  const [selectedSlotMs, setSelectedSlotMs] = useState<number | null>(null);

  const nowMs = Date.now();
  const todayYmd = epochToLocalYmd(nowMs, provider.timezone);
  const dayOptions = [0, 1, 2, 3].map((off) => ({
    offset: off,
    ymd: addDaysYmd(todayYmd, off),
    label: off === 0 ? 'Today' : off === 1 ? 'Tomorrow' : addDaysYmd(todayYmd, off).slice(5),
  }));

  const targetYmd = addDaysYmd(todayYmd, dayOffset);
  const selectedService = provider.services.find((s) => s.id === selectedServiceId) ?? provider.services[0];
  const distM = haversineDistanceMeters(DEMO_USER_LOC.lat, DEMO_USER_LOC.lon, provider.lat, provider.lon);

  const computed = useMemo(
    () =>
      computeAvailableSlots({
        provider,
        service: selectedService,
        dateYmd: targetYmd,
        nowMs,
        existingBookings: bookings,
      }),
    [provider, selectedService, targetYmd, nowMs, bookings],
  );

  const handleContinue = () => {
    if (!selectedSlotMs) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const res = startHold(provider.id, selectedService.id, selectedSlotMs);
    if (res.ok) router.push('/confirm');
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: t.bg }]} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {/* Hero */}
        <LinearGradient colors={provider.accentGradient} style={styles.hero}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <Text style={styles.backText}>← Back</Text>
          </Pressable>
          <View style={styles.heroBottom}>
            <View style={{ flex: 1 }}>
              <Text style={styles.badge}>✓ {provider.badge}</Text>
              <Text style={styles.heroName}>{provider.name}</Text>
              <Text style={styles.heroMeta}>
                {formatDistance(distM)} · {estimateEtaLabel(distM)} · {provider.areaLabel}
              </Text>
            </View>
            <View style={styles.ratingBox}>
              <Text style={styles.ratingVal}>★ {provider.rating.toFixed(1)}</Text>
              <Text style={styles.ratingCount}>{provider.reviewsCount}</Text>
            </View>
          </View>
        </LinearGradient>

        {/* Live Registration Open/Close Timing Banner */}
        <View style={[styles.regBanner, { backgroundColor: t.surface, borderColor: t.border }]}>
          <RegistrationBadge status={computed.registrationStatus} />
          <Text style={[styles.regDetail, { color: t.muted }]}>
            {provider.registration.mode === 'SAME_DAY_ONLY'
              ? `Same-day token booking · opens daily ${provider.registration.opensAt}`
              : `Open daily ${provider.registration.opensAt} – ${provider.registration.closesAt} · up to ${provider.registration.maxAdvanceDays}d ahead`}
          </Text>
        </View>

        {/* Service & Duration Picker */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: t.ink }]}>Select Service & Duration</Text>
          {provider.services.map((srv) => {
            const active = srv.id === selectedService.id;
            return (
              <Pressable
                key={srv.id}
                onPress={() => {
                  setSelectedServiceId(srv.id);
                  setSelectedSlotMs(null);
                }}
                style={[
                  styles.serviceCard,
                  {
                    backgroundColor: active ? t.primarySoft : t.surface,
                    borderColor: active ? t.primary : t.border,
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.serviceName, { color: active ? t.primary : t.ink }]}>
                    {active ? '● ' : '○ '}
                    {srv.name}
                  </Text>
                  <Text style={[styles.serviceSub, { color: t.muted }]}>
                    {srv.durationMin} min session · +{srv.bufferAfterMin}m buffer
                  </Text>
                </View>
                <Text style={[styles.price, { color: t.ink }]}>₹{srv.price}</Text>
              </Pressable>
            );
          })}
        </View>

        {/* Day Selector */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: t.ink }]}>Pick a Day</Text>
          <View style={styles.dayRow}>
            {dayOptions.map((d) => {
              const active = d.offset === dayOffset;
              return (
                <Pressable
                  key={d.ymd}
                  onPress={() => {
                    setDayOffset(d.offset);
                    setSelectedSlotMs(null);
                  }}
                  style={[
                    styles.dayPill,
                    {
                      backgroundColor: active ? t.primary : t.surface,
                      borderColor: active ? t.primary : t.border,
                    },
                  ]}
                >
                  <Text style={[styles.dayText, { color: active ? t.primaryFg : t.ink }]}>{d.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Slot Grid */}
        <View style={styles.section}>
          <View style={styles.slotHeader}>
            <Text style={[styles.sectionTitle, { color: t.ink }]}>Time Slots ({selectedService.durationMin} min)</Text>
            <Text style={[styles.legend, { color: t.accent }]}>Dashed = held</Text>
          </View>

          {computed.slots.length === 0 ? (
            <View style={[styles.emptyBox, { backgroundColor: t.surface, borderColor: t.border }]}>
              <Text style={[styles.serviceSub, { color: t.muted }]}>{computed.registrationStatus.message}</Text>
            </View>
          ) : (
            <View style={styles.grid}>
              {computed.slots.map((sl) => {
                const isSel = selectedSlotMs === sl.startMs && sl.status === 'AVAILABLE';
                const disabled = sl.status !== 'AVAILABLE';
                const isHeld = sl.status === 'HELD';
                return (
                  <Pressable
                    key={sl.startMs}
                    disabled={disabled}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setSelectedSlotMs(sl.startMs);
                    }}
                    style={[
                      styles.slotItem,
                      {
                        backgroundColor: isSel ? t.primary : isHeld ? t.accentSoft : t.surface,
                        borderColor: isSel ? t.primary : isHeld ? t.accent : t.border,
                        borderStyle: isHeld ? 'dashed' : 'solid',
                        opacity: disabled && !isHeld ? 0.38 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.slotLabel,
                        {
                          color: isSel ? t.primaryFg : isHeld ? t.accent : t.ink,
                          textDecorationLine: sl.status === 'BOOKED' || sl.status === 'PAST' ? 'line-through' : 'none',
                        },
                      ]}
                    >
                      {sl.label.replace(' PM', '').replace(' AM', '')}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Bottom Sticky CTA */}
      <View style={[styles.footer, { backgroundColor: t.surface, borderTopColor: t.border }]}>
        <Pressable
          disabled={!selectedSlotMs || !computed.registrationStatus.isOpen}
          onPress={handleContinue}
          style={[
            styles.cta,
            {
              backgroundColor:
                selectedSlotMs && computed.registrationStatus.isOpen ? t.primary : t.surface2,
            },
          ]}
        >
          <Text
            style={[
              styles.ctaText,
              {
                color:
                  selectedSlotMs && computed.registrationStatus.isOpen ? t.primaryFg : t.muted,
              },
            ]}
          >
            {!computed.registrationStatus.isOpen
              ? computed.registrationStatus.message
              : selectedSlotMs
                ? `Continue · ${selectedService.durationMin} min slot →`
                : 'Select an available time slot'}
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { padding: 16, gap: 16, paddingBottom: 24 },
  hero: { borderRadius: 24, padding: 16, gap: 22 },
  backBtn: { alignSelf: 'flex-start', backgroundColor: 'rgba(0,0,0,0.3)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  backText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  heroBottom: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  badge: { color: '#FFFFFF', fontSize: 11, fontWeight: '700', opacity: 0.92 },
  heroName: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', marginTop: 2 },
  heroMeta: { color: '#FFFFFF', fontSize: 12, opacity: 0.88, marginTop: 2 },
  ratingBox: { backgroundColor: 'rgba(0,0,0,0.28)', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6, alignItems: 'center' },
  ratingVal: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  ratingCount: { color: '#FFFFFF', fontSize: 11, opacity: 0.8 },
  regBanner: { borderWidth: 1, borderRadius: 16, padding: 12, gap: 6 },
  regDetail: { fontSize: 12 },
  section: { gap: 8 },
  sectionTitle: { fontSize: 14, fontWeight: '800' },
  serviceCard: { borderWidth: 1, borderRadius: 16, padding: 13, flexDirection: 'row', alignItems: 'center', gap: 10 },
  serviceName: { fontSize: 14, fontWeight: '800' },
  serviceSub: { fontSize: 12, marginTop: 2 },
  price: { fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  dayRow: { flexDirection: 'row', gap: 8 },
  dayPill: { flex: 1, borderWidth: 1, borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  dayText: { fontSize: 12, fontWeight: '700' },
  slotHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  legend: { fontSize: 12, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slotItem: { width: '23%', borderWidth: 1, borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  slotLabel: { fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  emptyBox: { borderWidth: 1, borderRadius: 14, padding: 18, alignItems: 'center' },
  footer: { borderTopWidth: 1, padding: 14 },
  cta: { borderRadius: RADII.button, paddingVertical: 14, alignItems: 'center' },
  ctaText: { fontSize: 14, fontWeight: '800' },
});
