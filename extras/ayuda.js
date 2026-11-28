const key = location.hash.slice(1);
const claim = document.querySelector('#claim');
const retry = document.querySelector('#retry');
const status = document.querySelector('#share-status');
async function run(accept) {
  claim.hidden = true; retry.hidden = true;
  if (!/^[A-Za-z0-9_-]{43}$/.test(key)) {status.textContent = 'El enlace está incompleto.';return;}
  try {
    const response = await fetch('/api/help/shared',{method:accept?'POST':'GET',headers:{Authorization:'Bearer ' + key},cache:'no-store'});
    const body = await response.json();
    if (!response.ok) {
      status.textContent = body.error || 'No se pudo consultar el encargo.';
      if (response.status === 404) document.querySelector('#task').textContent = '';
      else retry.hidden = false;
      return;
    }
    if (body.task) document.querySelector('#task').textContent = body.task;
    status.textContent = accept?'Listo. Tú tomaste este encargo.':body.taken?'Alguien ya tomó este encargo.':'Está disponible.';
    claim.hidden = Boolean(body.taken);
    retry.hidden = accept;
  } catch {status.textContent = 'No hubo conexión. Puedes volver a consultar el estado.';retry.hidden = false;}
}
claim.addEventListener('click',()=>run(true));retry.addEventListener('click',()=>run(false));
run(false);
