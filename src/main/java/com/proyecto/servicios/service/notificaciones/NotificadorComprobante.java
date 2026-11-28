package com.proyecto.servicios.service.notificaciones;

/**
 * Puerto para enviar el comprobante de pago por correo. La implementación real es
 * {@link com.proyecto.servicios.client.brevo.BrevoCorreoClient}; si no está configurada, queda deshabilitada.
 */
public interface NotificadorComprobante {

    /** false si falta la configuración (llave del proveedor o remitente): no se intenta enviar nada. */
    boolean habilitado();

    /**
     * Envía el correo. Nunca lanza excepciones por fallas del proveedor.
     *
     * @return true si el proveedor aceptó el correo
     */
    boolean enviar(CorreoSaliente correo);

    /** Correo listo para enviar: destinatario, asunto y cuerpo HTML ya escapado. */
    record CorreoSaliente(String para, String nombre, String asunto, String html) {
    }
}
