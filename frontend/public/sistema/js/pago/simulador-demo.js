// Simulación académica de interfaz: no hace peticiones HTTP y no registra pagos.
// Usar únicamente los datos de prueba publicados en pago.html.
import { soloDigitos } from './validaciones.js';

const tarjetas = Object.freeze({
  '4111111111111111': { mes: 12, anio: 2029, cvv: '123', resultado: 'aprobado' },
  '4000000000000002': { mes: 8, anio: 2028, cvv: '456', resultado: 'sin_saldo' },
  '5555555555554444': { mes: 5, anio: 2030, cvv: '789', resultado: 'aprobado' },
  '5105105105105100': { mes: 3, anio: 2027, cvv: '321', resultado: 'bloqueada' },
  '378282246310005': { mes: 11, anio: 2028, cvv: '1234', resultado: 'aprobado' }
});
const billeteras = Object.freeze({
  andipay: { celular: '987654321', codigo: '123456' },
  pagomovil: { celular: '912345678', codigo: '654321' }
});

function exito() {
  return {
    aprobado: true,
    codigo: 'DEMO-' + crypto.randomUUID().slice(0, 8).toUpperCase(),
    simulado: true,
    persistido: false,
    cargoReal: false
  };
}
function rechazo(motivo) {
  return { aprobado: false, motivo, simulado: true, persistido: false, cargoReal: false };
}
export function simularTarjetaDemo({ registro, numero, mes, anio, cvv }) {
  if (!registro || registro.estado_pago !== 'pendiente') return rechazo('La solicitud no está pendiente.');
  const tarjeta = tarjetas[soloDigitos(numero)];
  if (!tarjeta) return rechazo('Utiliza únicamente una de las tarjetas ficticias mostradas en esta página.');
  if (tarjeta.mes !== Number(mes) || tarjeta.anio !== Number(anio) || tarjeta.cvv !== String(cvv)) {
    return rechazo('Los datos de prueba no coinciden con la tarjeta seleccionada.');
  }
  if (tarjeta.resultado === 'sin_saldo') return rechazo('Saldo de prueba insuficiente.');
  if (tarjeta.resultado === 'bloqueada') return rechazo('Tarjeta ficticia bloqueada.');
  return exito();
}
export function simularBilleteraDemo({ registro, proveedor, celular, codigoAprobacion }) {
  if (!registro || registro.estado_pago !== 'pendiente') return rechazo('La solicitud no está pendiente.');
  const billetera = billeteras[String(proveedor)];
  if (!billetera) return rechazo('Utiliza AndiPay o PagoMóvil de demostración.');
  if (soloDigitos(celular) !== billetera.celular || String(codigoAprobacion) !== billetera.codigo) {
    return rechazo('El celular o el código de aprobación de prueba es incorrecto.');
  }
  return exito();
}
