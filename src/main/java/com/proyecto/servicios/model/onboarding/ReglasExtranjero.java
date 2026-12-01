package com.proyecto.servicios.model.onboarding;

import java.text.Normalizer;
import java.util.Locale;
import java.util.Set;

/**
 * Reglas para personas extranjeras (las mismas en la web y la app). El domicilio siempre está en México; lo único que
 * cambia con la nacionalidad es la identificación:
 * <ul>
 *     <li>Nacionalidad mexicana (o sin indicar): CURP y RFC obligatorios.</li>
 *     <li>Otra nacionalidad: CURP y RFC opcionales; si se escriben, deben tener el formato mexicano.</li>
 * </ul>
 */
public final class ReglasExtranjero {

    private static final Set<String> MEXICANA = Set.of("mexicana", "mexicano", "mexico");

    private ReglasExtranjero() {
    }

    /** Minúsculas, sin acentos ni espacios de más: "  Mexicana " → "mexicana". */
    static String normalizar(String s) {
        if (s == null) {
            return "";
        }
        return Normalizer.normalize(s.trim(), Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT);
    }

    public static boolean esNacionalidadMexicana(String nacionalidad) {
        return MEXICANA.contains(normalizar(nacionalidad));
    }

    /** CURP y RFC son opcionales solo si se indicó una nacionalidad distinta de la mexicana. */
    public static boolean identificacionOpcional(String nacionalidad) {
        return nacionalidad != null && !nacionalidad.isBlank() && !esNacionalidadMexicana(nacionalidad);
    }

    /** Texto vacío → null (CURP y RFC opcionales); si no, sin espacios a los lados. El formato lo revisa @Pattern. */
    public static String claveONulo(String valor) {
        if (valor == null || valor.isBlank()) {
            return null;
        }
        return valor.trim();
    }
}
