/**
 * Catálogo de códigos postales de SEPOMEX (el mismo que trae la app móvil). Está en public/data/cp/<prefijo>.json
 * (lo genera scripts/generar-codigos-postales.mjs) y se descarga solo el archivo del prefijo que se escribe.
 */
const cache = new Map();

async function archivo(prefijo, fetchFn) {
  if (!cache.has(prefijo)) {
    const promesa = fetchFn(`${import.meta.env?.BASE_URL ?? '/'}data/cp/${prefijo}.json`)
      .then((r) => {
        if (r.status === 404) return { cp: {} };
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        // Prefijo inexistente: el servidor del sitio puede devolver index.html (reescritura de la SPA) en vez de 404
        if (!(r.headers.get('content-type') ?? '').includes('json')) return { cp: {} };
        return r.json();
      })
      .catch((e) => {
        cache.delete(prefijo); // permite reintentar si falló la descarga
        throw e;
      });
    cache.set(prefijo, promesa);
  }
  return cache.get(prefijo);
}

export const codigosPostalesApi = {
  /** {estado, municipio, colonias} o null si el código no existe. Lanza error si no se pudo descargar. */
  async buscar(cp, fetchFn = globalThis.fetch) {
    if (!/^\d{5}$/.test(cp ?? '')) return null;
    const datos = await archivo(cp.slice(0, 2), fetchFn);
    return datos?.cp?.[cp] ?? null;
  },
};
