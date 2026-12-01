import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:hasani_pagos/core/config/soporte.dart';
import 'package:hasani_pagos/core/network/api_exception.dart';
import 'package:hasani_pagos/core/utils/comprobante_pdf.dart';
import 'package:hasani_pagos/core/utils/correo_dominio.dart';
import 'package:hasani_pagos/core/utils/extranjero.dart';
import 'package:hasani_pagos/core/utils/identidad_mx.dart';
import 'package:hasani_pagos/core/utils/upc.dart';
import 'package:hasani_pagos/core/utils/validators.dart';
import 'package:hasani_pagos/data/catalogos_registro.dart';
import 'package:hasani_pagos/data/models/comprobante_fallo.dart';
import 'package:hasani_pagos/data/models/operacion_enviada.dart';
import 'package:hasani_pagos/data/models/pago.dart';
import 'package:hasani_pagos/data/models/producto.dart';
import 'package:hasani_pagos/data/models/registro.dart';
import 'package:hasani_pagos/data/repositories/codigos_postales_repository.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:intl/date_symbol_data_local.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(() => initializeDateFormatting('es_MX'));

  group('CURP y RFC calculados', () {
    test('CURP con dígito verificador', () {
      expect(
          IdentidadMx.curp(
              nombres: 'Andrés Manuel',
              apellidoPaterno: 'López',
              apellidoMaterno: 'Obrador',
              fechaNacimiento: DateTime(1953, 11, 13),
              sexo: 'M',
              entidad: 'TC'),
          'LOOA531113HTCPBN07');
    });

    test('RFC con homoclave (ejemplo del SAT)', () {
      expect(
          IdentidadMx.rfc(
              nombres: 'Emma', apellidoPaterno: 'Gómez', apellidoMaterno: 'Díaz', fechaNacimiento: DateTime(1956, 12, 31)),
          'GODE561231GR8');
    });

    test('reglas especiales: José/María, partículas y palabras altisonantes', () {
      final rfc = IdentidadMx.rfc(
          nombres: 'María Luisa',
          apellidoPaterno: 'de la Cruz',
          apellidoMaterno: 'Pérez',
          fechaNacimiento: DateTime(1990, 1, 2))!;
      expect(rfc.substring(0, 10), 'CUPL900102');
      final curp = IdentidadMx.curp(
          nombres: 'Ana',
          apellidoPaterno: 'Pueyo',
          apellidoMaterno: 'Torres',
          fechaNacimiento: DateTime(2001, 3, 4),
          sexo: 'F',
          entidad: 'JC')!;
      expect(curp.substring(0, 4), 'PXTA'); // PUTA → PXTA
      expect(curp[16], 'A'); // nacidos desde el 2000
      expect(Validators.curp(curp), isNull);
    });
  });

  group('Validaciones de texto libre', () {
    test('mínimo 3 y máximo según el campo', () {
      expect(Validators.texto('TI', max: 80), 'Mínimo 3 caracteres');
      expect(Validators.texto('CFE', max: 80), isNull);
      expect(Validators.texto('a' * 81, max: 80), 'Máximo 80 caracteres');
      expect(Validators.texto('<script>', max: 80), isNotNull);
      expect(Validators.texto('123', max: 80), 'Debe incluir letras');
    });

    test('nombres: mínimo 3, máximo 50; segundo nombre opcional pero con mínimo 3 si se escribe', () {
      expect(Validators.name('Ana', campo: 'El nombre'), isNull);
      expect(Validators.name('Li', campo: 'El nombre'), 'Mínimo 3 caracteres');
      expect(Validators.name('L', campo: 'El nombre'), isNotNull);
      expect(Validators.name('A' * 50, campo: 'El nombre'), isNull);
      expect(Validators.name('A' * 51, campo: 'El nombre'), isNotNull);
      expect(Validators.name('', optional: true), isNull);
      expect(Validators.name('Lu', optional: true), 'Mínimo 3 caracteres');
      expect(Validators.name('Luis', optional: true), isNull);
    });

    test('los catálogos pasan sus propias validaciones', () {
      for (final o in CatalogosRegistro.ocupaciones) {
        expect(Validators.texto(o, max: 60), isNull, reason: o);
      }
      for (final e in CatalogosRegistro.empresas) {
        expect(Validators.texto(e, max: 80), isNull, reason: e);
      }
    });

    test('el ingreso mensual se manda como número del rango', () {
      final r = RangoIngreso.porId('R3')!;
      final json = RegistroData(
        nombre: 'Ana', apellidoPaterno: 'López', apellidoMaterno: 'García', fechaNacimiento: DateTime(1990, 5, 15),
        curp: 'LOGA900515MJCPRN03', rfc: 'LOGA900515AB1', sexo: 'F', nacionalidad: 'Mexicana', estadoCivil: 'Soltero',
        correo: 'ana@gmail.com', telefonoMovil: '3312345678', calle: 'Reforma', numeroExterior: '10', colonia: 'Centro',
        municipio: 'Guadalajara', estado: 'Jalisco', codigoPostal: '44100', pais: 'México', ocupacion: 'Ingeniero(a)',
        empresa: 'Hasani', ingresoMensual: r.valor, password: 'abc12345',
      ).toJson({'tipo': 'MOVIL'});
      expect(json['ingresoMensual'], 20000);
    });
  });

  group('Personas extranjeras', () {
    test('la nacionalidad se reconoce sin importar acentos ni mayúsculas', () {
      expect(Extranjero.esNacionalidadMexicana(' mexicana '), isTrue);
      expect(Extranjero.esNacionalidadMexicana('Mexicano'), isTrue);
      expect(Extranjero.esNacionalidadMexicana('Estadounidense'), isFalse);
      expect(Extranjero.esPaisMexico('MEXICO'), isTrue);
    });

    test('CURP/RFC opcionales para extranjeros (si se escriben, válidos); el CP sigue siendo de 5 dígitos', () {
      expect(Validators.curpOpcional(''), isNull);
      expect(Validators.rfcOpcional(null), isNull);
      expect(Validators.curpOpcional('NOVALIDA'), 'CURP inválida (18 caracteres)');
      expect(Validators.postalCode('44100'), isNull);
      expect(Validators.postalCode('4410'), 'Deben ser 5 dígitos');
    });

    test('extranjero que vive en México: CP 44100 llena Jalisco/Guadalajara y no se envían CURP ni RFC', () async {
      final info = await CodigosPostalesRepository().buscar('44100');
      expect(info!.estado, 'Jalisco');
      expect(info.municipio, 'Guadalajara');
      final json = RegistroData(
        nombre: 'John', apellidoPaterno: 'Smith', apellidoMaterno: 'Brown', fechaNacimiento: DateTime(1988, 3, 10),
        curp: '', rfc: ' ', sexo: 'M', nacionalidad: 'Estadounidense', estadoCivil: 'Soltero',
        correo: 'john@gmail.com', telefonoMovil: '3312345678', calle: 'Avenida Vallarta', numeroExterior: '100',
        colonia: info.colonias.first, municipio: info.municipio, estado: info.estado, codigoPostal: '44100',
        pais: 'México', ocupacion: 'Docente', empresa: 'Hasani', ingresoMensual: 20000, password: 'Segura123',
      ).toJson({'tipo': 'MOVIL'});
      expect(json.containsKey('curp'), isFalse);
      expect(json.containsKey('rfc'), isFalse);
      expect((json['domicilio'] as Map)['codigoPostal'], '44100');
    });
  });

  group('Dominio del correo', () {
    test('formato, desechables y sugerencias', () {
      expect(CorreoDominio.revisarFormato('ana@gmail.com'), isNull);
      expect(CorreoDominio.revisarFormato('ana@gmail')?.valido, false);
      expect(CorreoDominio.revisarFormato('ana@-x.com')?.valido, false);
      expect(CorreoDominio.revisarFormato('ana@mailinator.com')?.valido, false);
      expect(CorreoDominio.sugerir('ana@gmial.com'), 'ana@gmail.com');
      expect(CorreoDominio.sugerir('ana@empresa.com.mx'), isNull);
    });

    test('consulta MX: dominio inexistente, sin correo y válido', () async {
      final cliente = MockClient((r) async {
        final nombre = r.url.queryParameters['name'];
        final cuerpo = switch (nombre) {
          'noexiste.mx' => {'Status': 3},
          'sinmx.com' => {'Status': 0, 'Answer': []},
          _ => {'Status': 0, 'Answer': [{'type': 15, 'data': '10 mx.empresa.mx.'}]},
        };
        return http.Response(jsonEncode(cuerpo), 200);
      });
      final d = CorreoDominio(client: cliente);
      expect((await d.revisar('a@noexiste.mx')).valido, false);
      expect((await d.revisar('a@sinmx.com')).valido, false);
      expect((await d.revisar('a@empresa.mx')).valido, true);
    });

    test('sin internet no bloquea', () async {
      final d = CorreoDominio(client: MockClient((_) async => throw Exception('sin red')));
      final r = await d.revisar('a@empresa.mx');
      expect(r.valido, true);
      expect(r.verificado, false);
    });
  });

  test('código postal llena estado, municipio y colonias', () async {
    final repo = CodigosPostalesRepository();
    final info = await repo.buscar('44100');
    expect(info, isNotNull);
    expect(info!.estado, 'Jalisco');
    expect(info.municipio, 'Guadalajara');
    expect(info.colonias, isNotEmpty);
    expect((await repo.buscar('01000'))!.estado, 'Ciudad de México');
    expect(await repo.buscar('00000'), isNull);
  });

  group('Pago no procesado', () {
    test('UPC de 12 dígitos con verificador y hora local con zona', () {
      final upc = Upc.generar();
      expect(Upc.esValido(upc), true);
      expect(Upc.esValido('036000291452'), true); // UPC-A de ejemplo
      expect(Upc.horaLocalIso(DateTime(2026, 11, 27, 18, 5, 9)), startsWith('2026-11-27T18:05:09'));
    });

    test('código -1: origen no válido, con UPC, fecha y leyenda del producto', () async {
      final producto = Producto.fromJson({
        'identificador': '1-100', 'idServicio': '1', 'idProducto': '100', 'nombre': 'Telcel \$100',
        'servicio': 'Telcel', 'categoria': 'Recargas',
      });
      final pago = Pago.fromJson({
        'folio': 'f-9', 'resultado': 'RECHAZADO', 'mensaje': 'El proveedor rechazó el pago', 'codigoError': '-1',
        'servicio': 'Telcel', 'producto': 'Telcel \$100', 'referencia': '******5678', 'monto': 100,
      });
      final envio = OperacionEnviada(upc: Upc.generar(), fechaEnvio: DateTime(2026, 11, 27, 18, 5));
      final f = ComprobanteFallo.desdePago(pago, envio: envio, producto: producto);
      expect(f.codigoError, '-1');
      expect(f.motivo, 'Origen no válido');
      expect(f.upc, envio.upc);
      expect(f.leyenda, contains('Telcel'));
      final bytes = await ComprobantePdf.generarFallo(f);
      expect(String.fromCharCodes(bytes.take(5)), '%PDF-');
    });

    test('error sin folio (servicio caído) explica el motivo', () {
      final producto = Producto.fromJson({
        'identificador': '1-100', 'idServicio': '1', 'idProducto': '100', 'nombre': 'CFE', 'servicio': 'CFE',
        'categoria': 'Servicios',
      });
      final f = ComprobanteFallo.desdeError(
          ApiException(statusCode: 503, message: 'Gestopago no responde'),
          producto: producto,
          referenciaEnmascarada: '****9012',
          monto: 250);
      expect(f.codigoError, 'HTTP 503');
      expect(f.explicacion, contains('no está disponible'));
      expect(f.autorizacion, isNull);
    });

    test('rechazo sin código: un solo mensaje, sin repetir el del servicio; autorización bancaria aparte', () {
      const mensaje = 'El proveedor rechazó el pago; el monto fue devuelto a su cuenta';
      final pago = Pago.fromJson({
        'folio': 'f-10', 'resultado': 'RECHAZADO', 'mensaje': mensaje, 'servicio': 'Telcel',
        'producto': 'Telcel \$100', 'monto': 100, 'autorizacion': '880094',
      });
      final f = ComprobanteFallo.desdePago(pago);
      expect(f.explicacion,
          'El proveedor rechazó el pago y no se aplicó. Si se hizo un cargo a tu tarjeta, ya se te devolvió.');
      expect(f.explicacion.contains(mensaje), isFalse);
      expect(f.motivo, mensaje);
      expect(f.mostrarMotivo, isTrue);
      expect(f.autorizacion, isNull);
      expect(f.autorizacionBancaria, '880094');
      // 422 sin datos: texto fijo, sin concatenar el mensaje
      expect(MotivosPago.explicar(status: 422, mensaje: 'x'), 'El servicio rechazó la operación y no se hizo ningún cargo.');
    });

    test('contacto de atención a clientes con UPC en el asunto', () {
      expect(Soporte.texto, contains('atencionaclientes@hasanipagos.mx'));
      expect(Soporte.texto, contains('800 123 4567'));
      expect(Soporte.texto, contains('Lunes a viernes, de 9:00 a 18:00. Ten a la mano tu UPC.'));
      final m = Soporte.mailto(upc: '036000291452');
      expect(m.scheme, 'mailto');
      expect(m.path, 'atencionaclientes@hasanipagos.mx');
      expect(Uri.decodeComponent(m.query), contains('subject=Pago no procesado - UPC 036000291452'));
      expect(Soporte.tel.toString(), 'tel:8001234567');
    });
  });
}
