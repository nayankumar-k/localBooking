import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { PlannedNotificationJob } from '@nearslot/shared';

export const REMINDER_CHANNEL_ID = 'reminders_urgent';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

export async function configureNotificationsAsync(): Promise<string | null> {
  if (Platform.OS === 'web') {
    // Web/PWA builds use browser notifications or server Web Push instead of native offline alarms.
    return null;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
      name: 'Appointment Reminders',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 150, 250],
      lightColor: '#14534B',
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
  }

  const existing = await Notifications.getPermissionsAsync();
  let status = existing.status;
  if (status !== 'granted') {
    const requested = await Notifications.requestPermissionsAsync();
    status = requested.status;
  }
  if (status !== 'granted') return null;

  try {
    const tokenRes = await Notifications.getExpoPushTokenAsync();
    return tokenRes.data;
  } catch {
    // Simulator / offline mode still uses local OS backup alarms
    return null;
  }
}

/**
 * Schedules a FREE, offline-reliable local OS notification backup for each planned job.
 * Returns scheduled notification IDs so they can be cancelled on reschedule/cancel.
 */
export async function scheduleLocalBackupAlarms(
  jobs: PlannedNotificationJob[],
  roleFilter: 'CUSTOMER' | 'PROVIDER',
): Promise<string[]> {
  if (Platform.OS === 'web') return [];

  const scheduledIds: string[] = [];
  const now = Date.now();

  for (const job of jobs) {
    if (job.recipientRole !== roleFilter) continue;
    const delaySec = Math.max(1, Math.round((job.fireAtMs - now) / 1000));
    try {
      const id = await Notifications.scheduleNotificationAsync({
        content: {
          title: job.title,
          body: job.body,
          sound: 'default',
          data: {
            bookingId: job.bookingId,
            dedupeKey: job.dedupeKey,
            kind: job.kind,
          },
        },
        trigger:
          job.fireAtMs <= now + 5000
            ? null
            : {
                type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
                seconds: delaySec,
                channelId: Platform.OS === 'android' ? REMINDER_CHANNEL_ID : undefined,
              },
      });
      scheduledIds.push(id);
    } catch {
      // Ignore in environments where native scheduler isn't available
    }
  }
  return scheduledIds;
}

export async function cancelLocalAlarms(notificationIds: string[]): Promise<void> {
  if (Platform.OS === 'web' || notificationIds.length === 0) return;

  await Promise.all(
    notificationIds.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})),
  );
}
