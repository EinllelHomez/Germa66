// Modelo Reinos Clientes (RF-10 y RF-11). Toda consulta SQL sobre clientes vive aquí.
const SELECT_CLIENTE = `SELECT id, nombre, representante, contacto, ubicacion, estado_cuenta FROM reinos_clientes`;

module.exports = (pool) => ({
  async listar() {
    const [rows] = await pool.query(SELECT_CLIENTE + " ORDER BY id");
    return rows;
  },

  async buscarPorId(id) {
    const [[cliente]] = await pool.query(SELECT_CLIENTE + " WHERE id = ?", [id]);
    return cliente || null;
  },

  async existeNombre(nombre) {
    const [rows] = await pool.query("SELECT id FROM reinos_clientes WHERE nombre = ?", [nombre]);
    return rows.length > 0;
  },

  async crear({ nombre, representante, contacto, ubicacion, estadoCuenta }) {
    const [info] = await pool.query(
      "INSERT INTO reinos_clientes (nombre, representante, contacto, ubicacion, estado_cuenta) VALUES (?,?,?,?,?)",
      [nombre, representante || null, contacto || null, ubicacion || null, estadoCuenta || "al_dia"]
    );
    return this.buscarPorId(info.insertId);
  },

  async actualizar(id, { representante, contacto, ubicacion, estadoCuenta }) {
    await pool.query(
      "UPDATE reinos_clientes SET representante = ?, contacto = ?, ubicacion = ?, estado_cuenta = ? WHERE id = ?",
      [representante || null, contacto || null, ubicacion || null, estadoCuenta, id]
    );
    return this.buscarPorId(id);
  },

  async tienePedidos(id) {
    const [rows] = await pool.query("SELECT id FROM pedidos WHERE cliente_id = ? LIMIT 1", [id]);
    return rows.length > 0;
  },

  async eliminar(id) {
    await pool.query("DELETE FROM reinos_clientes WHERE id = ?", [id]);
  },
});