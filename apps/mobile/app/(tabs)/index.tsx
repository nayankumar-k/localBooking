import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import {
  computeAvailableSlots,
  epochToLocalYmd,
  isWithinDiscoveryRange,
  RADII,
  type ProviderCategory,
} from '@nearslot/shared';
import { ProviderCard } from '@/components/ProviderCard';
import { DEMO_TZ, DEMO_USER_LOC } from '@/data/mockProviders';
import { useTheme } from '@/lib/useTheme';
import { useAppStore } from '@/store/useAppStore';

const CATEGORIES: Array<ProviderCategory | 'All'> = ['All', 'Barber', 'Doctor', 'Wellness'];
const RADII_KM: Array<1 | 3 | 5> = [1, 3, 5];

export default function ExploreScreen() {
  const t = useTheme();
  const router = useRouter();
  const providers = useAppStore((s) => s.providers);
  const bookings = useAppStore((s) => s.bookings);
  const categoryFilter = useAppStore((s) => s.categoryFilter);
  const radiusKm = useAppStore((s) => s.radiusKm);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const setCategoryFilter = useAppStore((s) => s.setCategoryFilter);
  const setRadiusKm = useAppStore((s) => s.setRadiusKm);
  const setSearchQuery = useAppStore((s) => s.setSearchQuery);
  const startHold = useAppStore((s) => s.startHold);

  const nowMs = Date.now();
  const todayYmd = epochToLocalYmd(nowMs, DEMO_TZ);

  const nearbyItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return providers
      .map((provider) => {
        const range = isWithinDiscoveryRange(provider, DEMO_USER_LOC.lat, DEMO_USER_LOC.lon, radiusKm * 1000);
        const computed = computeAvailableSlots({
          provider,
          service: provider.services[0],
          dateYmd: todayYmd,
          nowMs,
          existingBookings: bookings,
        });
        const nextSlots = computed.slots.filter((sl) => sl.status === 'AVAILABLE');
        return { provider, distanceM: range.distanceM, inRange: range.inRange, regStatus: computed.registrationStatus, nextSlots };
      })
      .filter((item) => {
        if (!item.inRange) return false;
        if (categoryFilter !== 'All' && item.provider.category !== categoryFilter) return false;
        if (q) {
          const hay = `${item.provider.name} ${item.provider.category} ${item.provider.areaLabel}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.distanceM - b.distanceM);
  }, [providers, bookings, radiusKm, categoryFilter, searchQuery, todayYmd, nowMs]);

  const handleQuickSlot = (providerId: string, serviceId: string, slotStartMs: number) => {
    Haptics.selectionAsync().catch(() => {});
    const res = startHold(providerId, serviceId, slotStartMs);
    if (res.ok) router.push('/confirm');
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: t.bg }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {/* Header Location + Range Picker */}
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.overline, { color: t.muted }]}>Near your location</Text>
            <Text style={[styles.locationTitle, { color: t.ink }]}>{DEMO_USER_LOC.area} ▾</Text>
          </View>
          <View style={[styles.radiusGroup, { backgroundColor: t.surface, borderColor: t.border }]}>
            {RADII_KM.map((km) => {
              const active = radiusKm === km;
              return (
                <Pressable
                  key={km}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setRadiusKm(km);
                  }}
                  style={[styles.radiusPill, active && { backgroundColor: t.primary }]}
                >
                  <Text style={[styles.radiusText, { color: active ? t.primaryFg : t.muted }]}>{km}km</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Search */}
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search barber, doctor, clinic, physio…"
          placeholderTextColor={t.muted}
          style={[styles.search, { backgroundColor: t.surface, borderColor: t.border, color: t.ink }]}
        />

        {/* Category Pills */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catRow}>
          {CATEGORIES.map((cat) => {
            const active = categoryFilter === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => setCategoryFilter(cat)}
                style={[
                  styles.catPill,
                  {
                    backgroundColor: active ? t.primary : t.surface,
                    borderColor: active ? t.primary : t.border,
                  },
                ]}
              >
                <Text style={[styles.catText, { color: active ? t.primaryFg : t.ink }]}>{cat}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Section Header */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: t.ink }]}>
            Nearby within {radiusKm} km
          </Text>
          <Text style={[styles.countText, { color: t.muted }]}>{nearbyItems.length} found</Text>
        </View>

        {/* Cards */}
        <View style={styles.list}>
          {nearbyItems.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: t.surface, borderColor: t.border }]}>
              <Text style={[styles.emptyTitle, { color: t.ink }]}>No pros within {radiusKm} km</Text>
              <Text style={[styles.emptyBody, { color: t.muted }]}>
                Expand your range to discover more open slots nearby.
              </Text>
              <Pressable onPress={() => setRadiusKm(5)} style={[styles.expandBtn, { backgroundColor: t.primary }]}>
                <Text style={[styles.expandText, { color: t.primaryFg }]}>Expand to 5 km</Text>
              </Pressable>
            </View>
          ) : (
            nearbyItems.map((item) => (
              <ProviderCard
                key={item.provider.id}
                provider={item.provider}
                distanceM={item.distanceM}
                regStatus={item.regStatus}
                nextSlots={item.nextSlots}
                onPressCard={() => router.push(`/provider/${item.provider.id}`)}
                onPressSlot={(startMs) => handleQuickSlot(item.provider.id, item.provider.services[0].id, startMs)}
              />
            ))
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
  overline: { fontSize: 12, fontWeight: '500' },
  locationTitle: { fontSize: 18, fontWeight: '800', marginTop: 1 },
  radiusGroup: { flexDirection: 'row', borderWidth: 1, borderRadius: 999, padding: 3, gap: 2 },
  radiusPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  radiusText: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  search: { borderWidth: 1, borderRadius: RADII.input, paddingHorizontal: 14, paddingVertical: 11, fontSize: 14 },
  catRow: { gap: 8, paddingVertical: 2 },
  catPill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  catText: { fontSize: 13, fontWeight: '700' },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 },
  sectionTitle: { fontSize: 14, fontWeight: '800' },
  countText: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  list: { gap: 12 },
  emptyCard: { borderWidth: 1, borderRadius: RADII.card, padding: 24, alignItems: 'center', gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: '800' },
  emptyBody: { fontSize: 13, textAlign: 'center' },
  expandBtn: { marginTop: 6, borderRadius: RADII.button, paddingHorizontal: 18, paddingVertical: 10 },
  expandText: { fontSize: 13, fontWeight: '700' },
});
