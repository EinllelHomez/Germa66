// Pruebas de Unidades Cyborg (RF-07, RF-08 y RF-09).
// Usan la base germa66_test (NUNCA la real): cada corrida la vacía y la llena con datos de prueba.
process.env.DB_NAME = 'germa66_test';
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const bcrypt = require('bcryptjs');
const { createPool } = require('../src/config/db');
const { initDatabase } = require('../database/init');
const { createApp } = require('../src/app');

let pool, server, base, admin;
let rifle; // ítem de inventario con 10 unidades para asignar a los cyborgs

async function call(method, path, body, token = admin) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const texto = await res.text();
  return { status: res.status, data: texto ? JSON.parse(texto) : null };
}

// Cantidad actual del ítem en el inventario, leída directo de la base.
async function stock(itemId) {
  const [[fila]] = await pool.query('SELECT cantidad FROM inventario WHERE id = ?', [itemId]);
  return fila.cantidad;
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
  rifle = (await call('POST', '/api/inventario',
    { codigo: 'T-ARM-10', nombre: 'Rifle de plasma', categoria: 'arma', cantidad: 10, minimo: 2 })).data;
});

after(async () => { server.close(); await pool.end(); });

test('RF-07: registrar un cyborg guarda su modelo y especificaciones', async () => {
  const { status, data } = await call('POST', '/api/cyborgs', {
    codigo: 'T-CY-01', serie: 'SERIE-001', nombre: 'Unidad Alfa',
    modelo: 'Germa MK-II', especificaciones: 'Blindaje reforzado', estado: 'activo',
  });
  assert.strictEqual(status, 201);
  assert.strictEqual(data.modelo, 'Germa MK-II');
  assert.strictEqual(data.especificaciones, 'Blindaje reforzado');
});

test('RF-07: código o serie repetidos se rechazan con 409', async () => {
  const codigo = await call('POST', '/api/cyborgs', { codigo: 'T-CY-01', serie: 'OTRA-SERIE' });
  assert.strictEqual(codigo.status, 409);
  const serie = await call('POST', '/api/cyborgs', { codigo: 'T-CY-99', serie: 'SERIE-001' });
  assert.strictEqual(serie.status, 409);
});

test('RF-07: actualizar el modelo de un cyborg', async () => {
  const creado = await call('POST', '/api/cyborgs', { codigo: 'T-CY-02', serie: 'SERIE-002', modelo: 'MK-I' });
  const editado = await call('PATCH', `/api/cyborgs/${creado.data.id}`, { modelo: 'MK-III', estado: 'en_mantenimiento' });
  assert.strictEqual(editado.status, 200);
  assert.strictEqual(editado.data.modelo, 'MK-III');
  assert.strictEqual(editado.data.estado, 'en_mantenimiento');
});

test('RF-08 y RF-09: asignar equipamiento lo guarda y descuenta el stock', async () => {
  const cy = await call('POST', '/api/cyborgs', { codigo: 'T-CY-03', serie: 'SERIE-003' });
  const antes = await stock(rifle.id);
  const r = await call('POST', `/api/cyborgs/${cy.data.id}/equipamiento`, { itemId: rifle.id, cantidad: 3 });
  assert.strictEqual(r.status, 201);
  assert.strictEqual(r.data.length, 1);
  assert.strictEqual(await stock(rifle.id), antes - 3);
});

test('RF-08: si no alcanza el stock responde 400 y el inventario no cambia', async () => {
  const cy = await call('POST', '/api/cyborgs', { codigo: 'T-CY-04', serie: 'SERIE-004' });
  const antes = await stock(rifle.id);
  const r = await call('POST', `/api/cyborgs/${cy.data.id}/equipamiento`, { itemId: rifle.id, cantidad: 999 });
  assert.strictEqual(r.status, 400);
  assert.strictEqual(await stock(rifle.id), antes);
  const equipo = await call('GET', `/api/cyborgs/${cy.data.id}/equipamiento`);
  assert.strictEqual(equipo.data.length, 0);
});

test('RF-09: quitar el equipamiento devuelve las unidades al inventario', async () => {
  const cy = await call('POST', '/api/cyborgs', { codigo: 'T-CY-05', serie: 'SERIE-005' });
  const antes = await stock(rifle.id);
  const asignado = await call('POST', `/api/cyborgs/${cy.data.id}/equipamiento`, { itemId: rifle.id, cantidad: 2 });
  assert.strictEqual(await stock(rifle.id), antes - 2);

  const quitar = await call('DELETE', `/api/cyborgs/${cy.data.id}/equipamiento/${asignado.data[0].id}`);
  assert.strictEqual(quitar.status, 204);
  assert.strictEqual(await stock(rifle.id), antes);
});

test('Eliminar un cyborg devuelve su equipamiento al inventario', async () => {
  const cy = await call('POST', '/api/cyborgs', { codigo: 'T-CY-06', serie: 'SERIE-006' });
  const antes = await stock(rifle.id);
  await call('POST', `/api/cyborgs/${cy.data.id}/equipamiento`, { itemId: rifle.id, cantidad: 1 });
  const borrar = await call('DELETE', `/api/cyborgs/${cy.data.id}`);
  assert.strictEqual(borrar.status, 204);
  assert.strictEqual(await stock(rifle.id), antes);
});
