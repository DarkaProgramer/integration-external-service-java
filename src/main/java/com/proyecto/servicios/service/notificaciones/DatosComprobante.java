package com.proyecto.servicios.service.notificaciones;

import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.regex.Pattern;

/**
 * Datos opcionales que manda la app móvil en encabezados ({@code X-UPC} y {@code X-Hora-Local}) y que solo se usan
 * en el correo del comprobante (no se guardan en la base de datos). Un valor inválido se ignora.
 */
public record DatosComprobante(String upc, OffsetDateTime horaLocal) {

    public static final DatosComprobante NINGUNO = new DatosComprobante(null, null);

    private static final Pattern UPC = Pattern.compile("^\\d{12}$");
    private static final int LARGO_MAXIMO_HORA = 40;

    public static DatosComprobante desdeEncabezados(String upc, String horaLocal) {
        String upcValido = upc != null && UPC.matcher(upc).matches() ? upc : null;
        OffsetDateTime hora = null;
        if (horaLocal != null && !horaLocal.isBlank() && horaLocal.length() <= LARGO_MAXIMO_HORA) {
            try {
                hora = OffsetDateTime.parse(horaLocal.trim());
            } catch (DateTimeParseException e) {
                hora = null;
            }
        }
        return upcValido == null && hora == null ? NINGUNO : new DatosComprobante(upcValido, hora);
    }
}
