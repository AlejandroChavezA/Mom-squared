import assert from 'node:assert/strict';
import test from 'node:test';
import { memoryDay, memorySections, saveMemory } from './memories.js';

test('ordena recuerdos nuevos y antiguos por día y conserva las fechas desconocidas', () => {
  const entries = [
    { date: '1/2/2025', note: 'El árbol', game: 'El jardín' },
    { date: '2026-03-10', note: 'Su canción' },
    { date: 'Fiestas del pueblo', note: 'Bailó' },
  ];
  assert.equal(memoryDay('29/2/2025'), '');
  assert.equal(memoryDay('29/2/2024'), '2024-02-29');
  assert.deepEqual(memorySections(entries).flatMap(s => s.data.map(r => r.entry.note)), ['Su canción', 'El árbol', 'Bailó']);
  assert.equal(memorySections(entries, 'jardin')[0].data[0].entry, entries[0]);
  assert.equal(memorySections(entries, 'cANCion')[0].data[0].entry, entries[1]);
});

test('editar un recuerdo anterior conserva el juego y distingue dos entradas iguales', () => {
  const original = { date: '1/2/2025', note: 'Recuerdo', game: 'El jardín' };
  const entries = [{ ...original }, original];
  const item = { id: 'm1', date: '2025-02-01', note: 'Recuerdo corregido' };
  const updated = saveMemory(entries, original, item);
  assert.deepEqual(updated, [entries[0], { ...original, ...item }]);
  assert.deepEqual(saveMemory(updated, null, item), updated);
});
