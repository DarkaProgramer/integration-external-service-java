import 'package:flutter/services.dart';

import 'correo_dominio.dart';

/// Validaciones de formularios. Son las mismas reglas que aplica el backend, para avisar antes de enviar.
class Validators {
  Validators._();

  static final _correo = RegExp(r'^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$');
  static final _password = RegExp(r'^(?=.*\p{L})(?=.*\d).{8,72}$', unicode: true);
  static final _letras = RegExp(r'^[a-zA-ZáéíóúÁÉÍÓÚñÑ ]+$');
  static final _curp = RegExp(r'^[A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]{2}$');
  static final _rfc = RegExp(r'^[A-Z&Ñ]{3,4}\d{6}[A-V0-9]{3}$');
  static final _telefono = RegExp(r'^\d{10}$');
  static final _cp = RegExp(r'^\d{5}$');
  static final _alfanumerico = RegExp(r'^[A-Za-z0-9]+$');
  static final _digitos = RegExp(r'^\d+$');

  static String? required(String? v, [String campo = 'Este campo']) {
    if (v != null && v.trim().isNotEmpty) return null;
    return campo.startsWith('La ') ? '$campo es obligatoria' : '$campo es obligatorio';
  }

  static String? email(String? v) {
    final r = required(v, 'El correo');
    if (r != null) return r;
    if (v!.trim().length > 100) return 'Máximo 100 caracteres';
    if (!_correo.hasMatch(v.trim())) return 'Escribe un correo válido';
    return CorreoDominio.revisarFormato(v.trim())?.mensaje;
  }

  /// Correo en el login: solo el formato (la revisión del dominio se hace al registrarse).
  static String? emailFormato(String? v) {
    final r = required(v, 'El correo');
    if (r != null) return r;
    if (v!.trim().length > 100) return 'Máximo 100 caracteres';
    return _correo.hasMatch(v.trim()) ? null : 'Escribe un correo válido';
  }

  static String? loginPassword(String? v) => required(v, 'La contraseña');

  static String? newPassword(String? v) {
    final r = required(v, 'La contraseña');
    if (r != null) return r;
    return _password.hasMatch(v!)
        ? null
        : 'De 8 a 72 caracteres, con al menos una letra y un número';
  }

  static String? name(String? v, {bool optional = false, String campo = 'Este campo'}) {
    if (optional && (v == null || v.trim().isEmpty)) return null;
    final r = required(v, campo);
    if (r != null) return r;
    final t = v!.trim();
    // Mínimo 3 también para el segundo nombre (opcional) cuando se escribe
    if (t.length < 3) return 'Mínimo 3 caracteres';
    if (t.length > 50) return 'Máximo 50 caracteres';
    return _letras.hasMatch(t) ? null : 'Solo letras y espacios';
  }

  static String? curp(String? v) {
    final r = required(v, 'La CURP');
    if (r != null) return r;
    return _curp.hasMatch(v!.trim().toUpperCase()) ? null : 'CURP inválida (18 caracteres)';
  }

  static String? rfc(String? v) {
    final r = required(v, 'El RFC');
    if (r != null) return r;
    return _rfc.hasMatch(v!.trim().toUpperCase()) ? null : 'RFC inválido';
  }

  static String? phone(String? v, {bool optional = false}) {
    if (optional && (v == null || v.trim().isEmpty)) return null;
    final r = required(v, 'El teléfono');
    if (r != null) return r;
    return _telefono.hasMatch(v!.trim()) ? null : 'Deben ser 10 dígitos';
  }

  static String? postalCode(String? v) {
    final r = required(v, 'El código postal');
    if (r != null) return r;
    return _cp.hasMatch(v!.trim()) ? null : 'Deben ser 5 dígitos';
  }


  /// CURP/RFC de una persona extranjera: opcionales, pero si se escriben deben tener el formato mexicano.
  static String? curpOpcional(String? v) => (v == null || v.trim().isEmpty) ? null : curp(v);
  static String? rfcOpcional(String? v) => (v == null || v.trim().isEmpty) ? null : rfc(v);

  static String? maxLength(String? v, int max, {bool optional = false, String campo = 'Este campo'}) {
    if (optional && (v == null || v.trim().isEmpty)) return null;
    final r = required(v, campo);
    if (r != null) return r;
    return v!.trim().length > max ? 'Máximo $max caracteres' : null;
  }

  static final _textoLibre = RegExp(r"^[A-Za-z0-9áéíóúÁÉÍÓÚüÜñÑ .,#/()'&-]+$");

  /// Campo de texto libre: mínimo [min] caracteres (3 por defecto), máximo [max], y sin símbolos raros.
  static String? texto(String? v,
      {required int max, int min = 3, bool optional = false, String campo = 'Este campo'}) {
    if (optional && (v == null || v.trim().isEmpty)) return null;
    final r = required(v, campo);
    if (r != null) return r;
    final t = v!.trim();
    if (t.length < min) return 'Mínimo $min caracteres';
    if (t.length > max) return 'Máximo $max caracteres';
    if (!_textoLibre.hasMatch(t)) return 'Solo letras, números, espacios y . , # - /';
    if (!RegExp(r'[A-Za-záéíóúÁÉÍÓÚñÑ]').hasMatch(t)) return 'Debe incluir letras';
    return null;
  }

  static String? positiveAmount(String? v) {
    final r = required(v, 'El monto');
    if (r != null) return r;
    final n = double.tryParse(v!.trim().replaceAll(',', ''));
    if (n == null || n <= 0) return 'Escribe un monto mayor a cero';
    if (!RegExp(r'^\d+(\.\d{1,2})?$').hasMatch(v.trim().replaceAll(',', ''))) {
      return 'Máximo 2 decimales';
    }
    return null;
  }

  /// Referencia según las reglas del producto. Son las mismas del backend (`ReglaReferencia`):
  /// longitud (o longitudes exactas), solo dígitos y, para teléfonos, que no empiece con 0 ni 1.
  static String? reference(String? v,
      {required int min,
      required int max,
      required bool onlyDigits,
      String? tipo,
      String? etiqueta,
      List<int> longitudes = const []}) {
    final sujeto = (etiqueta == null || etiqueta.isEmpty) ? 'La referencia' : etiqueta;
    if (v == null || v.trim().isEmpty) return '$sujeto es obligatoria';
    final t = v.trim();
    if (t.length > 40) return '$sujeto no puede exceder 40 caracteres';
    if (onlyDigits && !_digitos.hasMatch(t)) return '$sujeto solo admite números (sin letras, espacios ni guiones)';
    if (!_alfanumerico.hasMatch(t)) return '$sujeto solo admite letras y dígitos, sin espacios ni símbolos';
    final unidad = onlyDigits ? 'dígitos' : 'caracteres';
    final lo = min > 0 ? min : 4;
    final hi = max > 0 ? max : 40;
    if (longitudes.isNotEmpty) {
      if (!longitudes.contains(t.length)) return '$sujeto debe tener ${longitudes.join(' o ')} $unidad';
    } else if (t.length < lo || t.length > hi) {
      return lo == hi ? '$sujeto debe tener exactamente $lo $unidad' : '$sujeto debe tener entre $lo y $hi $unidad';
    }
    if ((tipo == 'CELULAR' || tipo == 'TELEFONO') && RegExp(r'^[01]').hasMatch(t)) {
      return '$sujeto no es válido: en México los números a 10 dígitos no empiezan con 0 ni con 1';
    }
    if (tipo != null && tipo != 'ALFANUMERICO' && RegExp(r'^(\d)\1+$').hasMatch(t)) {
      return '$sujeto no es válido: no puede ser el mismo dígito repetido';
    }
    return null;
  }
}

/// Monto mientras se escribe: solo dígitos y un punto con máximo 2 decimales.
class MontoFormatter extends TextInputFormatter {
  @override
  TextEditingValue formatEditUpdate(TextEditingValue oldValue, TextEditingValue newValue) {
    final limpio = newValue.text.replaceAll(',', '.').replaceAll(RegExp(r'[^0-9.]'), '');
    final partes = limpio.split('.');
    var enteros = partes.first.replaceFirst(RegExp(r'^0+(?=\d)'), '');
    if (enteros.length > 7) enteros = enteros.substring(0, 7);
    var texto = enteros;
    if (partes.length > 1) {
      final dec = partes.sublist(1).join();
      texto = '${enteros.isEmpty ? '0' : enteros}.${dec.length > 2 ? dec.substring(0, 2) : dec}';
    }
    return TextEditingValue(text: texto, selection: TextSelection.collapsed(offset: texto.length));
  }
}
