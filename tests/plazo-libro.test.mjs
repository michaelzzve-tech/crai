import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'vite';

test('Libros cuenta 15 días hábiles y excluye los fines de semana del retraso', async t => {
  const servidor = await createServer({ envDir: false, server: { middlewareMode: true, ws: false }, appType: 'custom' });
  t.after(() => servidor.close());
  const { vencimientoLibro, retrasoLibro } = await servidor.ssrLoadModule('/src/utils/plazoLibro.ts');
  assert.equal(vencimientoLibro('2026-12-14'), '2027-01-04');
  assert.equal(vencimientoLibro('2026-12-19'), '2027-01-08');
  assert.equal(retrasoLibro('2027-01-08', '2027-01-08'), 0);
  assert.equal(retrasoLibro('2027-01-08', '2027-01-10'), 0);
  assert.equal(retrasoLibro('2027-01-08', '2027-01-11'), 1);
});
