package com.proyecto.servicios.model.onboarding;

import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * CURP y RFC obligatorios solo para nacionalidad mexicana (ver {@link ReglasExtranjero}). El formato, cuando se
 * envían, lo revisan los {@code @Pattern} de cada campo. Los errores se reportan en el campo {@code curp} o {@code rfc}.
 */
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = IdentificacionSegunNacionalidad.Validador.class)
public @interface IdentificacionSegunNacionalidad {

    String message() default "Identificación incompleta";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};

    class Validador implements ConstraintValidator<IdentificacionSegunNacionalidad, ClienteRegistroRequestDto> {

        static final String CURP_OBLIGATORIA = "La CURP es obligatoria";
        static final String RFC_OBLIGATORIO = "El RFC es obligatorio";

        @Override
        public boolean isValid(ClienteRegistroRequestDto dto, ConstraintValidatorContext ctx) {
            // Sin nacionalidad se piden igual (la nacionalidad faltante ya se reporta en su campo)
            if (dto == null || ReglasExtranjero.identificacionOpcional(dto.getNacionalidad())) {
                return true;
            }
            boolean valido = true;
            ctx.disableDefaultConstraintViolation();
            if (dto.getCurp() == null) {
                ctx.buildConstraintViolationWithTemplate(CURP_OBLIGATORIA).addPropertyNode("curp").addConstraintViolation();
                valido = false;
            }
            if (dto.getRfc() == null) {
                ctx.buildConstraintViolationWithTemplate(RFC_OBLIGATORIO).addPropertyNode("rfc").addConstraintViolation();
                valido = false;
            }
            return valido;
        }
    }
}
