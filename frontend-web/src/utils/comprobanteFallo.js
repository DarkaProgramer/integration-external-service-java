/**
 * Comprobante de una operación que no se procesó: qué se intentó pagar, por qué falló y con qué datos se mandó
 * (UPC y hora local), para que el usuario pueda reclamar o volver a intentar.
 * Mismo contenido que la app móvil (app_movil/lib/data/models/comprobante_fallo.dart).
 */

/** Códigos de respuesta del proveedor. Si Gestopago documenta más, se agregan aquí. */
export const CODIGOS = {
  '-1': ['Origen no válido',
    'El proveedor no reconoce el origen de la operación (el comercio o la terminal que la envía no está '
    + 'autorizada para este producto). No se hizo ningún cargo. Intenta más tarde; si se repite, repórtalo con el UPC.'],
  '-2': ['Producto no disponible', 'El producto no está disponible en este momento con el proveedor.'],
  '-3': ['Referencia no válida', 'El proveedor no reconoce la referencia. Revisa el número y vuelve a validarla.'],
  '-4': ['Monto no válido', 'El monto no corresponde a lo que acepta el producto.'],
  '-5': ['Saldo insuficiente del comercio',
    'El comercio no tiene saldo con el proveedor para aplicar la operación. No se hizo ningún cargo.'],
  '-6': ['Tiempo de espera agotado', 'El proveedor no respondió a tiempo. Revisa el historial antes de reintentar.'],
};

export const textoCodigo = (codigo) => (codigo == null ? null : CODIGOS[String(codigo).trim()]?.[0] ?? null);

/** Motivo corto: el texto del código conocido, o el mensaje del servicio, o un texto genérico. */
export const motivo = (codigo, mensaje) => textoCodigo(codigo) ?? (mensaje?.trim() ? mensaje.trim() : 'Rechazado por el proveedor');

/** La fila "Motivo" solo se muestra si dice algo distinto del mensaje principal. */
export const mostrarMotivo = (f) => Boolean(f.motivo?.trim()) && f.motivo.trim() !== f.explicacion?.trim();

/** Mensaje principal del comprobante. Nunca repite el mensaje del servicio (ese va en "Motivo"). */
export function explicar({ codigo, mensaje, status, rechazado = false } = {}) {
  const c = codigo == null ? null : CODIGOS[String(codigo).trim()];
  if (c) return c[1];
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
    default:
      break;
  }
  if (rechazado) {
    return 'El proveedor rechazó el pago y no se aplicó. Si se hizo un cargo a tu tarjeta, ya se te devolvió.';
  }
  return mensaje ?? 'La operación no se pudo procesar.';
}

/** Leyenda que se imprime en el comprobante según el proveedor o la categoría. */
export function leyenda({ servicio, categoria } = {}) {
  const s = (servicio ?? '').toLowerCase();
  const c = (categoria ?? '').toLowerCase();
  const alguno = (lista) => lista.some((x) => s.includes(x));
  if (alguno(['telcel', 'movistar', 'at&t', 'att', 'unefon', 'bait', 'virgin'])) {
    return `Recarga de tiempo aire ${servicio}. El saldo se acredita en minutos y su vigencia depende del plan del `
      + 'operador. Las recargas aplicadas no admiten cancelación ni devolución.';
  }
  if (s.includes('cfe')) {
    return 'Pago de energía eléctrica CFE. Se refleja en tu servicio en un plazo de 24 a 48 horas hábiles. '
      + 'Conserva este comprobante.';
  }
  if (alguno(['telmex', 'izzi', 'totalplay', 'megacable', 'sky', 'dish'])) {
    return `Pago de servicio ${servicio}. Se aplica en tu cuenta en un plazo de 24 a 72 horas hábiles. `
      + 'Conserva este comprobante para cualquier aclaración.';
  }
  if (alguno(['netflix', 'spotify', 'xbox']) || c.includes('entreten') || c.includes('tarjeta')) {
    return `Producto digital ${servicio ?? ''}. Una vez entregado el código no hay devoluciones.`;
  }
  if (c.includes('recarga')) {
    return 'Recarga de tiempo aire. Las recargas aplicadas no admiten cancelación ni devolución.';
  }
  return 'Pago de servicio. Se aplica en un plazo de 24 a 72 horas hábiles. Conserva este comprobante.';
}

/** Código de error del pago (si el servicio lo manda). */
export const codigoErrorDe = (pago) => pago?.codigoError ?? pago?.codigoRespuesta ?? pago?.codigoProveedor ?? null;

/** Pago que el servicio rechazó (respuesta 422 con datos del pago). */
export function falloDesdePago(pago, { envio, producto } = {}) {
  const codigoError = codigoErrorDe(pago);
  const servicio = pago.servicio ?? producto?.servicio;
  return {
    producto: pago.producto ?? producto?.nombre ?? pago.servicio ?? 'Servicio',
    servicio,
    referencia: pago.referencia,
    monto: pago.monto,
    folio: pago.folio || null,
    codigoError: codigoError ?? 'RECHAZADO',
    motivo: motivo(codigoError, pago.mensaje),
    explicacion: explicar({ codigo: codigoError, rechazado: true }),
    // Autorización del proveedor (Gestopago); la del banco va aparte porque el cargo se reembolsó
    autorizacion: pago.autorizacionProveedor || null,
    autorizacionBancaria: pago.autorizacion || null,
    upc: envio?.upc ?? null,
    fechaEnvio: envio?.fechaEnvio ?? null,
    leyenda: leyenda({ servicio, categoria: producto?.categoria }),
  };
}

/** El backend rechazó la petición sin registrar un pago (409, 422 sin datos, 503…). `error` es un ApiError. */
export function falloDesdeError(error, { producto, referenciaEnmascarada, monto, envio }) {
  const cuerpo = error.cuerpo ?? {};
  const c = cuerpo.codigo ?? cuerpo.codigoError ?? cuerpo.codigoRespuesta;
  const codigo = c == null ? null : String(c);
  return {
    producto: producto.nombre,
    servicio: producto.servicio,
    referencia: referenciaEnmascarada,
    monto,
    folio: null,
    codigoError: codigo ?? `HTTP ${error.status}`,
    motivo: motivo(codigo, error.message),
    explicacion: explicar({ codigo, mensaje: error.message, status: error.status }),
    autorizacion: null,
    autorizacionBancaria: null,
    upc: envio?.upc ?? null,
    fechaEnvio: envio?.fechaEnvio ?? null,
    leyenda: leyenda({ servicio: producto.servicio, categoria: producto.categoria }),
  };
}

/**
 * Regla de la app móvil (confirmar_pago_screen.dart): los errores de datos o sesión (400, 401, 404) se corrigen en la
 * misma pantalla, y los de red son inciertos (se reintenta con la misma llave). Cualquier otro error sin folio
 * muestra el comprobante "Pago no procesado".
 */
export const esPagoNoProcesado = (error) => Boolean(error) && !error.esDeRed && ![400, 401, 404].includes(error.status);
