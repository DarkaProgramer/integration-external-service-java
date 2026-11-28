import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:printing/printing.dart';

import '../../core/utils/comprobante_pdf.dart';
import '../../core/utils/formatters.dart';
import '../../data/models/comprobante_fallo.dart';
import 'common.dart';
import 'enviar_comprobante_correo.dart';
import 'state_views.dart';

/// Datos de una operación no procesada: motivo, código, autorización, UPC y hora de envío, leyenda y PDF.
class ComprobanteFalloView extends StatelessWidget {
  const ComprobanteFalloView({super.key, required this.fallo});

  final ComprobanteFallo fallo;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final f = fallo;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        MessageBanner(message: '${f.motivo}. ${f.explicacion}'),
        const SizedBox(height: 12),
        SectionCard(
          children: [
            Text('OPERACIÓN NO VÁLIDA',
                style: theme.textTheme.titleMedium
                    ?.copyWith(color: theme.colorScheme.error, fontWeight: FontWeight.w700)),
            const SizedBox(height: 4),
            Text(f.producto, style: theme.textTheme.titleSmall),
            const Divider(),
            if (f.monto != null) InfoRow(label: 'Importe', value: formatMoney(f.monto)),
            if ((f.referencia ?? '').isNotEmpty) InfoRow(label: 'Referencia', value: f.referencia!),
            InfoRow(label: 'Código de error', value: f.codigoError, selectable: true),
            InfoRow(label: 'Motivo', value: f.motivo),
            InfoRow(label: 'Número de autorización', value: f.autorizacion ?? 'Sin autorización (no se aplicó)'),
            if (f.upc != null) InfoRow(label: 'UPC enviado', value: f.upc!, selectable: true),
            if (f.fechaEnvio != null) InfoRow(label: 'Fecha y hora de envío', value: formatDateTime(f.fechaEnvio)),
            if (f.folio != null) InfoRow(label: 'Folio', value: f.folio!, selectable: true),
            const SizedBox(height: 8),
            Text(f.leyenda, style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
          ],
        ),
        const SizedBox(height: 8),
        if (f.upc != null)
          TextButton.icon(
            onPressed: () {
              Clipboard.setData(ClipboardData(text: f.upc!));
              ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('UPC copiado')));
            },
            icon: const Icon(Icons.copy),
            label: const Text('Copiar UPC'),
          ),
        TextButton.icon(
          onPressed: () => Printing.layoutPdf(
            name: 'operacion-no-procesada-${f.upc ?? f.folio ?? 'pago'}.pdf',
            onLayout: (_) => ComprobantePdf.generarFallo(f),
          ),
          icon: const Icon(Icons.picture_as_pdf_outlined),
          label: const Text('Imprimir o guardar comprobante (PDF)'),
        ),
        EnviarComprobanteCorreo(
          generarPdf: () => ComprobantePdf.generarFallo(f),
          nombreArchivo: 'operacion-no-procesada-${f.upc ?? f.folio ?? 'pago'}.pdf',
          asunto: 'Operación no procesada: ${f.producto}',
          cuerpo: 'Comprobante de la operación no procesada (${f.producto}). '
              'Código de error: ${f.codigoError}.${f.upc == null ? '' : ' UPC: ${f.upc}.'}',
        ),
      ],
    );
  }
}
