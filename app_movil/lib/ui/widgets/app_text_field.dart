import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

/// Campo de texto con el estilo de la app.
///
/// Validación en vivo (igual que la web): el error aparece en cuanto el usuario escribe en el campo o sale de él, y
/// desaparece en cuanto el valor es válido. Los campos que no se han tocado se quedan sin marcar.
/// [fieldKey] y [focusNode] permiten que la pantalla valide "de uno en uno" (solo el primer campo inválido).
class AppTextField extends StatefulWidget {
  const AppTextField({
    super.key,
    required this.controller,
    required this.label,
    this.hint,
    this.helper,
    this.validator,
    this.keyboardType,
    this.textInputAction = TextInputAction.next,
    this.obscure = false,
    this.suffix,
    this.prefixIcon,
    this.inputFormatters,
    this.textCapitalization = TextCapitalization.none,
    this.autofillHints,
    this.maxLength,
    this.onChanged,
    this.onSubmitted,
    this.enabled = true,
    this.readOnly = false,
    this.onTap,
    this.fieldKey,
    this.focusNode,
  });

  final TextEditingController controller;
  final String label;
  final String? hint;
  final String? helper;
  final FormFieldValidator<String>? validator;
  final TextInputType? keyboardType;
  final TextInputAction textInputAction;
  final bool obscure;
  final Widget? suffix;
  final IconData? prefixIcon;
  final List<TextInputFormatter>? inputFormatters;
  final TextCapitalization textCapitalization;
  final Iterable<String>? autofillHints;
  final int? maxLength;
  final ValueChanged<String>? onChanged;
  final ValueChanged<String>? onSubmitted;
  final bool enabled;
  final bool readOnly;
  final VoidCallback? onTap;
  final GlobalKey<FormFieldState<String>>? fieldKey;
  final FocusNode? focusNode;

  @override
  State<AppTextField> createState() => _AppTextFieldState();
}

class _AppTextFieldState extends State<AppTextField> {
  GlobalKey<FormFieldState<String>>? _keyPropia;
  FocusNode? _focoPropio;

  GlobalKey<FormFieldState<String>> get _key => widget.fieldKey ?? (_keyPropia ??= GlobalKey<FormFieldState<String>>());
  FocusNode get _foco => widget.focusNode ?? (_focoPropio ??= FocusNode());

  @override
  void initState() {
    super.initState();
    _foco.addListener(_alCambiarFoco);
  }

  @override
  void didUpdateWidget(AppTextField old) {
    super.didUpdateWidget(old);
    if (old.focusNode != widget.focusNode) {
      (old.focusNode ?? _focoPropio)?.removeListener(_alCambiarFoco);
      _foco.addListener(_alCambiarFoco);
    }
  }

  @override
  void dispose() {
    _foco.removeListener(_alCambiarFoco);
    _focoPropio?.dispose();
    super.dispose();
  }

  /// Al salir del campo se valida (cuenta como "tocado"). Los de solo lectura (listas) se validan al elegir.
  void _alCambiarFoco() {
    if (!_foco.hasFocus && !widget.readOnly && widget.enabled && mounted) {
      _key.currentState?.validate();
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: TextFormField(
        key: _key,
        focusNode: _foco,
        controller: widget.controller,
        validator: widget.validator,
        keyboardType: widget.keyboardType,
        textInputAction: widget.textInputAction,
        obscureText: widget.obscure,
        inputFormatters: widget.inputFormatters,
        textCapitalization: widget.textCapitalization,
        autofillHints: widget.autofillHints,
        maxLength: widget.maxLength,
        onChanged: widget.onChanged,
        onFieldSubmitted: widget.onSubmitted,
        enabled: widget.enabled,
        readOnly: widget.readOnly,
        onTap: widget.onTap,
        autovalidateMode: AutovalidateMode.onUserInteraction,
        decoration: InputDecoration(
          labelText: widget.label,
          hintText: widget.hint,
          helperText: widget.helper,
          helperMaxLines: 2,
          errorMaxLines: 3,
          counterText: '',
          suffixIcon: widget.suffix,
          prefixIcon: widget.prefixIcon == null ? null : Icon(widget.prefixIcon),
        ),
      ),
    );
  }
}

/// Campo de contraseña con botón para mostrar u ocultar.
class PasswordField extends StatefulWidget {
  const PasswordField({
    super.key,
    required this.controller,
    this.label = 'Contraseña',
    this.validator,
    this.helper,
    this.textInputAction = TextInputAction.done,
    this.onSubmitted,
    this.autofillHints = const [AutofillHints.password],
    this.fieldKey,
    this.focusNode,
  });

  final TextEditingController controller;
  final String label;
  final FormFieldValidator<String>? validator;
  final String? helper;
  final TextInputAction textInputAction;
  final ValueChanged<String>? onSubmitted;
  final Iterable<String> autofillHints;
  final GlobalKey<FormFieldState<String>>? fieldKey;
  final FocusNode? focusNode;

  @override
  State<PasswordField> createState() => _PasswordFieldState();
}

class _PasswordFieldState extends State<PasswordField> {
  bool _oculta = true;

  @override
  Widget build(BuildContext context) {
    return AppTextField(
      controller: widget.controller,
      label: widget.label,
      helper: widget.helper,
      validator: widget.validator,
      obscure: _oculta,
      prefixIcon: Icons.lock_outline,
      textInputAction: widget.textInputAction,
      onSubmitted: widget.onSubmitted,
      autofillHints: widget.autofillHints,
      maxLength: 72,
      fieldKey: widget.fieldKey,
      focusNode: widget.focusNode,
      suffix: IconButton(
        tooltip: _oculta ? 'Mostrar contraseña' : 'Ocultar contraseña',
        icon: Icon(_oculta ? Icons.visibility_outlined : Icons.visibility_off_outlined),
        onPressed: () => setState(() => _oculta = !_oculta),
      ),
    );
  }
}
