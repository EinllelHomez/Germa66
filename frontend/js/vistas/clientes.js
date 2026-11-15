// Vista Reinos clientes (RF-10 y RF-11): alta de reinos, tabla editable de representante, contacto y estado de cuenta,
// y el historial de pedidos de cada reino.
import { el, field } from '../core/dom.js';
import { fmtNum } from '../core/formato.js';
import { impacto } from '../core/movimiento.js';
import { cabecera } from '../componentes/cabecera.js';
import { thead, selectEstado, selloEstado, recargarFila } from '../componentes/tabla.js';
import { mostrarPopup } from '../componentes/toast.js';
import { confirmar } from '../componentes/confirmar.js';
import { catalogos } from '../modelos/catalogos.js';
import * as Clientes from '../modelos/clientes.js';
import * as Pedidos from '../modelos/pedidos.js';

const fecha = (f) => (f ? new Date(f).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' }) : '');

export async function renderClientes(c) {
  c.replaceChildren(cabecera('clientes', 'Reinos que compran armas y tropas a Germa, y su estado de cuenta.'));
  const msg = el('p', { class: 'msg', role: 'status' });

  const form = el('form', { class: 'panel', novalidate: true },
    el('h2', {}, 'Nuevo reino cliente'),
    el('div', { class: 'form-row' },
      field('Nombre del reino', el('input', { name: 'nombre', required: true })),
      field('Representante', el('input', { name: 'representante' })),
      field('Contacto', el('input', { name: 'contacto' })),
      field('Ubicación', el('input', { name: 'ubicacion' })),
      el('button', { class: 'btn primary', type: 'submit' }, 'Registrar')),
    msg);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(form));
    try {
      await Clientes.crear(body);
      form.reset();
      impacto(form);
      mostrarPopup(`Cliente ${body.nombre} registrado con éxito.`, 'success');
      await loadTable();
    } catch (ex) {
      mostrarPopup(ex.message, 'error');
    }
  });

  const tableBox = el('div', { class: 'panel table-wrap' });
  const historialBox = el('div', { class: 'panel table-wrap', hidden: true });
  c.append(form, tableBox, historialBox);
  await loadTable();

  async function loadTable() {
    try {
      const clientes = await Clientes.listar();
      tableBox.replaceChildren(clientes.length ? el('table', {},
        thead(['Reino', 'Representante', 'Contacto', 'Ubicación', 'Estado de cuenta', '']),
        el('tbody', {}, clientes.map((cl) => el('tr', { 'data-id': cl.id },
          el('td', {}, cl.nombre),
          el('td', {}, el('input', {
            value: cl.representante || '', title: cl.representante || '', 'aria-label': `Representante de ${cl.nombre}`,
            onchange: (e) => patch(cl.id, { representante: e.target.value })
          })),
          el('td', {}, el('input', {
            value: cl.contacto || '', title: cl.contacto || '', 'aria-label': `Contacto de ${cl.nombre}`,
            onchange: (e) => patch(cl.id, { contacto: e.target.value })
          })),
          el('td', {}, el('input', {
            value: cl.ubicacion || '', title: cl.ubicacion || '', 'aria-label': `Ubicación de ${cl.nombre}`,
            onchange: (e) => patch(cl.id, { ubicacion: e.target.value })
          })),
          el('td', {}, selectEstado(cl.estado_cuenta,
            { 'aria-label': `Estado de cuenta de ${cl.nombre}`, onchange: (e) => patch(cl.id, { estadoCuenta: e.target.value }) }, catalogos.estadosCuenta)),
          el('td', {}, el('div', { class: 'acciones' },
            el('button', { class: 'btn small', type: 'button', onclick: () => verHistorial(cl) }, 'Pedidos'),
            el('button', { class: 'btn small', type: 'button', onclick: () => remove(cl) }, 'Eliminar')))))))
        : el('p', { class: 'empty' }, 'Aún no hay reinos clientes registrados.'));
    } catch (ex) { tableBox.replaceChildren(el('p', { class: 'msg err' }, ex.message)); }
  }
  // RF-11: pedidos que ha hecho el reino, del más reciente al más antiguo.
  async function verHistorial(cl) {
    try {
      const pedidos = await Pedidos.historial(cl.id);
      const unidades = pedidos.reduce((t, p) => t + Number(p.total_unidades), 0);
      historialBox.replaceChildren(
        el('h2', {}, `Historial de pedidos · ${cl.nombre}`),
        ...(pedidos.length
          ? [el('p', { class: 'historial-resumen' }, `${pedidos.length} pedido(s), ${fmtNum(unidades)} unidades en total.`),
            el('table', {},
              thead(['N.º', 'Estado', ['Ítems', 'num'], ['Unidades', 'num'], 'Fecha']),
              el('tbody', {}, pedidos.map((p) => el('tr', {},
                el('td', {}, '#' + p.id),
                el('td', {}, selloEstado(p.estado)),
                el('td', { class: 'num' }, String(p.total_items)),
                el('td', { class: 'num' }, String(p.total_unidades)),
                el('td', {}, fecha(p.fecha))))))]
          : [el('p', { class: 'empty' }, 'Este reino todavía no tiene pedidos.')]),
        el('div', { class: 'acciones historial-pie' },
          el('button', { class: 'btn', type: 'button', onclick: () => { historialBox.hidden = true; } }, 'Cerrar')));
      historialBox.hidden = false;
      historialBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (ex) {
      mostrarPopup(ex.message, 'error');
    }
  }
  async function remove(cl) {
    const ok = await confirmar({ titulo: `¿Eliminar ${cl.nombre}?`, mensaje: 'El reino cliente se eliminará. Esta acción no se puede deshacer.' });
    if (!ok) return;
    try {
      await Clientes.eliminar(cl.id);
      mostrarPopup(`Reino ${cl.nombre} eliminado con éxito.`, 'success');
    } catch (ex) {
      mostrarPopup(ex.message, 'error');
    }
    await loadTable();
  }
  async function patch(id, body) {
    let ok = false;
    try { await Clientes.actualizar(id, body); ok = true; mostrarPopup('Cambios guardados con éxito.', 'success'); }
    catch (ex) { mostrarPopup(ex.message, 'error'); }
    await recargarFila(tableBox, loadTable, id, ok);
  }
}
