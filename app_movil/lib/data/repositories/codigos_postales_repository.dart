import 'dart:convert';
import 'dart:io' show gzip;

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

/// Datos de un código postal: estado, municipio y sus colonias (asentamientos).
class InfoCodigoPostal {
  const InfoCodigoPostal({required this.estado, required this.municipio, required this.colonias});

  final String estado;
  final String municipio;
  final List<String> colonias;
}

/// Catálogo de códigos postales de SEPOMEX (Correos de México), incluido en la app
/// (`assets/data/codigos_postales.json.gz`, ~32 mil códigos y ~150 mil colonias). Va comprimido dentro de la app
/// para no depender de una API externa con llave o límites de uso. Se genera con `tool/generar_codigos_postales.py`.
class CodigosPostalesRepository {
  CodigosPostalesRepository([AssetBundle? bundle]) : _bundle = bundle ?? rootBundle;

  static const asset = 'assets/data/codigos_postales.json.gz';
  final AssetBundle _bundle;
  Future<_Catalogo>? _catalogo;

  /// Busca el código postal (5 dígitos). Devuelve null si no existe en el catálogo.
  Future<InfoCodigoPostal?> buscar(String cp) async {
    if (!RegExp(r'^\d{5}$').hasMatch(cp)) return null;
    final c = await (_catalogo ??= _cargar());
    final fila = c.cp[cp];
    if (fila == null) return null;
    return InfoCodigoPostal(
      estado: c.estados[fila[0] as int],
      municipio: c.municipios[fila[1] as int],
      colonias: List<String>.from(fila[2] as List)..sort(),
    );
  }

  Future<_Catalogo> _cargar() async {
    final datos = await _bundle.load(asset);
    final bytes = datos.buffer.asUint8List(datos.offsetInBytes, datos.lengthInBytes);
    // Descomprimir y leer el JSON en otro hilo para no trabar la pantalla
    return compute(_decodificar, bytes);
  }
}

class _Catalogo {
  const _Catalogo(this.estados, this.municipios, this.cp);

  final List<String> estados;
  final List<String> municipios;
  final Map<String, dynamic> cp;
}

_Catalogo _decodificar(Uint8List bytes) {
  final j = jsonDecode(utf8.decode(gzip.decode(bytes))) as Map<String, dynamic>;
  return _Catalogo(
    List<String>.from(j['estados'] as List),
    List<String>.from(j['municipios'] as List),
    j['cp'] as Map<String, dynamic>,
  );
}
