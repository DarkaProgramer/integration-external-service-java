import '../../core/network/api_exception.dart';
import 'operacion_enviada.dart';
import 'pago.dart';
import 'producto.dart';

/// Comprobante de una operación que no se procesó: qué se intentó pagar, por qué falló y con qué datos se mandó
/// (UPC y hora local), para que el usuario pueda reclamar o volver a intentar.
class ComprobanteFallo {
  const ComprobanteFallo({
    required this.producto,
    required this.codigoError,
    required this.motivo,
    required this.explicacion,
    required this.leyenda,
    this.servicio,
    this.referencia,
    this.monto,
    this.folio,
    this.autorizacion,
    this.autorizacionBancaria,
    this.upc,
    this.fechaEnvio,
  });

  /// Nombre de lo que se intentó pagar, p. ej. "Telcel $100".
  final String producto;
  final String? servicio;
  final String? referencia;
  final double? monto;

  /// Folio del backend, si la operación llegó a registrarse.
  final String? folio;

  /// Código de error que devolvió el servicio (p. ej. "-1"); si no hay, el código HTTP.
  final String codigoError;

  /// Mensaje corto del servicio, p. ej. "Origen no válido".
  final String motivo;

  /// Explicación para el usuario de por qué no se procesó y qué hacer.
  final String explicacion;

  /// Autorización del proveedor (Gestopago), si llegó a darla. En un rechazo normalmente no hay.
  final String? autorizacion;

  /// Autorización del banco por el cargo a la tarjeta (ya reembolsado), si la hubo.
  final String? autorizacionBancaria;
  final String? upc;
  final DateTime? fechaEnvio;

  /// Leyenda del producto (condiciones del proveedor).
  final String leyenda;

  /// La fila "Motivo" solo se muestra si dice algo distinto del mensaje principal ([explicacion]).
  bool get mostrarMotivo => motivo.trim().isNotEmpty && motivo.trim() != explicacion.trim();

  /// Pago que el servicio rechazó (respuesta 422 con datos del pago).
  factory ComprobanteFallo.desdePago(Pago p, {OperacionEnviada? envio, Producto? producto}) {
    final codigo = p.codigoError ?? 'RECHAZADO';
    final motivo = MotivosPago.motivo(p.codigoError, p.mensaje);
    final nombre = p.producto ?? producto?.nombre ?? p.servicio ?? 'Servicio';
    return ComprobanteFallo(
      producto: nombre,
      servicio: p.servicio ?? producto?.servicio,
      referencia: p.referencia,
      monto: p.monto,
      folio: p.folio.isEmpty ? null : p.folio,
      codigoError: codigo,
      motivo: motivo,
      explicacion: MotivosPago.explicar(codigo: p.codigoError, rechazado: true),
      autorizacion: (p.autorizacionProveedor ?? '').isEmpty ? null : p.autorizacionProveedor,
      autorizacionBancaria: (p.autorizacion ?? '').isEmpty ? null : p.autorizacion,
      upc: envio?.upc,
      fechaEnvio: envio?.fechaEnvio,
      leyenda: MotivosPago.leyenda(servicio: p.servicio ?? producto?.servicio, categoria: producto?.categoria),
    );
  }

  /// El backend rechazó la petición sin registrar un pago (409, 422 sin datos, 503…).
  factory ComprobanteFallo.desdeError(ApiException e,
      {required Producto producto, required String referenciaEnmascarada, required double monto, OperacionEnviada? envio}) {
    final body = e.body ?? const {};
    final codigo = (body['codigo'] ?? body['codigoError'] ?? body['codigoRespuesta'])?.toString();
    return ComprobanteFallo(
      producto: producto.nombre,
      servicio: producto.servicio,
      referencia: referenciaEnmascarada,
      monto: monto,
      codigoError: codigo ?? 'HTTP ${e.statusCode}',
      motivo: MotivosPago.motivo(codigo, e.message),
      explicacion: MotivosPago.explicar(codigo: codigo, mensaje: e.message, status: e.statusCode),
      upc: envio?.upc,
      fechaEnvio: envio?.fechaEnvio,
      leyenda: MotivosPago.leyenda(servicio: producto.servicio, categoria: producto.categoria),
    );
  }
}

/// Explicaciones de los códigos de error y leyendas por producto.
class MotivosPago {
  MotivosPago._();

  /// Códigos de respuesta del proveedor. Si Gestopago documenta más, se agregan aquí.
  static const codigos = <String, (String, String)>{
    '-1': ('Origen no válido',
        'El proveedor no reconoce el origen de la operación (el comercio o la terminal que la envía no está '
            'autorizada para este producto). No se hizo ningún cargo. Intenta más tarde; si se repite, repórtalo con el UPC.'),
    '-2': ('Producto no disponible', 'El producto no está disponible en este momento con el proveedor.'),
    '-3': ('Referencia no válida', 'El proveedor no reconoce la referencia. Revisa el número y vuelve a validarla.'),
    '-4': ('Monto no válido', 'El monto no corresponde a lo que acepta el producto.'),
    '-5': ('Saldo insuficiente del comercio',
        'El comercio no tiene saldo con el proveedor para aplicar la operación. No se hizo ningún cargo.'),
    '-6': ('Tiempo de espera agotado', 'El proveedor no respondió a tiempo. Revisa el historial antes de reintentar.'),
  };

  static String? textoCodigo(String? codigo) => codigo == null ? null : codigos[codigo.trim()]?.$1;

  /// Motivo corto: el texto del código conocido, o el mensaje del servicio, o un texto genérico.
  static String motivo(String? codigo, String? mensaje) =>
      textoCodigo(codigo) ?? ((mensaje ?? '').trim().isEmpty ? 'Rechazado por el proveedor' : mensaje!.trim());

  /// Mensaje principal del comprobante. Nunca repite el mensaje del servicio (ese va en "Motivo").
  static String explicar({String? codigo, String? mensaje, int? status, bool rechazado = false}) {
    final c = codigo == null ? null : codigos[codigo.trim()];
    if (c != null) return c.$2;
    switch (status) {
      case 409:
        return 'Ya hay un pago igual en proceso o esta validación ya se usó. Revisa tu historial antes de volver a intentar.';
      case 422:
        return 'El servicio rechazó la operación y no se hizo ningún cargo.';
      case 403:
        return 'Tu cuenta no tiene permiso para esta operación o no está activa.';
      case 429:
        return 'Se hicieron demasiados intentos seguidos. Espera unos minutos.';
      case 500:
      case 502:
      case 503:
      case 504:
        return 'El servicio de pagos no está disponible en este momento. No se hizo ningún cargo; intenta más tarde.';
    }
    if (rechazado) {
      return 'El proveedor rechazó el pago y no se aplicó. Si se hizo un cargo a tu tarjeta, ya se te devolvió.';
    }
    return mensaje ?? 'La operación no se pudo procesar.';
  }

  /// Leyenda que se imprime en el comprobante según el proveedor o la categoría.
  static String leyenda({String? servicio, String? categoria}) {
    final s = (servicio ?? '').toLowerCase();
    final c = (categoria ?? '').toLowerCase();
    if (['telcel', 'movistar', 'at&t', 'att', 'unefon', 'bait', 'virgin'].any(s.contains)) {
      return 'Recarga de tiempo aire ${servicio!}. El saldo se acredita en minutos y su vigencia depende del plan del '
          'operador. Las recargas aplicadas no admiten cancelación ni devolución.';
    }
    if (s.contains('cfe')) {
      return 'Pago de energía eléctrica CFE. Se refleja en tu servicio en un plazo de 24 a 48 horas hábiles. '
          'Conserva este comprobante.';
    }
    if (['telmex', 'izzi', 'totalplay', 'megacable', 'sky', 'dish'].any(s.contains)) {
      return 'Pago de servicio ${servicio!}. Se aplica en tu cuenta en un plazo de 24 a 72 horas hábiles. '
          'Conserva este comprobante para cualquier aclaración.';
    }
    if (['netflix', 'spotify', 'xbox'].any(s.contains) || c.contains('entreten') || c.contains('tarjeta')) {
      return 'Producto digital ${servicio ?? ''}. Una vez entregado el código no hay devoluciones.';
    }
    if (c.contains('recarga')) {
      return 'Recarga de tiempo aire. Las recargas aplicadas no admiten cancelación ni devolución.';
    }
    return 'Pago de servicio. Se aplica en un plazo de 24 a 72 horas hábiles. Conserva este comprobante.';
  }
}
