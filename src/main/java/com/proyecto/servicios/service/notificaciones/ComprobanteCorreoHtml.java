package com.proyecto.servicios.service.notificaciones;

import com.proyecto.servicios.model.pagos.PagoServicioResponseDto;
import com.proyecto.servicios.model.pagos.ResultadoPago;
import org.springframework.web.util.HtmlUtils;

import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Arma el asunto y el HTML (CSS en línea, compatible con clientes de correo) del comprobante. Todos los valores
 * se escapan. La referencia y la tarjeta llegan ya enmascaradas desde {@link PagoServicioResponseDto}.
 */
public final class ComprobanteCorreoHtml {

    private static final Locale MX = Locale.forLanguageTag("es-MX");
    private static final DateTimeFormatter FECHA = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm:ss", MX);
    private static final DateTimeFormatter FECHA_ZONA = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm:ss xxx", MX);

    private ComprobanteCorreoHtml() {
    }

    public static String titulo(PagoServicioResponseDto pago) {
        return switch (ResultadoPago.de(pago.getEstatus())) {
            case EXITOSO -> "Pago exitoso";
            case RECHAZADO -> "Pago rechazado - operación no válida";
            case PENDIENTE -> "Pago pendiente";
        };
    }

    public static String asunto(PagoServicioResponseDto pago) {
        String servicio = pago.getServicio() == null ? "" : " " + pago.getServicio();
        return titulo(pago) + servicio + " · folio " + pago.getFolio();
    }

    /**
     * @param nombreCliente   nombre para el saludo (puede ser null)
     * @param codigoProveedor código de respuesta del proveedor; solo se muestra si el pago fue rechazado
     */
    public static String html(PagoServicioResponseDto pago, String nombreCliente, String codigoProveedor,
                              DatosComprobante datos) {
        ResultadoPago resultado = ResultadoPago.de(pago.getEstatus());
        String color = switch (resultado) {
            case EXITOSO -> "#1b7f3b";
            case RECHAZADO -> "#b3261e";
            case PENDIENTE -> "#9a6700";
        };
        DatosComprobante extra = datos == null ? DatosComprobante.NINGUNO : datos;

        Map<String, String> filas = new LinkedHashMap<>();
        filas.put("Servicio", pago.getServicio());
        filas.put("Producto", pago.getProducto());
        filas.put("Referencia", pago.getReferencia());
        filas.put("Monto", monto(pago.getMonto()));
        filas.put("Folio", pago.getFolio());
        filas.put("Folio del proveedor", pago.getFolioProveedor());
        filas.put("Autorización del proveedor", pago.getAutorizacionProveedor());
        filas.put("Tarjeta", pago.getTarjeta());
        filas.put("Fecha de operación", pago.getFechaOperacion() == null ? null : FECHA.format(pago.getFechaOperacion()));
        filas.put("Hora local", extra.horaLocal() == null ? null : FECHA_ZONA.format(extra.horaLocal()));
        filas.put("UPC", extra.upc());
        filas.put("Estado", pago.getEstatus() == null ? null : pago.getEstatus().name());
        if (resultado == ResultadoPago.RECHAZADO) {
            filas.put("Código de rechazo", codigoProveedor);
        }
        filas.put("Mensaje", pago.getMensaje());

        StringBuilder html = new StringBuilder(2048);
        html.append("<!DOCTYPE html><html lang=\"es\"><head><meta charset=\"UTF-8\"><title>")
                .append(e(titulo(pago))).append("</title></head>")
                .append("<body style=\"margin:0;padding:24px;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:#1f2328;\">")
                .append("<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:560px;margin:0 auto;background:#ffffff;border-radius:8px;border:1px solid #d0d7de;\">")
                .append("<tr><td style=\"padding:20px 24px;border-bottom:4px solid ").append(color).append(";\">")
                .append("<div style=\"font-size:13px;color:#57606a;\">Hasani Pagos · Comprobante de pago</div>")
                .append("<h1 style=\"margin:6px 0 0;font-size:22px;color:").append(color).append(";\">")
                .append(e(titulo(pago))).append("</h1></td></tr>")
                .append("<tr><td style=\"padding:16px 24px;\">");
        if (nombreCliente != null && !nombreCliente.isBlank()) {
            html.append("<p style=\"margin:0 0 12px;font-size:15px;\">Hola ").append(e(nombreCliente.trim())).append(",</p>");
        }
        html.append("<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"font-size:14px;border-collapse:collapse;\">");
        filas.forEach((etiqueta, valor) -> {
            if (valor != null && !valor.isBlank()) {
                html.append("<tr><td style=\"padding:6px 8px 6px 0;color:#57606a;vertical-align:top;white-space:nowrap;\">")
                        .append(e(etiqueta))
                        .append("</td><td style=\"padding:6px 0;font-weight:bold;word-break:break-all;\">")
                        .append(e(valor)).append("</td></tr>");
            }
        });
        html.append("</table></td></tr>")
                .append("<tr><td style=\"padding:12px 24px 20px;font-size:12px;color:#57606a;\">")
                .append("Este correo se envió automáticamente; no respondas a este mensaje. ")
                .append("Si no reconoces esta operación, contacta a soporte con el folio.")
                .append("</td></tr></table></body></html>");
        return html.toString();
    }

    private static String monto(BigDecimal monto) {
        return monto == null ? null : NumberFormat.getCurrencyInstance(MX).format(monto) + " MXN";
    }

    private static String e(String valor) {
        return HtmlUtils.htmlEscape(valor, "UTF-8");
    }
}
