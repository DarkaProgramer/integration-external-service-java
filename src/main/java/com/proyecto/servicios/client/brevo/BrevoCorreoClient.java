package com.proyecto.servicios.client.brevo;

import com.proyecto.servicios.service.notificaciones.NotificadorComprobante;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Envío de correos transaccionales con la API HTTP de Brevo ({@code POST /v3/smtp/email}).
 * Se activa solo si están definidas {@code BREVO_API_KEY} y {@code CORREO_REMITENTE}; sin ellas no hace nada.
 * Nunca registra la llave, el destinatario ni el contenido del correo.
 */
@Slf4j
@Component
public class BrevoCorreoClient implements NotificadorComprobante {

    static final String RUTA = "/v3/smtp/email";
    private static final Duration TIEMPO_LIMITE = Duration.ofSeconds(5);

    private final RestClient restClient;
    private final String apiKey;
    private final String remitente;
    private final String remitenteNombre;
    private final boolean habilitado;

    public BrevoCorreoClient(@Value("${brevo.url:https://api.brevo.com}") String url,
                             @Value("${brevo.api-key:}") String apiKey,
                             @Value("${correo.remitente:}") String remitente,
                             @Value("${correo.remitente-nombre:Hasani Pagos}") String remitenteNombre) {
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.remitente = remitente == null ? "" : remitente.trim();
        this.remitenteNombre = remitenteNombre == null || remitenteNombre.isBlank() ? "Hasani Pagos" : remitenteNombre.trim();
        this.habilitado = !this.apiKey.isEmpty() && !this.remitente.isEmpty();

        HttpClient http = HttpClient.newBuilder().connectTimeout(TIEMPO_LIMITE).build();
        JdkClientHttpRequestFactory fabrica = new JdkClientHttpRequestFactory(http);
        fabrica.setReadTimeout(TIEMPO_LIMITE);
        this.restClient = RestClient.builder()
                .baseUrl(url == null || url.isBlank() ? "https://api.brevo.com" : url.trim())
                .requestFactory(fabrica)
                .build();

        if (habilitado) {
            log.info("Envío de comprobantes por correo habilitado (Brevo)");
        } else {
            log.info("Envío de comprobantes por correo deshabilitado: faltan BREVO_API_KEY o CORREO_REMITENTE");
        }
    }

    @Override
    public boolean habilitado() {
        return habilitado;
    }

    @Override
    public boolean enviar(CorreoSaliente correo) {
        if (!habilitado || correo == null || correo.para() == null || correo.para().isBlank()) {
            return false;
        }
        Map<String, Object> destinatario = new LinkedHashMap<>();
        destinatario.put("email", correo.para());
        if (correo.nombre() != null && !correo.nombre().isBlank()) {
            destinatario.put("name", correo.nombre());
        }
        Map<String, Object> cuerpo = new LinkedHashMap<>();
        cuerpo.put("sender", Map.of("email", remitente, "name", remitenteNombre));
        cuerpo.put("to", List.of(destinatario));
        cuerpo.put("subject", correo.asunto());
        cuerpo.put("htmlContent", correo.html());
        try {
            restClient.post()
                    .uri(RUTA)
                    .header("api-key", apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(cuerpo)
                    .retrieve()
                    .toBodilessEntity();
            return true;
        } catch (RestClientResponseException e) {
            log.warn("Brevo rechazó el correo: status={}", e.getStatusCode().value());
            return false;
        } catch (RuntimeException e) {
            log.warn("No se pudo contactar a Brevo: error={}", e.getClass().getSimpleName());
            return false;
        }
    }
}
