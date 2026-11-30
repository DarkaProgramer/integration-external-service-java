import 'dart:typed_data';

import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;

import '../config/soporte.dart';
import '../../data/models/comprobante_fallo.dart';
import '../../data/models/operacion_enviada.dart';
import '../../data/models/pago.dart';
import 'formatters.dart';

/// Comprobante de un pago exitoso en PDF (equivalente a "Imprimir o guardar comprobante" de la web).
class ComprobantePdf {
  ComprobantePdf._();

  static Future<Uint8List> generar(Pago p, {OperacionEnviada? envio}) async {
    final doc = pw.Document(title: 'Comprobante ${p.folio}', author: 'Hasani Pagos');
    final filas = <(String, String?)>[
      ('Estado', p.resultado.label),
      ('Folio', p.folio),
      ('Folio del proveedor', p.folioProveedor),
      ('Autorización Gestopago', p.autorizacionProveedor),
      ('Servicio', p.servicio),
      ('Producto', p.producto),
      ('Referencia', p.referencia),
      ('Forma de pago', p.tarjeta == null ? null : 'Tarjeta de débito ${p.tarjeta} · contado'),
      ('Autorización bancaria', p.autorizacion),
      ('Fecha', formatDateTime(p.fechaOperacion)),
      ('UPC enviado', envio?.upc),
      ('Fecha y hora de envío', envio == null ? null : formatDateTime(envio.fechaEnvio)),
    ].where((f) => (f.$2 ?? '').isNotEmpty).toList();

    doc.addPage(
      pw.Page(
        pageFormat: PdfPageFormat.letter,
        margin: const pw.EdgeInsets.all(48),
        build: (_) => pw.Column(
          crossAxisAlignment: pw.CrossAxisAlignment.start,
          children: [
            pw.Text('Hasani Pagos', style: const pw.TextStyle(fontSize: 22, fontWeight: pw.FontWeight.bold)),
            pw.Text('Comprobante de pago de servicio'),
            pw.SizedBox(height: 24),
            pw.Text(formatMoney(p.monto), style: const pw.TextStyle(fontSize: 32, fontWeight: pw.FontWeight.bold)),
            pw.SizedBox(height: 16),
            pw.TableHelper.fromTextArray(
              data: [for (final f in filas) [f.$1, f.$2!]],
              border: null,
              cellStyle: const pw.TextStyle(fontSize: 12),
              cellAlignments: {0: pw.Alignment.centerLeft, 1: pw.Alignment.centerRight},
              rowDecoration: const pw.BoxDecoration(
                border: pw.Border(bottom: pw.BorderSide(color: PdfColors.grey300, width: 0.5)),
              ),
            ),
          ],
        ),
      ),
    );
    return doc.save();
  }

  /// Comprobante de una operación no procesada: producto, "OPERACIÓN NO VÁLIDA", código de error, motivo,
  /// autorización, UPC enviado, fecha y hora de envío y la leyenda del producto.
  static Future<Uint8List> generarFallo(ComprobanteFallo f) async {
    final doc = pw.Document(title: 'Operación no procesada ${f.upc ?? f.folio ?? ''}', author: 'Hasani Pagos');
    final filas = <(String, String?)>[
      ('Producto', f.producto),
      ('Servicio', f.servicio),
      ('Referencia', f.referencia),
      ('Importe', f.monto == null ? null : formatMoney(f.monto)),
      ('Código de error', f.codigoError),
      ('Motivo', f.mostrarMotivo ? f.motivo : null),
      ('Autorización del proveedor', f.autorizacion ?? 'Sin autorización (no se aplicó)'),
      ('Autorización bancaria (cargo reembolsado)', f.autorizacionBancaria),
      ('UPC enviado', f.upc),
      ('Fecha y hora de envío', f.fechaEnvio == null ? null : formatDateTime(f.fechaEnvio)),
      ('Folio', f.folio),
    ].where((x) => (x.$2 ?? '').isNotEmpty).toList();

    doc.addPage(
      pw.Page(
        pageFormat: PdfPageFormat.letter,
        margin: const pw.EdgeInsets.all(48),
        build: (_) => pw.Column(
          crossAxisAlignment: pw.CrossAxisAlignment.start,
          children: [
            pw.Text('Hasani Pagos', style: const pw.TextStyle(fontSize: 22, fontWeight: pw.FontWeight.bold)),
            pw.Text('Comprobante de operación no procesada'),
            pw.SizedBox(height: 20),
            pw.Text(f.producto, style: const pw.TextStyle(fontSize: 18, fontWeight: pw.FontWeight.bold)),
            pw.SizedBox(height: 6),
            pw.Text('OPERACIÓN NO VÁLIDA',
                style: const pw.TextStyle(fontSize: 20, fontWeight: pw.FontWeight.bold, color: PdfColors.red800)),
            pw.SizedBox(height: 16),
            pw.TableHelper.fromTextArray(
              data: [for (final x in filas) [x.$1, x.$2!]],
              border: null,
              cellStyle: const pw.TextStyle(fontSize: 12),
              cellAlignments: {0: pw.Alignment.centerLeft, 1: pw.Alignment.centerRight},
              rowDecoration: const pw.BoxDecoration(
                border: pw.Border(bottom: pw.BorderSide(color: PdfColors.grey300, width: 0.5)),
              ),
            ),
            pw.SizedBox(height: 16),
            pw.Text(f.explicacion, style: const pw.TextStyle(fontSize: 11)),
            pw.SizedBox(height: 8),
            pw.Text(Soporte.texto, style: const pw.TextStyle(fontSize: 10)),
            pw.SizedBox(height: 16),
            pw.Text(f.leyenda, style: const pw.TextStyle(fontSize: 9, color: PdfColors.grey700)),
          ],
        ),
      ),
    );
    return doc.save();
  }
}
