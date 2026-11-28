package com.proyecto.servicios.service.pagos;

import java.util.Optional;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Formato de la referencia que acepta un producto: longitud, si solo admite dígitos y, según el tipo de servicio,
 * reglas extra (un celular no empieza con 0 ni 1, CFE solo acepta 12 o 30 dígitos...). Se valida en el backend
 * antes de consultar a Gestopago, así una referencia imposible nunca llega al proveedor ni se aprueba.
 * Las reglas por servicio están en {@link ReglasReferencia}.
 *
 * @param tipo               tipo de dato que se captura (lo usan la web y la app para el teclado y la ayuda)
 * @param etiqueta           nombre del dato para la persona ("Número celular"); {@code null} = "La referencia"
 * @param ejemplo            ejemplo con el formato correcto (se muestra como placeholder); puede ser {@code null}
 * @param longitudesExactas  si no está vacío, solo se aceptan esas longitudes exactas (p. ej. 12 o 30)
 */
public record ReglaReferencia(int longitudMinima, int longitudMaxima, boolean soloDigitos, Tipo tipo,
                              String etiqueta, String ejemplo, Set<Integer> longitudesExactas) {

    public enum Tipo {
        /** Número celular de México a 10 dígitos (recargas y tarjetas de regalo). */
        CELULAR,
        /** Teléfono fijo a 10 dígitos con lada (Telmex). */
        TELEFONO,
        /** Número de servicio, contrato o cuenta: solo dígitos. */
        NUMERICO,
        /** Letras y dígitos (regla general cuando el proveedor no informa el formato). */
        ALFANUMERICO
    }

    public static final int MINIMO_GENERAL = 4;
    public static final int MAXIMO_GENERAL = 40;
    public static final ReglaReferencia GENERAL = new ReglaReferencia(MINIMO_GENERAL, MAXIMO_GENERAL, false);

    private static final Pattern DIGITOS = Pattern.compile("^[0-9]+$");
    private static final Pattern ALFANUMERICO = Pattern.compile("^[A-Za-z0-9]+$");
    private static final Pattern MISMO_DIGITO = Pattern.compile("^(\\d)\\1+$");

    public ReglaReferencia {
        longitudMinima = Math.max(1, longitudMinima);
        longitudMaxima = Math.max(longitudMinima, Math.min(longitudMaxima, MAXIMO_GENERAL));
        tipo = tipo == null ? (soloDigitos ? Tipo.NUMERICO : Tipo.ALFANUMERICO) : tipo;
        if (tipo != Tipo.ALFANUMERICO) {
            soloDigitos = true;
        }
        int min = longitudMinima;
        int max = longitudMaxima;
        longitudesExactas = longitudesExactas == null ? Set.of()
                : Set.copyOf(longitudesExactas.stream().filter(l -> l >= min && l <= max).collect(Collectors.toSet()));
    }

    public ReglaReferencia(int longitudMinima, int longitudMaxima, boolean soloDigitos) {
        this(longitudMinima, longitudMaxima, soloDigitos, null, null, null, Set.of());
    }

    /** @return el mensaje de error si la referencia no cumple el formato; vacío si es válida */
    public Optional<String> errores(String referencia) {
        String sujeto = etiqueta == null ? "La referencia" : etiqueta;
        if (referencia == null || referencia.isBlank()) {
            return Optional.of(sujeto + " es obligatoria");
        }
        // Primero el largo máximo general: evita procesar textos enormes
        if (referencia.length() > MAXIMO_GENERAL) {
            return Optional.of(sujeto + " no puede exceder " + MAXIMO_GENERAL + " caracteres");
        }
        if (soloDigitos && !DIGITOS.matcher(referencia).matches()) {
            return Optional.of(sujeto + " solo admite números (sin letras, espacios ni guiones)");
        }
        if (!ALFANUMERICO.matcher(referencia).matches()) {
            return Optional.of(sujeto + " solo admite letras y dígitos, sin espacios ni símbolos");
        }
        int largo = referencia.length();
        if (!longitudesExactas.isEmpty()) {
            if (!longitudesExactas.contains(largo)) {
                String opciones = new TreeSet<>(longitudesExactas).stream().map(String::valueOf)
                        .collect(Collectors.joining(" o "));
                return Optional.of(sujeto + " debe tener " + opciones + " " + unidad());
            }
        } else if (largo < longitudMinima || largo > longitudMaxima) {
            return Optional.of(longitudMinima == longitudMaxima
                    ? sujeto + " debe tener exactamente " + longitudMinima + " " + unidad()
                    : sujeto + " debe tener entre " + longitudMinima + " y " + longitudMaxima + " " + unidad());
        }
        if ((tipo == Tipo.CELULAR || tipo == Tipo.TELEFONO) && (referencia.charAt(0) == '0' || referencia.charAt(0) == '1')) {
            return Optional.of(sujeto + " no es válido: en México los números a 10 dígitos no empiezan con 0 ni con 1");
        }
        if (tipo != Tipo.ALFANUMERICO && MISMO_DIGITO.matcher(referencia).matches()) {
            return Optional.of(sujeto + " no es válido: no puede ser el mismo dígito repetido");
        }
        return Optional.empty();
    }

    private String unidad() {
        return soloDigitos ? "dígitos" : "caracteres";
    }
}
