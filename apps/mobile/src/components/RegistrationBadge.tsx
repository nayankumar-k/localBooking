import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { RegistrationStatusResult } from '@nearslot/shared';
import { useTheme } from '@/lib/useTheme';

interface Props {
  status: RegistrationStatusResult;
  compact?: boolean;
}

export function RegistrationBadge({ status, compact = false }: Props) {
  const t = useTheme();

  let bg = t.successSoft;
  let ink = t.success;
  let dot = '●';

  if (status.state === 'OPEN' && status.closingSoon) {
    bg = t.warningSoft;
    ink = t.warning;
  } else if (status.state === 'NOT_OPEN_YET') {
    bg = t.accentSoft;
    ink = t.accent;
    dot = '◔';
  } else if (!status.isOpen) {
    bg = t.dangerSoft;
    ink = t.danger;
    dot = '■';
  }

  return (
    <View style={[styles.pill, { backgroundColor: bg, paddingVertical: compact ? 3 : 6, paddingHorizontal: compact ? 8 : 12 }]}>
      <Text style={[styles.text, { color: ink, fontSize: compact ? 11 : 12 }]} numberOfLines={1}>
        {dot} {status.message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { borderRadius: 999, alignSelf: 'flex-start' },
  text: { fontWeight: '700' },
});
