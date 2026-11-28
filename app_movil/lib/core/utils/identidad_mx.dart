/// Cálculo de la CURP (RENAPO) y del RFC de persona física (SAT) a partir de los datos del registro.
///
/// * RFC: se calcula completo (13 caracteres), incluida la homoclave y el dígito verificador con el
///   algoritmo publicado por el SAT.
/// * CURP: se calculan los 16 primeros caracteres y el dígito verificador. El carácter 17 lo asigna RENAPO
///   para evitar duplicados; aquí se usa el valor más común ('0' si nació antes del 2000, 'A' a partir del 2000),
///   por eso la pantalla pide al usuario confirmarla con su CURP oficial.
class IdentidadMx {
  IdentidadMx._();

  /// Entidades de nacimiento (clave de dos letras de RENAPO). "NE" = nacido en el extranjero.
  static const entidades = <String, String>{
    'AS': 'Aguascalientes',
    'BC': 'Baja California',
    'BS': 'Baja California Sur',
    'CC': 'Campeche',
    'CL': 'Coahuila',
    'CM': 'Colima',
    'CS': 'Chiapas',
    'CH': 'Chihuahua',
    'DF': 'Ciudad de México',
    'DG': 'Durango',
    'GT': 'Guanajuato',
    'GR': 'Guerrero',
    'HG': 'Hidalgo',
    'JC': 'Jalisco',
    'MC': 'Estado de México',
    'MN': 'Michoacán',
    'MS': 'Morelos',
    'NT': 'Nayarit',
    'NL': 'Nuevo León',
    'OC': 'Oaxaca',
    'PL': 'Puebla',
    'QT': 'Querétaro',
    'QR': 'Quintana Roo',
    'SP': 'San Luis Potosí',
    'SL': 'Sinaloa',
    'SR': 'Sonora',
    'TC': 'Tabasco',
    'TS': 'Tamaulipas',
    'TL': 'Tlaxcala',
    'VZ': 'Veracruz',
    'YN': 'Yucatán',
    'ZS': 'Zacatecas',
    'NE': 'Nacido en el extranjero',
  };

  /// Partículas que no se toman en cuenta para las letras iniciales.
  static const _particulas = {
    'DA', 'DAS', 'DE', 'DEL', 'DER', 'DI', 'DIE', 'DD', 'EL', 'LA', 'LOS', 'LAS', 'LE', 'LES', 'MAC', 'MC', 'VAN',
    'VON', 'Y',
  };

  /// Primeros nombres que se saltan cuando hay un segundo nombre (José Luis → Luis, María Elena → Elena).
  static const _nombresComunes = {'JOSE', 'J', 'J.', 'MARIA', 'MA', 'MA.', 'M', 'M.'};

  /// Combinaciones altisonantes que RENAPO y el SAT sustituyen.
  static const _altisonantes = {
    'BACA', 'BAKA', 'BUEI', 'BUEY', 'CACA', 'CACO', 'CAGA', 'CAGO', 'CAKA', 'CAKO', 'COGE', 'COGI', 'COJA', 'COJE',
    'COJI', 'COJO', 'COLA', 'CULO', 'FALO', 'FETO', 'GETA', 'GUEI', 'GUEY', 'JETA', 'JOTO', 'KACA', 'KACO', 'KAGA',
    'KAGO', 'KAKA', 'KAKO', 'KOGE', 'KOGI', 'KOJA', 'KOJE', 'KOJI', 'KOJO', 'KOLA', 'KULO', 'LILO', 'LOCA', 'LOCO',
    'LOKA', 'LOKO', 'MAME', 'MAMO', 'MEAR', 'MEAS', 'MEON', 'MIAR', 'MION', 'MOCO', 'MOKO', 'MULA', 'MULO', 'NACA',
    'NACO', 'PEDA', 'PEDO', 'PENE', 'PIPI', 'PITO', 'POPO', 'PUTA', 'PUTO', 'QULO', 'RATA', 'ROBA', 'ROBE', 'ROBO',
    'RUIN', 'SENO', 'TETA', 'VACA', 'VAGA', 'VAGO', 'VAKA', 'VUEI', 'VUEY', 'WUEI', 'WUEY',
  };

  static const _vocales = 'AEIOU';

  /// Mayúsculas, sin acentos ni diéresis; la Ñ se conserva (cada algoritmo decide qué hacer con ella).
  static String normalizar(String s) {
    const acentos = {'Á': 'A', 'É': 'E', 'Í': 'I', 'Ó': 'O', 'Ú': 'U', 'Ü': 'U', 'À': 'A', 'È': 'E', 'Ì': 'I',
      'Ò': 'O', 'Ù': 'U'};
    final up = s.toUpperCase().trim();
    final b = StringBuffer();
    for (final ch in up.split('')) {
      b.write(acentos[ch] ?? ch);
    }
    return b.toString().replaceAll(RegExp(r'[^A-ZÑ ]'), '').replaceAll(RegExp(r' +'), ' ').trim();
  }

  static List<String> _palabras(String s) => normalizar(s).split(' ').where((w) => w.isNotEmpty).toList();

  /// Apellido o nombre sin partículas (De la Cruz → CRUZ).
  static String _sinParticulas(String s) {
    final p = _palabras(s).where((w) => !_particulas.contains(w)).toList();
    return p.isEmpty ? normalizar(s).replaceAll(' ', '') : p.join(' ');
  }

  /// Nombre que se usa para las letras: si es compuesto y empieza con José o María, se usa el siguiente.
  static String _nombreParaClave(String nombres) {
    final p = _sinParticulas(nombres).split(' ').where((w) => w.isNotEmpty).toList();
    if (p.length > 1 && _nombresComunes.contains(p.first)) return p[1];
    return p.isEmpty ? '' : p.first;
  }

  static String _primeraVocalInterna(String palabra) {
    for (var i = 1; i < palabra.length; i++) {
      if (_vocales.contains(palabra[i])) return palabra[i];
    }
    return 'X';
  }

  static String _primeraConsonanteInterna(String palabra) {
    for (var i = 1; i < palabra.length; i++) {
      final c = palabra[i];
      if (!_vocales.contains(c) && c != ' ') return c == 'Ñ' ? 'X' : c;
    }
    return 'X';
  }

  static String _fecha(DateTime f) =>
      '${(f.year % 100).toString().padLeft(2, '0')}${f.month.toString().padLeft(2, '0')}${f.day.toString().padLeft(2, '0')}';

  /// Las 4 letras iniciales comunes a RFC y CURP (sin sustituir altisonantes).
  static String _letras(String paterno, String materno, String nombres) {
    final p = _sinParticulas(paterno).split(' ').first.replaceAll('Ñ', 'X');
    final m = _sinParticulas(materno).split(' ').first.replaceAll('Ñ', 'X');
    final n = _nombreParaClave(nombres).replaceAll('Ñ', 'X');
    if (p.isEmpty || n.isEmpty) return '';
    if (m.isEmpty) {
      // Sin apellido materno: primera letra y vocal del paterno + dos primeras letras del nombre
      return (p[0] + _primeraVocalInterna(p) + n.padRight(2, 'X').substring(0, 2));
    }
    if (p.length <= 2) {
      // Apellido paterno de 1 o 2 letras: primera del paterno, primera del materno y dos del nombre
      return p[0] + m[0] + n.padRight(2, 'X').substring(0, 2);
    }
    return p[0] + _primeraVocalInterna(p) + m[0] + n[0];
  }

  /// CURP de 18 caracteres. [sexo] es 'M' (masculino) o 'F' (femenino), como en el registro.
  /// Devuelve null si faltan datos.
  static String? curp({
    required String nombres,
    required String apellidoPaterno,
    required String apellidoMaterno,
    required DateTime fechaNacimiento,
    required String sexo,
    required String entidad,
  }) {
    var letras = _letras(apellidoPaterno, apellidoMaterno, nombres);
    if (letras.length != 4 || !entidades.containsKey(entidad)) return null;
    if (_altisonantes.contains(letras)) letras = '${letras[0]}X${letras.substring(2)}';
    final p = _sinParticulas(apellidoPaterno).split(' ').first;
    final m = _sinParticulas(apellidoMaterno).split(' ').first;
    final n = _nombreParaClave(nombres);
    final base = letras +
        _fecha(fechaNacimiento) +
        (sexo == 'F' ? 'M' : 'H') +
        entidad +
        _primeraConsonanteInterna(p) +
        (m.isEmpty ? 'X' : _primeraConsonanteInterna(m)) +
        _primeraConsonanteInterna(n) +
        (fechaNacimiento.year < 2000 ? '0' : 'A');
    return base + digitoCurp(base);
  }

  /// Dígito verificador de la CURP (posición 18) a partir de los primeros 17 caracteres.
  static String digitoCurp(String primeros17) {
    const dic = '0123456789ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';
    var suma = 0;
    for (var i = 0; i < 17; i++) {
      final v = dic.indexOf(primeros17[i]);
      suma += (v < 0 ? 0 : v) * (18 - i);
    }
    return ((10 - suma % 10) % 10).toString();
  }

  /// RFC de persona física de 13 caracteres (con homoclave). Devuelve null si faltan datos.
  static String? rfc({
    required String nombres,
    required String apellidoPaterno,
    required String apellidoMaterno,
    required DateTime fechaNacimiento,
  }) {
    var letras = _letras(apellidoPaterno, apellidoMaterno, nombres);
    if (letras.length != 4) return null;
    if (_altisonantes.contains(letras)) letras = '${letras.substring(0, 3)}X';
    final base = letras + _fecha(fechaNacimiento);
    final completo = '${normalizar(apellidoPaterno)} ${normalizar(apellidoMaterno)} ${normalizar(nombres)}'
        .replaceAll(RegExp(r' +'), ' ')
        .trim();
    final conHomoclave = base + homoclave(completo);
    return conHomoclave + digitoRfc(conHomoclave);
  }

  /// Homoclave del SAT (2 caracteres) a partir del nombre completo "PATERNO MATERNO NOMBRE".
  static String homoclave(String nombreCompleto) {
    String valor(String c) {
      if (c == ' ') return '00';
      if (c == '&') return '10';
      if (c == 'Ñ') return '10';
      final code = c.codeUnitAt(0);
      if (code >= 0x30 && code <= 0x39) return '0$c';
      if (c.compareTo('A') >= 0 && c.compareTo('I') <= 0) return (code - 'A'.codeUnitAt(0) + 11).toString();
      if (c.compareTo('J') >= 0 && c.compareTo('R') <= 0) return (code - 'J'.codeUnitAt(0) + 21).toString();
      if (c.compareTo('S') >= 0 && c.compareTo('Z') <= 0) return (code - 'S'.codeUnitAt(0) + 32).toString();
      return '00';
    }

    final cadena = '0${nombreCompleto.split('').map(valor).join()}';
    var suma = 0;
    for (var i = 0; i < cadena.length - 1; i++) {
      final par = int.parse(cadena.substring(i, i + 2));
      final siguiente = int.parse(cadena[i + 1]);
      suma += par * siguiente;
    }
    final tres = suma % 1000;
    const tabla = '123456789ABCDEFGHIJKLMNPQRSTUVWXYZ';
    return tabla[tres ~/ 34] + tabla[tres % 34];
  }

  /// Dígito verificador del RFC (posición 13) a partir de los primeros 12 caracteres.
  static String digitoRfc(String primeros12) {
    const dic = '0123456789ABCDEFGHIJKLMN&OPQRSTUVWXYZ Ñ';
    // Persona física: 12 caracteres; se antepone un espacio si fueran 11 (persona moral).
    final s = primeros12.length == 11 ? ' $primeros12' : primeros12;
    var suma = 0;
    for (var i = 0; i < 12; i++) {
      final v = dic.indexOf(s[i]);
      suma += (v < 0 ? 0 : v) * (13 - i);
    }
    final r = suma % 11;
    if (r == 0) return '0';
    final d = 11 - r;
    return d == 10 ? 'A' : d.toString();
  }
}
