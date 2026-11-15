// Pruebas del Inventario Tecnológico (RF-04, RF-05, RF-06 y RNF-04).
// Usan la base germa66_test (NUNCA la real): cada corrida la vacía y la llena con datos de prueba.
process.env.DB_NAME = 'germa66_test';
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const bcrypt = require('bcryptjs');
const { createPool } = require('../src/config/db');
const { initDatabase } = require('../database/init');
const { createApp } = require('../src/app');

let pool, server, base, admin;

// Hace una petición a la API como lo haría el navegador. Si no se pasa token, usa el del Administrador.
async function call(method, path, body, token = admin) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const texto = await res.text();
  return { status: res.status, data: texto ? JSON.parse(texto) : null };
}

before(async () => {
  pool = createPool();
  await initDatabase(pool);
  // Vacía las tablas de la base de PRUEBAS (hijas primero, por las llaves foráneas).
  for (const t of ['auditoria_seguridad', 'pedido_items', 'pedidos', 'cyborg_equipamiento', 'cyborgs', 'inventario', 'reinos_clientes', 'usuarios']) {
    await pool.query(`DELETE FROM ${t}`);
  }
  const [[rol]] = await pool.query("SELECT id FROM roles WHERE nombre='Administrador'");
  await pool.query('INSERT INTO usuarios (nombre,email,clave_hash,rol_id) VALUES (?,?,?,?)',
    ['Admin', 'admin@test.com', await bcrypt.hash('Admin123*', 4), rol.id]);
  server = createApp(pool).listen(0);
  base = `http://localhost:${server.address().port}`;
  admin = (await call('POST', '/api/auth/login', { email: 'admin@test.com', password: 'Admin123*' }, null)).data.token;
});

after(async () => { server.close(); await pool.end(); });

test('RF-04: registrar un ítem de armamento responde 201 con sus datos', async () => {
  const { status, data } = await call('POST', '/api/inventario',
    { codigo: 'T-ARM-01', nombre: 'Cañón de riel', categoria: 'arma', cantidad: 10, minimo: 3, ubicacion: 'Bodega A' });
  assert.strictEqual(status, 201);
  assert.strictEqual(data.codigo, 'T-ARM-01');
  assert.strictEqual(data.cantidad, 10);
  assert.strictEqual(data.bajo_minimo, false);
});

test('RF-04: un código repetido se rechaza con 409', async () => {
  const { status } = await call('POST', '/api/inventario',
    { codigo: 'T-ARM-01', nombre: 'Otro', categoria: 'arma', cantidad: 1 });
  assert.strictEqual(status, 409);
});

test('RF-04: datos inválidos se rechazan con 400', async () => {
  const sinNombre = await call('POST', '/api/inventario', { codigo: 'T-X-1', categoria: 'arma', cantidad: 1 });
  assert.strictEqual(sinNombre.status, 400);
  const categoriaMala = await call('POST', '/api/inventario', { codigo: 'T-X-2', nombre: 'X', categoria: 'pistola', cantidad: 1 });
  assert.strictEqual(categoriaMala.status, 400);
  const cantidadNegativa = await call('POST', '/api/inventario', { codigo: 'T-X-3', nombre: 'X', categoria: 'arma', cantidad: -5 });
  assert.strictEqual(cantidadNegativa.status, 400);
});

test('RF-05: registrar un Raid Suit y actualizar su estado operativo', async () => {
  const creado = await call('POST', '/api/inventario',
    { codigo: 'T-RS-01', nombre: 'Raid Suit de prueba', categoria: 'raid_suit', cantidad: 4, minimo: 1, estado: 'disponible' });
  assert.strictEqual(creado.status, 201);
  assert.strictEqual(creado.data.categoria, 'raid_suit');

  const editado = await call('PATCH', `/api/inventario/${creado.data.id}`, { estado: 'en_mantenimiento' });
  assert.strictEqual(editado.status, 200);
  assert.strictEqual(editado.data.estado, 'en_mantenimiento');
});

test('RF-06: un ítem en su stock mínimo o por debajo queda marcado con alerta', async () => {
  const creado = await call('POST', '/api/inventario',
    { codigo: 'T-ART-01', nombre: 'Visor táctico', categoria: 'artefacto', cantidad: 2, minimo: 5 });
  assert.strictEqual(creado.data.bajo_minimo, true);

  const lista = await call('GET', '/api/inventario');
  const enLista = lista.data.find((i) => i.codigo === 'T-ART-01');
  assert.strictEqual(enLista.bajo_minimo, true);

  // Al reponer el stock, la alerta desaparece.
  const repuesto = await call('PATCH', `/api/inventario/${creado.data.id}`, { cantidad: 20 });
  assert.strictEqual(repuesto.data.bajo_minimo, false);
});

test('Eliminar un ítem responde 204 y ya no aparece en la lista', async () => {
  const creado = await call('POST', '/api/inventario', { codigo: 'T-DEL-01', nombre: 'Para borrar', categoria: 'arma', cantidad: 1 });
  const borrado = await call('DELETE', `/api/inventario/${creado.data.id}`);
  assert.strictEqual(borrado.status, 204);
  const lista = await call('GET', '/api/inventario');
  assert.ok(!lista.data.some((i) => i.codigo === 'T-DEL-01'));
});

test('Sin iniciar sesión no se puede ver el inventario (401)', async () => {
  const { status } = await call('GET', '/api/inventario', null, null);
  assert.strictEqual(status, 401);
});

test('RNF-04: consultar el inventario responde en menos de 2 segundos', async () => {
  const t0 = Date.now();
  await call('GET', '/api/inventario');
  const ms = Date.now() - t0;
  assert.ok(ms < 2000, `tardó ${ms} ms`);
});
