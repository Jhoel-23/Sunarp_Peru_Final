import test from 'node:test';
import assert from 'node:assert/strict';
import { simularTarjetaDemo, simularBilleteraDemo } from '../public/sistema/js/pago/simulador-demo.js';

const registro = { id: 132, estado_pago: 'pendiente' };

test('Visa ficticia acepta sin persistir', () => {
  const r = simularTarjetaDemo({ registro, numero:'4111111111111111', mes:12, anio:2029, cvv:'123' });
  assert.equal(r.aprobado,true);
  assert.equal(r.persistido,false);
  assert.equal(r.cargoReal,false);
  assert.ok(r.codigo.startsWith('DEMO-'));
  assert.equal(registro.estado_pago,'pendiente');
});
test('Visa ficticia sin saldo rechaza', () => {
  assert.equal(simularTarjetaDemo({ registro, numero:'4000000000000002', mes:8, anio:2028, cvv:'456' }).aprobado,false);
});
test('No acepta tarjetas ajenas al simulador', () => {
  assert.equal(simularTarjetaDemo({ registro, numero:'4242424242424242', mes:12, anio:2029, cvv:'123' }).aprobado,false);
});
test('Billetera de prueba valida celular y codigo', () => {
  assert.equal(simularBilleteraDemo({ registro, proveedor:'andipay', celular:'987654321', codigoAprobacion:'123456' }).aprobado,true);
  assert.equal(simularBilleteraDemo({ registro, proveedor:'andipay', celular:'987654321', codigoAprobacion:'000000' }).aprobado,false);
});
test('No acepta solicitud pagada', () => {
  assert.equal(simularBilleteraDemo({ registro:{id:132,estado_pago:'pagado'}, proveedor:'andipay', celular:'987654321', codigoAprobacion:'123456' }).aprobado,false);
});
