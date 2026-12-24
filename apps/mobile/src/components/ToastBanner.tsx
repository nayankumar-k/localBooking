import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppStore } from '@/store/useAppStore';
import { useTheme } from '@/lib/useTheme';

export function ToastBanner() {
  const toast = useAppStore((s) => s.toast);
  const clearToast = useAppStore((s) => s.clearToast);
  const t = useTheme();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(clearToast, 3800);
    return () => clearTimeout(timer);
  }, [toast, clearToast]);

  if (!toast) return null;

  const accent =
    toast.tone === 'success'
      ? t.success
      : toast.tone === 'warning'
        ? t.warning
        : toast.tone === 'danger'
          ? t.danger
          : t.primary;

  return (
    <Pressable
      onPress={clearToast}
      style={[
        styles.wrap,
        {
          top: insets.top + 8,
          backgroundColor: t.surface,
          borderColor: accent,
        },
      ]}
    >
      <View style={[styles.bar, { backgroundColor: accent }]} />
      <View style={styles.copy}>
        <Text style={[styles.title, { color: t.ink }]}>{toast.title}</Text>
        <Text style={[styles.body, { color: t.muted }]}>{toast.body}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 99,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    overflow: 'hidden',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.14,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  bar: { width: 4 },
  copy: { flex: 1, paddingVertical: 10, paddingHorizontal: 12, gap: 2 },
  title: { fontSize: 13, fontWeight: '800' },
  body: { fontSize: 12, lineHeight: 16 },
});
