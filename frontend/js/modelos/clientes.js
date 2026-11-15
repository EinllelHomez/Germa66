// Modelo de reinos clientes (RF-10 y RF-11).
import { api } from '../core/api.js';

export const listar = () => api('/clientes');
export const crear = (datos) => api('/clientes', { method: 'POST', body: datos });
export const actualizar = (id, cambios) => api('/clientes/' + id, { method: 'PATCH', body: cambios });
export const eliminar = (id) => api('/clientes/' + id, { method: 'DELETE' });
