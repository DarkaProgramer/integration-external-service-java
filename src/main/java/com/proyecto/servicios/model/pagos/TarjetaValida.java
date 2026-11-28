package com.proyecto.servicios.model.pagos;

import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.time.YearMonth;
import java.time.ZoneId;

/**
 * Reglas de la tarjeta que dependen de más de un dato o de un cálculo (se reportan en el campo correspondiente):
 * <ul>
 *     <li>{@code numero}: de 13 a 19 dígitos y con dígito verificador correcto (algoritmo de Luhn).</li>
 *     <li>{@code anioVencimiento}: la tarjeta no puede estar vencida ni vencer en más de 10 años.</li>
 * </ul>
 * El procesador de tarjetas vuelve a validar todo (marca aceptada, débito, CVV) antes de cobrar.
 */
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = TarjetaValida.Validador.class)
public @interface TarjetaValida {

    String message() default "Tarjeta inválida";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};

    class Validador implements ConstraintValidator<TarjetaValida, TarjetaDto> {

        static final String NUMERO_INVALIDO = "El número de tarjeta no es válido (revisa que esté completo y sin errores)";
        static final String VENCIDA = "La tarjeta está vencida";
        static final String VIGENCIA_INVALIDA = "La fecha de vencimiento no es válida";
        private static final int ANIOS_MAXIMOS_VIGENCIA = 10;
        private static final ZoneId ZONA = ZoneId.of("America/Mexico_City");

        @Override
        public boolean isValid(TarjetaDto t, ConstraintValidatorContext ctx) {
            if (t == null) {
                return true;
            }
            boolean valida = true;
            ctx.disableDefaultConstraintViolation();
            String numero = t.getNumero();
            if (numero != null && !numero.isBlank() && numero.length() <= 23) {
                String digitos = numero.replace(" ", "");
                if (!digitos.matches("^[0-9]{13,19}$") || !TarjetaDto.luhnValido(digitos)) {
                    valida = reportar(ctx, "numero", NUMERO_INVALIDO);
                }
            }
            Integer mes = t.getMesVencimiento();
            Integer anio = t.getAnioVencimiento();
            if (mes != null && anio != null && mes >= 1 && mes <= 12 && anio >= 2000 && anio <= 2100) {
                YearMonth vence = YearMonth.of(anio, mes);
                YearMonth hoy = YearMonth.now(ZONA);
                if (vence.isBefore(hoy)) {
                    valida = reportar(ctx, "anioVencimiento", VENCIDA);
                } else if (vence.isAfter(hoy.plusYears(ANIOS_MAXIMOS_VIGENCIA))) {
                    valida = reportar(ctx, "anioVencimiento", VIGENCIA_INVALIDA);
                }
            }
            return valida;
        }

        private static boolean reportar(ConstraintValidatorContext ctx, String campo, String mensaje) {
            ctx.buildConstraintViolationWithTemplate(mensaje).addPropertyNode(campo).addConstraintViolation();
            return false;
        }
    }
}
