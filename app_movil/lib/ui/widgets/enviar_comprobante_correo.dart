import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:printing/printing.dart';
import 'package:provider/provider.dart';

import '../../core/utils/correo_dominio.dart';
import '../../core/utils/validators.dart';
import '../../state/auth_controller.dart';

/// Botón "Enviar por correo": pide el correo (propone el de la cuenta), revisa que el dominio exista y reciba
/// correo (registro MX) y abre la app de correo del teléfono con el PDF adjunto y el destinatario ya puesto.
class EnviarComprobanteCorreo extends StatelessWidget {
  const EnviarComprobanteCorreo({
    super.key,
    required this.generarPdf,
    required this.nombreArchivo,
    required this.asunto,
    required this.cuerpo,
  });

  final Future<Uint8List> Function() generarPdf;
  final String nombreArchivo;
  final String asunto;
  final String cuerpo;

  Future<void> _enviar(BuildContext context) async {
    final correo = await showDialog<String>(
      context: context,
      builder: (_) => _DialogoCorreo(inicial: context.read<AuthController>().perfil?.correo ?? ''),
    );
    if (correo == null) return;
    final bytes = await generarPdf();
    await Printing.sharePdf(bytes: bytes, filename: nombreArchivo, subject: asunto, body: cuerpo, emails: [correo]);
  }

  @override
  Widget build(BuildContext context) => TextButton.icon(
        onPressed: () => _enviar(context),
        icon: const Icon(Icons.forward_to_inbox_outlined),
        label: const Text('Enviar comprobante por correo'),
      );
}

class _DialogoCorreo extends StatefulWidget {
  const _DialogoCorreo({required this.inicial});

  final String inicial;

  @override
  State<_DialogoCorreo> createState() => _DialogoCorreoState();
}

class _DialogoCorreoState extends State<_DialogoCorreo> {
  late final _c = TextEditingController(text: widget.inicial);
  final _form = GlobalKey<FormState>();
  final _dominio = CorreoDominio();
  String? _errorDominio;
  String? _sugerencia;
  bool _revisando = false;

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  Future<void> _aceptar() async {
    setState(() => _errorDominio = null);
    if (!_form.currentState!.validate()) return;
    setState(() => _revisando = true);
    final r = await _dominio.revisar(_c.text.trim());
    if (!mounted) return;
    setState(() => _revisando = false);
    if (!r.valido) {
      setState(() => _errorDominio = r.mensaje);
      _form.currentState!.validate();
      return;
    }
    Navigator.pop(context, _c.text.trim());
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      icon: const Icon(Icons.mail_outline),
      title: const Text('Enviar comprobante'),
      content: Form(
        key: _form,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('Se abrirá tu app de correo con el comprobante en PDF adjunto.'),
            const SizedBox(height: 12),
            TextFormField(
              controller: _c,
              keyboardType: TextInputType.emailAddress,
              maxLength: 100,
              decoration: const InputDecoration(labelText: 'Correo de destino', counterText: ''),
              onChanged: (v) => setState(() {
                _errorDominio = null;
                _sugerencia = CorreoDominio.sugerir(v.trim());
              }),
              validator: (v) => Validators.email(v) ?? _errorDominio,
            ),
            if (_sugerencia != null)
              TextButton(
                onPressed: () => setState(() {
                  _c.text = _sugerencia!;
                  _sugerencia = null;
                }),
                child: Text('¿Quisiste decir $_sugerencia?'),
              ),
          ],
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text('Cancelar')),
        FilledButton(
          onPressed: _revisando ? null : _aceptar,
          child: _revisando
              ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
              : const Text('Enviar'),
        ),
      ],
    );
  }
}
