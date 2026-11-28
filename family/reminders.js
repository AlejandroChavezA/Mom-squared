export const reminderKey = action => action.id + '@' + action.date;

export function updateReminders(member, actions, now = new Date()) {
  const items = actions.map(action => {
    const key = reminderKey(action);
    const due = member.snoozes?.[key] || new Date(action.date + 'T08:00:00').getTime();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const eligible = !member.muted && due >= today && due <= now.getTime() && !member.sent.includes(key);
    return {action, key, due, eligible, tag: 'mom2-' + member.id + '-' + action.id};
  });
  const keys = new Set(items.map(item => item.key));
  member.snoozes = Object.fromEntries(Object.entries(member.snoozes || {}).filter(([key]) => keys.has(key)));
  member.sent = member.sent.filter(key => keys.has(key));
  return items;
}

export async function refreshDeviceReminders(family, getActions, registration, save) {
  if (!registration || !('Notification' in window) || Notification.permission !== 'granted') return;
  const notices = await registration.getNotifications();
  const live = new Map();
  const pending = [];
  for (const member of family.members) {
    const items = updateReminders(member, getActions(member.id));
    if (!member.notify || member.muted) continue;
    for (const item of items) {
      if (item.due <= Date.now()) live.set(item.tag, item.key);
      if (item.eligible) pending.push({item, member});
    }
  }
  for (const notice of notices) {
    if (notice.tag.startsWith('mom2-') && live.get(notice.tag) !== notice.data?.key) notice.close();
  }
  for (const {item, member} of pending) {
    await registration.showNotification('Mom² · Aviso escolar', {
      body: 'Tienes un pendiente en Familia.', tag: item.tag, data: {key: item.key}, icon: '/brand-mark.svg',
    });
    member.sent.push(item.key);
    save();
  }
}
