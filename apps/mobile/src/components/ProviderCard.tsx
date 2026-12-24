import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  CATEGORY_ACCENTS,
  formatDistance,
  RADII,
  type ComputedSlot,
  type Provider,
  type RegistrationStatusResult,
} from '@nearslot/shared';
import { useTheme } from '@/lib/useTheme';
import { RegistrationBadge } from './RegistrationBadge';

interface Props {
  provider: Provider;
  distanceM: number;
  regStatus: RegistrationStatusResult;
  nextSlots: ComputedSlot[];
  onPressCard: () => void;
  onPressSlot: (slotStartMs: number) => void;
}

export function ProviderCard({ provider, distanceM, regStatus, nextSlots, onPressCard, onPressSlot }: Props) {
  const t = useTheme();
  const catStyle = CATEGORY_ACCENTS[provider.category];

  return (
    <Pressable
      onPress={onPressCard}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: t.surface,
          borderColor: t.border,
          opacity: pressed ? 0.96 : 1,
        },
      ]}
    >
      <View style={styles.topRow}>
        <LinearGradient colors={provider.accentGradient} style={styles.avatar}>
          <Text style={styles.initials}>{provider.initials}</Text>
        </LinearGradient>

        <View style={styles.meta}>
          <View style={styles.titleRow}>
            <Text style={[styles.name, { color: t.ink }]} numberOfLines={1}>
              {provider.name}
            </Text>
            <Text style={[styles.rating, { color: t.ink }]}>★ {provider.rating.toFixed(1)}</Text>
          </View>

          <View style={styles.subRow}>
            <View style={[styles.catBadge, { backgroundColor: catStyle.badgeBg }]}>
              <Text style={[styles.catText, { color: catStyle.badgeInk }]}>{provider.category}</Text>
            </View>
            <Text style={[styles.subText, { color: t.muted }]}>
              {formatDistance(distanceM)} · {provider.areaLabel}
            </Text>
          </View>

          <View style={styles.regRow}>
            <RegistrationBadge status={regStatus} compact />
          </View>
        </View>
      </View>

      {provider.delayOffsetMin > 0 && (
        <View style={[styles.delayStrip, { backgroundColor: t.warningSoft }]}>
          <Text style={[styles.delayText, { color: t.warning }]}>
            Running ~{provider.delayOffsetMin} min behind — times auto-adjusted
          </Text>
        </View>
      )}

      {regStatus.isOpen && nextSlots.length > 0 ? (
        <View style={styles.slotsRow}>
          {nextSlots.slice(0, 3).map((sl) => (
            <Pressable
              key={sl.startMs}
              onPress={() => onPressSlot(sl.startMs)}
              style={[styles.slotPill, { borderColor: t.border, backgroundColor: t.bg }]}
            >
              <Text style={[styles.slotText, { color: t.ink }]}>{sl.label.replace(' PM', '').replace(' AM', '')}</Text>
            </Pressable>
          ))}
          <Text style={[styles.arrow, { color: t.primary }]}>→</Text>
        </View>
      ) : (
        <View style={[styles.closedRow, { backgroundColor: t.surface2 }]}>
          <Text style={[styles.closedText, { color: t.muted }]}>
            {regStatus.isOpen ? 'All slots full for today — view next day' : `View schedule · ${regStatus.message}`}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  topRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  avatar: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  initials: { color: '#FFFFFF', fontWeight: '800', fontSize: 16 },
  meta: { flex: 1, gap: 4 },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { fontSize: 15, fontWeight: '800', flex: 1 },
  rating: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  catBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  catText: { fontSize: 11, fontWeight: '700' },
  subText: { fontSize: 12 },
  regRow: { marginTop: 2 },
  delayStrip: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  delayText: { fontSize: 12, fontWeight: '700' },
  slotsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  slotPill: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 8,
    alignItems: 'center',
  },
  slotText: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  arrow: { fontSize: 16, fontWeight: '800', paddingHorizontal: 4 },
  closedRow: { borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12 },
  closedText: { fontSize: 12, fontWeight: '600' },
});
