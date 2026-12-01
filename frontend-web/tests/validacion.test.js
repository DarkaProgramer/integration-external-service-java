import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validadores as v, fechaMaximaNacimiento, validar } from '../src/utils/validacion.js';
import { erroresVisibles, primerInvalido, tocarCampos } from '../src/utils/validacionEnVivo.js';

test('validación en vivo y de uno en uno: solo el campo tocado, un mensaje por campo', () => {
  const esquema = { nombre: [v.nombre('El nombre')], apellidoPaterno: [v.nombre('El apellido paterno')], segundoNombre: [v.nombre('x', { opcional: true })] };
  const orden = Object.keys(esquema);
  let tocados = new Set();
  let valores = { nombre: '', apellidoPaterno: '', segundoNombre: '' };
  // Nada tocado: ningún campo en rojo
  assert.deepEqual(erroresVisibles(validar(valores, esquema), tocados), {});
  // "Siguiente" con todo vacío: solo el primer campo inválido
  const primero = primerInvalido(validar(valores, esquema), orden);
  assert.equal(primero, 'nombre');
  tocados = tocarCampos(tocados, [primero]);
  assert.deepEqual(erroresVisibles(validar(valores, esquema), tocados), { nombre: 'El nombre es obligatorio' });
  // Escribe "E": error en vivo; "Emma": se quita
  valores = { ...valores, nombre: 'E' };
  assert.deepEqual(erroresVisibles(validar(valores, esquema), tocados), { nombre: 'Mínimo 3 caracteres' });
  valores = { ...valores, nombre: 'Emma' };
  assert.deepEqual(erroresVisibles(validar(valores, esquema), tocados), {});
  // Siguiente otra vez: ahora el apellido paterno
  const siguiente = primerInvalido(validar(valores, esquema), orden);
  assert.equal(siguiente, 'apellidoPaterno');
  tocados = tocarCampos(tocados, [siguiente]);
  assert.deepEqual(erroresVisibles(validar(valores, esquema), tocados), { apellidoPaterno: 'El apellido paterno es obligatorio' });
  // Tocar algo ya tocado no crea un conjunto nuevo
  assert.equal(tocarCampos(tocados, ['nombre']), tocados);
});
import { revisarFormato } from '../src/utils/correoDominio.js';
import { ESTADOS_CIVILES, EMPRESAS, NACIONALIDADES, OCUPACIONES, RANGOS_INGRESO, rangoPorId } from '../src/data/catalogosRegistro.js';

test('nombres: mínimo 3, máximo 50; segundo nombre opcional pero con mínimo 3 si se escribe', () => {
  const nombre = v.nombre('El nombre');
  assert.equal(nombre('Ana'), null);
  assert.equal(nombre('Li'), 'Mínimo 3 caracteres');
  assert.equal(nombre('L'), 'Mínimo 3 caracteres');
  assert.equal(nombre(''), 'El nombre es obligatorio');
  assert.equal(nombre('A'.repeat(50)), null);
  assert.equal(nombre('A'.repeat(51)), 'Máximo 50 caracteres');
  assert.equal(nombre('Ana2'), 'Solo letras y espacios');
  const segundo = v.nombre('El segundo nombre', { opcional: true });
  assert.equal(segundo(''), null);
  assert.equal(segundo('Lu'), 'Mínimo 3 caracteres');
  assert.equal(segundo('Luis'), null);
});

test('texto libre: mínimo 3, máximo según el campo, caracteres permitidos y con letras', () => {
  const calle = v.texto({ max: 100, campo: 'La calle' });
  assert.equal(calle(''), 'La calle es obligatoria');
  assert.equal(calle('Ab'), 'Mínimo 3 caracteres');
  assert.equal(calle('Av. Juárez #12-B'), null);
  assert.equal(calle('a'.repeat(101)), 'Máximo 100 caracteres');
  assert.equal(calle('Calle <script>'), 'Solo letras, números, espacios y . , # - /');
  assert.equal(calle('12345'), 'Debe incluir letras');
  assert.equal(v.texto({ max: 60 })('Ocupación'), null);
});

test('los catálogos pasan sus propias validaciones y el ingreso se manda como número', () => {
  for (const o of OCUPACIONES) assert.equal(v.texto({ max: 60 })(o), null, o);
  for (const e of EMPRESAS) assert.equal(v.texto({ max: 80 })(e), null, e);
  for (const n of NACIONALIDADES) assert.equal(v.texto({ max: 50 })(n), null, n);
  assert.equal(ESTADOS_CIVILES.length, 5);
  assert.equal(RANGOS_INGRESO.length, 8);
  assert.equal(rangoPorId('R3').valor, 20000);
  assert.equal(rangoPorId('R8').valor, 120001);
});

test('teléfono, CP, CURP, RFC, correo y contraseña', () => {
  assert.equal(v.telefono()('5512345678'), null);
  assert.equal(v.telefono()('551234567'), 'Deben ser 10 dígitos');
  assert.equal(v.telefono({ opcional: true })(''), null);
  assert.equal(v.codigoPostal()('8600'), 'Deben ser 5 dígitos');
  assert.equal(v.curp()('LOOA531113HTCPBN07'), null);
  assert.equal(v.curp()('LOOA531113'), 'CURP inválida (18 caracteres)');
  assert.equal(v.rfc()('GODE561231GR8'), null);
  const correo = v.correo(revisarFormato);
  assert.equal(correo('ana@gmail.com'), null);
  assert.equal(correo('ana@'), 'Escribe un correo válido');
  assert.equal(correo('ana@mailinator.com'), 'No se aceptan correos temporales o desechables');
  assert.equal(v.correoFormato()('ana@mailinator.com'), null);
  assert.equal(v.passwordNueva()('abc12345'), null);
  assert.equal(v.passwordNueva()('abcdefgh'), 'De 8 a 72 caracteres, con al menos una letra y un número');
});

test('fecha de nacimiento: mayor de edad y desde 1900', () => {
  const hoy = new Date(2026, 10, 30);
  const f = v.fechaNacimiento(hoy);
  assert.equal(fechaMaximaNacimiento(hoy), '2008-11-30');
  assert.equal(f('2008-11-30'), null);
  assert.equal(f('2008-12-01'), 'Debes tener al menos 18 años');
  assert.equal(f('1899-12-31'), 'Elige una fecha a partir de 1900');
  assert.equal(f(''), 'Elige tu fecha de nacimiento');
});
