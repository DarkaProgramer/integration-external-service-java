package com.proyecto.servicios.client.brevo;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.proyecto.servicios.service.notificaciones.NotificadorComprobante.CorreoSaliente;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

@DisplayName("Brevo - envío del comprobante por correo")
class BrevoCorreoClientTest {

    private static final CorreoSaliente CORREO =
            new CorreoSaliente("cliente@ejemplo.com", "Ana López", "Pago exitoso · folio abc", "<p>Hola</p>");

    private HttpServer servidor;
    private final AtomicInteger status = new AtomicInteger(201);
    private final List<Peticion> peticiones = Collections.synchronizedList(new ArrayList<>());

    record Peticion(String metodo, String ruta, String apiKey, String contentType, String cuerpo) {
    }

    @BeforeEach
    void iniciar() throws IOException {
        servidor = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        servidor.createContext("/", ex -> {
            String cuerpo = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            peticiones.add(new Peticion(ex.getRequestMethod(), ex.getRequestURI().getPath(),
                    ex.getRequestHeaders().getFirst("api-key"), ex.getRequestHeaders().getFirst("Content-Type"), cuerpo));
            byte[] respuesta = "{\"messageId\":\"<1@brevo>\"}".getBytes(StandardCharsets.UTF_8);
            ex.getResponseHeaders().add("Content-Type", "application/json");
            ex.sendResponseHeaders(status.get(), respuesta.length);
            try (OutputStream os = ex.getResponseBody()) {
                os.write(respuesta);
            }
        });
        servidor.start();
    }

    @AfterEach
    void detener() {
        servidor.stop(0);
    }

    private String url() {
        return "http://127.0.0.1:" + servidor.getAddress().getPort();
    }

    @Test
    @DisplayName("Manda POST /v3/smtp/email con el encabezado api-key y el JSON de Brevo")
    void enviaConEncabezadosYCuerpo() throws Exception {
        BrevoCorreoClient cliente = new BrevoCorreoClient(url(), "llave-secreta", "pagos@hasani.mx", "Hasani Pagos");

        assertThat(cliente.habilitado()).isTrue();
        assertThat(cliente.enviar(CORREO)).isTrue();

        assertThat(peticiones).singleElement().satisfies(p -> {
            assertThat(p.metodo()).isEqualTo("POST");
            assertThat(p.ruta()).isEqualTo("/v3/smtp/email");
            assertThat(p.apiKey()).isEqualTo("llave-secreta");
            assertThat(p.contentType()).startsWith("application/json");
        });
        JsonNode json = new ObjectMapper().readTree(peticiones.get(0).cuerpo());
        assertThat(json.path("sender").path("email").asText()).isEqualTo("pagos@hasani.mx");
        assertThat(json.path("sender").path("name").asText()).isEqualTo("Hasani Pagos");
        assertThat(json.path("to")).hasSize(1);
        assertThat(json.path("to").get(0).path("email").asText()).isEqualTo("cliente@ejemplo.com");
        assertThat(json.path("to").get(0).path("name").asText()).isEqualTo("Ana López");
        assertThat(json.path("subject").asText()).isEqualTo("Pago exitoso · folio abc");
        assertThat(json.path("htmlContent").asText()).isEqualTo("<p>Hola</p>");
    }

    @Test
    @DisplayName("Sin BREVO_API_KEY o sin remitente queda deshabilitado y no hace ninguna petición")
    void deshabiladoSinConfiguracion() {
        BrevoCorreoClient sinLlave = new BrevoCorreoClient(url(), "  ", "pagos@hasani.mx", "Hasani Pagos");
        BrevoCorreoClient sinRemitente = new BrevoCorreoClient(url(), "llave", "", null);

        assertThat(sinLlave.habilitado()).isFalse();
        assertThat(sinRemitente.habilitado()).isFalse();
        assertThat(sinLlave.enviar(CORREO)).isFalse();
        assertThat(sinRemitente.enviar(CORREO)).isFalse();
        assertThat(peticiones).isEmpty();
    }

    @Test
    @DisplayName("Si Brevo responde con error, no lanza excepción")
    void errorDeBrevoNoSePropaga() {
        status.set(401);
        BrevoCorreoClient cliente = new BrevoCorreoClient(url(), "llave-mala", "pagos@hasani.mx", "Hasani Pagos");

        assertThatCode(() -> assertThat(cliente.enviar(CORREO)).isFalse()).doesNotThrowAnyException();
        status.set(500);
        assertThatCode(() -> assertThat(cliente.enviar(CORREO)).isFalse()).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Si Brevo no está disponible (conexión rechazada), no lanza excepción")
    void sinConexionNoSePropaga() throws IOException {
        int puertoLibre;
        try (ServerSocket s = new ServerSocket(0)) {
            puertoLibre = s.getLocalPort();
        }
        BrevoCorreoClient cliente = new BrevoCorreoClient("http://127.0.0.1:" + puertoLibre, "llave", "pagos@hasani.mx", "Hasani Pagos");

        assertThatCode(() -> assertThat(cliente.enviar(CORREO)).isFalse()).doesNotThrowAnyException();
    }
}
