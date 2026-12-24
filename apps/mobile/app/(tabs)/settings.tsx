import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RADII, THEMES, type AppearanceMode, type ThemeId } from '@nearslot/shared';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useTheme } from '@/lib/useTheme';
import { useAppStore } from '@/store/useAppStore';

const THEME_IDS: ThemeId[] = ['botanical', 'terracotta', 'clinical', 'indigo'];
const REMINDER_OPTIONS: Array<5 | 10 | 15 | 30> = [5, 10, 15, 30];

export default function SettingsScreen() {
  const t = useTheme();
  const themeId = useAppStore((s) => s.themeId);
  const appearance = useAppStore((s) => s.appearance);
  const defaultReminderMin = useAppStore((s) => s.defaultReminderMin);
  const setThemeId = useAppStore((s) => s.setThemeId);
  const setAppearance = useAppStore((s) => s.setAppearance);
  const setDefaultReminderMin = useAppStore((s) => s.setDefaultReminderMin);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: t.bg }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={[styles.title, { color: t.ink }]}>Theme & Preferences</Text>

        {/* Light / Dark */}
        <View style={[styles.card, { backgroundColor: t.surface, borderColor: t.border }]}>
          <Text style={[styles.cardTitle, { color: t.ink }]}>Appearance</Text>
          <View style={styles.row}>
            {(['light', 'dark'] as AppearanceMode[]).map((mode) => {
              const active = appearance === mode;
              return (
                <Pressable
                  key={mode}
                  onPress={() => setAppearance(mode)}
                  style={[
                    styles.choice,
                    {
                      backgroundColor: active ? t.primary : t.surface2,
                      borderColor: active ? t.primary : t.border,
                    },
                  ]}
                >
                  <Text style={[styles.choiceText, { color: active ? t.primaryFg : t.ink }]}>
                    {mode === 'light' ? 'Light Mode' : 'Dark Mode'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Palette Presets */}
        <View style={[styles.card, { backgroundColor: t.surface, borderColor: t.border }]}>
          <Text style={[styles.cardTitle, { color: t.ink }]}>Color Theme</Text>
          <View style={styles.themeList}>
            {THEME_IDS.map((id) => {
              const def = THEMES[id];
              const pal = def[appearance];
              const active = themeId === id;
              return (
                <Pressable
                  key={id}
                  onPress={() => setThemeId(id)}
                  style={[
                    styles.themeRow,
                    {
                      backgroundColor: active ? t.primarySoft : t.bg,
                      borderColor: active ? pal.primary : t.border,
                    },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.themeName, { color: t.ink }]}>{def.name}</Text>
                    <Text style={[styles.themeDesc, { color: t.muted }]}>{def.description}</Text>
                  </View>
                  <View style={styles.dots}>
                    <View style={[styles.dot, { backgroundColor: pal.primary }]} />
                    <View style={[styles.dot, { backgroundColor: pal.accent }]} />
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Default Reminder Offset */}
        <View style={[styles.card, { backgroundColor: t.surface, borderColor: t.border }]}>
          <Text style={[styles.cardTitle, { color: t.ink }]}>Default Pre-Appointment Alert</Text>
          <Text style={[styles.themeDesc, { color: t.muted }]}>
            Notifies both you and the provider using free push + offline local alarm backup.
          </Text>
          <View style={styles.row}>
            {REMINDER_OPTIONS.map((m) => {
              const active = defaultReminderMin === m;
              return (
                <Pressable
                  key={m}
                  onPress={() => setDefaultReminderMin(m)}
                  style={[
                    styles.choice,
                    {
                      backgroundColor: active ? t.primary : t.surface2,
                      borderColor: active ? t.primary : t.border,
                    },
                  ]}
                >
                  <Text style={[styles.choiceText, { color: active ? t.primaryFg : t.ink }]}>{m}m</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Backend Status */}
        <View style={[styles.card, { backgroundColor: t.surface, borderColor: t.border }]}>
          <Text style={[styles.cardTitle, { color: t.ink }]}>Infrastructure Mode ($0 Stack)</Text>
          <Text style={[styles.themeDesc, { color: isSupabaseConfigured ? t.success : t.muted }]}>
            {isSupabaseConfigured
              ? '● Connected to Supabase Free Tier (Postgres + PostGIS + pg_cron).'
              : '● Running in 100% local offline demo mode. Add EXPO_PUBLIC_SUPABASE_URL to apps/mobile/.env when ready.'}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { padding: 16, gap: 14, paddingBottom: 28 },
  title: { fontSize: 22, fontWeight: '800' },
  card: { borderWidth: 1, borderRadius: RADII.card, padding: 16, gap: 12 },
  cardTitle: { fontSize: 14, fontWeight: '800' },
  row: { flexDirection: 'row', gap: 8 },
  choice: { flex: 1, borderWidth: 1, borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  choiceText: { fontSize: 13, fontWeight: '700' },
  themeList: { gap: 8 },
  themeRow: { borderWidth: 1, borderRadius: 14, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  themeName: { fontSize: 14, fontWeight: '800' },
  themeDesc: { fontSize: 12, lineHeight: 16 },
  dots: { flexDirection: 'row', gap: 4 },
  dot: { width: 16, height: 16, borderRadius: 8 },
});
