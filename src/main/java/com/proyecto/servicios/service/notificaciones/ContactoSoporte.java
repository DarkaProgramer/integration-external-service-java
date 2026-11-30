package com.proyecto.servicios.service.notificaciones;

/**
 * Datos de atención a clientes que se muestran en el correo de un pago rechazado o pendiente. Se configuran con
 * {@code soporte.correo}, {@code soporte.telefono} y {@code soporte.horario}; son los mismos que muestran la web y la app.
 */
public record ContactoSoporte(String correo, String telefono, String horario) {

    public static final String TITULO = "¿Necesitas ayuda? Atención a clientes";

    public static final ContactoSoporte DEFECTO = new ContactoSoporte("atencionaclientes@hasanipagos.mx", "800 123 4567",
            "Lunes a viernes, de 9:00 a 18:00. Ten a la mano tu UPC.");

    public ContactoSoporte {
        correo = correo == null || correo.isBlank() ? "atencionaclientes@hasanipagos.mx" : correo.trim();
        telefono = telefono == null || telefono.isBlank() ? "800 123 4567" : telefono.trim();
        horario = horario == null || horario.isBlank() ? "Lunes a viernes, de 9:00 a 18:00. Ten a la mano tu UPC." : horario.trim();
    }

    /** Solo dígitos, para el enlace tel:. */
    public String telefonoMarcar() {
        return telefono.replaceAll("\\D", "");
    }
}
