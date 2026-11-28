import test from 'node:test';
import assert from 'node:assert/strict';
import { dateKey, stageForChild, STAGES } from './growth.js';

test('la edad de cada mes se cumple en la fecha local, con transiciones en su cumpleaños', () => {
  for (const [dob, stage] of [
    ['2026-04-30', 'bebe'],
    ['2025-04-30', 'primera-infancia'],
    ['2023-10-30', 'transicion-kinder'],
    ['2023-04-30', 'preescolar'],
    ['2020-04-30', 'primaria'],
    ['2014-04-30', 'secundaria'],
    ['2011-04-30', 'adolescencia'],
  ]) {
    assert.equal(stageForChild({ birthDate: dob }, '2026-04-30').id, stage);
  }
  assert.equal(stageForChild({ birthDate: '2020-04-30' }, '2026-04-29').id, 'preescolar');
  assert.equal(stageForChild({ birthDate: '2008-02-29' }, '2023-02-28').id, 'secundaria');
  assert.equal(stageForChild({ birthDate: '2008-02-29' }, '2023-03-01').id, 'adolescencia');
  const local = new Date(2031, 5, 1, 0, 1);
  assert.equal(dateKey(local), '2031-06-01');
  assert.equal(stageForChild({ birthDate: '2025-06-01' }, local).id, 'primaria');
  assert.equal(stageForChild({ birthDate: dateKey() }).ageMonths, 0);
});

test('la etapa escolar familiar es editable e independiente de género, muestra la procedencia y conserva la edad', () => {
  const dob = '2020-04-30';
  const ref = '2026-04-30';
  const family = stageForChild({ birthDate: dob, stageOverride: 'preescolar' }, ref);
  assert.equal(family.id, 'preescolar');
  assert.equal(family.ageMonths, 72);
  assert.equal(family.source, 'familia');
  assert.deepEqual(
    stageForChild({ birthDate: dob, gender: 'niña' }, ref),
    stageForChild({ birthDate: dob, gender: 'niño' }, ref)
  );
  assert.equal(stageForChild({ birthDate: '2027-07-01' }, ref).id, 'por-definir');
  assert.equal(
    stageForChild({ birthDate: '2026-02-30', stageOverride: 'primaria' }, ref).source,
    'familia'
  );
  assert.equal(stageForChild({ birthDate: dob, stageOverride: 'xxx' }, ref).source, 'edad');
});

test('la guardería deja de encabezar las recomendaciones incluso con una etapa temprana elegida para un menor mayor', () => {
  for (const stage of STAGES.slice(2)) assert.ok(!stage.actions.some((a) => a.id === 'guarderias'));
  for (const stage of STAGES) {
    const child = stageForChild({ birthDate: '2014-04-30', stageOverride: stage.id }, '2026-04-30');
    assert.ok(!child.actions.some((a) => a.id === 'guarderias'));
  }
});

test('al volver a abrir se conserva la etapa elegida y el nuevo hermano recibe su propia sugerencia', async () => {
  const { loadFamily, saveFamily, newMember } = await import('./family/household.js');
  const store = new Map();
  const api = {
    getItem: (key) => store.get(key),
    setItem: (key, value) => store.set(key, value),
    removeItem: (key) => store.delete(key),
  };
  const household = loadFamily(api);
  household.members[0].profile.stageOverride = 'preescolar';
  household.members[0].growthPlans = { aprendizaje: 'Preparar materiales' };
  household.members.push(newMember('older', 'Noa', '2013-11-28', household.members[0].profile));
  saveFamily(api, household);
  const [first, second] = loadFamily(api).members;
  assert.equal(first.profile.stageOverride, 'preescolar');
  assert.equal(first.growthPlans.aprendizaje, 'Preparar materiales');
  assert.equal(second.profile.stageOverride, '');
  assert.deepEqual(second.growthPlans, {});
  assert.equal(stageForChild(second.profile, '2026-11-28').id, 'secundaria');
});

test('la prioridad de mamá reordena actividades de su etapa y nunca recupera guarderías en primaria', () => {
  const baby = stageForChild({ birthDate: '2026-08-01', familyPriority: 'aprender' }, '2026-11-28');
  assert.equal(baby.actions[0].id, 'juego');
  const school = stageForChild({ birthDate: '2018-05-01', familyPriority: 'tiempo' }, '2026-11-28');
  assert.equal(school.actions[0].id, 'salida');
  assert.ok(!school.actions.some((a) => a.id === 'guarderias'));
});
