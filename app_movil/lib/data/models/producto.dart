import '../../core/utils/json.dart';

/// Producto del catálogo de Gestopago, tal como lo entrega `GET /api/catalogo/productos`.
class Producto {
  const Producto({
    required this.identificador,
    required this.idServicio,
    required this.idProducto,
    required this.nombre,
    required this.servicio,
    this.descripcion,
    required this.categoria,
    this.logoUrl,
    this.precio,
    this.montoVariable = false,
    this.montoMinimo,
    this.montoMaximo,
    this.refLongitudMinima = 0,
    this.refLongitudMaxima = 0,
    this.refSoloDigitos = false,
    this.refTipo,
    this.refEtiqueta,
    this.refEjemplo,
    this.refLongitudes = const [],
  });

  final String identificador;
  final String idServicio;
  final String idProducto;
  final String nombre;
  final String servicio;
  final String? descripcion;
  final String categoria;
  final String? logoUrl;
  final double? precio;
  final bool montoVariable;
  final double? montoMinimo;
  final double? montoMaximo;
  final int refLongitudMinima;
  final int refLongitudMaxima;
  final bool refSoloDigitos;

  /// CELULAR, TELEFONO, NUMERICO o ALFANUMERICO (lo envía el backend en `referencia.tipo`).
  final String? refTipo;

  /// Nombre del dato a capturar, p. ej. "El número celular".
  final String? refEtiqueta;

  /// Ejemplo con el formato correcto, p. ej. "5512345678".
  final String? refEjemplo;

  /// Si no está vacío, solo se aceptan esas longitudes exactas (CFE: 12 o 30).
  final List<int> refLongitudes;

  /// "El número celular" → "Número celular", para la etiqueta del campo.
  String get referenciaEtiqueta {
    final e = refEtiqueta;
    if (e == null || e.isEmpty) return 'Referencia';
    final sin = e.replaceFirst(RegExp(r'^(El|La|Los|Las) '), '');
    return sin[0].toUpperCase() + sin.substring(1);
  }

  String get referenciaHint {
    final tipo = refSoloDigitos ? 'dígitos' : 'caracteres';
    if (refLongitudes.isNotEmpty) return 'Solo números, ${refLongitudes.join(' o ')} $tipo';
    if (refLongitudMinima > 0 && refLongitudMinima == refLongitudMaxima) return '$refLongitudMinima $tipo';
    if (refLongitudMinima > 0 && refLongitudMaxima > 0) return 'De $refLongitudMinima a $refLongitudMaxima $tipo';
    return refSoloDigitos ? 'Solo números' : 'Letras y números';
  }

  factory Producto.fromJson(Map<String, dynamic> j) {
    final ref = asMap(j['referencia']);
    return Producto(
      identificador: asString(j['identificador']) ?? '${j['idServicio']}-${j['idProducto']}',
      idServicio: asString(j['idServicio']) ?? '',
      idProducto: asString(j['idProducto']) ?? '',
      nombre: asString(j['nombre']) ?? 'Producto',
      servicio: asString(j['servicio']) ?? '',
      descripcion: asString(j['descripcion']),
      categoria: asString(j['categoria']) ?? 'Otros',
      logoUrl: asString(j['logoUrl']),
      precio: asDouble(j['precio']),
      montoVariable: asBool(j['montoVariable']),
      montoMinimo: asDouble(j['montoMinimo']),
      montoMaximo: asDouble(j['montoMaximo']),
      refLongitudMinima: asInt(ref['longitudMinima']),
      refLongitudMaxima: asInt(ref['longitudMaxima']),
      refSoloDigitos: asBool(ref['soloDigitos']),
      refTipo: asString(ref['tipo']),
      refEtiqueta: asString(ref['etiqueta']),
      refEjemplo: asString(ref['ejemplo']),
      refLongitudes: (ref['longitudesPermitidas'] is List)
          ? (ref['longitudesPermitidas'] as List).map((e) => int.tryParse('$e') ?? 0).where((e) => e > 0).toList()
          : const [],
    );
  }
}
