import { test } from 'node:test';
import assert from 'node:assert/strict';
import { digitoVerificadorUpc, esUpcValido, generarUpc, horaLocalIso } from '../src/utils/upc.js';
import { esPagoNoProcesado, explicar, falloDesdeError, falloDesdePago, leyenda, mostrarMotivo } from '../src/utils/comprobanteFallo.js';
import { TEXTO_SOPORTE, mailtoSoporte, telSoporte } from '../src/config/soporte.js';
import { revisarCorreo, sugerir } from '../src/utils/correoDominio.js';
import { codigosPostalesApi } from '../src/api/codigosPostalesApi.js';

const PRODUCTO = { nombre: 'Telcel $100', servicio: 'Telcel', categoria: 'Recargas' };

test('UPC de 12 dígitos con dígito verificador y hora local con zona', () => {
  assert.equal(digitoVerificadorUpc('03600029145'), '2'); // UPC-A de ejemplo: 036000291452
  for (let i = 0; i < 50; i++) assert.ok(esUpcValido(generarUpc()));
  assert.equal(esUpcValido('036000291453'), false);
  assert.match(horaLocalIso(new Date(2026, 10, 27, 18, 5, 12)), /^2026-11-27T18:05:12[+-]\d{2}:\d{2}$/);
});

test('código -1: origen no válido, con UPC, fecha y leyenda del producto', () => {
  const envio = { upc: '036000291452', fechaEnvio: '2026-11-27T18:05:12-06:00' };
  const f = falloDesdePago({ folio: 'f1', resultado: 'RECHAZADO', codigoError: '-1', mensaje: 'Rechazado', referencia: '******5678', monto: 100 },
    { envio, producto: PRODUCTO });
  assert.equal(f.codigoError, '-1');
  assert.equal(f.motivo, 'Origen no válido');
  assert.match(f.explicacion, /No se hizo ningún cargo/);
  assert.equal(f.autorizacion, null);
  assert.equal(f.upc, envio.upc);
  assert.match(f.leyenda, /Recarga de tiempo aire Telcel/);
  assert.match(leyenda({ servicio: 'CFE' }), /CFE/);
});

test('rechazo sin código: un solo mensaje, sin repetir el del servicio; autorización bancaria aparte', () => {
  const mensaje = 'El proveedor rechazó el pago; el monto fue devuelto a su cuenta';
  const f = falloDesdePago({ folio: 'f2', resultado: 'RECHAZADO', mensaje, monto: 100, autorizacion: '880094', servicio: 'Telcel' });
  assert.equal(f.explicacion, 'El proveedor rechazó el pago y no se aplicó. Si se hizo un cargo a tu tarjeta, ya se te devolvió.');
  assert.equal(f.explicacion.includes(mensaje), false);
  assert.equal(f.motivo, mensaje);
  assert.equal(mostrarMotivo(f), true);
  assert.equal(f.autorizacion, null);
  assert.equal(f.autorizacionBancaria, '880094');
  assert.equal(explicar({ status: 422, mensaje: 'x' }), 'El servicio rechazó la operación y no se hizo ningún cargo.');
  // Sin código ni mensaje: motivo genérico distinto del mensaje principal
  assert.equal(falloDesdePago({ folio: 'f3', resultado: 'RECHAZADO' }).motivo, 'Rechazado por el proveedor');
});

test('contacto de atención a clientes con el UPC en el asunto', () => {
  assert.match(TEXTO_SOPORTE, /atencionaclientes@hasanipagos\.mx/);
  assert.match(TEXTO_SOPORTE, /800 123 4567/);
  assert.match(TEXTO_SOPORTE, /Lunes a viernes, de 9:00 a 18:00\. Ten a la mano tu UPC\./);
  const m = mailtoSoporte({ upc: '036000291452' });
  assert.ok(m.startsWith('mailto:atencionaclientes@hasanipagos.mx?subject='));
  assert.match(decodeURIComponent(m), /subject=Pago no procesado - UPC 036000291452/);
  assert.equal(telSoporte(), 'tel:8001234567');
});

test('error sin folio (servicio caído) explica el motivo; 400/401/404 y red no muestran comprobante', () => {
  const error = { status: 503, message: 'El servicio no está disponible', esDeRed: false, cuerpo: {} };
  const f = falloDesdeError(error, { producto: PRODUCTO, referenciaEnmascarada: '******5678', monto: 100, envio: null });
  assert.equal(f.codigoError, 'HTTP 503');
  assert.match(f.explicacion, /no está disponible/);
  assert.equal(esPagoNoProcesado(error), true);
  assert.equal(esPagoNoProcesado({ status: 409, esDeRed: false }), true);
  for (const status of [400, 401, 404]) assert.equal(esPagoNoProcesado({ status, esDeRed: false }), false);
  assert.equal(esPagoNoProcesado({ status: 0, esDeRed: true }), false);
  assert.match(explicar({ status: 409 }), /historial/);
});

test('correo: sugerencia de dominio y consulta MX', async () => {
  assert.equal(sugerir('ana@gmial.com'), 'ana@gmail.com');
  assert.equal(sugerir('ana@gmail.com'), null);
  const respuesta = (cuerpo) => async () => ({ ok: true, json: async () => cuerpo });
  assert.equal((await revisarCorreo('a@noexiste-xyz.mx', { fetchFn: respuesta({ Status: 3 }) })).valido, false);
  assert.equal((await revisarCorreo('a@sinmx-xyz.mx', { fetchFn: respuesta({ Status: 0, Answer: [{ type: 1 }] }) })).mensaje,
    'El dominio "sinmx-xyz.mx" no recibe correos. Usa otro correo.');
  assert.equal((await revisarCorreo('a@empresa-xyz.mx', { fetchFn: respuesta({ Status: 0, Answer: [{ type: 15 }] }) })).valido, true);
  // Sin internet no bloquea
  const caida = await revisarCorreo('a@otra-xyz.mx', { fetchFn: async () => { throw new Error('offline'); } });
  assert.deepEqual([caida.valido, caida.verificado], [true, false]);
});

test('código postal: estado, municipio y colonias desde el archivo del prefijo', async () => {
  const archivo = { cp: { 86000: { estado: 'Tabasco', municipio: 'Centro', colonias: ['Villahermosa Centro'] } } };
  const fetchFn = async () => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => archivo });
  assert.deepEqual(await codigosPostalesApi.buscar('86000', fetchFn), archivo.cp[86000]);
  assert.equal(await codigosPostalesApi.buscar('86999', fetchFn), null);
  assert.equal(await codigosPostalesApi.buscar('860', fetchFn), null);
});
