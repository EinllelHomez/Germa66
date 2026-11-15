// Pruebas de Reinos Clientes y Pedidos (RF-10 a RF-14).
// Flujo de estados: Pendiente -> En preparación (descuenta stock) -> Despachado; se puede cancelar antes de despachar.
// Usan la base germa66_test (NUNCA la real): cada corrida la vacía y la llena con datos de prueba.
process.env.DB_NAME = 'germa66_test';
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const bcrypt = require('bcryptjs');
const { createPool } = require('../src/config/db');
const { initDatabase } = require('../database/init');
const { createApp } = require('../src/app');

let pool, server, base, admin;
let reino, canon; // un reino cliente y un ítem con 10 unidades

async function call(method, path, body, token = admin) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const texto = await res.text();
  return { status: res.status, data: texto ? JSON.parse(texto) : null };
}

async function stock(itemId) {
  const [[fila]] = await pool.query('SELECT cantidad FROM inventario WHERE id = ?', [itemId]);
  return fila.cantidad;
}

// Crea un pedido pendiente para el reino con `cantidad` unidades del cañón.
async function pedidoCon(cantidad) {
  const p = await call('POST', '/api/pedidos', { clienteId: reino.id });
  await call('POST', `/api/pedidos/${p.data.id}/items`, { inventarioId: canon.id, cantidad });
  return p.data.id;
}

before(async () => {
  pool = createPool();
  await initDatabase(pool);
  for (const t of ['auditoria_seguridad', 'pedido_items', 'pedidos', 'cyborg_equipamiento', 'cyborgs', 'inventario', 'reinos_clientes', 'usuarios']) {
    await pool.query(`DELETE FROM ${t}`);
  }
  const [[rol]] = await pool.query("SELECT id FROM roles WHERE nombre='Administrador'");
  await pool.query('INSERT INTO usuarios (nombre,email,clave_hash,rol_id) VALUES (?,?,?,?)',
    ['Admin', 'admin@test.com', await bcrypt.hash('Admin123*', 4), rol.id]);
  server = createApp(pool).listen(0);
  base = `http://localhost:${server.address().port}`;
  admin = (await call('POST', '/api/auth/login', { email: 'admin@test.com', password: 'Admin123*' }, null)).data.token;
  canon = (await call('POST', '/api/inventario',
    { codigo: 'T-ARM-20', nombre: 'Cañón Vinsmoke', categoria: 'arma', cantidad: 10, minimo: 1 })).data;
});

after(async () => { server.close(); await pool.end(); });

test('RF-10: registrar un reino cliente con su representante', async () => {
  const { status, data } = await call('POST', '/api/clientes',
    { nombre: 'Reino de Prueba', representante: 'Rey de Prueba', contacto: 'den-den 123', ubicacion: 'North Blue' });
  assert.strictEqual(status, 201);
  assert.strictEqual(data.representante, 'Rey de Prueba');
  reino = data;

  const repetido = await call('POST', '/api/clientes', { nombre: 'Reino de Prueba' });
  assert.strictEqual(repetido.status, 409);
});

test('RF-12: crear un pedido para un reino lo deja Pendiente', async () => {
  const { status, data } = await call('POST', '/api/pedidos', { clienteId: reino.id });
  assert.strictEqual(status, 201);
  assert.strictEqual(data.estado, 'pendiente');
  assert.strictEqual(data.cliente_nombre, 'Reino de Prueba');
});

test('RF-12: sin reino responde 400 y con un reino que no existe 404', async () => {
  assert.strictEqual((await call('POST', '/api/pedidos', {})).status, 400);
  assert.strictEqual((await call('POST', '/api/pedidos', { clienteId: 999999 })).status, 404);
});

test('RF-13: agregar un ítem con stock suficiente (todavía no descuenta stock)', async () => {
  const p = await call('POST', '/api/pedidos', { clienteId: reino.id });
  const antes = await stock(canon.id);
  const r = await call('POST', `/api/pedidos/${p.data.id}/items`, { inventarioId: canon.id, cantidad: 3 });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.data.items.length, 1);
  assert.strictEqual(r.data.items[0].cantidad, 3);
  assert.strictEqual(await stock(canon.id), antes);
});

test('RF-13: pedir más unidades de las que hay responde 409', async () => {
  const p = await call('POST', '/api/pedidos', { clienteId: reino.id });
  const r = await call('POST', `/api/pedidos/${p.data.id}/items`, { inventarioId: canon.id, cantidad: 999 });
  assert.strictEqual(r.status, 409);
});

test('RF-14: no se puede saltar de Pendiente a Despachado (409)', async () => {
  const id = await pedidoCon(1);
  const r = await call('PATCH', `/api/pedidos/${id}/estado`, { estado: 'despachado' });
  assert.strictEqual(r.status, 409);
});

test('RF-14: no se puede preparar un pedido sin ítems (409)', async () => {
  const p = await call('POST', '/api/pedidos', { clienteId: reino.id });
  const r = await call('PATCH', `/api/pedidos/${p.data.id}/estado`, { estado: 'en_preparacion' });
  assert.strictEqual(r.status, 409);
});

test('RF-14: pasar a En preparación descuenta el stock y bloquea los ítems', async () => {
  const id = await pedidoCon(2);
  const antes = await stock(canon.id);
  const r = await call('PATCH', `/api/pedidos/${id}/estado`, { estado: 'en_preparacion' });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.data.estado, 'en_preparacion');
  assert.strictEqual(await stock(canon.id), antes - 2);

  const agregar = await call('POST', `/api/pedidos/${id}/items`, { inventarioId: canon.id, cantidad: 1 });
  assert.strictEqual(agregar.status, 409);
});

test('RF-14: un pedido Despachado ya no puede cambiar ni cancelarse', async () => {
  const id = await pedidoCon(1);
  await call('PATCH', `/api/pedidos/${id}/estado`, { estado: 'en_preparacion' });
  const despachar = await call('PATCH', `/api/pedidos/${id}/estado`, { estado: 'despachado' });
  assert.strictEqual(despachar.status, 200);
  assert.strictEqual(despachar.data.estado, 'despachado');

  const cancelar = await call('PATCH', `/api/pedidos/${id}/estado`, { estado: 'cancelado' });
  assert.strictEqual(cancelar.status, 409);
});

test('RF-14: cancelar un pedido En preparación devuelve el stock', async () => {
  const id = await pedidoCon(2);
  const antes = await stock(canon.id);
  await call('PATCH', `/api/pedidos/${id}/estado`, { estado: 'en_preparacion' });
  assert.strictEqual(await stock(canon.id), antes - 2);

  const r = await call('PATCH', `/api/pedidos/${id}/estado`, { estado: 'cancelado' });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.data.estado, 'cancelado');
  assert.strictEqual(await stock(canon.id), antes);
});

test('RF-14: un estado que no existe se rechaza con 400', async () => {
  const id = await pedidoCon(1);
  const r = await call('PATCH', `/api/pedidos/${id}/estado`, { estado: 'entregado' });
  assert.strictEqual(r.status, 400);
});

test('RF-11: el historial de un reino muestra solo sus pedidos', async () => {
  const otro = await call('POST', '/api/clientes', { nombre: 'Reino Vecino' });
  await call('POST', '/api/pedidos', { clienteId: otro.data.id });

  const historial = await call('GET', `/api/pedidos?clienteId=${otro.data.id}`);
  assert.strictEqual(historial.status, 200);
  assert.strictEqual(historial.data.length, 1);
  assert.ok(historial.data.every((p) => p.cliente_id === otro.data.id));

  const delPrimero = await call('GET', `/api/pedidos?clienteId=${reino.id}`);
  assert.ok(delPrimero.data.length > 1);
  assert.ok(delPrimero.data.every((p) => p.cliente_id === reino.id));
});

test('Un reino con pedidos no se puede eliminar (409)', async () => {
  const r = await call('DELETE', `/api/clientes/${reino.id}`);
  assert.strictEqual(r.status, 409);
});
