import { useCallback, useMemo, useState } from 'react';
import { erroresVisibles, tocarCampos } from '../utils/validacionEnVivo';

/**
 * Errores en vivo de un formulario. `validarTodo(valores)` debe ser estable (función de módulo o useCallback) y
 * devolver {campo: mensaje}. Al escribir o salir de un campo se llama `tocar(campo)`; al enviar, `tocar(...campos)`
 * con todos los del formulario o del paso. Los errores se recalculan con cada cambio de valores (también los de
 * campos que se llenan solos, como CURP, RFC o el estado por código postal).
 */
export function useValidacionEnVivo(valores, validarTodo) {
  const [tocados, setTocados] = useState(() => new Set());
  const todos = useMemo(() => validarTodo(valores), [valores, validarTodo]);
  const errores = useMemo(() => erroresVisibles(todos, tocados), [todos, tocados]);
  const tocar = useCallback((...campos) => setTocados((prev) => tocarCampos(prev, campos)), []);
  const reiniciar = useCallback(() => setTocados(new Set()), []);
  return { errores, todos, tocar, reiniciar };
}
