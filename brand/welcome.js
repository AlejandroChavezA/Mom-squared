const welcome = document.querySelector('#welcome-inline');
const key = 'mom2-welcome-seen';
let seen;
try {
  seen = localStorage.getItem(key) || localStorage.getItem('mom2-family-v2') || localStorage.getItem('mom2-demo-v1');
} catch { /* El panel también funciona cuando el navegador bloquea el almacenamiento. */ }

if (welcome && !seen) {
  welcome.hidden = false;
  welcome.addEventListener('click', event => {
    const choice = event.target.closest('button');
    if (!choice) return;
    welcome.hidden = true;
    try { localStorage.setItem(key, '1'); } catch { /* Se oculta durante esta sesión. */ }
    if (!choice.dataset.nav) {
      document.querySelector('#hero-title')?.focus({preventScroll: true});
    }
  });
}
