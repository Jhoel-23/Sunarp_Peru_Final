import { api } from '../config/api.js';
import { exigirRol } from '../auth/auth.js';
import { formatearSoles } from '../registro/tarifario.js';
import { $, iniciarInterfaz, celda, filaVacia, enlace, fechaCita, estadoFirma, errorAmigable } from '../comun/ui.js';
import { esPagoDemoVisible, modoDemoEnEstaPagina } from '../pago/estado-demo.js';

const usuario = exigirRol('cliente');
if (!usuario) throw new Error('Acceso denegado');
iniciarInterfaz(usuario);
let cargando = false;

async function cargar() {
  if (cargando) return;
  cargando = true;
  $('refrescar').disabled = true;
  try {
    const {solicitudes:filas} = await api('/solicitudes/mis');
    const tbody = $('cuerpo-citas');
    tbody.replaceChildren();
    for (const r of filas) {
      const tr = document.createElement('tr');
      const demoPagado = esPagoDemoVisible(r, usuario.id);
      [r.codigo_seguimiento, r.tipo_tramite, r.oficina, fechaCita(r.fecha_cita),
        r.horario, r.dni, r.estado, r.paginas, formatearSoles(r.monto_calculado)]
        .forEach((v) => celda(tr, v));

      const pago = celda(tr, '');
      if (demoPagado || r.estado_pago === 'pagado' || r.estado_pago === 'pendiente') {
        const etiqueta = document.createElement('span');
        etiqueta.className = `estado-pago ${demoPagado || r.estado_pago === 'pagado'
          ? 'estado-pago--exitoso' : 'estado-pago--pendiente'}`;
        etiqueta.textContent = demoPagado || r.estado_pago === 'pagado' ? 'Pagado' : 'Pendiente';
        pago.append(etiqueta);
        if (demoPagado) {
          const nota = document.createElement('small');
          nota.className = 'estado-pago__nota';
          pago.append(nota);
          pago.title = 'Pago ficticio de demostración; no existe un cobro real registrado en Neon.';
        }
      } else {
        pago.textContent = r.estado_pago ?? '—';
      }

      const firma = celda(tr, demoPagado ? 'No habilitada' : estadoFirma(r));
      if (demoPagado) {
        firma.title = 'La firma requiere un pago real registrado y verificado en el servidor.';
        firma.classList.add('estado-firma--bloqueada');
      }
      const acciones = celda(tr);
      if (demoPagado) {
        // Pago de prueba finalizado: sin botones ni mensajes técnicos en la fila.
        acciones.textContent = '—';
        acciones.classList.add('acciones--sin-opciones');
      } else if (r.estado_pago === 'pendiente' && !['rechazado', 'cancelado'].includes(r.estado)) {
        enlace(acciones, 'Pagar', `pago.html?id=${r.id}${modoDemoEnEstaPagina() ? '&demo=1' : ''}`);
        if (r.estado === 'registrado') enlace(acciones, 'Editar', `actualizar.html?id=${r.id}`);
      } else if (r.estado_pago === 'pendiente') {
        acciones.textContent = 'Pago no habilitado por estado operativo';
      } else if (r.estado_pago === 'pagado' && r.codigo_operacion) {
        enlace(acciones, 'Ver comprobante', `comprobante.html?op=${encodeURIComponent(r.codigo_operacion)}`);
      }
      tbody.append(tr);
    }
    if (!filas.length) filaVacia(tbody, 12, 'Aún no tienes solicitudes.');
    $('resumen-citas').textContent = `${filas.length} solicitud(es) de tu cuenta.`;
  } catch (error) {
    $('resumen-citas').textContent = errorAmigable(error);
  } finally {
    cargando = false;
    $('refrescar').disabled = false;
  }
}
$('refrescar').addEventListener('click', cargar);
cargar();
