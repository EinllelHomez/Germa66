// Pruebas de Consultas y Reportes con el motor C++ (RF-15 y RNF-04).
// El backend exporta los datos a CSV, ejecuta el motor C++ y devuelve su resultado.
// En Windows usa cpp/Reportes.exe; en Linux, cpp/reportes (compilado con g++).
// Usan la base germa66_test (NUNCA la real): cada corrida la vacía y la llena con datos de prueba.
process.env.DB_NAME = 'germa66_test';
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const bcrypt = require('bcryptjs');
const { createPool } = require('../src/config/db');
const { initDatabase } = require('../database/init');
const { createApp } = require('../src/app');

let pool, server, base, admin;
let reporte; // resultado del motor C++, se pide una sola vez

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
  for (const t of ['auditoria_seguridad', 'pedido_items', 'pedidos', 'cyborg_equipamiento', 'cyborgs', 'inventario', 'reinos_clientes', 'usuarios']) {
    await pool.query(`DELETE FROM ${t}`);
  }
  const [[rol]] = await pool.query("SELECT id FROM roles WHERE nombre='Administrador'");
  await pool.query('INSERT INTO usuarios (nombre,email,clave_hash,rol_id) VALUES (?,?,?,?)',
    ['Admin', 'admin@test.com', await bcrypt.hash('Admin123*', 4), rol.id]);
  server = createApp(pool).listen(0);
  base = `http://localhost:${server.address().port}`;
  admin = (await call('POST', '/api/auth/login', { email: 'admin@test.com', password: 'Admin123*' }, null)).data.token;

  // Datos conocidos para comprobar las cuentas del motor:
  // armas = 8 + 1 = 9, raid suits = 6, artefactos = 4  -> total 19 unidades.
  // Bajo mínimo: T-ARM-31 (1 <= 3) y T-ART-31 (4 <= 4). El más crítico es T-ARM-31 (le faltan 2).
  const items = [
    { codigo: 'T-ARM-30', nombre: 'Lanzacohetes', categoria: 'arma', cantidad: 8, minimo: 2, ubicacion: 'Bodega A' },
    { codigo: 'T-ARM-31', nombre: 'Escopeta', categoria: 'arma', cantidad: 1, minimo: 3, ubicacion: 'Bodega A' },
    { codigo: 'T-RS-30', nombre: 'Raid Suit Sora', categoria: 'raid_suit', cantidad: 6, minimo: 1, ubicacion: 'Hangar' },
    // Sin ubicación a propósito: antes del arreglo, el motor C++ saltaba estos ítems.
    { codigo: 'T-ART-31', nombre: 'Den-den portátil', categoria: 'artefacto', cantidad: 4, minimo: 4 },
  ];
  for (const it of items) await call('POST', '/api/inventario', it);

  await call('POST', '/api/cyborgs', { codigo: 'T-CY-30', serie: 'S-30', estado: 'activo' });
  await call('POST', '/api/cyborgs', { codigo: 'T-CY-31', serie: 'S-31', estado: 'activo' });
  await call('POST', '/api/cyborgs', { codigo: 'T-CY-32', serie: 'S-32', estado: 'en_mantenimiento' });

  const reino = await call('POST', '/api/clientes', { nombre: 'Reino de Reportes' });
  await call('POST', '/api/pedidos', { clienteId: reino.data.id });
  await call('POST', '/api/pedidos', { clienteId: reino.data.id });
});

after(async () => { server.close(); await pool.end(); });

test('RF-15: el motor C++ genera el reporte (200)', async () => {
  const t0 = Date.now();
  const r = await call('GET', '/api/reportes');
  const ms = Date.now() - t0;
  assert.strictEqual(r.status, 200,
    'El reporte falló: ' + JSON.stringify(r.data) + ' (¿está compilado el motor C++ en la carpeta cpp/?)');
  reporte = r.data;
  // RNF-04: la consulta, incluido el motor C++, responde en menos de 2 segundos.
  assert.ok(ms < 2000, `tardó ${ms} ms`);
});

test('RF-15: suma correctamente el stock por categoría y el total', () => {
  assert.ok(reporte, 'no hay reporte (falló la prueba anterior)');
  assert.deepStrictEqual(reporte.stockPorCategoria, { arma: 9, artefacto: 4, raid_suit: 6 });
  assert.strictEqual(reporte.totalUnidadesInventario, 19);
});

test('RF-15: incluye un ítem aunque no tenga ubicación', () => {
  assert.ok(reporte, 'no hay reporte (falló la prueba anterior)');
  assert.strictEqual(reporte.stockPorCategoria.artefacto, 4);
});

test('RF-06 en el reporte: lista los ítems bajo mínimo y el más crítico', () => {
  assert.ok(reporte, 'no hay reporte (falló la prueba anterior)');
  const codigos = reporte.itemsBajoMinimo.map((i) => i.id).sort();
  assert.deepStrictEqual(codigos, ['T-ARM-31', 'T-ART-31']);
  assert.strictEqual(reporte.itemCritico.id, 'T-ARM-31');
});

test('RF-15: cuenta los cyborgs y los pedidos por estado', () => {
  assert.ok(reporte, 'no hay reporte (falló la prueba anterior)');
  assert.deepStrictEqual(reporte.cyborgsPorEstado, { activo: 2, en_mantenimiento: 1 });
  assert.deepStrictEqual(reporte.pedidosPorEstado, { pendiente: 2 });
});

test('RF-15: filtrar por categoría solo cuenta los ítems de esa categoría', async () => {
  const { status, data } = await call('GET', '/api/reportes?categoria=arma');
  assert.strictEqual(status, 200);
  assert.deepStrictEqual(data.stockPorCategoria, { arma: 9 });
  assert.strictEqual(data.totalUnidadesInventario, 9);
  assert.deepStrictEqual(data.itemsBajoMinimo.map((i) => i.id), ['T-ARM-31']);
});

test('RF-15: filtrar pedidos por estado y por rango de fechas', async () => {
  const despachados = await call('GET', '/api/reportes?estado=despachado');
  assert.strictEqual(despachados.status, 200);
  assert.deepStrictEqual(despachados.data.pedidosPorEstado, {});

  const enRango = await call('GET', '/api/reportes?desde=2000-01-01&hasta=2999-12-31');
  assert.deepStrictEqual(enRango.data.pedidosPorEstado, { pendiente: 2 });

  const futuro = await call('GET', '/api/reportes?desde=2999-01-01');
  assert.deepStrictEqual(futuro.data.pedidosPorEstado, {});
});

test('RF-15: filtrar por estado del cyborg solo cuenta los de ese estado', async () => {
  const { status, data } = await call('GET', '/api/reportes?estadoCyborg=activo');
  assert.strictEqual(status, 200);
  assert.deepStrictEqual(data.cyborgsPorEstado, { activo: 2 });
});

test('RF-15: filtros inválidos se rechazan con 400', async () => {
  assert.strictEqual((await call('GET', '/api/reportes?categoria=nave')).status, 400);
  assert.strictEqual((await call('GET', '/api/reportes?estado=entregado')).status, 400);
  assert.strictEqual((await call('GET', '/api/reportes?estadoCyborg=volando')).status, 400);
  assert.strictEqual((await call('GET', '/api/reportes?desde=14/11/2026')).status, 400);
  assert.strictEqual((await call('GET', '/api/reportes?desde=2026-12-01&hasta=2026-11-01')).status, 400);
});

test('Sin iniciar sesión no se puede pedir el reporte (401)', async () => {
  const { status } = await call('GET', '/api/reportes', null, null);
  assert.strictEqual(status, 401);
});
