package com.proyecto.servicios.auth;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.proyecto.servicios.entity.client.Cliente;
import com.proyecto.servicios.repositorys.ClienteRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Registro de personas extranjeras que viven en México: CURP/RFC opcionales; el domicilio siempre es de México. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("Registro de personas extranjeras")
class RegistroExtranjerosIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private ClienteRepository clienteRepository;

    @Test
    @DisplayName("Estadounidense que vive en Guadalajara (CP 44100) sin CURP ni RFC: se registra; un segundo extranjero también")
    void extranjeroEnMexicoSinCurpNiRfc() throws Exception {
        String correo1 = correo();
        registrar(solicitud(correo1, "Estadounidense", null, null, "México", "44100"))
                .andExpect(status().isCreated());
        Cliente c = clienteRepository.findByCorreo(correo1).orElseThrow();
        assertThat(c.getCurp()).isNull();
        assertThat(c.getRfc()).isNull();
        assertThat(c.getDomicilio().getPais()).isEqualTo("México");

        // Texto vacío = sin CURP/RFC; y no choca con el anterior (antes: "Ya existe un cliente con la CURP: null")
        registrar(solicitud(correo(), "Estadounidense", "", " ", null, "44100"))
                .andExpect(status().isCreated());
    }

    @Test
    @DisplayName("Sin país en el domicilio se guarda México")
    void paisPorDefecto() throws Exception {
        String correo = correo();
        registrar(solicitud(correo, "Colombiana", null, null, null, "44100")).andExpect(status().isCreated());
        assertThat(clienteRepository.findByCorreo(correo).orElseThrow().getDomicilio().getPais()).isEqualTo("México");
    }

    @Test
    @DisplayName("Mexicano sin CURP → 400; CP de 4 dígitos → 400; extranjero con CURP mal formada → 400")
    void reglasQueSeConservan() throws Exception {
        registrar(solicitud(correo(), "Mexicana", null, "LOGA900515AB1", "México", "44100"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detalles.curp").value("La CURP es obligatoria"));
        registrar(solicitud(correo(), "Estadounidense", null, null, "México", "1234"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detalles['domicilio.codigoPostal']").exists());
        registrar(solicitud(correo(), "Estadounidense", "NOVALIDA", null, "México", "44100"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detalles.curp").exists());
    }

    private static String correo() {
        return "ext" + UUID.randomUUID().toString().substring(0, 8) + "@test.com";
    }

    private ResultActions registrar(String json) throws Exception {
        return mockMvc.perform(post("/api/auth/registro").contentType(MediaType.APPLICATION_JSON).content(json));
    }

    private String solicitud(String correo, String nacionalidad, String curp, String rfc, String pais, String cp) throws Exception {
        Map<String, Object> domicilio = new HashMap<>(Map.of("calle", "Avenida Vallarta", "numeroExterior", "100",
                "colonia", "Centro", "municipio", "Guadalajara", "estado", "Jalisco", "codigoPostal", cp));
        if (pais != null) {
            domicilio.put("pais", pais);
        }
        Map<String, Object> cuerpo = new HashMap<>();
        cuerpo.put("nombre", "John");
        cuerpo.put("apellidoPaterno", "Smith");
        cuerpo.put("apellidoMaterno", "Brown");
        cuerpo.put("fechaNacimiento", "1988-03-10");
        if (curp != null) {
            cuerpo.put("curp", curp);
        }
        if (rfc != null) {
            cuerpo.put("rfc", rfc);
        }
        cuerpo.put("sexo", "M");
        cuerpo.put("nacionalidad", nacionalidad);
        cuerpo.put("estadoCivil", "Soltero");
        cuerpo.put("correo", correo);
        cuerpo.put("telefonoMovil", "3312345678");
        cuerpo.put("domicilio", domicilio);
        cuerpo.put("ocupacion", "Docente");
        cuerpo.put("empresa", "Escuela o universidad");
        cuerpo.put("ingresoMensual", 20000);
        cuerpo.put("password", "Segura123");
        cuerpo.put("dispositivo", Map.of("tipo", "WEB"));
        return objectMapper.writeValueAsString(cuerpo);
    }
}
