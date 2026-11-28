import test from 'node:test';
import assert from 'node:assert/strict';
import { checklistFor } from './checklists.js';

test('al cambiar de etapa, cada plan escolar conserva su propia lista de pasos', () => {
  const pre = checklistFor('preescolar', 'transicion-kinder');
  const firstGrade = checklistFor('escuela', 'preescolar');
  const middleSchool = checklistFor('escuela', 'primaria');
  const highSchool = checklistFor('escuela', 'secundaria');
  assert.equal(pre.level, 'preescolar');
  assert.equal(checklistFor('escuela', 'primera-infancia').level, 'preescolar');
  assert.equal(firstGrade.level, 'primaria');
  assert.equal(middleSchool.level, 'secundaria');
  assert.equal(highSchool.level, 'adolescencia');
  assert.equal(new Set([pre, firstGrade, middleSchool, highSchool].map((x) => x.key)).size, 4);
  const changed = checklistFor('aprendizaje', 'primaria');
  changed.initial[0].done = true;
  assert.equal(checklistFor('aprendizaje', 'primaria').initial[0].done, false);
  assert.notEqual(changed.key, checklistFor('autonomia', 'primaria').key);
});
