package com.proyecto.servicios.config;

import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;

/**
 * El ingreso mensual dejó de pedirse en el registro. Con ddl-auto=update Hibernate
 * no quita el NOT NULL de una columna que ya existe, así que se quita aquí al arrancar.
 * Es idempotente: si la columna ya acepta nulos no pasa nada.
 */
@Component
@Slf4j
public class IngresoMensualOpcionalConfig implements ApplicationRunner {

    private final JdbcTemplate jdbc;

    public IngresoMensualOpcionalConfig(DataSource dataSource) {
        this.jdbc = new JdbcTemplate(dataSource);
    }

    @Override
    public void run(ApplicationArguments args) {
        // PostgreSQL / H2
        if (ejecutar("ALTER TABLE clientes ALTER COLUMN ingreso_mensual DROP NOT NULL")) {
            return;
        }
        // MySQL
        ejecutar("ALTER TABLE clientes MODIFY ingreso_mensual DECIMAL(12,2) NULL");
    }

    private boolean ejecutar(String sql) {
        try {
            jdbc.execute(sql);
            log.info("Columna clientes.ingreso_mensual ahora es opcional");
            return true;
        } catch (Exception e) {
            log.debug("No se aplicó '{}': {}", sql, e.getMessage());
            return false;
        }
    }
}
