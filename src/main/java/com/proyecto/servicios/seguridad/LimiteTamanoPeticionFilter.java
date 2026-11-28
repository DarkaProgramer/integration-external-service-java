package com.proyecto.servicios.seguridad;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

/**
 * Rechaza cuerpos de petición más grandes que el límite (16 KB por defecto): ninguna operación del API necesita más,
 * y así un atacante no puede saturar la memoria con un JSON gigante. Responde 413 si el tamaño se declara en
 * Content-Length; si no se declara (envío por partes), se corta la lectura al pasar el límite y responde 400.
 */
@Slf4j
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class LimiteTamanoPeticionFilter extends OncePerRequestFilter {

    static final String MENSAJE = "La petición es demasiado grande";

    private final long maximo;

    public LimiteTamanoPeticionFilter(@Value("${app.seguridad.max-tamano-peticion-bytes:16384}") long maximo) {
        this.maximo = maximo;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        long declarado = request.getContentLengthLong();
        if (declarado > maximo) {
            log.warn("Petición rechazada por tamaño: {} bytes, ruta={}", declarado, request.getRequestURI());
            response.setStatus(HttpServletResponse.SC_REQUEST_ENTITY_TOO_LARGE);
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            response.getWriter().write("{\"codigo\":\"1\",\"status\":413,\"error\":\"Petición demasiado grande\",\"mensaje\":\""
                    + MENSAJE + " (máximo " + maximo + " bytes)\"}");
            return;
        }
        chain.doFilter(declarado < 0 ? new Limitada(request, maximo) : request, response);
    }

    /** Envuelve el cuerpo para que no se pueda leer más allá del límite. */
    private static final class Limitada extends HttpServletRequestWrapper {
        private final long maximo;
        private ServletInputStream flujo;

        Limitada(HttpServletRequest request, long maximo) {
            super(request);
            this.maximo = maximo;
        }

        @Override
        public ServletInputStream getInputStream() throws IOException {
            if (flujo == null) {
                ServletInputStream original = super.getInputStream();
                flujo = new ServletInputStream() {
                    private long leidos;

                    @Override
                    public int read() throws IOException {
                        int b = original.read();
                        if (b >= 0 && ++leidos > maximo) {
                            throw new IOException(MENSAJE);
                        }
                        return b;
                    }

                    @Override
                    public int read(byte[] buffer, int desde, int largo) throws IOException {
                        int n = original.read(buffer, desde, largo);
                        if (n > 0 && (leidos += n) > maximo) {
                            throw new IOException(MENSAJE);
                        }
                        return n;
                    }

                    @Override
                    public boolean isFinished() {
                        return original.isFinished();
                    }

                    @Override
                    public boolean isReady() {
                        return original.isReady();
                    }

                    @Override
                    public void setReadListener(ReadListener listener) {
                        original.setReadListener(listener);
                    }
                };
            }
            return flujo;
        }
    }
}
