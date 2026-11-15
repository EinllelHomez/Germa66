const reportesModel = require("../models/reportes.model");
const motorReportes = require("../services/motorReportes.service");
const { categoriasInventario: CATEGORIAS, estadosPedido: ESTADOS, estadosCyborg: ESTADOS_CYBORG } = require("../domain/catalogos");

// Fecha en formato AAAA-MM-DD (lo que manda un <input type="date">)
const esFecha = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

module.exports = (pool) => {
  const Reportes = reportesModel(pool);

  return {
    // GET /api/reportes?categoria=&estado=&desde=&hasta=&estadoCyborg=  (todos opcionales)
    async get(req, res) {
      const { categoria, estado, desde, hasta, estadoCyborg } = req.query;
      if (categoria && !CATEGORIAS.includes(categoria)) {
        return res.status(400).json({ error: "Categoría inválida." });
      }
      if (estado && !ESTADOS.includes(estado)) {
        return res.status(400).json({ error: "Estado de pedido inválido." });
      }
      if (estadoCyborg && !ESTADOS_CYBORG.includes(estadoCyborg)) {
        return res.status(400).json({ error: "Estado de cyborg inválido." });
      }
      if ((desde && !esFecha(desde)) || (hasta && !esFecha(hasta))) {
        return res.status(400).json({ error: "Las fechas deben tener el formato AAAA-MM-DD." });
      }
      if (desde && hasta && desde > hasta) {
        return res.status(400).json({ error: "La fecha inicial no puede ser mayor que la final." });
      }

      try {
        const datos = await Reportes.datosParaReporte({ categoria, estado, desde, hasta, estadoCyborg });
        res.json(await motorReportes.generarReporte(datos));
      } catch (e) {
        res.status(500).json({ error: e.message });
      }
    },
  };
};
