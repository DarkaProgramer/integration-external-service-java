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
