import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Lo que la app mandó al pagar: el UPC y la hora local del envío. Se guarda en el teléfono para mostrarlo
/// en el comprobante y en el detalle del historial.
class OperacionEnviada {
  const OperacionEnviada({required this.upc, required this.fechaEnvio, this.folio});

  final String upc;
  final DateTime fechaEnvio;
  final String? folio;

  OperacionEnviada conFolio(String folio) => OperacionEnviada(upc: upc, fechaEnvio: fechaEnvio, folio: folio);

  Map<String, dynamic> toJson() => {'upc': upc, 'fechaEnvio': fechaEnvio.toIso8601String(), 'folio': folio};

  static OperacionEnviada? fromJson(Map<String, dynamic> j) {
    final f = DateTime.tryParse(j['fechaEnvio'] as String? ?? '');
    final upc = j['upc'] as String?;
    if (f == null || upc == null) return null;
    return OperacionEnviada(upc: upc, fechaEnvio: f, folio: j['folio'] as String?);
  }
}

/// Últimas operaciones enviadas desde este teléfono (folio → UPC y hora de envío), en almacenamiento seguro.
class OperacionesLocales {
  OperacionesLocales([FlutterSecureStorage? storage])
      : _storage = storage ?? const FlutterSecureStorage(aOptions: AndroidOptions(encryptedSharedPreferences: true));

  static const _clave = 'operaciones_enviadas';
  static const _maximo = 200;
  final FlutterSecureStorage _storage;

  Future<List<OperacionEnviada>> _leer() async {
    try {
      final raw = await _storage.read(key: _clave);
      if (raw == null) return [];
      return (jsonDecode(raw) as List)
          .whereType<Map<String, dynamic>>()
          .map(OperacionEnviada.fromJson)
          .whereType<OperacionEnviada>()
          .toList();
    } catch (_) {
      return [];
    }
  }

  Future<void> guardar(OperacionEnviada op) async {
    try {
      final lista = (await _leer()).where((o) => o.upc != op.upc).toList()..insert(0, op);
      await _storage.write(
          key: _clave, value: jsonEncode(lista.take(_maximo).map((o) => o.toJson()).toList()));
    } catch (_) {
      // Si el almacenamiento falla, el comprobante en pantalla sigue mostrando el UPC.
    }
  }

  Future<OperacionEnviada?> porFolio(String folio) async {
    for (final o in await _leer()) {
      if (o.folio == folio) return o;
    }
    return null;
  }
}
