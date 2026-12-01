import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'vite';

test('el recordatorio usa los límites del viernes en Caracas y se renueva cada semana', async (t) => {
  const servidor = await createServer({ envDir: false, server: { middlewareMode: true, ws: false }, appType: 'custom' });
  t.after(() => servidor.close());
  const { recordatorioLlaves, textoNotificacion } = await servidor.ssrLoadModule('/src/services/notificacionService.ts');
  const avisos = (instante) => recordatorioLlaves(new Date(instante));
  for (const instante of ['2026-12-04T21:29:59Z', '2026-12-04T23:00:00Z', '2026-12-05T21:30:00Z']) {
    assert.deepEqual(avisos(instante), []);
  }
  const [aviso] = avisos('2026-12-04T21:30:00Z');
  assert.equal(textoNotificacion(aviso).detalle, 'Recuerda dejar las llaves de las Salas especiales en vigilancia');
  assert.deepEqual(avisos('2026-12-04T22:59:59Z'), [aviso]);
  assert.notEqual(avisos('2026-12-11T21:30:00Z')[0].clave, aviso.clave);
});
