import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esNacionalidadMexicana, validadores as v, validar } from '../src/utils/validacion.js';
import { armarSolicitud, conClaves } from '../src/utils/registro.js';

// Extranjero que vive en México (el domicilio siempre es de México)
const BASE = {
  nombre: 'John', segundoNombre: '', apellidoPaterno: 'Smith', apellidoMaterno: 'Brown', fechaNacimiento: '1988-03-10',
  sexo: 'M', entidad: '', curp: '', rfc: '', nacionalidad: 'Estadounidense', estadoCivil: 'Soltero', correo: 'john@gmail.com',
  telefonoMovil: '3312345678', telefonoAlternativo: '', pais: 'México', codigoPostal: '44100', estado: 'Jalisco',
  municipio: 'Guadalajara', colonia: 'Centro', calle: 'Avenida Vallarta', numeroExterior: '100', numeroInterior: '',
  ocupacion: 'Docente', empresa: 'Hasani', rango: 'R3', password: 'Segura123', password2: 'Segura123',
};
const ESQUEMA = {
  entidad: [v.entidadSegunNacionalidad()],
  curp: [v.curpSegunNacionalidad()],
  rfc: [v.rfcSegunNacionalidad()],
  codigoPostal: [v.codigoPostal()],
};

test('la nacionalidad se reconoce sin importar acentos ni mayúsculas', () => {
  assert.ok(esNacionalidadMexicana(' mexicana ') && esNacionalidadMexicana('Mexicano'));
  assert.ok(!esNacionalidadMexicana('Estadounidense'));
});

test('extranjero que vive en México: CURP/RFC opcionales, sin lugar de nacimiento, CP mexicano de 5 dígitos', () => {
  assert.deepEqual(validar(BASE, ESQUEMA), {});
  assert.equal(validar({ ...BASE, codigoPostal: '4410' }, ESQUEMA).codigoPostal, 'Deben ser 5 dígitos');
  // Si escribe una CURP, debe ser válida
  assert.equal(validar({ ...BASE, curp: 'NOVALIDA' }, ESQUEMA).curp, 'CURP inválida (18 caracteres)');
  // El cuerpo no lleva curp ni rfc, y el país es México
  const cuerpo = armarSolicitud(BASE);
  assert.equal(JSON.stringify(cuerpo).includes('"curp"'), false);
  assert.equal(JSON.stringify(cuerpo).includes('"rfc"'), false);
  assert.equal(cuerpo.domicilio.pais, 'México');
  assert.equal(cuerpo.domicilio.codigoPostal, '44100');
});

test('mexicano: CURP, RFC y lugar de nacimiento obligatorios', () => {
  const errs = validar({ ...BASE, nacionalidad: 'Mexicana' }, ESQUEMA);
  assert.equal(errs.entidad, 'Elige una opción');
  assert.equal(errs.curp, 'La CURP es obligatoria');
  assert.equal(errs.rfc, 'El RFC es obligatorio');
});

test('al cambiar a nacionalidad extranjera se borran CURP/RFC calculados y se conservan los escritos a mano', () => {
  const mexicano = conClaves({ ...BASE, nombre: 'Emma', apellidoPaterno: 'Gómez', apellidoMaterno: 'Díaz', fechaNacimiento: '1956-12-31',
    sexo: 'F', entidad: 'JC', nacionalidad: 'Mexicana' }, { curp: false, rfc: false });
  assert.equal(mexicano.rfc, 'GODE561231GR8');
  assert.equal(mexicano.curp.length, 18);
  const extranjero = conClaves({ ...mexicano, nacionalidad: 'Estadounidense' }, { curp: false, rfc: false });
  assert.deepEqual([extranjero.curp, extranjero.rfc, extranjero.entidad], ['', '', '']);
  const conManual = conClaves({ ...mexicano, nacionalidad: 'Estadounidense', rfc: 'GODE561231AB1' }, { curp: false, rfc: true });
  assert.equal(conManual.rfc, 'GODE561231AB1');
  // Extranjero: no se calcula nada aunque tenga todos los datos
  assert.equal(conClaves({ ...BASE, sexo: 'M', entidad: 'JC' }, { curp: false, rfc: false }).rfc, '');
});
