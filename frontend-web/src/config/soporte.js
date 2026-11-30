/** Datos de atención a clientes (los mismos en la web, la app y el correo del backend). */
export const SOPORTE = {
  titulo: '¿Necesitas ayuda? Atención a clientes',
  correo: 'atencionaclientes@hasanipagos.mx',
  telefono: '800 123 4567',
  telefonoMarcar: '8001234567',
  horario: 'Lunes a viernes, de 9:00 a 18:00. Ten a la mano tu UPC.',
};

/** El mismo bloque como texto. */
export const TEXTO_SOPORTE = `${SOPORTE.titulo}\nCorreo: ${SOPORTE.correo} · Teléfono: ${SOPORTE.telefono}\n${SOPORTE.horario}`;

/** Asunto del correo a soporte, p. ej. "Pago no procesado - UPC 036000291452". */
export function asuntoSoporte({ upc, folio, tema = 'Pago no procesado' } = {}) {
  if (upc) return `${tema} - UPC ${upc}`;
  return folio ? `${tema} - folio ${folio}` : tema;
}

export function mailtoSoporte({ upc, folio, tema } = {}) {
  const cuerpo = ['Hola, necesito ayuda con esta operación.', upc && `UPC: ${upc}`, folio && `Folio: ${folio}`].filter(Boolean).join('\n');
  return `mailto:${SOPORTE.correo}?subject=${encodeURIComponent(asuntoSoporte({ upc, folio, tema }))}&body=${encodeURIComponent(cuerpo)}`;
}

export const telSoporte = () => `tel:${SOPORTE.telefonoMarcar}`;
