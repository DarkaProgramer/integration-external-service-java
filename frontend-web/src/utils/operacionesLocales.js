/**
 * Últimas operaciones enviadas desde este navegador: {upc, fechaEnvio, folio}. Se guardan para mostrar el UPC y la
 * hora de envío en el comprobante y en el detalle del historial (igual que la app móvil, operacion_enviada.dart).
 * No contienen datos de la tarjeta ni de la referencia.
 */
const CLAVE = 'hasani.operacionesEnviadas';
const MAXIMO = 200;

function almacen() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function leer() {
  try {
    const raw = almacen()?.getItem(CLAVE);
    const lista = raw ? JSON.parse(raw) : [];
    return Array.isArray(lista) ? lista.filter((o) => o && typeof o.upc === 'string' && o.fechaEnvio) : [];
  } catch {
    return [];
  }
}

export const operacionesLocales = {
  guardar(op) {
    try {
      const lista = [op, ...leer().filter((o) => o.upc !== op.upc)].slice(0, MAXIMO);
      almacen()?.setItem(CLAVE, JSON.stringify(lista));
    } catch {
      // Si el almacenamiento falla, el comprobante en pantalla sigue mostrando el UPC.
    }
  },
  porFolio(folio) {
    if (!folio) return null;
    return leer().find((o) => o.folio === folio) ?? null;
  },
  todas: leer,
};
