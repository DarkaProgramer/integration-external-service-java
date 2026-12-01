// Mismas reglas que el backend (RegistroRequestDto, DomicilioDto, PasswordReglas) para avisar antes de enviar.
export const PATRONES = {
  letras: /^[a-zA-ZáéíóúÁÉÍÓÚñÑ ]+$/,
  letrasOpcional: /^[a-zA-ZáéíóúÁÉÍÓÚñÑ ]*$/,
  curp: /^[A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]{2}$/,
  rfc: /^[A-Z&Ñ]{3,4}\d{6}[A-V0-9]{3}$/,
  correo: /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/,
  telefono: /^\d{10}$/,
  cp: /^\d{5}$/,
  password: /^(?=.*\p{L})(?=.*\d).{8,72}$/u,
};

export const reglas = {
  requerido: (m = 'Este campo es obligatorio') => (v) => (v === undefined || v === null || String(v).trim() === '' ? m : null),
  patron: (re, m) => (v) => (v && !re.test(String(v).trim()) ? m : null),
  longitud: (min, max, m) => (v) => (v && (String(v).trim().length < min || String(v).trim().length > max) ? m : null),
  max: (max) => (v) => (v && String(v).length > max ? `Máximo ${max} caracteres` : null),
  fechaPasada: (m = 'Debe ser una fecha pasada') => (v) => (v && new Date(v) >= new Date(new Date().toDateString()) ? m : null),
  positivo: (m = 'Debe ser mayor a cero') => (v) => (v !== '' && v !== undefined && !(Number(v) > 0) ? m : null),
};

// ───────── Reglas del registro: idénticas a la app móvil (app_movil/lib/core/utils/validators.dart) ─────────

const TEXTO_LIBRE = /^[A-Za-z0-9áéíóúÁÉÍÓÚüÜñÑ .,#/()'&-]+$/;
const CON_LETRAS = /[A-Za-záéíóúÁÉÍÓÚñÑ]/;
const vacio = (v) => v === undefined || v === null || String(v).trim() === '';
const obligatorio = (campo) => (campo.startsWith('La ') ? `${campo} es obligatoria` : `${campo} es obligatorio`);

// ───────── Personas extranjeras (mismas reglas que el backend, ReglasExtranjero) ─────────
// El domicilio siempre está en México; con la nacionalidad solo cambia si la CURP y el RFC son obligatorios.
const normalizar = (s) => String(s ?? '').trim().normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const esNacionalidadMexicana = (n) => ['mexicana', 'mexicano', 'mexico'].includes(normalizar(n));
export const esPaisMexico = (p) => normalizar(p) === 'mexico';

export const validadores = {
  requerido: (campo = 'Este campo') => (x) => (vacio(x) ? obligatorio(campo) : null),
  /** Lista desplegable sin elegir. */
  opcion: () => (x) => (vacio(x) ? 'Elige una opción' : null),
  /** Nombres y apellidos: 3 a 50 letras y espacios. El segundo nombre es opcional, pero si se escribe aplica igual. */
  nombre: (campo = 'Este campo', { opcional = false } = {}) => (x) => {
    if (opcional && vacio(x)) return null;
    if (vacio(x)) return obligatorio(campo);
    const t = String(x).trim();
    if (t.length < 3) return 'Mínimo 3 caracteres';
    if (t.length > 50) return 'Máximo 50 caracteres';
    return PATRONES.letras.test(t) ? null : 'Solo letras y espacios';
  },
  /** Texto libre: mínimo `min` (3), máximo `max`, caracteres permitidos y al menos una letra. */
  texto: ({ max, min = 3, opcional = false, campo = 'Este campo' }) => (x) => {
    if (opcional && vacio(x)) return null;
    if (vacio(x)) return obligatorio(campo);
    const t = String(x).trim();
    if (t.length < min) return `Mínimo ${min} caracteres`;
    if (t.length > max) return `Máximo ${max} caracteres`;
    if (!TEXTO_LIBRE.test(t)) return 'Solo letras, números, espacios y . , # - /';
    if (!CON_LETRAS.test(t)) return 'Debe incluir letras';
    return null;
  },
  maximo: (max, { opcional = false, campo = 'Este campo' } = {}) => (x) => {
    if (opcional && vacio(x)) return null;
    if (vacio(x)) return obligatorio(campo);
    return String(x).trim().length > max ? `Máximo ${max} caracteres` : null;
  },
  curp: () => (x) => (vacio(x) ? obligatorio('La CURP') : PATRONES.curp.test(String(x).trim().toUpperCase()) ? null : 'CURP inválida (18 caracteres)'),
  rfc: () => (x) => (vacio(x) ? obligatorio('El RFC') : PATRONES.rfc.test(String(x).trim().toUpperCase()) ? null : 'RFC inválido'),
  telefono: ({ opcional = false } = {}) => (x) => {
    if (opcional && vacio(x)) return null;
    if (vacio(x)) return obligatorio('El teléfono');
    return PATRONES.telefono.test(String(x).trim()) ? null : 'Deben ser 10 dígitos';
  },
  codigoPostal: () => (x) => (vacio(x) ? obligatorio('El código postal') : PATRONES.cp.test(String(x).trim()) ? null : 'Deben ser 5 dígitos'),

  /** CURP/RFC: obligatorios para nacionalidad mexicana; para extranjeros opcionales, pero si se escriben, válidos. */
  curpSegunNacionalidad: () => (x, todo) => (!esNacionalidadMexicana(todo?.nacionalidad) && vacio(x) ? null : validadores.curp()(x)),
  rfcSegunNacionalidad: () => (x, todo) => (!esNacionalidadMexicana(todo?.nacionalidad) && vacio(x) ? null : validadores.rfc()(x)),
  /** Lugar de nacimiento: solo se pide (para calcular la CURP) a personas de nacionalidad mexicana. */
  entidadSegunNacionalidad: () => (x, todo) => (esNacionalidadMexicana(todo?.nacionalidad) && vacio(x) ? 'Elige una opción' : null),
  /** Correo del registro: formato y dominio (sin internet). La consulta MX se hace aparte al avanzar. */
  correo: (revisarFormatoDominio) => (x) => {
    if (vacio(x)) return obligatorio('El correo');
    const t = String(x).trim();
    if (t.length > 100) return 'Máximo 100 caracteres';
    if (!PATRONES.correo.test(t)) return 'Escribe un correo válido';
    return revisarFormatoDominio ? revisarFormatoDominio(t)?.mensaje ?? null : null;
  },
  /** Correo del login: solo el formato. */
  correoFormato: () => (x) => {
    if (vacio(x)) return obligatorio('El correo');
    const t = String(x).trim();
    if (t.length > 100) return 'Máximo 100 caracteres';
    return PATRONES.correo.test(t) ? null : 'Escribe un correo válido';
  },
  passwordNueva: () => (x) => (vacio(x) ? obligatorio('La contraseña') : PATRONES.password.test(x) ? null : 'De 8 a 72 caracteres, con al menos una letra y un número'),
  /** Fecha de nacimiento: entre 1900 y hace 18 años (la app móvil limita igual el calendario). */
  fechaNacimiento: (hoy = new Date()) => (x) => {
    if (vacio(x)) return 'Elige tu fecha de nacimiento';
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(x));
    if (!m) return 'Elige tu fecha de nacimiento';
    const f = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const limite = new Date(hoy.getFullYear() - 18, hoy.getMonth(), hoy.getDate());
    if (Number(m[1]) < 1900) return 'Elige una fecha a partir de 1900';
    return f > limite ? 'Debes tener al menos 18 años' : null;
  },
};

/** Fecha máxima (hace 18 años) en formato AAAA-MM-DD para el campo de fecha. */
export function fechaMaximaNacimiento(hoy = new Date()) {
  const d = new Date(hoy.getFullYear() - 18, hoy.getMonth(), hoy.getDate());
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Aplica un esquema {campo: [reglas]} y devuelve {campo: mensaje} solo con los campos con error. */
export function validar(valores, esquema) {
  const errores = {};
  for (const [campo, lista] of Object.entries(esquema)) {
    for (const regla of lista) {
      const error = regla(valores[campo], valores);
      if (error) {
        errores[campo] = error;
        break;
      }
    }
  }
  return errores;
}

/**
 * Mismas reglas que el backend (ReglaReferencia / ReglasReferencia). La regla llega en el catálogo:
 * {longitudMinima, longitudMaxima, soloDigitos, tipo, etiqueta, ejemplo, longitudesPermitidas}.
 */
export const MAXIMO_REFERENCIA = 40;

/** Quita mientras se escribe lo que la referencia no admite (letras si es numérica, espacios y símbolos) y corta al máximo. */
export function limpiarReferencia(valor, regla) {
  const max = regla?.longitudMaxima || MAXIMO_REFERENCIA;
  const filtro = regla?.soloDigitos ? /[^0-9]/g : /[^A-Za-z0-9]/g;
  return (valor || '').replace(filtro, '').slice(0, max);
}

export function validarReferencia(ref, regla) {
  const v = (ref || '').trim();
  const sujeto = regla?.etiqueta || 'La referencia';
  if (!v) return `${sujeto} es obligatoria`;
  if (v.length > MAXIMO_REFERENCIA) return `${sujeto} no puede exceder ${MAXIMO_REFERENCIA} caracteres`;
  const soloDigitos = !!regla?.soloDigitos;
  if (soloDigitos && !/^[0-9]+$/.test(v)) return `${sujeto} solo admite números (sin letras, espacios ni guiones)`;
  if (!/^[A-Za-z0-9]+$/.test(v)) return `${sujeto} solo admite letras y dígitos, sin espacios ni símbolos`;
  if (!regla) return null;
  const unidad = soloDigitos ? 'dígitos' : 'caracteres';
  const { longitudMinima: min, longitudMaxima: max, longitudesPermitidas: exactas, tipo } = regla;
  if (exactas && exactas.length) {
    if (!exactas.includes(v.length)) return `${sujeto} debe tener ${exactas.join(' o ')} ${unidad}`;
  } else if (min && max && (v.length < min || v.length > max)) {
    return min === max ? `${sujeto} debe tener exactamente ${min} ${unidad}` : `${sujeto} debe tener entre ${min} y ${max} ${unidad}`;
  }
  if ((tipo === 'CELULAR' || tipo === 'TELEFONO') && /^[01]/.test(v)) {
    return `${sujeto} no es válido: en México los números a 10 dígitos no empiezan con 0 ni con 1`;
  }
  if (tipo && tipo !== 'ALFANUMERICO' && /^(\d)\1+$/.test(v)) return `${sujeto} no es válido: no puede ser el mismo dígito repetido`;
  return null;
}

/** Texto de ayuda bajo el campo: "Solo números, 10 dígitos". */
export function ayudaReferencia(regla) {
  if (!regla) return 'Número de teléfono, contrato o referencia del recibo';
  const tipo = regla.soloDigitos ? 'Solo números' : 'Letras y números';
  const unidad = regla.soloDigitos ? 'dígitos' : 'caracteres';
  const { longitudMinima: min, longitudMaxima: max, longitudesPermitidas: exactas } = regla;
  if (exactas && exactas.length) return `${tipo}, ${exactas.join(' o ')} ${unidad}`;
  if (min && max) return `${tipo}, ${min === max ? min : `${min} a ${max}`} ${unidad}`;
  return tipo;
}

/** "El número celular" → "Número celular" para usarlo como etiqueta del campo. */
export const etiquetaReferencia = (regla) => {
  const e = regla?.etiqueta;
  if (!e) return 'Referencia';
  const sin = e.replace(/^(El|La|Los|Las) /, '');
  return sin.charAt(0).toUpperCase() + sin.slice(1);
};

/** Monto mientras se escribe: solo dígitos y un punto decimal con máximo 2 decimales ("12.345" → "12.34"). */
export function limpiarMonto(valor) {
  const limpio = (valor || '').replace(',', '.').replace(/[^0-9.]/g, '');
  const [enteros, ...resto] = limpio.split('.');
  const e = enteros.replace(/^0+(?=\d)/, '').slice(0, 7);
  return resto.length ? `${e || '0'}.${resto.join('').slice(0, 2)}` : e;
}
