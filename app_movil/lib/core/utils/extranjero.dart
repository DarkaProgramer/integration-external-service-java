/// Reglas para personas extranjeras (las mismas que la web y el backend, `ReglasExtranjero`).
/// El domicilio siempre está en México; con la nacionalidad solo cambia si la CURP y el RFC son obligatorios.
class Extranjero {
  Extranjero._();

  static String _normal(String? s) {
    const acentos = {'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ú': 'u', 'ü': 'u'};
    final b = StringBuffer();
    for (final ch in (s ?? '').trim().toLowerCase().split('')) {
      b.write(acentos[ch] ?? ch);
    }
    return b.toString();
  }

  static bool esNacionalidadMexicana(String? nacionalidad) =>
      const {'mexicana', 'mexicano', 'mexico'}.contains(_normal(nacionalidad));

  static bool esPaisMexico(String? pais) => _normal(pais) == 'mexico';

  static const leyendaNacionalidad = 'Si eres extranjero, la CURP y el RFC son opcionales. Escríbelos solo si ya te '
      'los asignaron (por ejemplo, si tienes residencia temporal o permanente en México); si no, déjalos vacíos.';

}
