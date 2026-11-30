/**
 * Genera public/data/cp/<2 primeros dígitos>.json a partir del mismo catálogo de SEPOMEX que usa la app móvil
 * (app_movil/assets/data/codigos_postales.json.gz). Cada archivo tiene la forma
 *   { "cp": { "01000": { "estado": "...", "municipio": "...", "colonias": ["...", ...] }, ... } }
 * La web descarga solo el archivo del prefijo que escribe el usuario (unos KB), sin API externa.
 *
 * Uso (desde frontend-web):  npm run datos:cp
 *   o: node scripts/generar-codigos-postales.mjs [origen.json.gz] [carpeta-destino]
 */
import { gunzipSync } from 'node:zlib';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const origen = resolve(process.argv[2] ?? join(aqui, '../../app_movil/assets/data/codigos_postales.json.gz'));
const destino = resolve(process.argv[3] ?? join(aqui, '../public/data/cp'));

const { estados, municipios, cp } = JSON.parse(gunzipSync(readFileSync(origen)).toString('utf8'));
const porPrefijo = new Map();
for (const [codigo, [e, m, colonias]] of Object.entries(cp)) {
  if (!/^\d{5}$/.test(codigo)) continue;
  const prefijo = codigo.slice(0, 2);
  if (!porPrefijo.has(prefijo)) porPrefijo.set(prefijo, {});
  porPrefijo.get(prefijo)[codigo] = {
    estado: estados[e],
    municipio: municipios[m],
    colonias: [...colonias].sort((a, b) => a.localeCompare(b, 'es')),
  };
}

mkdirSync(destino, { recursive: true });
for (const f of readdirSync(destino)) if (/^\d{2}\.json$/.test(f)) rmSync(join(destino, f));
let total = 0;
for (const [prefijo, tabla] of [...porPrefijo].sort()) {
  const ordenada = Object.fromEntries(Object.entries(tabla).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(join(destino, `${prefijo}.json`), JSON.stringify({ cp: ordenada }));
  total += Object.keys(tabla).length;
}
console.log(`Listo: ${total} códigos postales en ${porPrefijo.size} archivos (${destino}).`);
