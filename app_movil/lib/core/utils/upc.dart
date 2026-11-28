import 'dart:math';

/// UPC de la operación: código de 12 dígitos (formato UPC-A, el último es dígito verificador) que la app genera
/// una vez por intento de pago y manda junto con la hora local. Sirve para rastrear la operación en el
/// comprobante, incluso cuando el pago no se procesa y el servicio no devuelve folio.
class Upc {
  Upc._();

  static final _random = Random.secure();

  static String generar() {
    final base = List.generate(11, (_) => _random.nextInt(10)).join();
    return base + digitoVerificador(base);
  }

  /// Dígito verificador UPC-A: posiciones impares ×3, pares ×1.
  static String digitoVerificador(String once) {
    var suma = 0;
    for (var i = 0; i < 11; i++) {
      final d = int.parse(once[i]);
      suma += i.isEven ? d * 3 : d;
    }
    return ((10 - suma % 10) % 10).toString();
  }

  static bool esValido(String upc) =>
      RegExp(r'^\d{12}$').hasMatch(upc) && digitoVerificador(upc.substring(0, 11)) == upc[11];

  /// Hora local con zona horaria, p. ej. 2026-11-27T18:05:12-06:00.
  static String horaLocalIso(DateTime t) {
    final o = t.timeZoneOffset;
    final signo = o.isNegative ? '-' : '+';
    final h = o.inHours.abs().toString().padLeft(2, '0');
    final m = (o.inMinutes.abs() % 60).toString().padLeft(2, '0');
    String dos(int n) => n.toString().padLeft(2, '0');
    return '${t.year}-${dos(t.month)}-${dos(t.day)}T${dos(t.hour)}:${dos(t.minute)}:${dos(t.second)}$signo$h:$m';
  }
}
