package com.proyecto.servicios.seguridad;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.time.Duration;
import java.time.YearMonth;
import java.util.List;
import java.util.UUID;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Pruebas de seguridad de las entradas (modo simulado, todo el flujo HTTP real): una entrada maliciosa o inválida
 * siempre termina en un error de validación claro y nunca en una referencia validada, una tarjeta guardada o un pago.
 */
@SpringBootTest(properties = "gestopago.modo=simulado")
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("Seguridad: entradas inválidas o maliciosas se rechazan")
class SeguridadEntradasIntegrationTest {

    private static final String VALIDAR = "/api/pagos/referencias/validar";
    private static final String TARJETAS = "/api/tarjetas";
    private static final String PAGOS = "/api/pagos/servicios";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private TokenClienteService tokenClienteService;

    private String token;

    @BeforeEach
    void setUp() {
        token = "Bearer " + tokenClienteService.emitir(System.nanoTime() % 1_000_000 + 1,
                List.of(ClienteAutenticado.PERMISO_PAGAR_SERVICIOS), Duration.ofMinutes(5));
    }

    private ResultActions validar(String idServicio, String idProducto, String referencia) throws Exception {
        String body = "{\"idServicio\":\"" + idServicio + "\",\"idProducto\":\"" + idProducto + "\",\"referencia\":"
                + json(referencia) + "}";
        return mockMvc.perform(post(VALIDAR).header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private static String json(String texto) {
        return "\"" + texto.replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
    }

    @Nested
    @DisplayName("Referencias por tipo de servicio")
    class Referencias {

        @ParameterizedTest(name = "Recarga Telcel con \"{0}\" → rechazada")
        @ValueSource(strings = {"55123A5678", "551234567", "55123456789", "0512345678", "1512345678", "5555555555",
                "55 1234 5678", "55-1234-5678", "+525512345678", "' OR '1'='1", "5512345678; DROP TABLE pagos",
                "<script>x</script>", "٥٥١٢٣٤٥٦٧٨", "５５１２３４５６７８", "55123456 78"})
        void recargaInvalida(String referencia) throws Exception {
            validar("101", "100", referencia)
                    .andExpect(status().is4xxClientError())
                    .andExpect(jsonPath("$.datos").doesNotExist())
                    .andExpect(jsonPath("$.mensaje").exists());
        }

        @Test
        @DisplayName("Recarga con celular válido de 10 dígitos → validada")
        void recargaValida() throws Exception {
            validar("101", "100", "5512345678").andExpect(status().isOk())
                    .andExpect(jsonPath("$.datos.validacionId").exists());
        }

        @Test
        @DisplayName("Mensaje claro: el celular solo admite números")
        void mensajeClaro() throws Exception {
            validar("101", "100", "55ABC45678").andExpect(status().isUnprocessableEntity())
                    .andExpect(jsonPath("$.mensaje").value("El número celular solo admite números (sin letras, espacios ni guiones)"));
            validar("101", "100", "551234").andExpect(status().isUnprocessableEntity())
                    .andExpect(jsonPath("$.mensaje").value("El número celular debe tener exactamente 10 dígitos"));
        }

        @ParameterizedTest(name = "{0} con \"{2}\" → {3}")
        @CsvSource({
                // servicio, producto, referencia, ¿válida?
                "CFE,       201/1, 123456789012,                    true",
                "CFE,       201/1, 123456789012345678901234567890,  true",
                "CFE,       201/1, 1234567890123,                   false",
                "CFE,       201/1, 12345678901A,                    false",
                "Agua,      301/1, 00123456,                        true",
                "Agua,      301/1, 12345,                           false",
                "Agua,      301/1, ABC123456,                       false",
                "Telmex,    401/1, 5551234567,                      true",
                "Telmex,    401/1, 555123456,                       false",
                "Izzi,      402/1, 12345678,                        true",
                "Izzi,      402/1, 1234567,                         false",
                "Izzi,      402/1, 1234567890123,                   false",
                "Sky,       501/1, 501234567890,                    true",
                "Sky,       501/1, 50123456789,                     false",
                "Spotify,   702/115, 5512345678,                    true",
                "Spotify,   702/115, usuario@correo.com,            false",
                "Xbox,      703/200, XXXXX-XXXXX,                   false",
                "Netflix,   701/150, 0012345678,                    false"
        })
        void formatosPorServicio(String servicio, String producto, String referencia, boolean valida) throws Exception {
            String[] ids = producto.split("/");
            validar(ids[0], ids[1], referencia).andExpect(valida ? status().isOk() : status().isUnprocessableEntity());
        }

        @Test
        @DisplayName("Referencia de más de 40 caracteres → 400 antes de procesarla")
        void referenciaGigante() throws Exception {
            validar("101", "100", "5".repeat(41)).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.detalles.referencia").exists());
        }

        @Test
        @DisplayName("Servicio o producto inexistente o con inyección → rechazado")
        void idsManipulados() throws Exception {
            validar("999", "1", "5512345678").andExpect(status().isUnprocessableEntity());
            validar("101 OR 1=1", "100", "5512345678").andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.detalles.idServicio").exists());
        }

        @Test
        @DisplayName("El catálogo envía las reglas a la web y la app (tipo, largo, ejemplo)")
        void catalogoExponeReglas() throws Exception {
            mockMvc.perform(get("/api/catalogo/productos").header("Authorization", token))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.datos[0].referencia.tipo").value("CELULAR"))
                    .andExpect(jsonPath("$.datos[0].referencia.longitudMaxima").value(10))
                    .andExpect(jsonPath("$.datos[0].referencia.ejemplo").value("5512345678"));
        }
    }

    @Nested
    @DisplayName("Formulario de tarjeta")
    class Tarjetas {

        private final int anioFuturo = YearMonth.now().plusYears(2).getYear();

        private String tarjeta(String numero, String titular, int mes, int anio, String cvv) {
            return "{\"numero\":" + json(numero) + ",\"titular\":" + json(titular) + ",\"mesVencimiento\":" + mes
                    + ",\"anioVencimiento\":" + anio + ",\"cvv\":" + json(cvv) + "}";
        }

        private ResultActions guardar(String body) throws Exception {
            return mockMvc.perform(post(TARJETAS).header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content(body));
        }

        @Test
        @DisplayName("Tarjeta de débito válida → guardada")
        void valida() throws Exception {
            guardar(tarjeta("4000 1234 5675 9010", "JUAN PEREZ", 12, anioFuturo, "123")).andExpect(status().isCreated());
        }

        @ParameterizedTest(name = "Número \"{0}\" → 400")
        @ValueSource(strings = {"4000123456759011", "400012345675", "40001234567590101234", "4000abcd56759010",
                "4000-1234-5675-9010", "' OR 1=1 --", "4000  1234 5675 9010", "٤٠٠٠١٢٣٤٥٦٧٥٩٠١٠"})
        void numeroInvalido(String numero) throws Exception {
            guardar(tarjeta(numero, "JUAN PEREZ", 12, anioFuturo, "123")).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.detalles.numero").exists());
        }

        @Test
        @DisplayName("Luhn incorrecto: mensaje claro")
        void luhn() throws Exception {
            guardar(tarjeta("4000123456759011", "JUAN PEREZ", 12, anioFuturo, "123")).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.detalles.numero").value(containsString("no es válido")));
        }

        @Test
        @DisplayName("Tarjeta vencida o con vigencia absurda → 400")
        void vencida() throws Exception {
            YearMonth pasado = YearMonth.now().minusMonths(1);
            guardar(tarjeta("4000123456759010", "JUAN PEREZ", pasado.getMonthValue(), pasado.getYear(), "123"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.detalles.anioVencimiento").value("La tarjeta está vencida"));
            guardar(tarjeta("4000123456759010", "JUAN PEREZ", 1, YearMonth.now().getYear() + 30, "123"))
                    .andExpect(status().isBadRequest());
            guardar(tarjeta("4000123456759010", "JUAN PEREZ", 13, anioFuturo, "123"))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.detalles.mesVencimiento").exists());
        }

        @ParameterizedTest(name = "CVV \"{0}\" → 400")
        @ValueSource(strings = {"12", "12345", "12a", "abc", "1 2", ""})
        void cvvInvalido(String cvv) throws Exception {
            guardar(tarjeta("4000123456759010", "JUAN PEREZ", 12, anioFuturo, cvv)).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.detalles.cvv").exists());
        }

        @ParameterizedTest(name = "Titular \"{0}\" → 400")
        @ValueSource(strings = {"JUAN P3REZ", "<script>alert(1)</script>", "JUAN'; DROP TABLE--", "----- -----",
                "JUAN  PEREZ  ", "AB", "JUAN 😀 PEREZ"})
        void titularInvalido(String titular) throws Exception {
            guardar(tarjeta("4000123456759010", titular, 12, anioFuturo, "123")).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.detalles.titular").exists());
        }

        @Test
        @DisplayName("Titular de más de 60 caracteres → 400")
        void titularLargo() throws Exception {
            guardar(tarjeta("4000123456759010", "A".repeat(61), 12, anioFuturo, "123")).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.detalles.titular").exists());
        }

        @Test
        @DisplayName("Titulares válidos con acentos, punto y apóstrofo → guardados")
        void titularesValidos() throws Exception {
            guardar(tarjeta("5200123456754321", "MARÍA JOSÉ O'NEIL", 12, anioFuturo, "123")).andExpect(status().isCreated());
            guardar(tarjeta("4000123456759010", "JUAN P. PÉREZ", 12, anioFuturo, "123")).andExpect(status().isCreated());
        }
    }

    @Nested
    @DisplayName("Exploits comunes")
    class Exploits {

        @Test
        @DisplayName("Sin token, token falso o token sin firma (alg none) → 401 en todos los endpoints de pago")
        void sinAutenticacion() throws Exception {
            String sinFirma = "Bearer eyJhbGciOiJub25lIn0.eyJpc3MiOiJoYXNhbmktcGFnb3MiLCJzdWIiOiIxIiwic2NvcGUiOiJwYWdvczpzZXJ2aWNpb3MifQ.";
            for (String auth : new String[]{null, "Bearer abc.def.ghi", sinFirma, "Basic dXNlcjpwYXNz"}) {
                var peticion = post(VALIDAR).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idServicio\":\"101\",\"idProducto\":\"100\",\"referencia\":\"5512345678\"}");
                if (auth != null) {
                    peticion.header("Authorization", auth);
                }
                mockMvc.perform(peticion).andExpect(status().isUnauthorized());
            }
            mockMvc.perform(get(TARJETAS)).andExpect(status().isUnauthorized());
            mockMvc.perform(post(PAGOS).header("Idempotency-Key", UUID.randomUUID().toString())
                    .contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isUnauthorized());
        }

        @Test
        @DisplayName("Token firmado con otro secreto → 401")
        void tokenDeOtroSecreto() throws Exception {
            TokenClienteService otro = new TokenClienteService("otro-secreto-distinto-de-al-menos-32-bytes", "hasani-pagos",
                    java.time.Clock.systemUTC());
            String falso = "Bearer " + otro.emitir(1L, List.of(ClienteAutenticado.PERMISO_PAGAR_SERVICIOS), Duration.ofMinutes(5));
            mockMvc.perform(get(TARJETAS).header("Authorization", falso)).andExpect(status().isUnauthorized());
        }

        @Test
        @DisplayName("Monto manipulado: pagar $1 una recarga de $100 → 422, el precio sale del catálogo")
        void montoManipulado() throws Exception {
            String body = validar("101", "100", "5512345678").andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
            String validacionId = body.replaceAll(".*\"validacionId\":\"([^\"]+)\".*", "$1");
            String pago = "{\"numeroCuenta\":\"1234567890\",\"idServicio\":\"101\",\"idProducto\":\"100\",\"referencia\":\"5512345678\","
                    + "\"validacionId\":\"" + validacionId + "\",\"monto\":1.00,\"tarjeta\":{\"numero\":\"4000123456759010\","
                    + "\"titular\":\"JUAN PEREZ\",\"mesVencimiento\":12,\"anioVencimiento\":" + YearMonth.now().plusYears(2).getYear()
                    + ",\"cvv\":\"123\"}}";
            mockMvc.perform(post(PAGOS).header("Authorization", token).header("Idempotency-Key", UUID.randomUUID().toString())
                            .contentType(MediaType.APPLICATION_JSON).content(pago))
                    .andExpect(status().isUnprocessableEntity())
                    .andExpect(jsonPath("$.error").value("Monto no permitido"));
            // Monto negativo o con más de 2 decimales: 400
            mockMvc.perform(post(PAGOS).header("Authorization", token).header("Idempotency-Key", UUID.randomUUID().toString())
                            .contentType(MediaType.APPLICATION_JSON).content(pago.replace("\"monto\":1.00", "\"monto\":-100")))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.detalles.monto").exists());
            mockMvc.perform(post(PAGOS).header("Authorization", token).header("Idempotency-Key", UUID.randomUUID().toString())
                            .contentType(MediaType.APPLICATION_JSON).content(pago.replace("\"monto\":1.00", "\"monto\":99.999")))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.detalles.monto").exists());
        }

        @Test
        @DisplayName("Campos que solo asigna el servidor (estatus, precio, clienteId) → 400")
        void camposDelServidor() throws Exception {
            for (String extra : new String[]{"\"estatus\":\"APROBADA\"", "\"precio\":1", "\"clienteId\":2", "\"numeroValido\":true"}) {
                mockMvc.perform(post(VALIDAR).header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                                .content("{\"idServicio\":\"101\",\"idProducto\":\"100\",\"referencia\":\"5512345678\"," + extra + "}"))
                        .andExpect(status().isBadRequest())
                        .andExpect(jsonPath("$.error").value("Campo no permitido"));
            }
        }

        @Test
        @DisplayName("Cuerpo de más de 16 KB → 413 sin procesarlo")
        void cuerpoGigante() throws Exception {
            String enorme = "{\"idServicio\":\"101\",\"idProducto\":\"100\",\"referencia\":\"" + "5".repeat(20_000) + "\"}";
            mockMvc.perform(post(VALIDAR).header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content(enorme))
                    .andExpect(status().isPayloadTooLarge());
        }

        @Test
        @DisplayName("JSON mal formado o con tipos incorrectos → 400 sin detalles internos")
        void jsonMalFormado() throws Exception {
            mockMvc.perform(post(VALIDAR).header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content("{\"idServicio\":"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.mensaje").value(org.hamcrest.Matchers.not(containsString("Exception"))));
            mockMvc.perform(post(VALIDAR).header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                            .content("{\"idServicio\":[\"101\"],\"idProducto\":\"100\",\"referencia\":\"5512345678\"}"))
                    .andExpect(status().isBadRequest());
        }

        @Test
        @DisplayName("Administración de clientes sin token de administrador → 401/403")
        void adminClientes() throws Exception {
            mockMvc.perform(post("/api/clientes/buscar").contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isUnauthorized());
            mockMvc.perform(post("/api/clientes/buscar").header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isForbidden());
            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete("/personas")
                            .contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isUnauthorized());
        }
    }
}
