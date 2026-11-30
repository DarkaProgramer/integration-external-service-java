import { useId } from 'react';

/**
 * Campo de formulario con etiqueta, ayuda y mensaje de error accesible (aria-describedby).
 * Con `contador` y `maxLength` muestra cuántos caracteres lleva (p. ej. 12/100).
 */
export default function Field({ label, error, ayuda, as = 'input', children, className = '', contador = false, accesorio, ...props }) {
  const id = useId();
  const Control = as;
  const mensajeId = error ? `${id}-error` : ayuda ? `${id}-ayuda` : null;
  const conContador = contador && props.maxLength && typeof props.value === 'string';
  const contadorId = conContador ? `${id}-contador` : null;
  const descripcion = [mensajeId, contadorId].filter(Boolean).join(' ') || undefined;
  const control = (
    <Control id={id} aria-invalid={Boolean(error)} aria-describedby={descripcion} {...props}>
      {children}
    </Control>
  );
  return (
    <div className={`campo ${error ? 'campo-error' : ''} ${className}`}>
      {label && <label htmlFor={id}>{label}</label>}
      {accesorio ? <div className="campo-con-accesorio">{control}{accesorio}</div> : control}
      {(error || ayuda || conContador) && (
        <div className="campo-pie">
          {error ? (
            <small id={`${id}-error`} className="campo-mensaje error">{error}</small>
          ) : ayuda ? (
            <small id={`${id}-ayuda`} className="campo-mensaje">{ayuda}</small>
          ) : <span />}
          {conContador && (
            <small id={contadorId} className="campo-mensaje campo-contador" aria-live="off">
              {props.value.length}/{props.maxLength}
            </small>
          )}
        </div>
      )}
    </div>
  );
}
