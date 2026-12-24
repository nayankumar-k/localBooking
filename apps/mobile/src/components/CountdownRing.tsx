import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '@/lib/useTheme';

interface Props {
  remainingSeconds: number;
  totalSeconds: number;
  size?: number;
}

export function CountdownRing({ remainingSeconds, totalSeconds, size = 128 }: Props) {
  const t = useTheme();
  const stroke = 9;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const pct = totalSeconds > 0 ? Math.max(0, Math.min(1, remainingSeconds / totalSeconds)) : 0;
  const dashOffset = circ * (1 - pct);

  const mins = Math.floor(remainingSeconds / 60);
  const secs = remainingSeconds % 60;
  const timeLabel = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      <Svg width={size} height={size} style={styles.svg}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={t.surface2} strokeWidth={stroke} />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={remainingSeconds <= 600 ? t.accent : t.primary}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${circ} ${circ}`}
          strokeDashoffset={dashOffset}
        />
      </Svg>
      <View style={styles.center}>
        <Text style={[styles.value, { color: t.ink }]}>{timeLabel}</Text>
        <Text style={[styles.caption, { color: t.muted }]}>until slot</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center' },
  svg: { transform: [{ rotate: '-90deg' }] },
  center: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  value: { fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] },
  caption: { fontSize: 12, fontWeight: '500', marginTop: 1 },
});
