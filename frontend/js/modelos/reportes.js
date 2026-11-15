// Modelo de reportes (RF-15): el backend los calcula con el motor en C++.
import { api } from '../core/api.js';

// filtros: { categoria, estado, desde, hasta }; los vacíos no se mandan.
export const generar = (filtros = {}) => {
  const qs = new URLSearchParams(Object.entries(filtros).filter(([, v]) => v)).toString();
  return api('/reportes' + (qs ? '?' + qs : ''));
};
