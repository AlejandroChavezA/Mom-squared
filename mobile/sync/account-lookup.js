import { connectConvexFamily } from './convex-remote.js';

// A pending lookup belongs to one Clerk session for its entire lifetime.
export function clerkSessionKey({ isLoaded, isSignedIn, userId, sessionId }) {
  return isLoaded && isSignedIn && userId && sessionId ? JSON.stringify([userId, sessionId]) : null;
}

export function lookupConvexFamily({ storage, client, userId, canConnect, denied, onChange }) {
  const key = 'mom2-convex-family-v1:' + userId;
  let live = true;
  let settled = false;
  let familyId = null;
  let error = null;

  function publish() {
    if (live) onChange({ familyId, error });
  }
  function forget() {
    settled = true;
    familyId = null;
    storage.removeItem(key).catch(() => {});
    publish();
  }

  if (denied) forget();
  else {
    storage.getItem(key).then(id => {
      if (!live || settled || !id) return;
      familyId = id;
      publish();
    }).catch(() => {});
    if (canConnect) connectConvexFamily(client).then(id => {
      if (!live) return;
      settled = true;
      familyId = id;
      storage.setItem(key, id).catch(() => {});
      publish();
    }).catch(reason => {
      if (!live) return;
      error = reason;
      if (reason?.code === 'OFFLINE_TIMEOUT') publish();
      else forget();
    });
  }
  return () => { live = false; };
}
