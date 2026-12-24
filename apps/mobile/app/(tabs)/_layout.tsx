import React from 'react';
import { Tabs } from 'expo-router';
import { Text } from 'react-native';
import { useTheme } from '@/lib/useTheme';

function Dot({ color, focused }: { color: string; focused: boolean }) {
  return <Text style={{ color, fontSize: focused ? 14 : 10, fontWeight: '900' }}>{focused ? '●' : '○'}</Text>;
}

export default function TabLayout() {
  const t = useTheme();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.primary,
        tabBarInactiveTintColor: t.muted,
        tabBarStyle: {
          backgroundColor: t.surface,
          borderTopColor: t.border,
          height: 62,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: '700',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Explore',
          tabBarIcon: ({ color, focused }) => <Dot color={color} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="bookings"
        options={{
          title: 'Bookings',
          tabBarIcon: ({ color, focused }) => <Dot color={color} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="provider"
        options={{
          title: 'Provider',
          tabBarIcon: ({ color, focused }) => <Dot color={color} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Theme',
          tabBarIcon: ({ color, focused }) => <Dot color={color} focused={focused} />,
        }}
      />
    </Tabs>
  );
}
