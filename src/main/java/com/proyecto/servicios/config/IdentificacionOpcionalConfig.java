package com.proyecto.servicios.config;

import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;

/**
 * CURP y RFC ya son opcionales para personas extranjeras. Con ddl-auto=update Hibernate no quita el NOT NULL de
 * columnas que ya existen (la base de Render las creó obligatorias), así que se quita aquí al arrancar, igual que en
 * {@link IngresoMensualOpcionalConfig}. Es idempotente; la restricción UNIQUE se conserva (admite varios null).
 */
@Component
@Slf4j
public class IdentificacionOpcionalConfig implements ApplicationRunner {

    private final JdbcTemplate jdbc;

    public IdentificacionOpcionalConfig(DataSource dataSource) {
        this.jdbc = new JdbcTemplate(dataSource);
    }

    @Override
    public void run(ApplicationArguments args) {
        hacerOpcional("curp", 18);
        hacerOpcional("rfc", 13);
    }

    private void hacerOpcional(String columna, int largo) {
        // PostgreSQL / H2
        if (ejecutar("ALTER TABLE clientes ALTER COLUMN " + columna + " DROP NOT NULL", columna)) {
            return;
        }
        // MySQL
        ejecutar("ALTER TABLE clientes MODIFY " + columna + " VARCHAR(" + largo + ") NULL", columna);
    }

    private boolean ejecutar(String sql, String columna) {
        try {
            jdbc.execute(sql);
            log.info("Columna clientes.{} ahora es opcional", columna);
            return true;
        } catch (Exception e) {
            log.debug("No se aplicó '{}': {}", sql, e.getMessage());
            return false;
        }
    }
}
