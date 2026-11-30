import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularCurp, calcularRfc, digitoCurp, normalizar } from '../src/utils/identidadMx.js';

test('CURP con dígito verificador (ejemplo conocido)', () => {
  const curp = calcularCurp({
    nombres: 'Andrés Manuel', apellidoPaterno: 'López', apellidoMaterno: 'Obrador',
    fechaNacimiento: '1953-11-13', sexo: 'M', entidad: 'TC',
  });
  assert.equal(curp, 'LOOA531113HTCPBN07');
  assert.equal(digitoCurp('LOOA531113HTCPBN0'), '7');
});

test('RFC con homoclave (ejemplo del SAT)', () => {
  assert.equal(calcularRfc({ nombres: 'Emma', apellidoPaterno: 'Gómez', apellidoMaterno: 'Díaz', fechaNacimiento: '1956-12-31' }),
    'GODE561231GR8');
});

test('reglas especiales: José/María, partículas, sin materno, nacidos desde 2000 y altisonantes', () => {
  // José Luis → se usa Luis; "de la Cruz" → CRUZ
  const rfc = calcularRfc({ nombres: 'José Luis', apellidoPaterno: 'de la Cruz', apellidoMaterno: 'Pérez', fechaNacimiento: '1990-01-15' });
  assert.match(rfc, /^CUPL900115[A-Z0-9]{3}$/);
  // Sin apellido materno: primera letra y vocal del paterno + 2 letras del nombre
  assert.match(calcularRfc({ nombres: 'Ana', apellidoPaterno: 'López', apellidoMaterno: '', fechaNacimiento: '1990-05-15' }), /^LOAN900515/);
  // Nacido en 2000 o después: el carácter 17 es 'A'
  const curp2000 = calcularCurp({ nombres: 'Ana', apellidoPaterno: 'López', apellidoMaterno: 'García', fechaNacimiento: '2001-02-03', sexo: 'F', entidad: 'DF' });
  assert.equal(curp2000[16], 'A');
  assert.equal(curp2000.slice(10, 13), 'MDF');
  // Palabra altisonante: PUTO → CURP PXTO, RFC PUTX
  const datos = { nombres: 'Oscar', apellidoPaterno: 'Puente', apellidoMaterno: 'Torres', fechaNacimiento: '1980-01-01' };
  assert.ok(calcularCurp({ ...datos, sexo: 'M', entidad: 'JC' }).startsWith('PXTO'));
  assert.ok(calcularRfc(datos).startsWith('PUTX'));
});

test('faltan datos → null', () => {
  assert.equal(calcularCurp({ nombres: 'Ana', apellidoPaterno: 'López', apellidoMaterno: 'García', fechaNacimiento: '1990-01-01', sexo: 'F', entidad: 'XX' }), null);
  assert.equal(calcularRfc({ nombres: '', apellidoPaterno: 'López', apellidoMaterno: 'García', fechaNacimiento: '1990-01-01' }), null);
  // Quita acentos pero conserva la Ñ (cada algoritmo decide qué hacer con ella)
  assert.equal(normalizar('  Peña  Núñez '), 'PEÑA NUÑEZ');
});
