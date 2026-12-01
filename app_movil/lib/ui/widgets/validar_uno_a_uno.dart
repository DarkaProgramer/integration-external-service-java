import 'package:flutter/material.dart';

/// Validación "de uno en uno" (igual que la web): en vez de marcar en rojo todos los campos del formulario, marca
/// solo el PRIMER campo inválido (en el orden en que aparecen), se desplaza hasta él y le da el foco. Los demás se
/// quedan sin marcar hasta que el usuario llega a ellos. Devuelve true si todo es válido.
bool validarDeUnoEnUno(GlobalKey<FormState> form) {
  final raiz = form.currentContext;
  if (raiz == null) return false;
  FormFieldState<dynamic>? primero;
  void visitar(Element e) {
    if (primero != null) return;
    if (e is StatefulElement && e.state is FormFieldState) {
      final campo = e.state as FormFieldState<dynamic>;
      if (!campo.isValid) {
        primero = campo;
        return;
      }
    }
    e.visitChildren(visitar);
  }

  (raiz as Element).visitChildren(visitar);
  final campo = primero;
  if (campo == null) return true;
  campo.validate();
  Scrollable.ensureVisible(campo.context, alignment: 0.3, duration: const Duration(milliseconds: 250));
  // Foco al cuadro de texto del campo (si es de texto y se puede escribir)
  void enfocar(Element e) {
    final w = e.widget;
    if (w is EditableText) {
      if (!w.readOnly) w.focusNode.requestFocus();
      return;
    }
    e.visitChildren(enfocar);
  }

  (campo.context as Element).visitChildren(enfocar);
  return false;
}
