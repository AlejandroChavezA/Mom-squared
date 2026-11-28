import {updateReminders} from './reminders.js';

const deviceKey = 'mom2-push-device-v1';
const day = 86400000;
let serverKey, loadingKey, serial = Promise.resolve(), lastSchedule = '', lastSent = 0;

function encoded(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/, '');
}
function bytes(value) {
  return Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/')), ch => ch.charCodeAt(0));
}
function getDeviceToken() {
  try { return localStorage.getItem(deviceKey); } catch { return null; }
}
function ordered(work) {
  const next = serial.then(work,work);
  serial = next.catch(() => {});
  return next;
}

export function prepareBackgroundPush() {
  if (serverKey) return Promise.resolve(serverKey);
  if (loadingKey) return loadingKey;
  loadingKey = (async () => {
    const response = await fetch('/api/push/key', {cache:'no-store', signal:AbortSignal.timeout(8000)});
    if (!response.ok) throw new Error('No se pudo preparar la entrega en segundo plano.');
    const {publicKey} = await response.json();
    serverKey = bytes(publicKey);
    return serverKey;
  })().finally(() => { loadingKey = null; });
  return loadingKey;
}

// When the key has already loaded, subscribe() runs inside the original tap gesture.
export async function enableBackgroundPush(registration) {
  if (!registration?.pushManager) return false;
  const key = serverKey || await prepareBackgroundPush();
  const subscription = await registration.pushManager.subscribe({userVisibleOnly:true, applicationServerKey:key});
  let token = getDeviceToken();
  if (!token) {
    token = encoded(crypto.getRandomValues(new Uint8Array(32)));
    try { localStorage.setItem(deviceKey,token); }
    catch { await subscription.unsubscribe(); throw new Error('El navegador no permite conservar la suscripción.'); }
  }
  await request('POST',token,JSON.stringify({endpoint:subscription.endpoint}));
  lastSchedule = '';
  return true;
}

export function getPushTimes(family, getActions, now = Date.now()) {
  const times = new Set();
  const midnight = new Date(now); midnight.setHours(0,0,0,0);
  for (const member of family.members) {
    if (!member.notify || member.muted) continue;
    for (const item of updateReminders(member,getActions(member.id),new Date(now))) {
      if (!member.sent.includes(item.key) && Number.isSafeInteger(item.due) &&
          item.due >= midnight.getTime() && item.due <= now + 730 * day) times.add(item.due);
    }
  }
  return [...times].sort((a,b) => a-b).slice(0,64);
}

async function request(method, token, body) {
  const response = await fetch('/api/push/device', {
    method, cache:'no-store', signal:AbortSignal.timeout(10000),
    headers:{'Content-Type':'application/json','Authorization':'Bearer ' + token}, body,
  });
  if (!response.ok) throw new Error('No se pudo actualizar la entrega en segundo plano.');
}

async function disable(registration, token) {
  if (!token) return false;
  let removedFromServer = false, unsubscribed = false;
  try { await request('DELETE',token); removedFromServer = true; }
  catch { /* Se puede revocar en el navegador aunque el servidor esté desconectado. */ }
  if (registration?.pushManager) {
    const sub = await registration.pushManager.getSubscription();
    unsubscribed = !sub || await sub.unsubscribe();
  }
  if (!removedFromServer && !unsubscribed) throw new Error('Vuelve a conectarte para desactivar los avisos.');
  if (removedFromServer) localStorage.removeItem(deviceKey);
  // Retain the deletion credential until the server acknowledges it after an offline unsubscribe.
  lastSchedule = '';
  return false;
}

export function disableBackgroundPush(registration) {
  return ordered(() => disable(registration,getDeviceToken()));
}

export function syncBackgroundPush(registration, family, getActions) {
  return ordered(async () => {
    const token = getDeviceToken();
    if (!token || !registration?.pushManager) return false;
    if (!family.members.some(m => m.notify) || Notification.permission !== 'granted') {
      return disable(registration,token);
    }
    const subscription = await registration.pushManager.getSubscription();
    if (!subscription) return disable(registration,token);
    const schedule = JSON.stringify({endpoint:subscription.endpoint, times:getPushTimes(family,getActions)});
    if (schedule !== lastSchedule || Date.now() - lastSent >= day) {
      await request('PUT',token,schedule);
      lastSchedule = schedule;
      lastSent = Date.now();
    }
    return true;
  });
}
