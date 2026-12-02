import { exigirRol } from '../auth/auth.js';
import { formatearSoles } from '../registro/tarifario.js';
import { $, iniciarInterfaz, errorAmigable } from '../comun/ui.js';
import {
  soloDigitos, enmascararTarjeta, formatearNumeroTarjeta, formatearVencimiento,
  detectarMarca, validarFormularioTarjeta, validarCelular, validarCodigoAprobacion
} from './validaciones.js';
import { obtenerRegistro, listarPendientesCliente, pagarConTarjeta, pagarConBilletera, consultarEstadoPasarela } from './pasarela.js';
import { simularTarjetaDemo, simularBilleteraDemo } from './simulador-demo.js';
import { guardarPagoDemo, obtenerPagoDemo, modoDemoEnEstaPagina } from './estado-demo.js';

const usuario = exigirRol('cliente');
if (!usuario) throw new Error('Acceso denegado');
iniciarInterfaz(usuario);
const formTarjeta = $('form-tarjeta');
const formBilletera = $('form-billetera');
const selectRegistro = $('registro');
// En local se habilita la demostración. En sitios publicados, solo con ?demo=1.
// Esta modalidad nunca envía POST de pago ni modifica el estado en Neon.
const modoDemostracion = modoDemoEnEstaPagina();
let registroActual = null;
let ocupado = false;
let pasarelaActiva = false;
let versionSeleccion = 0;

function mostrarMensaje(texto, tipo = 'info') {
  $('mensaje-pago').textContent = texto;
  $('mensaje-pago').className = `mensaje mensaje--${tipo}`;
}

function mostrarError(campo, texto = '') {
  $(`error-${campo}`).textContent = texto;
  $(campo).setAttribute('aria-invalid', texto ? 'true' : 'false');
}

function mostrarMetodo() {
  const yaPagadaEnDemo = modoDemostracion && registroActual && obtenerPagoDemo(usuario.id, registroActual.id);
  const hayPendiente = registroActual?.estado_pago === 'pendiente' && !yaPagadaEnDemo && (pasarelaActiva || modoDemostracion);
  const metodo = document.querySelector('input[name="metodo"]:checked').value;
  formTarjeta.hidden = !hayPendiente || metodo !== 'tarjeta';
  formBilletera.hidden = !hayPendiente || metodo !== 'billetera';
}

async function seleccionarRegistro() {
  const version = ++versionSeleccion;
  registroActual = null;
  mostrarMetodo();
  if (!selectRegistro.value) {
    $('resumen-monto').textContent = '—';
    $('resumen-paginas').textContent = '';
    return;
  }
  const r = await obtenerRegistro(Number(selectRegistro.value), usuario.id);
  if (version !== versionSeleccion) return;
  registroActual = r;
  $('resumen-monto').textContent = r ? formatearSoles(r.monto_calculado) : '—';
  $('resumen-paginas').textContent = r ? `${r.paginas} página(s) · Expedición de vigencia de poder` : '';
  mostrarMetodo();
  if (modoDemostracion && r && obtenerPagoDemo(usuario.id, r.id)) {
    mostrarMensaje('Esta solicitud ya figura como PAGADA (SIMULACIÓN) en este navegador. Consulta Mis citas para ver el resultado. Neon conserva el estado real.', 'exito');
  }
}

async function cargarPendientes() {
  const pendientes = await listarPendientesCliente(usuario.id);
  selectRegistro.replaceChildren(new Option('Selecciona una solicitud', ''));
  for (const p of pendientes) {
    selectRegistro.add(new Option(`${p.codigo_seguimiento} — ${formatearSoles(p.monto_calculado)}`, p.id));
  }
  const id = new URLSearchParams(location.search).get('id');
  if (id && pendientes.some((p) => String(p.id) === id)) selectRegistro.value = id;
  if (!pendientes.length) {
    registroActual = null;
    $('resumen-monto').textContent = '—';
    mostrarMetodo();
    mostrarMensaje('No tienes solicitudes pendientes de pago. Revisa Mis solicitudes para consultar tus comprobantes.');
    return;
  }
  if (id && !pendientes.some((p) => String(p.id) === id)) {
    mostrarMensaje('La solicitud del enlace ya no está pendiente o no pertenece a tu cuenta. Elige otra explícitamente o revisa Mis solicitudes.', 'error');
  }
  await seleccionarRegistro();
}

function vista() {
  const marca = detectarMarca($('numero').value);
  $('marca-detectada').textContent = marca ?? 'Marca no reconocida';
  $('vista-marca').textContent = marca ?? 'Tarjeta de prueba';
  $('vista-numero').textContent = soloDigitos($('numero').value)
    ? enmascararTarjeta($('numero').value) : '**** **** **** ****';
  $('vista-titular').textContent = $('titular').value.toUpperCase() || 'NOMBRE DEL TITULAR';
  $('vista-vencimiento').textContent = $('vencimiento').value || 'MM/AA';
  $('cvv').maxLength = marca === 'American Express' ? 4 : 3;
}

$('numero').addEventListener('input', () => {
  $('numero').value = formatearNumeroTarjeta($('numero').value);
  vista();
});
$('vencimiento').addEventListener('input', () => {
  $('vencimiento').value = formatearVencimiento($('vencimiento').value);
  vista();
});
$('titular').addEventListener('input', vista);
$('cvv').addEventListener('focus', () => $('vista-tarjeta').classList.add('girada'));
$('cvv').addEventListener('blur', () => $('vista-tarjeta').classList.remove('girada'));
$('visa-prueba').addEventListener('click', () => {
  const datos = { numero: '4111 1111 1111 1111', vencimiento: '12/29', cvv: '123', titular: 'ANA TORRES QUISPE' };
  for (const [campo, valor] of Object.entries(datos)) $(campo).value = valor;
  vista();
});

function bloquearPago(bloquear) {
  document.querySelectorAll('#form-tarjeta button, #form-billetera button, input[name="metodo"]')
    .forEach((el) => { el.disabled = bloquear; });
  selectRegistro.disabled = bloquear;
}

async function procesar(formulario, operacion) {
  if (ocupado) return;
  if (!pasarelaActiva && !modoDemostracion) return mostrarMensaje('El pago de prueba no está habilitado. No se ha realizado ningún cargo ni registro.', 'error');
  if (!registroActual || registroActual.estado_pago !== 'pendiente') {
    return mostrarMensaje('Selecciona una solicitud pendiente.', 'error');
  }
  if (modoDemostracion && obtenerPagoDemo(usuario.id, registroActual.id)) {
    return mostrarMensaje('Esta solicitud ya fue pagada en la demostración de este navegador. Revisa Mis citas.', 'info');
  }
  ocupado = true;
  bloquearPago(true);
  mostrarMensaje(modoDemostracion
    ? 'Comprobando datos ficticios en modo demostración, sin registrar pagos…'
    : 'Validando la operación contra los datos de prueba de Neon…');
  let aprobado = false;
  try {
    const resultado = await operacion();
    if (resultado.aprobado) {
      if (modoDemostracion) {
        const guardado = guardarPagoDemo(usuario.id, registroActual.id, resultado.codigo);
        if (!guardado) {
          mostrarMensaje('La prueba se aprobó, pero el navegador no permitió guardar el resultado local. Neon no se modificó.', 'error');
          return;
        }
        formulario.reset();
        $('cvv').value = '';
        $('codigo').value = '';
        $('ver-comprobante').hidden = true;
        mostrarMetodo();
        mostrarMensaje(`PAGADO (SIMULACIÓN) — ${resultado.codigo}. Sin cobro real ni cambios en Neon.`, 'exito');
        try {
          await window.SunarpUI.notificar('Pago simulado aprobado', 'Se mostrará como Pagado (simulación) en Mis citas. El pago real y la firma continúan pendientes.');
        } catch { /* La notificación no impide continuar */ }
        location.href = 'consulta.html?demo=1';
        return;
      }
      aprobado = true;
      registroActual.estado_pago = 'pagado';
      formulario.reset();
      $('cvv').value = '';
      $('codigo').value = '';
      mostrarMensaje(`Pago de prueba aprobado. Operación ${resultado.codigo}.`, 'exito');
      $('ver-comprobante').href = `comprobante.html?op=${encodeURIComponent(resultado.codigo)}`;
      $('ver-comprobante').hidden = false;
      mostrarMetodo();
      await window.SunarpUI.notificar('Pago aprobado', `Operación ${resultado.codigo}. Se registró el pago simulado. A continuación se abrirá tu comprobante.`);
      location.href = $('ver-comprobante').href;
    } else {
      mostrarMensaje(`${modoDemostracion ? 'SIMULACIÓN RECHAZADA' : 'Pago rechazado'}: ${resultado.motivo}${modoDemostracion ? ' No hubo cambios en Neon.' : ''}`, 'error');
      await window.SunarpUI.notificar('Pago rechazado', resultado.motivo, 'error');
    }
  } catch (error) {
    mostrarMensaje(errorAmigable(error) + ' Revisa Mis solicitudes antes de reintentar.', 'error');
    await window.SunarpUI.notificar('No se pudo confirmar el pago', errorAmigable(error) + ' Revisa Mis solicitudes antes de reintentar.', 'error');
  } finally {
    ocupado = false;
    if (!aprobado) bloquearPago(false);
  }
}

formTarjeta.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (ocupado) return;
  const datos = Object.fromEntries(new FormData(formTarjeta));
  const validacion = validarFormularioTarjeta(datos);
  ['numero', 'vencimiento', 'cvv', 'titular'].forEach((campo) => mostrarError(campo, validacion.errores[campo]));
  if (!validacion.valido) {
    $(Object.keys(validacion.errores)[0]).focus();
    return;
  }
  await procesar(formTarjeta, () => {
    const parametros = {
      registro: registroActual, usuario, numero: datos.numero,
      mes: validacion.venc.mes, anio: validacion.venc.anio,
      cvv: datos.cvv, marca: validacion.marca
    };
    return modoDemostracion ? simularTarjetaDemo(parametros) : pagarConTarjeta(parametros);
  });
});

formBilletera.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (ocupado) return;
  const datos = Object.fromEntries(new FormData(formBilletera));
  const celularOk = validarCelular(datos.celular);
  const codigoOk = validarCodigoAprobacion(datos.codigo);
  mostrarError('celular', celularOk ? '' : 'Ingresa un celular de 9 dígitos que empiece con 9.');
  mostrarError('codigo', codigoOk ? '' : 'Ingresa el código de 6 dígitos.');
  if (!celularOk || !codigoOk) return;
  await procesar(formBilletera, () => {
    const parametros = {
      registro: registroActual, usuario, proveedor: datos.proveedor,
      celular: datos.celular, codigoAprobacion: datos.codigo
    };
    return modoDemostracion ? simularBilleteraDemo(parametros) : pagarConBilletera(parametros);
  });
});

document.querySelectorAll('input[name="metodo"]').forEach((r) => r.addEventListener('change', mostrarMetodo));
selectRegistro.addEventListener('change', () => seleccionarRegistro().catch((e) => mostrarMensaje(errorAmigable(e), 'error')));
mostrarMetodo();
async function iniciarPago(){
 try {
  const estado = await consultarEstadoPasarela();
  pasarelaActiva = estado.simuladorActivo===true;
  const aviso = $('estado-pasarela');
  aviso.textContent = modoDemostracion
    ? 'MODO DEMOSTRACIÓN: los pagos aprobados se verán como Pagado (simulación) en Mis citas y se guardarán solo en este navegador. Neon y la firma oficial seguirán pendientes.'
    : (pasarelaActiva
      ? 'Modo de prueba habilitado: se registrarán operaciones simuladas en la rama de desarrollo de Neon. Nunca uses datos bancarios reales.'
      : 'Pagos de prueba desactivados. Puedes consultar tus solicitudes, pero no realizar pagos hasta configurar una rama de desarrollo de Neon. No se ha realizado ningún cargo.');
  aviso.className = `estado-pasarela ${(pasarelaActiva||modoDemostracion)?'estado-pasarela--activo':'estado-pasarela--inactivo'}`;
  await cargarPendientes();
  if (!pasarelaActiva && !modoDemostracion) mostrarMensaje('La pasarela no está habilitada; no se ha realizado ningún pago.', 'info');
  if (modoDemostracion) mostrarMensaje('Selecciona tu solicitud y utiliza solo datos ficticios. Si se aprueba, aparecerá Pagado (simulación) en Mis citas, sin modificar Neon.', 'info');
  mostrarMetodo();
 } catch (e){mostrarMensaje(errorAmigable(e), 'error');}
}
iniciarPago();
