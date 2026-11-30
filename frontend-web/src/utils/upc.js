/**
 * UPC de la operación: código de 12 dígitos (formato UPC-A, el último es dígito verificador) que se genera una
 * vez por intento de pago y se manda junto con la hora local. Sirve para rastrear la operación en el comprobante,
 * incluso cuando el pago no se procesa y el servicio no devuelve folio. Igual que la app móvil (upc.dart).
 */

/** Dígito verificador UPC-A: posiciones impares ×3, pares ×1. */
export function digitoVerificadorUpc(once) {
  let suma = 0;
  for (let i = 0; i < 11; i++) {
    const d = Number(once[i]);
    suma += i % 2 === 0 ? d * 3 : d;
  }
  return String((10 - (suma % 10)) % 10);
}

export function generarUpc() {
  // Aleatorio criptográfico; se descartan los bytes >= 250 para que los 10 dígitos salgan con la misma probabilidad
  let base = '';
  while (base.length < 11) {
    for (const b of globalThis.crypto.getRandomValues(new Uint8Array(16))) {
      if (b < 250 && base.length < 11) base += String(b % 10);
    }
  }
  return base + digitoVerificadorUpc(base);
}

export const esUpcValido = (upc) => /^\d{12}$/.test(upc ?? '') && digitoVerificadorUpc(upc.slice(0, 11)) === upc[11];

/** Hora local con zona horaria, p. ej. 2026-11-27T18:05:12-06:00. */
export function horaLocalIso(t = new Date()) {
  const dos = (n) => String(n).padStart(2, '0');
  const offset = -t.getTimezoneOffset();
  const signo = offset < 0 ? '-' : '+';
  const h = dos(Math.floor(Math.abs(offset) / 60));
  const m = dos(Math.abs(offset) % 60);
  return `${t.getFullYear()}-${dos(t.getMonth() + 1)}-${dos(t.getDate())}T${dos(t.getHours())}:${dos(t.getMinutes())}:${dos(t.getSeconds())}${signo}${h}:${m}`;
}
