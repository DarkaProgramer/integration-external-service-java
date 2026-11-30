package com.proyecto.servicios.service.notificaciones;

import com.proyecto.servicios.entity.client.Cliente;
import com.proyecto.servicios.entity.pagos.EstatusPago;
import com.proyecto.servicios.model.pagos.PagoServicioResponseDto;
import com.proyecto.servicios.model.pagos.ResultadoPago;
import com.proyecto.servicios.repositorys.ClienteRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@DisplayName("Comprobante por correo: contenido y envío seguro")
class ComprobanteCorreoTest {

    private static PagoServicioResponseDto pago(EstatusPago estatus, String producto) {
        return PagoServicioResponseDto.builder()
                .folio("f-123")
                .estatus(estatus)
                .resultado(ResultadoPago.de(estatus))
                .mensaje(ResultadoPago.mensaje(estatus))
                .servicio("Telcel")
                .producto(producto)
                .referencia("******5678")
                .monto(new BigDecimal("100.00"))
                .folioProveedor("GP-777")
                .autorizacionProveedor("48213907")
                .tarjeta("VISA •••• 9010")
                .fechaOperacion(LocalDateTime.of(2026, 11, 27, 18, 30, 5))
                .build();
    }

    @Test
    @DisplayName("Escapa todos los valores (no se puede inyectar HTML)")
    void escapaValores() {
        String html = ComprobanteCorreoHtml.html(pago(EstatusPago.APROBADA, "<script>alert('x')</script>"),
                "Ana <b>\"Hack\"</b>", null, DatosComprobante.NINGUNO);

        assertThat(html).doesNotContain("<script>", "<b>")
                .contains("&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt;", "Ana &lt;b&gt;&quot;Hack&quot;&lt;/b&gt;");
    }

    @Test
    @DisplayName("Título según el resultado; el rechazo incluye el código del proveedor")
    void tituloYCodigo() {
        assertThat(ComprobanteCorreoHtml.asunto(pago(EstatusPago.APROBADA, "Telcel $100"))).isEqualTo("Pago exitoso Telcel · folio f-123");
        assertThat(ComprobanteCorreoHtml.titulo(pago(EstatusPago.EN_CONCILIACION, "x"))).isEqualTo("Pago pendiente");

        String rechazo = ComprobanteCorreoHtml.html(pago(EstatusPago.RECHAZADA, "Telcel $100"), null, "05", DatosComprobante.NINGUNO);
        assertThat(rechazo).contains("Pago rechazado - operación no válida", "Código de rechazo", ">05<");
        String exito = ComprobanteCorreoHtml.html(pago(EstatusPago.APROBADA, "Telcel $100"), null, "00", DatosComprobante.NINGUNO);
        assertThat(exito).doesNotContain("Código de rechazo")
                .contains("******5678", "GP-777", "48213907", "VISA •••• 9010", "27/11/2026 18:30:05", "$100.00");
    }

    @Test
    @DisplayName("Rechazo: el mensaje aparece una sola vez, con atención a clientes y la autorización bancaria aparte")
    void rechazoSinRepetirYConContacto() {
        PagoServicioResponseDto rechazado = PagoServicioResponseDto.builder()
                .folio("f-9").estatus(EstatusPago.RECHAZADA).resultado(ResultadoPago.RECHAZADO)
                .mensaje(ResultadoPago.mensaje(EstatusPago.RECHAZADA)).servicio("Telcel").producto("Telcel $100")
                .monto(new BigDecimal("100.00")).autorizacion("880094").build();
        String html = ComprobanteCorreoHtml.html(rechazado, null, "05",
                DatosComprobante.desdeEncabezados("750123456789", null), ContactoSoporte.DEFECTO);

        String mensaje = "El proveedor rechazó el pago";
        assertThat(html.split(mensaje, -1)).hasSize(2); // una sola vez
        assertThat(html).contains("¿Necesitas ayuda? Atención a clientes", "atencionaclientes@hasanipagos.mx",
                        "tel:8001234567", "800 123 4567", "Lunes a viernes, de 9:00 a 18:00. Ten a la mano tu UPC.",
                        "UPC%20750123456789", "Sin autorización (no se aplicó)", "Autorización bancaria (cargo reembolsado)", "880094")
                .doesNotContain(">Mensaje<");

        String exito = ComprobanteCorreoHtml.html(pago(EstatusPago.APROBADA, "x"), null, null, DatosComprobante.NINGUNO);
        assertThat(exito).doesNotContain("Atención a clientes");
        assertThat(ComprobanteCorreoHtml.html(pago(EstatusPago.EN_CONCILIACION, "x"), null, null, DatosComprobante.NINGUNO))
                .contains("Atención a clientes", "Pago%20pendiente%20-%20folio%20f-123");
    }

    @Test
    @DisplayName("UPC y hora local: solo se aceptan si son válidos")
    void datosDeLaApp() {
        DatosComprobante ok = DatosComprobante.desdeEncabezados("750123456789", "2026-11-27T18:30:00-06:00");
        assertThat(ok.upc()).isEqualTo("750123456789");
        assertThat(ok.horaLocal()).isEqualTo(OffsetDateTime.parse("2026-11-27T18:30:00-06:00"));

        assertThat(DatosComprobante.desdeEncabezados("75012345678", "ayer")).isEqualTo(DatosComprobante.NINGUNO);
        assertThat(DatosComprobante.desdeEncabezados("<script>12345", "2026-11-27T18:30:00")).isEqualTo(DatosComprobante.NINGUNO);
        assertThat(DatosComprobante.desdeEncabezados(null, null)).isEqualTo(DatosComprobante.NINGUNO);

        String html = ComprobanteCorreoHtml.html(pago(EstatusPago.APROBADA, "x"), null, null, ok);
        assertThat(html).contains("750123456789", "27/11/2026 18:30:00 -06:00");
    }

    @Test
    @DisplayName("Si el proveedor de correo falla, el error no sale de EnvioComprobantes")
    void errorDelNotificadorNoSePropaga() {
        NotificadorComprobante notificador = mock(NotificadorComprobante.class);
        ClienteRepository repo = mock(ClienteRepository.class);
        Cliente cliente = new Cliente();
        cliente.setCorreo("ana@ejemplo.com");
        cliente.setNombre("Ana");
        when(notificador.habilitado()).thenReturn(true);
        when(repo.findById(1L)).thenReturn(Optional.of(cliente));
        when(notificador.enviar(any())).thenThrow(new IllegalStateException("caído"));

        EnvioComprobantes envio = new EnvioComprobantes(notificador, repo);
        assertThatCode(() -> envio.enviar(pago(EstatusPago.APROBADA, "x"), 1L, "00", DatosComprobante.NINGUNO))
                .doesNotThrowAnyException();
        verify(notificador).enviar(any());
    }

    @Test
    @DisplayName("Deshabilitado o cliente sin correo: no intenta enviar")
    void deshabilitadoOSinCorreo() {
        NotificadorComprobante notificador = mock(NotificadorComprobante.class);
        ClienteRepository repo = mock(ClienteRepository.class);
        EnvioComprobantes envio = new EnvioComprobantes(notificador, repo);

        when(notificador.habilitado()).thenReturn(false);
        envio.enviar(pago(EstatusPago.APROBADA, "x"), 1L, null, null);
        verifyNoInteractions(repo);

        when(notificador.habilitado()).thenReturn(true);
        when(repo.findById(2L)).thenReturn(Optional.of(new Cliente()));
        envio.enviar(pago(EstatusPago.APROBADA, "x"), 2L, null, null);
        verify(notificador, never()).enviar(any());
    }
}
