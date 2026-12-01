import { calcularCurp, calcularRfc } from './identidadMx.js';
import { esNacionalidadMexicana } from './validacion.js';
import { rangoPorId } from '../data/catalogosRegistro.js';

/**
 * Lógica del registro sin React (se prueba con node:test). Misma que la app móvil (registro_screen.dart):
 * - Nacionalidad mexicana: CURP y RFC se calculan solos mientras no se editen a mano.
 * - Otra nacionalidad: CURP y RFC son opcionales y no se calculan; si se calcularon antes se borran
 *   (los escritos a mano se conservan) y no se pide el lugar de nacimiento.
 */
export const DOMICILIO = ['calle', 'numeroExterior', 'numeroInterior', 'colonia', 'municipio', 'estado', 'codigoPostal', 'pais'];

export const nombresDe = (v) => `${v.nombre} ${v.segundoNombre}`.trim();

/** Recalcula CURP y RFC (los que no se capturaron a mano). */
export function conClaves(v, manual) {
  if (!esNacionalidadMexicana(v.nacionalidad)) {
    // Extranjero: se quitan los valores calculados y el lugar de nacimiento; lo escrito a mano se queda
    return { ...v, curp: manual.curp ? v.curp : '', rfc: manual.rfc ? v.rfc : '', entidad: '' };
  }
  if (!v.fechaNacimiento || v.nombre.trim().length < 2 || v.apellidoPaterno.trim().length < 2) return v;
  const datos = { nombres: nombresDe(v), apellidoPaterno: v.apellidoPaterno, apellidoMaterno: v.apellidoMaterno, fechaNacimiento: v.fechaNacimiento };
  const nuevo = { ...v };
  if (!manual.rfc) {
    const rfc = calcularRfc(datos);
    if (rfc) nuevo.rfc = rfc;
  }
  if (!manual.curp && v.sexo && v.entidad) {
    const curp = calcularCurp({ ...datos, sexo: v.sexo, entidad: v.entidad });
    if (curp) nuevo.curp = curp;
  }
  return nuevo;
}

/** Cuerpo de POST /api/auth/registro. Los opcionales vacíos (incluidas CURP y RFC) no se envían. */
export function armarSolicitud(v) {
  const limpio = (x) => (typeof x === 'string' ? x.trim() : x);
  const opcional = (x) => (limpio(x) ? limpio(x) : undefined);
  const clave = (x) => opcional(x)?.toUpperCase();
  const domicilio = Object.fromEntries(DOMICILIO.map((k) => [k, k === 'numeroInterior' ? opcional(v[k]) : limpio(v[k])]));
  return {
    nombre: limpio(v.nombre), segundoNombre: opcional(v.segundoNombre), apellidoPaterno: limpio(v.apellidoPaterno),
    apellidoMaterno: limpio(v.apellidoMaterno), fechaNacimiento: v.fechaNacimiento, curp: clave(v.curp),
    rfc: clave(v.rfc), sexo: v.sexo, nacionalidad: limpio(v.nacionalidad), estadoCivil: v.estadoCivil,
    correo: limpio(v.correo), telefonoMovil: limpio(v.telefonoMovil), telefonoAlternativo: opcional(v.telefonoAlternativo),
    domicilio, ocupacion: limpio(v.ocupacion), empresa: limpio(v.empresa), ingresoMensual: rangoPorId(v.rango)?.valor,
    password: v.password,
  };
}

export const LEYENDA_EXTRANJERO = 'Si eres extranjero, la CURP y el RFC son opcionales. Escríbelos solo si ya te los asignaron '
  + '(por ejemplo, si tienes residencia temporal o permanente en México); si no, déjalos vacíos.';
