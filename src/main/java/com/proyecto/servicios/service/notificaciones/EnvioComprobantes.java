package com.proyecto.servicios.service.notificaciones;

import com.proyecto.servicios.config.CorreoAsyncConfig;
import com.proyecto.servicios.entity.client.Cliente;
import com.proyecto.servicios.model.pagos.PagoServicioResponseDto;
import com.proyecto.servicios.repositorys.ClienteRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;

import java.util.Optional;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Envía el comprobante al correo registrado del cliente, en segundo plano y después de que el resultado del pago
 * ya se guardó. Nunca cambia ni retrasa el resultado del pago: cualquier error se registra (solo folio y tipo de
 * error) y se descarta.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class EnvioComprobantes {

    private final NotificadorComprobante notificador;
    private final ClienteRepository clienteRepository;
    private ContactoSoporte soporte = ContactoSoporte.DEFECTO;

    /** Atención a clientes que se muestra en el correo (soporte.correo / soporte.telefono / soporte.horario). */
    @Autowired
    void configurarSoporte(@Value("${soporte.correo:}") String correo, @Value("${soporte.telefono:}") String telefono,
                           @Value("${soporte.horario:}") String horario) {
        this.soporte = new ContactoSoporte(correo, telefono, horario);
    }

    /**
     * @param pago            comprobante tal como se devolvió al cliente (referencia y tarjeta enmascaradas)
     * @param codigoProveedor código de respuesta del proveedor (se muestra solo en rechazos)
     */
    @Async(CorreoAsyncConfig.EJECUTOR_CORREO)
    public void enviar(PagoServicioResponseDto pago, Long clienteId, String codigoProveedor, DatosComprobante datos) {
        String folio = pago == null ? null : pago.getFolio();
        try {
            if (pago == null || clienteId == null || !notificador.habilitado()) {
                return;
            }
            Optional<Cliente> cliente = clienteRepository.findById(clienteId);
            String correo = cliente.map(Cliente::getCorreo).map(String::trim).orElse("");
            if (correo.isEmpty()) {
                log.info("Comprobante no enviado: folio={} motivo=cliente sin correo", folio);
                return;
            }
            String nombre = cliente.map(EnvioComprobantes::nombre).orElse(null);
            boolean enviado = notificador.enviar(new NotificadorComprobante.CorreoSaliente(correo, nombre,
                    ComprobanteCorreoHtml.asunto(pago), ComprobanteCorreoHtml.html(pago, nombre, codigoProveedor, datos, soporte)));
            if (enviado) {
                log.info("Comprobante enviado por correo: folio={} estatus={}", folio, pago.getEstatus());
            } else {
                log.warn("Comprobante no enviado: folio={}", folio);
            }
        } catch (RuntimeException e) {
            log.warn("Error al enviar el comprobante: folio={} error={}", folio, e.getClass().getSimpleName());
        }
    }

    private static String nombre(Cliente c) {
        String nombre = Stream.of(c.getNombre(), c.getApellidoPaterno())
                .filter(s -> s != null && !s.isBlank())
                .map(String::trim)
                .collect(Collectors.joining(" "));
        return nombre.isEmpty() ? null : nombre;
    }
}
