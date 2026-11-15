// Cómo se muestran los datos: nombres legibles, números, fechas y tono de los sellos.

// Tono del sello según el estado.
// Pedidos: pendiente gris, en preparación amarillo, despachado verde, cancelado rojo.
export const TONO = {
  disponible: 'verde', activo: 'verde', al_dia: 'verde', completado: 'verde',
  en_mantenimiento: 'azul', en_proceso: 'azul', en_preparacion: 'dorado', despachado: 'verde',
  en_mora: 'dorado',
  agotado: 'rojo', cancelado: 'rojo',
  baja: 'gris', suspendida: 'gris', pendiente: 'gris',
};

// Nombres legibles de los valores internos de la base de datos (la API sigue recibiendo el valor).
const ETIQUETA = {
  arma: 'Arma', raid_suit: 'Raid Suit', artefacto: 'Artefacto',
  disponible: 'Disponible', en_mantenimiento: 'En mantenimiento', agotado: 'Agotado', baja: 'Baja',
  activo: 'Activo', al_dia: 'Al día', en_mora: 'En mora', suspendida: 'Suspendida',
  pendiente: 'Pendiente', en_preparacion: 'En preparación', despachado: 'Despachado', cancelado: 'Cancelado',
};
export const etiqueta = (v) => ETIQUETA[v] || v;

export const fmtNum = (n) => Number(n).toLocaleString('es-CO');

export const fmtDate = (s) => {
  const d = new Date(s);
  return isNaN(d) ? '—' : d.toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });
};
