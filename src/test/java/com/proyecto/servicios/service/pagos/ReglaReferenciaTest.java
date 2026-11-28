package com.proyecto.servicios.service.pagos;

import com.proyecto.servicios.entity.pagos.EstatusPago;
import com.proyecto.servicios.model.pagos.ResultadoPago;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("ReglaReferencia y ResultadoPago")
class ReglaReferenciaTest {

    @Test
    void reglaGeneral() {
        ReglaReferencia r = ReglaReferencia.GENERAL;
        assertThat(r.errores(null)).contains("La referencia es obligatoria");
        assertThat(r.errores(" ")).isPresent();
        assertThat(r.errores("55-12")).contains("La referencia solo admite letras y dígitos, sin espacios ni símbolos");
        assertThat(r.errores("abc")).contains("La referencia debe tener entre 4 y 40 caracteres");
        assertThat(r.errores("ABC123")).isEmpty();
    }

    @Test
    void reglaNumericaYLimites() {
        ReglaReferencia r = new ReglaReferencia(10, 10, true);
        assertThat(r.errores("55123A5678")).contains("La referencia solo admite números (sin letras, espacios ni guiones)");
        assertThat(r.errores("55123")).contains("La referencia debe tener exactamente 10 dígitos");
        assertThat(r.errores("5512345678")).isEmpty();
        ReglaReferencia ajustada = new ReglaReferencia(0, 99, false);
        assertThat(ajustada.longitudMinima()).isEqualTo(1);
        assertThat(ajustada.longitudMaxima()).isEqualTo(40);
        assertThat(new ReglaReferencia(8, 3, false).longitudMaxima()).isEqualTo(8);
    }

    @Test
    void reglasPorServicio() {
        // Recargas: siempre celular a 10 dígitos, aunque el proveedor no informe el formato
        assertThat(ReglasReferencia.para("Telcel", "Recargas", ReglaReferencia.GENERAL)).isEqualTo(ReglasReferencia.CELULAR);
        assertThat(ReglasReferencia.para("AT&T", "Recargas de tiempo aire", null)).isEqualTo(ReglasReferencia.CELULAR);
        // Si Gestopago informa el formato, se respeta el suyo
        ReglaReferencia delProveedor = new ReglaReferencia(30, 30, true);
        assertThat(ReglasReferencia.para("CFE", "Luz", delProveedor)).isEqualTo(delProveedor);
        // Si no lo informa, se usa la regla del servicio (sin distinguir acentos ni mayúsculas)
        assertThat(ReglasReferencia.para("cfe", "Luz", ReglaReferencia.GENERAL)).isEqualTo(ReglasReferencia.CFE);
        assertThat(ReglasReferencia.para("SKY México", "Televisión", null)).isEqualTo(ReglasReferencia.CUENTA_SKY);
        assertThat(ReglasReferencia.para("Proveedor nuevo", "Otros", null)).isEqualTo(ReglaReferencia.GENERAL);
        // "Skyline" no es Sky
        assertThat(ReglasReferencia.para("Skyline", "Otros", null)).isEqualTo(ReglaReferencia.GENERAL);
    }

    @Test
    void reglasEspeciales() {
        assertThat(ReglasReferencia.CELULAR.errores("0512345678")).get().asString().contains("no empiezan con 0 ni con 1");
        assertThat(ReglasReferencia.CELULAR.errores("5555555555")).get().asString().contains("mismo dígito");
        assertThat(ReglasReferencia.CFE.errores("1234567890123")).contains("El número de servicio CFE debe tener 12 o 30 dígitos");
        assertThat(ReglasReferencia.CFE.errores("123456789012")).isEmpty();
        assertThat(ReglasReferencia.CELULAR.errores("5".repeat(500))).get().asString().contains("no puede exceder 40");
    }

    @Test
    void resultadoPago() {
        assertThat(ResultadoPago.de(EstatusPago.APROBADA)).isEqualTo(ResultadoPago.EXITOSO);
        assertThat(ResultadoPago.de(EstatusPago.RECHAZADA)).isEqualTo(ResultadoPago.RECHAZADO);
        assertThat(ResultadoPago.de(EstatusPago.EN_CONCILIACION)).isEqualTo(ResultadoPago.PENDIENTE);
        assertThat(ResultadoPago.PENDIENTE.estatus()).contains(EstatusPago.REVISION_MANUAL, EstatusPago.PENDIENTE);
        assertThat(ResultadoPago.mensaje(EstatusPago.REVISION_MANUAL)).contains("revisión");
        assertThat(new ProductoCatalogo("1", "2", "x", null).identificador()).isEqualTo("1-2");
    }
}
