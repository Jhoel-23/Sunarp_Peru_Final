// Estado exclusivamente visual de pruebas, aislado por usuario y solicitud.
// No altera datos de PostgreSQL, ni habilita firmas o comprobantes oficiales.
const CLAVE = 'sunarp_pagos_simulados_v1';

function claveUsuario(usuarioId) {
  const id = String(usuarioId ?? '');
  return /^\d+$/.test(id) ? id : null;
}
function claveSolicitud(solicitudId) {
  const id = String(solicitudId ?? '');
  return /^\d+$/.test(id) ? id : null;
}
function leerTodos() {
  try {
    const valor = JSON.parse(localStorage.getItem(CLAVE) || '{}');
    return valor && typeof valor === 'object' && !Array.isArray(valor) ? valor : {};
  } catch {
    return {};
  }
}
const PAGOS = true;

export function modoDemoEnEstaPagina() {
  const demo = new URLSearchParams(location.search).get('demo');

  if (demo === '0') return false;
  if (demo === '1') return true;

  return PAGOS;
}
export function obtenerPagoDemo(usuarioId, solicitudId) {
  const u = claveUsuario(usuarioId);
  const s = claveSolicitud(solicitudId);
  if (!u || !s) return null;
  const pago = leerTodos()[u]?.[s];
  return pago?.simulado === true && pago?.resultado === 'aprobado' && /^DEMO-[A-Z0-9-]+$/.test(String(pago.codigo ?? ''))
    ? pago : null;
}
export function guardarPagoDemo(usuarioId, solicitudId, codigo) {
  const u = claveUsuario(usuarioId);
  const s = claveSolicitud(solicitudId);
  if (!u || !s || !/^DEMO-[A-Z0-9-]+$/.test(String(codigo ?? ''))) return false;
  try {
    const registros = leerTodos();
    const delUsuario = registros[u] && typeof registros[u] === 'object' ? registros[u] : {};
    registros[u] = { ...delUsuario, [s]: {
      simulado: true, resultado: 'aprobado', codigo, fecha: new Date().toISOString()
    } };
    localStorage.setItem(CLAVE, JSON.stringify(registros));
    return true;
  } catch {
    return false;
  }
}
export function reiniciarPagoDemo(usuarioId, solicitudId) {
  const u = claveUsuario(usuarioId);
  const s = claveSolicitud(solicitudId);
  if (!u || !s) return false;
  try {
    const registros = leerTodos();
    if (registros[u]) delete registros[u][s];
    localStorage.setItem(CLAVE, JSON.stringify(registros));
    return true;
  } catch {
    return false;
  }
}
export function esPagoDemoVisible(registro, usuarioId) {
  return modoDemoEnEstaPagina()
    && registro?.estado_pago === 'pendiente'
    && !['rechazado', 'cancelado'].includes(registro?.estado)
    && !!obtenerPagoDemo(usuarioId, registro?.id);
}
