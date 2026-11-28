import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hasani_pagos/core/utils/tarjeta.dart';
import 'package:hasani_pagos/core/utils/validators.dart';
import 'package:hasani_pagos/data/models/producto.dart';

/// Mismas reglas que el backend: lo inválido o malicioso se bloquea al escribir o se rechaza al validar.
void main() {
  TextEditingValue aplicar(TextInputFormatter f, String texto) =>
      f.formatEditUpdate(TextEditingValue.empty, TextEditingValue(text: texto));

  group('Referencia por tipo de servicio', () {
    String? celular(String v) => Validators.reference(v,
        min: 10, max: 10, onlyDigits: true, tipo: 'CELULAR', etiqueta: 'El número celular');

    test('celular: solo 10 dígitos, sin 0/1 al inicio ni dígito repetido', () {
      expect(celular('5512345678'), isNull);
      for (final malo in ['55123A5678', '551234567', '55123456789', '0512345678', '5555555555',
          "' OR '1'='1", '<script>', '55 1234 5678', '٥٥١٢٣٤٥٦٧٨']) {
        expect(celular(malo), isNotNull, reason: malo);
      }
      expect(celular('55ABC45678'), 'El número celular solo admite números (sin letras, espacios ni guiones)');
    });

    test('CFE: 12 o 30 dígitos', () {
      String? cfe(String v) =>
          Validators.reference(v, min: 12, max: 30, onlyDigits: true, tipo: 'NUMERICO', longitudes: const [12, 30]);
      expect(cfe('123456789012'), isNull);
      expect(cfe('${'1' * 29}2'), isNull);
      expect(cfe('1234567890123'), contains('12 o 30'));
    });

    test('el catálogo trae tipo, etiqueta, ejemplo y longitudes', () {
      final p = Producto.fromJson({
        'idServicio': '201',
        'idProducto': '1',
        'referencia': {
          'longitudMinima': 12,
          'longitudMaxima': 30,
          'soloDigitos': true,
          'tipo': 'NUMERICO',
          'etiqueta': 'El número de servicio CFE',
          'ejemplo': '123456789012',
          'longitudesPermitidas': [12, 30],
        },
      });
      expect(p.refLongitudes, [12, 30]);
      expect(p.referenciaEtiqueta, 'Número de servicio CFE');
      expect(p.referenciaHint, 'Solo números, 12 o 30 dígitos');
    });
  });

  group('Formulario de tarjeta', () {
    test('titular: solo letras, sin dígitos, símbolos ni espacios dobles, máximo 60', () {
      expect(TarjetaUtils.validarTitular('MARÍA JOSÉ O\'NEIL'), isNull);
      for (final malo in ['JUAN P3REZ', '<script>alert(1)</script>', '----- -----', 'AB', 'A' * 61]) {
        expect(TarjetaUtils.validarTitular(malo), isNotNull, reason: malo);
      }
      expect(aplicar(TitularFormatter(), '  juan  p3rez <b>').text, 'JUAN PREZ B');
      expect(aplicar(TitularFormatter(), 'A' * 80).text.length, 60);
    });

    test('vencimiento: no vencida ni a más de 10 años', () {
      final hoy = DateTime(2026, 11, 1);
      expect(TarjetaUtils.validarVencimiento('12/28', hoy), isNull);
      expect(TarjetaUtils.validarVencimiento('10/26', hoy), 'La tarjeta está vencida');
      expect(TarjetaUtils.validarVencimiento('12/45', hoy), isNotNull);
    });

    test('número y CVV solo dígitos mientras se escribe', () {
      expect(aplicar(NumeroTarjetaFormatter(), '4000-abcd-1234-5675-9010-99').text, '4000 1234 5675 9010');
      expect(TarjetaUtils.validarNumero('4000 1234 5675 9011'), isNotNull);
      expect(TarjetaUtils.validarCvv('12a'), isNotNull);
    });
  });

  test('monto: solo dígitos y 2 decimales mientras se escribe', () {
    expect(aplicar(MontoFormatter(), '12.345').text, '12.34');
    expect(aplicar(MontoFormatter(), '-1e5').text, '15');
    expect(aplicar(MontoFormatter(), '1.2.3').text, '1.23');
  });
}
