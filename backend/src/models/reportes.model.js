// Modelo Reportes (RF-15): lee de MySQL los datos que necesita el motor de reportes.
// El cálculo no se hace aquí: lo hace el motor en C++ (services/motorReportes.service.js).
// Filtros opcionales: categoria (inventario), estado del pedido, rango de fechas del pedido (desde / hasta)
// y estado del cyborg (estadoCyborg).
module.exports = (pool) => ({
  async datosParaReporte({ categoria, estado, desde, hasta, estadoCyborg } = {}) {
    let sqlInventario = "SELECT codigo, nombre, categoria, cantidad, minimo, ubicacion FROM inventario";
    const paramsInventario = [];
    if (categoria) {
      sqlInventario += " WHERE categoria = ?";
      paramsInventario.push(categoria);
    }
    const [inventario] = await pool.query(sqlInventario, paramsInventario);

    const where = [];
    const params = [];
    if (estado) { where.push("p.estado = ?"); params.push(estado); }
    // La base guarda la fecha en UTC; se pasa a hora de Colombia (UTC-5) para que
    // "desde" y "hasta" sean días de aquí y coincidan con la fecha que muestra la pantalla.
    const fechaLocal = "CONVERT_TZ(p.fecha, '+00:00', '-05:00')";
    if (desde) { where.push(`${fechaLocal} >= ?`); params.push(desde); }
    // hasta incluye todo ese día
    if (hasta) { where.push(`${fechaLocal} < DATE_ADD(?, INTERVAL 1 DAY)`); params.push(hasta); }
    const [pedidos] = await pool.query(
      "SELECT p.id, c.nombre AS cliente, p.estado FROM pedidos p JOIN reinos_clientes c ON c.id = p.cliente_id" +
        (where.length ? " WHERE " + where.join(" AND ") : "") +
        " ORDER BY p.id",
      params
    );

    const [cyborgs] = await pool.query(
      "SELECT id, codigo, estado FROM cyborgs" + (estadoCyborg ? " WHERE estado = ?" : ""),
      estadoCyborg ? [estadoCyborg] : []
    );
    return { inventario, pedidos, cyborgs };
  },
});
