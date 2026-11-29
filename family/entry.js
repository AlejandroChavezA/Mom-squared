const options = new URLSearchParams(location.search);
const embedded = options.get('expo') === '1';
if (!embedded) {
  await import('./../app.js');
} else {
  // Seed a separate in-memory store so the embedded view cannot replace another family's browser session.
  const native = window.ReactNativeWebView;
  const parentOrigin = options.get('parent');
  const session = options.get('session');
  const send = (payload) => {
    const message = JSON.stringify({ scope: 'mom2-tools', session, ...payload });
    if (native) native.postMessage(message);
    else if (parentOrigin && parent !== window) parent.postMessage(message, parentOrigin);
  };
  const allowed = (key) =>
    ['mom2-demo-v1', 'mom2-family-v2', 'mom2-extras-v1', 'mom2-encaje-v1', 'mom2-welcome-seen'].includes(
      key
    ) || key.startsWith('mom2-school-v1:');
  let started = false;
  async function receive(e) {
    if (!native && (e.source !== parent || e.origin !== parentOrigin)) return;
    let msg;
    try {
      msg = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
    } catch {
      return;
    }
    if (started || msg?.scope !== 'mom2-host' || msg.session !== session || msg.type !== 'init') return;
    started = true;
    const values = Object.assign(
      Object.create(null),
      Object.fromEntries(
        Object.entries(msg.storage || {}).filter(([k, v]) => allowed(k) && typeof v === 'string')
      )
    );
    const storage = new Proxy(
      {},
      {
        get(_target, k) {
          if (k === 'getItem') return (key) => values[key] ?? null;
          if (k === 'setItem')
            return (key, value) => {
              if (allowed(key)) {
                values[key] = String(value);
                send({ type: 'storage', key, value: String(value) });
              }
            };
          if (k === 'removeItem')
            return (key) => {
              if (allowed(key)) {
                delete values[key];
                send({ type: 'storage', key, value: null });
              }
            };
          if (k === 'length') return Object.keys(values).length;
          if (k === 'key') return (index) => Object.keys(values)[index] ?? null;
          return values[k];
        },
        ownKeys: () => Object.keys(values),
        getOwnPropertyDescriptor: () => ({ configurable: true, enumerable: true }),
      }
    );
    Object.defineProperty(window, 'localStorage', { configurable: true, value: storage });
    if (msg.allowDemoReset !== true) {
      const reset = document.getElementById('reset-demo');
      reset.hidden = true;
      reset.disabled = true;
    }
    for (const element of document.querySelectorAll(
      '.sidebar,.bottom-nav,.topbar,#welcome-inline,.skip-link'
    ))
      element.hidden = true;
    document.body.classList.add('expo-embedded');
    await import('../app.js');
    send({ type: 'loaded' });
  }
  window.addEventListener('message', receive);
  document.addEventListener('message', receive);
  document.addEventListener('click', (event) => {
    const a = event.target.closest('a[href]');
    if (!a || a.hash === '#main' || a.getAttribute('href').startsWith('#')) return;
    const url = new URL(a.href, location.href);
    if (['https:', 'http:', 'tel:'].includes(url.protocol)) {
      event.preventDefault();
      send({ type: 'link', url: url.href });
    }
  });
  send({ type: 'ready', supportsLinkedFamily: true });
}
