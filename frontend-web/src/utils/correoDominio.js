/**
 * Revisa que el dominio de un correo exista y pueda recibir correos. Mismas reglas que la app móvil
 * (app_movil/lib/core/utils/correo_dominio.dart):
 * 1. Formato: dominio con al menos un punto, etiquetas válidas y extensión (TLD) de letras.
 * 2. Errores de dedo en los dominios más usados (gmial.com, hotmal.com, outlok.com…).
 * 3. Dominios de correo temporal o desechable.
 * 4. Consulta DNS (DNS sobre HTTPS) del registro MX: si el dominio no existe o no recibe correo, se rechaza.
 *    Si no hay internet para consultar, no se bloquea (el backend vuelve a validar el formato).
 */

const ETIQUETA = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const TLD = /^[a-z]{2,24}$/;
const DNS = 'https://cloudflare-dns.com/dns-query';

/** Dominios conocidos, para sugerir la corrección de errores de dedo. */
export const CONOCIDOS = [
  'gmail.com', 'hotmail.com', 'outlook.com', 'outlook.es', 'live.com', 'live.com.mx', 'hotmail.es',
  'yahoo.com', 'yahoo.com.mx', 'icloud.com', 'me.com', 'msn.com', 'prodigy.net.mx', 'proton.me',
  'protonmail.com', 'aol.com', 'zoho.com',
];

const DESECHABLES = new Set([
  'mailinator.com', 'yopmail.com', 'guerrillamail.com', '10minutemail.com', 'tempmail.com', 'temp-mail.org',
  'trashmail.com', 'sharklasers.com', 'getnada.com', 'dispostable.com', 'maildrop.cc', 'throwawaymail.com',
  'fakeinbox.com', 'mintemail.com', 'emailondeck.com', 'mohmal.com',
]);

const ok = (verificado = true) => ({ valido: true, mensaje: null, verificado });
const error = (mensaje) => ({ valido: false, mensaje, verificado: false });

export function dominioDe(correo) {
  const c = String(correo ?? '');
  const i = c.lastIndexOf('@');
  if (i <= 0 || i === c.length - 1) return null;
  return c.slice(i + 1).trim().toLowerCase();
}

/** Revisión que no necesita internet: formato del dominio y desechables. Devuelve null si pasa. */
export function revisarFormato(correo) {
  const dominio = dominioDe(correo);
  if (dominio == null) return error('Escribe un correo válido');
  const partes = dominio.split('.');
  if (partes.length < 2 || partes.some((p) => !ETIQUETA.test(p)) || !TLD.test(partes[partes.length - 1])) {
    return error('El dominio del correo no es válido (ejemplo: nombre@gmail.com)');
  }
  if (DESECHABLES.has(dominio)) return error('No se aceptan correos temporales o desechables');
  return null;
}

function distancia(a, b) {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

function masParecido(dominio) {
  let mejor = null;
  let menor = 3;
  for (const c of CONOCIDOS) {
    const d = distancia(dominio, c);
    if (d > 0 && d < menor) {
      menor = d;
      mejor = c;
    }
  }
  // Solo se sugiere si la diferencia es de 1 o 2 letras
  return menor <= 2 ? mejor : null;
}

/** Corrección sugerida si el dominio se parece mucho a uno conocido (gmial.com → gmail.com). No bloquea. */
export function sugerir(correo) {
  const dominio = dominioDe(correo);
  if (dominio == null || CONOCIDOS.includes(dominio)) return null;
  const parecido = masParecido(dominio);
  if (!parecido) return null;
  return `${correo.slice(0, correo.lastIndexOf('@'))}@${parecido}`;
}

const cache = new Map();

/**
 * Revisión completa: formato y luego el registro MX en DNS. `fetchFn` se puede cambiar en las pruebas.
 * @returns {Promise<{valido:boolean, mensaje:string|null, verificado:boolean}>}
 */
export async function revisarCorreo(correo, { fetchFn = globalThis.fetch, timeoutMs = 6000 } = {}) {
  const formato = revisarFormato(correo);
  if (formato) return formato;
  const dominio = dominioDe(correo);
  if (CONOCIDOS.includes(dominio)) return ok();
  if (cache.has(dominio)) return cache.get(dominio);
  const control = typeof AbortController === 'function' ? new AbortController() : null;
  const reloj = control ? setTimeout(() => control.abort(), timeoutMs) : null;
  try {
    const url = `${DNS}?name=${encodeURIComponent(dominio)}&type=MX`;
    const r = await fetchFn(url, { headers: { accept: 'application/dns-json' }, signal: control?.signal });
    if (!r.ok) return ok(false);
    const j = await r.json();
    const answers = Array.isArray(j.Answer) ? j.Answer : [];
    let res;
    if (j.Status === 3) {
      res = error(`El dominio "${dominio}" no existe. Revisa tu correo.`);
    } else if (j.Status === 0 && answers.some((a) => a && a.type === 15)) {
      res = ok();
    } else if (j.Status === 0) {
      res = error(`El dominio "${dominio}" no recibe correos. Usa otro correo.`);
    } else {
      return ok(false);
    }
    cache.set(dominio, res);
    return res;
  } catch {
    // Sin red o DNS caído: no se bloquea, el formato ya se revisó.
    return ok(false);
  } finally {
    if (reloj) clearTimeout(reloj);
  }
}
