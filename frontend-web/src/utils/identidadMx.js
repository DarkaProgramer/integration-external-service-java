/**
 * Cálculo de la CURP (RENAPO) y del RFC de persona física (SAT) a partir de los datos del registro.
 * Es el mismo algoritmo que la app móvil (app_movil/lib/core/utils/identidad_mx.dart).
 *
 * - RFC: completo (13 caracteres), con homoclave y dígito verificador del SAT.
 * - CURP: 16 primeros caracteres y dígito verificador. El carácter 17 lo asigna RENAPO para evitar duplicados;
 *   aquí se usa el valor más común ('0' si nació antes del 2000, 'A' a partir del 2000), por eso se pide al
 *   usuario compararla con su CURP oficial.
 */

/** Entidades de nacimiento (clave de dos letras de RENAPO). "NE" = nacido en el extranjero. */
export const ENTIDADES = {
  AS: 'Aguascalientes',
  BC: 'Baja California',
  BS: 'Baja California Sur',
  CC: 'Campeche',
  CL: 'Coahuila',
  CM: 'Colima',
  CS: 'Chiapas',
  CH: 'Chihuahua',
  DF: 'Ciudad de México',
  DG: 'Durango',
  GT: 'Guanajuato',
  GR: 'Guerrero',
  HG: 'Hidalgo',
  JC: 'Jalisco',
  MC: 'Estado de México',
  MN: 'Michoacán',
  MS: 'Morelos',
  NT: 'Nayarit',
  NL: 'Nuevo León',
  OC: 'Oaxaca',
  PL: 'Puebla',
  QT: 'Querétaro',
  QR: 'Quintana Roo',
  SP: 'San Luis Potosí',
  SL: 'Sinaloa',
  SR: 'Sonora',
  TC: 'Tabasco',
  TS: 'Tamaulipas',
  TL: 'Tlaxcala',
  VZ: 'Veracruz',
  YN: 'Yucatán',
  ZS: 'Zacatecas',
  NE: 'Nacido en el extranjero',
};

/** Partículas que no se toman en cuenta para las letras iniciales. */
const PARTICULAS = new Set(['DA', 'DAS', 'DE', 'DEL', 'DER', 'DI', 'DIE', 'DD', 'EL', 'LA', 'LOS', 'LAS', 'LE', 'LES',
  'MAC', 'MC', 'VAN', 'VON', 'Y']);

/** Primeros nombres que se saltan cuando hay un segundo nombre (José Luis → Luis, María Elena → Elena). */
const NOMBRES_COMUNES = new Set(['JOSE', 'J', 'J.', 'MARIA', 'MA', 'MA.', 'M', 'M.']);

/** Combinaciones altisonantes que RENAPO y el SAT sustituyen. */
const ALTISONANTES = new Set([
  'BACA', 'BAKA', 'BUEI', 'BUEY', 'CACA', 'CACO', 'CAGA', 'CAGO', 'CAKA', 'CAKO', 'COGE', 'COGI', 'COJA', 'COJE',
  'COJI', 'COJO', 'COLA', 'CULO', 'FALO', 'FETO', 'GETA', 'GUEI', 'GUEY', 'JETA', 'JOTO', 'KACA', 'KACO', 'KAGA',
  'KAGO', 'KAKA', 'KAKO', 'KOGE', 'KOGI', 'KOJA', 'KOJE', 'KOJI', 'KOJO', 'KOLA', 'KULO', 'LILO', 'LOCA', 'LOCO',
  'LOKA', 'LOKO', 'MAME', 'MAMO', 'MEAR', 'MEAS', 'MEON', 'MIAR', 'MION', 'MOCO', 'MOKO', 'MULA', 'MULO', 'NACA',
  'NACO', 'PEDA', 'PEDO', 'PENE', 'PIPI', 'PITO', 'POPO', 'PUTA', 'PUTO', 'QULO', 'RATA', 'ROBA', 'ROBE', 'ROBO',
  'RUIN', 'SENO', 'TETA', 'VACA', 'VAGA', 'VAGO', 'VAKA', 'VUEI', 'VUEY', 'WUEI', 'WUEY',
]);

const VOCALES = 'AEIOU';
const ACENTOS = { Á: 'A', É: 'E', Í: 'I', Ó: 'O', Ú: 'U', Ü: 'U', À: 'A', È: 'E', Ì: 'I', Ò: 'O', Ù: 'U' };

/** Mayúsculas, sin acentos ni diéresis; la Ñ se conserva (cada algoritmo decide qué hacer con ella). */
export function normalizar(s) {
  const up = String(s ?? '').toUpperCase().trim();
  let b = '';
  for (const ch of up) b += ACENTOS[ch] ?? ch;
  return b.replace(/[^A-ZÑ ]/g, '').replace(/ +/g, ' ').trim();
}

const palabras = (s) => normalizar(s).split(' ').filter(Boolean);

/** Apellido o nombre sin partículas (De la Cruz → CRUZ). */
function sinParticulas(s) {
  const p = palabras(s).filter((w) => !PARTICULAS.has(w));
  return p.length === 0 ? normalizar(s).replace(/ /g, '') : p.join(' ');
}

/** Nombre que se usa para las letras: si es compuesto y empieza con José o María, se usa el siguiente. */
function nombreParaClave(nombres) {
  const p = sinParticulas(nombres).split(' ').filter(Boolean);
  if (p.length > 1 && NOMBRES_COMUNES.has(p[0])) return p[1];
  return p.length === 0 ? '' : p[0];
}

function primeraVocalInterna(palabra) {
  for (let i = 1; i < palabra.length; i++) if (VOCALES.includes(palabra[i])) return palabra[i];
  return 'X';
}

function primeraConsonanteInterna(palabra) {
  for (let i = 1; i < palabra.length; i++) {
    const c = palabra[i];
    if (!VOCALES.includes(c) && c !== ' ') return c === 'Ñ' ? 'X' : c;
  }
  return 'X';
}

const dos = (n) => String(n).padStart(2, '0');

/** Acepta "AAAA-MM-DD" o un Date; devuelve {anio, mes, dia} o null. */
function partesFecha(f) {
  if (f instanceof Date && !Number.isNaN(f.getTime())) return { anio: f.getFullYear(), mes: f.getMonth() + 1, dia: f.getDate() };
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(f ?? ''));
  return m ? { anio: Number(m[1]), mes: Number(m[2]), dia: Number(m[3]) } : null;
}

const fechaClave = ({ anio, mes, dia }) => `${dos(anio % 100)}${dos(mes)}${dos(dia)}`;

/** Las 4 letras iniciales comunes a RFC y CURP (sin sustituir altisonantes). */
function letrasIniciales(paterno, materno, nombres) {
  const p = sinParticulas(paterno).split(' ')[0].replace(/Ñ/g, 'X');
  const m = sinParticulas(materno).split(' ')[0].replace(/Ñ/g, 'X');
  const n = nombreParaClave(nombres).replace(/Ñ/g, 'X');
  if (!p || !n) return '';
  if (!m) {
    // Sin apellido materno: primera letra y vocal del paterno + dos primeras letras del nombre
    return p[0] + primeraVocalInterna(p) + n.padEnd(2, 'X').slice(0, 2);
  }
  if (p.length <= 2) {
    // Apellido paterno de 1 o 2 letras: primera del paterno, primera del materno y dos del nombre
    return p[0] + m[0] + n.padEnd(2, 'X').slice(0, 2);
  }
  return p[0] + primeraVocalInterna(p) + m[0] + n[0];
}

/**
 * CURP de 18 caracteres. `sexo` es 'M' (masculino) o 'F' (femenino), como en el registro.
 * Devuelve null si faltan datos.
 */
export function calcularCurp({ nombres, apellidoPaterno, apellidoMaterno, fechaNacimiento, sexo, entidad }) {
  const f = partesFecha(fechaNacimiento);
  let letras = letrasIniciales(apellidoPaterno, apellidoMaterno, nombres);
  if (!f || letras.length !== 4 || !(entidad in ENTIDADES) || !sexo) return null;
  if (ALTISONANTES.has(letras)) letras = `${letras[0]}X${letras.slice(2)}`;
  const p = sinParticulas(apellidoPaterno).split(' ')[0];
  const m = sinParticulas(apellidoMaterno).split(' ')[0];
  const n = nombreParaClave(nombres);
  const base = letras
    + fechaClave(f)
    + (sexo === 'F' ? 'M' : 'H')
    + entidad
    + primeraConsonanteInterna(p)
    + (m ? primeraConsonanteInterna(m) : 'X')
    + primeraConsonanteInterna(n)
    + (f.anio < 2000 ? '0' : 'A');
  return base + digitoCurp(base);
}

/** Dígito verificador de la CURP (posición 18) a partir de los primeros 17 caracteres. */
export function digitoCurp(primeros17) {
  const dic = '0123456789ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';
  let suma = 0;
  for (let i = 0; i < 17; i++) {
    const v = dic.indexOf(primeros17[i]);
    suma += (v < 0 ? 0 : v) * (18 - i);
  }
  return String((10 - (suma % 10)) % 10);
}

/** RFC de persona física de 13 caracteres (con homoclave). Devuelve null si faltan datos. */
export function calcularRfc({ nombres, apellidoPaterno, apellidoMaterno, fechaNacimiento }) {
  const f = partesFecha(fechaNacimiento);
  let letras = letrasIniciales(apellidoPaterno, apellidoMaterno, nombres);
  if (!f || letras.length !== 4) return null;
  if (ALTISONANTES.has(letras)) letras = `${letras.slice(0, 3)}X`;
  const base = letras + fechaClave(f);
  const completo = `${normalizar(apellidoPaterno)} ${normalizar(apellidoMaterno)} ${normalizar(nombres)}`
    .replace(/ +/g, ' ')
    .trim();
  const conHomoclave = base + homoclave(completo);
  return conHomoclave + digitoRfc(conHomoclave);
}

/** Homoclave del SAT (2 caracteres) a partir del nombre completo "PATERNO MATERNO NOMBRE". */
export function homoclave(nombreCompleto) {
  const valor = (c) => {
    if (c === ' ') return '00';
    if (c === '&' || c === 'Ñ') return '10';
    if (c >= '0' && c <= '9') return `0${c}`;
    const code = c.charCodeAt(0);
    if (c >= 'A' && c <= 'I') return String(code - 65 + 11);
    if (c >= 'J' && c <= 'R') return String(code - 74 + 21);
    if (c >= 'S' && c <= 'Z') return String(code - 83 + 32);
    return '00';
  };
  const cadena = `0${[...nombreCompleto].map(valor).join('')}`;
  let suma = 0;
  for (let i = 0; i < cadena.length - 1; i++) {
    suma += Number(cadena.slice(i, i + 2)) * Number(cadena[i + 1]);
  }
  const tres = suma % 1000;
  const tabla = '123456789ABCDEFGHIJKLMNPQRSTUVWXYZ';
  return tabla[Math.floor(tres / 34)] + tabla[tres % 34];
}

/** Dígito verificador del RFC (posición 13) a partir de los primeros 12 caracteres. */
export function digitoRfc(primeros12) {
  const dic = '0123456789ABCDEFGHIJKLMN&OPQRSTUVWXYZ Ñ';
  // Persona física: 12 caracteres; se antepone un espacio si fueran 11 (persona moral).
  const s = primeros12.length === 11 ? ` ${primeros12}` : primeros12;
  let suma = 0;
  for (let i = 0; i < 12; i++) {
    const v = dic.indexOf(s[i]);
    suma += (v < 0 ? 0 : v) * (13 - i);
  }
  const r = suma % 11;
  if (r === 0) return '0';
  const d = 11 - r;
  return d === 10 ? 'A' : String(d);
}
