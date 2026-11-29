import { STAGES } from '/growth.js';

const select = document.querySelector('#stage-select');
const actionList = document.querySelector('#stage-actions');
const completed = new Set();

function showStage() {
  const stage = STAGES.find(({ id }) => id === select.value);
  document.querySelector('#stage-title').textContent = stage.title;
  document.querySelector('#stage-age').textContent = stage.ageBand;
  const rows = stage.actions.map((action) => {
    const row = document.createElement('li');
    const label = document.createElement('label');
    const check = document.createElement('input');
    const title = document.createElement('span');
    check.type = 'checkbox';
    const key = stage.id + '/' + action.id;
    check.checked = completed.has(key);
    check.addEventListener('change', () => {
      if (check.checked) completed.add(key);
      else completed.delete(key);
    });
    title.textContent = action.title;
    label.append(check, title);
    row.append(label);
    return row;
  });
  actionList.replaceChildren(...rows);
}

for (const stage of STAGES) select.add(new Option(stage.title, stage.id));
select.addEventListener('change', showStage);
document.querySelector('[data-first-stage]').addEventListener('click', () => {
  select.value = STAGES[0].id;
  showStage();
});
showStage();
document.querySelector('#stage-controls').hidden = false;
