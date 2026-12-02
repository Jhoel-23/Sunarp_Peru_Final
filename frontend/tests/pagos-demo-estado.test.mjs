import test from 'node:test';
import assert from 'node:assert/strict';
import { guardarPagoDemo, obtenerPagoDemo, reiniciarPagoDemo, esPagoDemoVisible, modoDemoEnEstaPagina } from '../public/sistema/js/pago/estado-demo.js';

const memoria = new Map();
globalThis.localStorage = {
  getItem: (k) => memoria.get(k) ?? null,
  setItem: (k, v) => memoria.set(k, v)
};
globalThis.location = { hostname: '127.0.0.1', search: '' };

test('Aprobación DEMO persistida por usuario y solicitud, sin tocar backend', () => {
  assert.equal(guardarPagoDemo(10, 132, 'DEMO-ABC12345'), true);
  assert.equal(obtenerPagoDemo(10, 132).codigo, 'DEMO-ABC12345');
  assert.equal(obtenerPagoDemo(11, 132), null);
  assert.equal(obtenerPagoDemo(10, 133), null);
  assert.equal(esPagoDemoVisible({id:132,estado_pago:'pendiente',estado:'registrado'},10),true);
  assert.equal(esPagoDemoVisible({id:132,estado_pago:'pagado',estado:'registrado'},10),false);
  assert.equal(esPagoDemoVisible({id:132,estado_pago:'pendiente',estado:'cancelado'},10),false);
  assert.equal(reiniciarPagoDemo(10, 132),true);
  assert.equal(obtenerPagoDemo(10, 132),null);
});
test('Fuera de modo demo no se muestra como pagado', () => {
  guardarPagoDemo(10,132,'DEMO-ZZZ99999');
  location.hostname='example.org'; location.search='';
  assert.equal(modoDemoEnEstaPagina(),false);
  assert.equal(esPagoDemoVisible({id:132,estado_pago:'pendiente',estado:'registrado'},10),false);
  location.search='?demo=1';
  assert.equal(esPagoDemoVisible({id:132,estado_pago:'pendiente',estado:'registrado'},10),true);
});
