/// Datos de atención a clientes (los mismos en la web, la app y el correo del backend).
class Soporte {
  Soporte._();

  static const titulo = '¿Necesitas ayuda? Atención a clientes';
  static const correo = 'atencionaclientes@hasanipagos.mx';
  static const telefono = '800 123 4567';
  static const telefonoMarcar = '8001234567';
  static const horario = 'Lunes a viernes, de 9:00 a 18:00. Ten a la mano tu UPC.';

  /// El mismo bloque como texto (PDF y textos sin enlaces).
  static const texto = '$titulo\nCorreo: $correo · Teléfono: $telefono\n$horario';

  /// Asunto del correo a soporte, p. ej. "Pago no procesado - UPC 036000291452".
  static String asunto({String? upc, String? folio, String tema = 'Pago no procesado'}) =>
      upc != null ? '$tema - UPC $upc' : (folio != null ? '$tema - folio $folio' : tema);

  static String cuerpo({String? upc, String? folio}) => [
        'Hola, necesito ayuda con esta operación.',
        if (upc != null) 'UPC: $upc',
        if (folio != null) 'Folio: $folio',
      ].join('\n');

  static Uri mailto({String? upc, String? folio, String tema = 'Pago no procesado'}) => Uri(
        scheme: 'mailto',
        path: correo,
        query: _query({'subject': asunto(upc: upc, folio: folio, tema: tema), 'body': cuerpo(upc: upc, folio: folio)}),
      );

  static Uri get tel => Uri(scheme: 'tel', path: telefonoMarcar);

  // Uri(queryParameters:) codifica los espacios como "+", que algunas apps de correo muestran tal cual
  static String _query(Map<String, String> p) =>
      p.entries.map((e) => '${e.key}=${Uri.encodeComponent(e.value)}').join('&');
}
