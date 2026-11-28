import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const channel = 'mom2-escolar';
export async function requestAlerts() {
  if (Platform.OS === 'android')
    await Notifications.setNotificationChannelAsync(channel, {
      name: 'Avisos escolares',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  const permission = await Notifications.requestPermissionsAsync();
  return permission.granted;
}
let chain = Promise.resolve();
export function syncAlerts(family) {
  const next = chain.then(async () => {
    const wanted = new Map(),
      current = Date.now();
    for (const m of family.members) {
      if (!m.notify || m.muted) continue;
      for (const a of m.growth?.schoolNotices?.actions || []) {
        const stamp = m.snoozes?.[a.id + '@' + a.date] || new Date(a.date + 'T08:00:00').getTime();
        if (stamp > current) wanted.set('mom2:' + m.id + ':' + a.id, stamp);
      }
    }
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const row of scheduled) {
      const k = row.content.data?.mom2Key;
      if (typeof k !== 'string' || !k.startsWith('mom2:')) continue;
      if (wanted.get(k) === row.content.data.due) {
        wanted.delete(k);
        continue;
      }
      await Notifications.cancelScheduledNotificationAsync(row.identifier);
    }
    if (!wanted.size || !(await Notifications.getPermissionsAsync()).granted) return;
    for (const [key, due] of wanted) {
      await Notifications.scheduleNotificationAsync({
        identifier: key,
        content: {
          title: 'Mom² · Aviso escolar',
          body: 'Tienes un pendiente en Familia.',
          data: { mom2Key: key, due },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(due),
          channelId: channel,
        },
      });
    }
  });
  chain = next.catch(() => {});
  return next;
}
