// Vista Reportes (RF-15): mosaico con el balance calculado por el motor en C++.
// Se puede filtrar por categoría de inventario, estado del cyborg, estado del pedido y rango de fechas de los pedidos.
// Sin filtros se ve el balance completo; con filtros se ve solo lo que se pidió, en grande.
// Tocar una categoría o un estado de pedido en las barras aplica ese filtro.
import { el, field } from '../core/dom.js';
import { etiqueta, fmtNum } from '../core/formato.js';
import { entrada, anim } from '../core/movimiento.js';
import { cabecera } from '../componentes/cabecera.js';
import { thead } from '../componentes/tabla.js';
import { catalogos } from '../modelos/catalogos.js';
import * as Reportes from '../modelos/reportes.js';

const ESTADOS_PEDIDO = ['pendiente', 'en_preparacion', 'despachado', 'cancelado'];
const fechaCorta = (f) => f.split('-').reverse().join('/');
// "pedidos despachados", "pedidos en preparación"...
const EN_PLURAL = { pendiente: 'pendientes', en_preparacion: 'en preparación', despachado: 'despachados', cancelado: 'cancelados' };

export async function renderReportes(c) {
  c.replaceChildren(cabecera('reportes', 'Inteligencia del negocio, calculada por el motor en C++ con tus datos reales.'));

  // ---------- filtros ----------
  const opciones = (vacio, valores) => [el('option', { value: '' }, vacio), ...valores.map((v) => el('option', { value: v }, etiqueta(v)))];
  const filtros = el('form', { class: 'panel filtros-reporte', novalidate: true },
    el('h2', {}, 'Filtros'),
    el('div', { class: 'form-row' },
      field('Categoría', el('select', { name: 'categoria' }, opciones('Todas', catalogos.categoriasInventario))),
      field('Estado del cyborg', el('select', { name: 'estadoCyborg' }, opciones('Todos', catalogos.estadosCyborg))),
      field('Estado del pedido', el('select', { name: 'estado' }, opciones('Todos', ESTADOS_PEDIDO))),
      field('Pedidos desde', el('input', { name: 'desde', type: 'date' })),
      field('Pedidos hasta', el('input', { name: 'hasta', type: 'date' })),
      el('div', { class: 'acciones' },
        el('button', { class: 'btn primary', type: 'submit' }, 'Aplicar'),
        el('button', { class: 'btn', type: 'reset' }, 'Limpiar'))));
  filtros.addEventListener('submit', (e) => { e.preventDefault(); cargar(); });
  // el reset limpia los campos; después se vuelve a pedir el reporte completo
  filtros.addEventListener('reset', () => setTimeout(cargar));

  // Pone un valor en un filtro y recalcula (lo usan las barras al tocarlas).
  function filtrar(nombre, valor) {
    filtros.elements[nombre].value = valor;
    cargar();
  }

  // Nivel de stock frente al mínimo (0 a 100 %).
  const nivel = (cantidad, minimo) => el('span', { class: 'barra-pista nivel', title: `${fmtNum(cantidad)} de ${fmtNum(minimo)}` },
    el('span', { class: 'barra', style: `--p:${Math.min(cantidad / Math.max(minimo, 1), 1) * 100}%` }));

  const estadoLinea = el('p', { class: 'reporte-estado', role: 'status' });
  const box = el('div');
  c.append(filtros, estadoLinea, box);
  await cargar();

  // Texto con los filtros que están puestos y la hora del cálculo.
  function resumen(f) {
    const partes = [];
    if (f.categoria) partes.push(etiqueta(f.categoria));
    if (f.estadoCyborg) partes.push('cyborgs ' + etiqueta(f.estadoCyborg).toLowerCase());
    if (f.estado) partes.push('pedidos ' + EN_PLURAL[f.estado]);
    if (f.desde || f.hasta) partes.push(`del ${f.desde ? fechaCorta(f.desde) : 'inicio'} al ${f.hasta ? fechaCorta(f.hasta) : 'hoy'}`);
    const hora = new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
    return [
      el('span', {}, partes.length ? 'Filtrado: ' + partes.join(' · ') : 'Sin filtros: todo el negocio'),
      el('span', { class: 'muted' }, ` · calculado a las ${hora}`),
      el('button', { class: 'btn small', type: 'button', onclick: cargar }, 'Actualizar'),
    ];
  }

  // Lista de barras: el largo de cada una es su valor frente al mayor del grupo.
  function barras(datos, alTocar) {
    const filas = Object.entries(datos).sort((a, b) => b[1] - a[1]);
    if (!filas.length) return el('p', { class: 'empty' }, 'Sin datos para este filtro.');
    const max = Math.max(...filas.map(([, v]) => v), 1);
    return el('ul', { class: 'barras' }, filas.map(([k, v]) => {
      const contenido = [
        el('span', { class: 'barra-nombre' }, etiqueta(k)),
        el('span', { class: 'barra-pista' }, el('span', { class: 'barra', style: `--p:${(v / max) * 100}%` })),
        el('span', { class: 'barra-valor', 'data-valor': v }, fmtNum(v)),
      ];
      return el('li', {}, alTocar
        ? el('button', { type: 'button', class: 'barra-fila', title: `Ver solo ${etiqueta(k)}`, onclick: () => alTocar(k) }, contenido)
        : el('div', { class: 'barra-fila' }, contenido));
    }));
  }

  // Números que suben desde 0 hasta su valor.
  function contar(nodos) {
    if (!anim()) return;
    nodos.forEach((n) => {
      const fin = Number(n.dataset.valor);
      const o = { v: 0 };
      gsap.to(o, { v: fin, duration: 0.9, ease: 'power2.out', onUpdate: () => { n.textContent = fmtNum(Math.round(o.v)); } });
    });
  }

  // Tabla de ítems bajo el mínimo con su barra de nivel.
  function tablaBajoMinimo(items, vacio) {
    if (!items.length) return el('p', { class: 'empty' }, vacio);
    return el('table', {},
      thead(['Código', 'Nombre', ['Cantidad', 'num'], ['Mínimo', 'num'], 'Nivel']),
      el('tbody', {}, items.map((it) => el('tr', {},
        el('td', {}, it.id), el('td', {}, it.nombre), el('td', { class: 'num' }, fmtNum(it.cantidad)), el('td', { class: 'num' }, fmtNum(it.minimo)),
        el('td', {}, nivel(it.cantidad, it.minimo))))));
  }

  // Balance completo (sin filtros).
  function vistaCompleta(r) {
    const panelBarras = (titulo, datos, alTocar) => el('div', { class: 'panel' }, el('h2', {}, titulo), barras(datos, alTocar));
    return el('div', { class: 'mosaico' },
      el('article', { class: 'panel destacada' }, el('h2', {}, 'Total de unidades en inventario'),
        el('p', { class: 'cifra', 'data-valor': r.totalUnidadesInventario }, fmtNum(r.totalUnidadesInventario)),
        el('p', { class: 'muted' }, `${fmtNum(r.itemsBajoMinimo.length)} ítem(s) bajo el mínimo`)),
      el('article', { class: 'panel' + (r.itemCritico ? ' alerta' : '') }, el('h2', {}, 'Ítem más crítico'),
        r.itemCritico
          ? [el('p', { class: 'critico-nombre', title: r.itemCritico.nombre }, r.itemCritico.nombre),
            el('p', {}, `${r.itemCritico.id}: ${fmtNum(r.itemCritico.cantidad)} de ${fmtNum(r.itemCritico.minimo)} mínimo`),
            nivel(r.itemCritico.cantidad, r.itemCritico.minimo),
            el('span', { class: 'sello rojo' }, 'Bajo mínimo')]
          : el('p', { class: 'empty' }, 'Ningún ítem está bajo su mínimo.')),
      panelBarras('Stock por categoría', r.stockPorCategoria, (k) => filtrar('categoria', k)),
      panelBarras('Cyborgs por estado', r.cyborgsPorEstado, (k) => filtrar('estadoCyborg', k)),
      panelBarras('Pedidos por estado', r.pedidosPorEstado, (k) => filtrar('estado', k)),
      el('div', { class: 'panel table-wrap ancha' },
        el('h2', {}, 'Ítems bajo el mínimo'),
        tablaBajoMinimo(r.itemsBajoMinimo, 'Ningún ítem está bajo el mínimo.')));
  }

  // Solo lo que se pidió en los filtros, con la cifra en grande.
  function vistaFiltrada(r, f) {
    const bloques = [];

    if (f.categoria) {
      const nombre = etiqueta(f.categoria);
      bloques.push(el('article', { class: 'panel resultado' },
        el('h2', {}, `Stock de ${nombre}`),
        el('p', { class: 'cifra-grande', 'data-valor': r.totalUnidadesInventario }, fmtNum(r.totalUnidadesInventario)),
        el('p', { class: 'resultado-sub' }, `unidades en inventario · ${fmtNum(r.itemsBajoMinimo.length)} ítem(s) bajo el mínimo`)));
      bloques.push(el('div', { class: 'panel table-wrap ancha' },
        el('h2', {}, `${nombre}: ítems bajo el mínimo`),
        tablaBajoMinimo(r.itemsBajoMinimo, `Ningún ítem de ${nombre} está bajo el mínimo.`)));
    }

    if (f.estadoCyborg) {
      const total = r.cyborgsPorEstado[f.estadoCyborg] || 0;
      bloques.push(el('article', { class: 'panel resultado' },
        el('h2', {}, `Cyborgs: ${etiqueta(f.estadoCyborg).toLowerCase()}`),
        el('p', { class: 'cifra-grande', 'data-valor': total }, fmtNum(total)),
        el('p', { class: 'resultado-sub' }, total === 1 ? 'unidad cyborg' : 'unidades cyborg')));
    }

    if (f.estado || f.desde || f.hasta) {
      const rango = f.desde || f.hasta ? ` del ${f.desde ? fechaCorta(f.desde) : 'inicio'} al ${f.hasta ? fechaCorta(f.hasta) : 'hoy'}` : '';
      const total = f.estado
        ? r.pedidosPorEstado[f.estado] || 0
        : Object.values(r.pedidosPorEstado).reduce((t, v) => t + v, 0);
      bloques.push(el('article', { class: 'panel resultado' },
        el('h2', {}, f.estado ? `Pedidos ${EN_PLURAL[f.estado]}${rango}` : `Pedidos${rango}`),
        el('p', { class: 'cifra-grande', 'data-valor': total }, fmtNum(total)),
        el('p', { class: 'resultado-sub' }, total === 1 ? 'pedido' : 'pedidos'),
        // sin estado elegido, se muestra cuántos hay de cada uno en ese rango
        f.estado ? null : barras(r.pedidosPorEstado, (k) => filtrar('estado', k))));
    }

    return el('div', { class: 'resultados' }, bloques);
  }

  async function cargar() {
    const f = Object.fromEntries(new FormData(filtros));
    if (f.desde && f.hasta && f.desde > f.hasta) {
      box.replaceChildren(el('p', { class: 'msg err' }, 'La fecha "desde" no puede ser mayor que la fecha "hasta".'));
      return;
    }
    box.classList.add('cargando');
    if (!box.children.length) box.replaceChildren(el('p', { class: 'muted' }, 'Calculando…'));
    try {
      const r = await Reportes.generar(f);
      const hayFiltros = Object.values(f).some(Boolean);
      const mosaico = hayFiltros ? vistaFiltrada(r, f) : vistaCompleta(r);
      estadoLinea.replaceChildren(...resumen(f));
      box.replaceChildren(mosaico);
      entrada(mosaico.children);
      if (anim()) gsap.from(mosaico.querySelectorAll('.barra'), { scaleX: 0, transformOrigin: 'left center', duration: 0.6, ease: 'power2.out', stagger: 0.04, delay: 0.15, clearProps: 'transform' });
      contar(mosaico.querySelectorAll('.cifra, .cifra-grande, .barra-valor'));
    } catch (ex) {
      box.replaceChildren(el('p', { class: 'msg err' }, ex.message),
        el('button', { class: 'btn', type: 'button', onclick: cargar }, 'Reintentar'));
    } finally {
      box.classList.remove('cargando');
    }
  }
}
