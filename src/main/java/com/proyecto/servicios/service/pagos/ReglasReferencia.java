package com.proyecto.servicios.service.pagos;

import com.proyecto.servicios.service.pagos.ReglaReferencia.Tipo;

import java.text.Normalizer;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Formato de la referencia de cada tipo de servicio. Es la fuente única de las reglas: la web y la app las
 * reciben en el catálogo ({@code referencia.*}) y el backend las vuelve a aplicar al validar y al pagar.
 * <ul>
 *     <li>Recargas (Telcel, AT&amp;T, Movistar, Bait, Unefon, Virgin): celular a 10 dígitos.</li>
 *     <li>Tarjetas de regalo (Netflix, Spotify, Xbox): celular a 10 dígitos al que se envía el código.</li>
 *     <li>Telmex: teléfono a 10 dígitos con lada.</li>
 *     <li>CFE: número de servicio de 12 dígitos o referencia del recibo de 30 dígitos.</li>
 *     <li>Sky: número de cuenta de 12 dígitos. Izzi, Totalplay, Megacable y Dish: cuenta de 8 a 12 dígitos.</li>
 *     <li>Agua y gas (Naturgy): número de contrato de 6 a 15 dígitos.</li>
 * </ul>
 */
public final class ReglasReferencia {

    public static final ReglaReferencia CELULAR = new ReglaReferencia(10, 10, true, Tipo.CELULAR,
            "El número celular", "5512345678", Set.of());
    public static final ReglaReferencia CELULAR_TARJETA_REGALO = new ReglaReferencia(10, 10, true, Tipo.CELULAR,
            "El celular que recibe el código", "5512345678", Set.of());
    public static final ReglaReferencia TELEFONO_FIJO = new ReglaReferencia(10, 10, true, Tipo.TELEFONO,
            "El teléfono a 10 dígitos", "5551234567", Set.of());
    public static final ReglaReferencia CFE = new ReglaReferencia(12, 30, true, Tipo.NUMERICO,
            "El número de servicio CFE", "123456789012", Set.of(12, 30));
    public static final ReglaReferencia CUENTA_SKY = new ReglaReferencia(12, 12, true, Tipo.NUMERICO,
            "El número de cuenta", "501234567890", Set.of());
    public static final ReglaReferencia CUENTA_CABLE = new ReglaReferencia(8, 12, true, Tipo.NUMERICO,
            "El número de cuenta", "12345678", Set.of());
    public static final ReglaReferencia CONTRATO = new ReglaReferencia(6, 15, true, Tipo.NUMERICO,
            "El número de contrato", "00123456", Set.of());

    /** Palabra clave del nombre del proveedor (sin acentos, en minúsculas) → regla. */
    private static final Map<String, ReglaReferencia> POR_PROVEEDOR = new LinkedHashMap<>();

    static {
        for (String marca : new String[]{"telcel", "at&t", "att", "movistar", "bait", "unefon", "virgin"}) {
            POR_PROVEEDOR.put(marca, CELULAR);
        }
        for (String marca : new String[]{"netflix", "spotify", "xbox"}) {
            POR_PROVEEDOR.put(marca, CELULAR_TARJETA_REGALO);
        }
        POR_PROVEEDOR.put("telmex", TELEFONO_FIJO);
        POR_PROVEEDOR.put("cfe", CFE);
        POR_PROVEEDOR.put("sky", CUENTA_SKY);
        for (String marca : new String[]{"izzi", "totalplay", "megacable", "dish"}) {
            POR_PROVEEDOR.put(marca, CUENTA_CABLE);
        }
        POR_PROVEEDOR.put("agua", CONTRATO);
        POR_PROVEEDOR.put("naturgy", CONTRATO);
    }

    private ReglasReferencia() {
    }

    /**
     * Regla para un producto. Las recargas siempre son un celular a 10 dígitos. Para los demás, si el proveedor ya
     * informó el formato (regla distinta de la general) se respeta el suyo; si no, se usa la regla del servicio.
     *
     * @param servicio     nombre del proveedor (Telcel, CFE...)
     * @param categoria    tipo de servicio (Recargas, Luz...)
     * @param delProveedor regla que informó el catálogo de Gestopago; {@code null} si no informó
     */
    public static ReglaReferencia para(String servicio, String categoria, ReglaReferencia delProveedor) {
        String cat = normalizar(categoria);
        if (cat.contains("recarga") || cat.contains("tiempo aire")) {
            return CELULAR;
        }
        if (delProveedor != null && !ReglaReferencia.GENERAL.equals(delProveedor)) {
            return delProveedor;
        }
        String nombre = normalizar(servicio);
        for (Map.Entry<String, ReglaReferencia> e : POR_PROVEEDOR.entrySet()) {
            if (contienePalabra(nombre, e.getKey())) {
                return e.getValue();
            }
        }
        return delProveedor == null ? ReglaReferencia.GENERAL : delProveedor;
    }

    private static boolean contienePalabra(String texto, String palabra) {
        int i = texto.indexOf(palabra);
        while (i >= 0) {
            boolean inicio = i == 0 || !Character.isLetterOrDigit(texto.charAt(i - 1));
            int fin = i + palabra.length();
            boolean final_ = fin == texto.length() || !Character.isLetterOrDigit(texto.charAt(fin));
            if (inicio && final_) {
                return true;
            }
            i = texto.indexOf(palabra, i + 1);
        }
        return false;
    }

    private static String normalizar(String texto) {
        if (texto == null) {
            return "";
        }
        return Normalizer.normalize(texto, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT);
    }
}
