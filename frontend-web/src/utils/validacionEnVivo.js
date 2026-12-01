/**
 * Validación en vivo: un campo muestra su error en cuanto el usuario lo toca (escribe o sale de él) y el error
 * desaparece en cuanto el valor es válido. Igual que AutovalidateMode.onUserInteraction de la app móvil.
 *
 * `todos` = {campo: mensaje|null} con la validación de TODOS los campos; solo se muestran los tocados.
 */
export function erroresVisibles(todos, tocados) {
  const visibles = {};
  for (const campo of tocados) {
    if (todos[campo]) visibles[campo] = todos[campo];
  }
  return visibles;
}

/**
 * Validaciones "de uno en uno": al enviar, solo se marca el PRIMER campo inválido (en el orden en que aparecen);
 * los demás siguen neutros hasta que el usuario llegue a ellos.
 */
export function primerInvalido(todos, ordenCampos) {
  return ordenCampos.find((c) => todos[c]) ?? null;
}

/** Agrega campos al conjunto de tocados; devuelve el mismo conjunto si no cambió (evita renders de más). */
export function tocarCampos(tocados, campos) {
  if (campos.every((c) => tocados.has(c))) return tocados;
  const nuevo = new Set(tocados);
  campos.forEach((c) => nuevo.add(c));
  return nuevo;
}
