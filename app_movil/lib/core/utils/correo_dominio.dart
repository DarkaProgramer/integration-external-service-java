import 'dart:convert';

import 'package:http/http.dart' as http;

/// Resultado de revisar el dominio de un correo.
class RevisionDominio {
  const RevisionDominio._(this.valido, this.mensaje, {this.sugerencia, this.verificado = false});

  const RevisionDominio.ok({bool verificado = true}) : this._(true, null, verificado: verificado);
  const RevisionDominio.error(String mensaje, {String? sugerencia}) : this._(false, mensaje, sugerencia: sugerencia);

  final bool valido;
  final String? mensaje;

  /// Correo corregido cuando parece un error de dedo (gmial.com → gmail.com).
  final String? sugerencia;

  /// true si se confirmó en DNS que el dominio recibe correo (registro MX).
  final bool verificado;
}

/// Valida que el dominio del correo exista y pueda recibir correos.
///
/// 1. Formato: dominio con al menos un punto, etiquetas válidas y extensión (TLD) de letras.
/// 2. Errores de dedo en los dominios más usados (gmial.com, hotmal.com, outlok.com…).
/// 3. Dominios de correo temporal o desechable.
/// 4. Consulta DNS (DNS sobre HTTPS) del registro MX: si el dominio no existe o no recibe correo, se rechaza.
///    Si no hay internet para consultar, no se bloquea el registro (el backend vuelve a validar el formato).
class CorreoDominio {
  CorreoDominio({http.Client? client, Uri? dnsEndpoint})
      : _client = client ?? http.Client(),
        _dns = dnsEndpoint ?? Uri.parse('https://cloudflare-dns.com/dns-query');

  final http.Client _client;
  final Uri _dns;
  final _cache = <String, RevisionDominio>{};

  static final _etiqueta = RegExp(r'^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$');
  static final _tld = RegExp(r'^[a-z]{2,24}$');

  /// Dominios conocidos, para sugerir la corrección de errores de dedo.
  static const conocidos = [
    'gmail.com', 'hotmail.com', 'outlook.com', 'outlook.es', 'live.com', 'live.com.mx', 'hotmail.es',
    'yahoo.com', 'yahoo.com.mx', 'icloud.com', 'me.com', 'msn.com', 'prodigy.net.mx', 'proton.me',
    'protonmail.com', 'aol.com', 'zoho.com',
  ];

  static const _desechables = {
    'mailinator.com', 'yopmail.com', 'guerrillamail.com', '10minutemail.com', 'tempmail.com', 'temp-mail.org',
    'trashmail.com', 'sharklasers.com', 'getnada.com', 'dispostable.com', 'maildrop.cc', 'throwawaymail.com',
    'fakeinbox.com', 'mintemail.com', 'emailondeck.com', 'mohmal.com',
  };

  static String? dominioDe(String correo) {
    final i = correo.lastIndexOf('@');
    if (i <= 0 || i == correo.length - 1) return null;
    return correo.substring(i + 1).trim().toLowerCase();
  }

  /// Revisión que no necesita internet: formato del dominio, errores de dedo y desechables.
  static RevisionDominio? revisarFormato(String correo) {
    final dominio = dominioDe(correo);
    if (dominio == null) return const RevisionDominio.error('Escribe un correo válido');
    final partes = dominio.split('.');
    if (partes.length < 2 || partes.any((p) => !_etiqueta.hasMatch(p)) || !_tld.hasMatch(partes.last)) {
      return const RevisionDominio.error('El dominio del correo no es válido (ejemplo: nombre@gmail.com)');
    }
    if (_desechables.contains(dominio)) {
      return const RevisionDominio.error('No se aceptan correos temporales o desechables');
    }
    return null;
  }

  /// Corrección sugerida si el dominio se parece mucho a uno conocido (gmial.com → gmail.com). No bloquea.
  static String? sugerir(String correo) {
    final dominio = dominioDe(correo);
    if (dominio == null || conocidos.contains(dominio)) return null;
    final parecido = _masParecido(dominio);
    if (parecido == null) return null;
    return '${correo.substring(0, correo.lastIndexOf('@'))}@$parecido';
  }

  /// Revisión completa: formato y luego el registro MX en DNS.
  Future<RevisionDominio> revisar(String correo) async {
    final formato = revisarFormato(correo);
    if (formato != null) return formato;
    final dominio = dominioDe(correo)!;
    if (conocidos.contains(dominio)) return const RevisionDominio.ok();
    final enCache = _cache[dominio];
    if (enCache != null) return enCache;
    try {
      final r = await _client
          .get(_dns.replace(queryParameters: {'name': dominio, 'type': 'MX'}),
              headers: {'accept': 'application/dns-json'})
          .timeout(const Duration(seconds: 6));
      if (r.statusCode != 200) return const RevisionDominio.ok(verificado: false);
      final j = jsonDecode(r.body) as Map<String, dynamic>;
      final status = j['Status'];
      final answers = (j['Answer'] as List?) ?? const [];
      final RevisionDominio res;
      if (status == 3) {
        res = RevisionDominio.error('El dominio "$dominio" no existe. Revisa tu correo.');
      } else if (status == 0 && answers.any((a) => a is Map && a['type'] == 15)) {
        res = const RevisionDominio.ok();
      } else if (status == 0) {
        res = RevisionDominio.error('El dominio "$dominio" no recibe correos. Usa otro correo.');
      } else {
        return const RevisionDominio.ok(verificado: false);
      }
      return _cache[dominio] = res;
    } catch (_) {
      // Sin red o DNS caído: no se bloquea, el formato ya se revisó.
      return const RevisionDominio.ok(verificado: false);
    }
  }

  static String? _masParecido(String dominio) {
    String? mejor;
    var menor = 3;
    for (final c in conocidos) {
      final d = _distancia(dominio, c);
      if (d > 0 && d < menor) {
        menor = d;
        mejor = c;
      }
    }
    // Solo se sugiere si la diferencia es de 1 o 2 letras
    return menor <= 2 ? mejor : null;
  }

  static int _distancia(String a, String b) {
    final prev = List<int>.generate(b.length + 1, (i) => i);
    for (var i = 1; i <= a.length; i++) {
      var diag = prev[0];
      prev[0] = i;
      for (var j = 1; j <= b.length; j++) {
        final tmp = prev[j];
        prev[j] = [prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] == b[j - 1] ? 0 : 1)].reduce((x, y) => x < y ? x : y);
        diag = tmp;
      }
    }
    return prev[b.length];
  }
}
