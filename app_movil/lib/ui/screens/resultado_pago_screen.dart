import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:printing/printing.dart';
import 'package:provider/provider.dart';

import '../../core/network/api_exception.dart';
import '../../core/utils/comprobante_pdf.dart';
import '../../core/utils/formatters.dart';
import '../../data/models/comprobante_fallo.dart';
import '../../data/models/operacion_enviada.dart';
import '../../data/models/pago.dart';
import '../../data/models/producto.dart';
import '../../data/repositories/pagos_repository.dart';
import '../../state/historial_controller.dart';
import '../../state/nav_controller.dart';
import '../widgets/common.dart';
import '../widgets/comprobante_fallo_view.dart';
import '../widgets/enviar_comprobante_correo.dart';
import '../widgets/proveedor_logo.dart';
import '../widgets/state_views.dart';

/// Comprobante de un pago. Se usa al terminar de pagar y como detalle desde el historial.
class ResultadoPagoScreen extends StatefulWidget {
  const ResultadoPagoScreen(
      {super.key, required this.pago, this.logoUrl, this.desdeHistorial = false, this.envio, this.producto});

  final Pago pago;

  /// UPC y hora local con que se mandó el pago (si se hizo desde este teléfono).
  final OperacionEnviada? envio;
  final Producto? producto;
  final String? logoUrl;
  final bool desdeHistorial;

  @override
  State<ResultadoPagoScreen> createState() => _ResultadoPagoScreenState();
}

class _ResultadoPagoScreenState extends State<ResultadoPagoScreen> {
  late Pago _pago = widget.pago;
  late OperacionEnviada? _envio = widget.envio;
  bool _consultando = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    if (_envio == null) {
      OperacionesLocales().porFolio(widget.pago.folio).then((e) {
        if (mounted && e != null) setState(() => _envio = e);
      });
    }
    // En el detalle se consulta el folio para mostrar el estado más reciente.
    if (widget.desdeHistorial) WidgetsBinding.instance.addPostFrameCallback((_) => _consultar());
  }

  Future<void> _consultar() async {
    setState(() {
      _consultando = true;
      _error = null;
    });
    try {
      final p = await context.read<PagosRepository>().consultar(_pago.folio);
      if (!mounted) return;
      setState(() => _pago = p);
      context.read<HistorialController>().actualizar(p);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _consultando = false);
    }
  }

  void _irA(int tab) {
    context.read<NavController>().ir(tab);
    Navigator.of(context).popUntil((r) => r.isFirst);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final p = _pago;
    final color = p.resultado.color(context);
    final titulo = switch (p.resultado) {
      ResultadoPago.exitoso => 'Pago exitoso',
      ResultadoPago.rechazado => 'Pago rechazado',
      ResultadoPago.pendiente => 'Pago pendiente de confirmación',
    };
    final nombre = p.servicio ?? p.producto ?? 'Servicio';

    // Después de pagar, "atrás" regresa al inicio (no a la captura de la referencia ya usada).
    return PopScope(
      canPop: widget.desdeHistorial,
      onPopInvoked: (didPop) {
        if (!didPop) Navigator.of(context).popUntil((r) => r.isFirst);
      },
      child: Scaffold(
      appBar: AppBar(
        title: Text(widget.desdeHistorial ? 'Detalle del pago' : 'Resultado'),
        automaticallyImplyLeading: widget.desdeHistorial,
        actions: [
          IconButton(
            tooltip: 'Actualizar estado',
            onPressed: _consultando ? null : _consultar,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: SafeArea(
        child: ListView(
          children: [
            ResponsiveBody(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (_consultando) const LinearProgressIndicator(),
                  const SizedBox(height: 8),
                  Icon(p.resultado.icon, size: 80, color: color),
                  const SizedBox(height: 8),
                  Text(titulo,
                      textAlign: TextAlign.center,
                      style: theme.textTheme.headlineSmall?.copyWith(color: color, fontWeight: FontWeight.w700)),
                  // En un rechazo el comprobante de abajo ya lo explica: no se repite el mensaje aquí
                  if ((p.mensaje ?? '').isNotEmpty && p.resultado != ResultadoPago.rechazado) ...[
                    const SizedBox(height: 8),
                    Text(p.mensaje!, textAlign: TextAlign.center, style: theme.textTheme.bodyMedium),
                  ],
                  const SizedBox(height: 16),
                  if (_error != null) ...[
                    MessageBanner(message: _error!),
                    const SizedBox(height: 12),
                  ],
                  SectionCard(
                    children: [
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        leading: ProveedorLogo(nombre: nombre, url: widget.logoUrl, otrosNombres: [p.producto]),
                        title: Text(nombre),
                        subtitle: p.producto != null && p.producto != nombre ? Text(p.producto!) : null,
                        trailing: ResultadoChip(resultado: p.resultado),
                      ),
                      const Divider(),
                      InfoRow(label: 'Importe', value: formatMoney(p.monto), emphasize: true),
                      InfoRow(label: 'Referencia', value: p.referencia ?? '—'),
                      InfoRow(label: 'Fecha', value: formatDateTime(p.fechaOperacion)),
                      InfoRow(label: 'Folio', value: p.folio, selectable: true),
                      if ((p.folioProveedor ?? '').isNotEmpty)
                        InfoRow(label: 'Folio del proveedor', value: p.folioProveedor!, selectable: true),
                      if ((p.autorizacionProveedor ?? '').isNotEmpty)
                        InfoRow(label: 'Autorización Gestopago', value: p.autorizacionProveedor!, selectable: true),
                      if ((p.tarjeta ?? '').isNotEmpty)
                        InfoRow(label: 'Forma de pago', value: 'Tarjeta de débito ${p.tarjeta} · contado'),
                      if ((p.autorizacion ?? '').isNotEmpty)
                        InfoRow(label: 'Autorización bancaria', value: p.autorizacion!, selectable: true),
                      if (p.estatus != null) InfoRow(label: 'Estatus', value: p.estatus!),
                      if (_envio != null && p.resultado != ResultadoPago.rechazado) ...[
                        InfoRow(label: 'UPC enviado', value: _envio!.upc, selectable: true),
                        InfoRow(label: 'Fecha y hora de envío', value: formatDateTime(_envio!.fechaEnvio)),
                      ],
                    ],
                  ),
                  if (p.resultado == ResultadoPago.rechazado) ...[
                    const SizedBox(height: 12),
                    ComprobanteFalloView(
                        fallo: ComprobanteFallo.desdePago(p, envio: _envio, producto: widget.producto)),
                  ],
                  const SizedBox(height: 8),
                  TextButton.icon(
                    onPressed: () {
                      Clipboard.setData(ClipboardData(text: p.folio));
                      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Folio copiado')));
                    },
                    icon: const Icon(Icons.copy),
                    label: const Text('Copiar folio'),
                  ),
                  if (p.resultado == ResultadoPago.exitoso)
                    TextButton.icon(
                      // Abre el diálogo de impresión del sistema: imprimir o guardar como PDF (igual que la web)
                      onPressed: () => Printing.layoutPdf(
                        name: 'comprobante-${p.folio}.pdf',
                        onLayout: (_) => ComprobantePdf.generar(p, envio: _envio),
                      ),
                      icon: const Icon(Icons.picture_as_pdf_outlined),
                      label: const Text('Imprimir o guardar comprobante (PDF)'),
                    ),
                  if (p.resultado == ResultadoPago.exitoso)
                    EnviarComprobanteCorreo(
                      generarPdf: () => ComprobantePdf.generar(p, envio: _envio),
                      nombreArchivo: 'comprobante-${p.folio}.pdf',
                      asunto: 'Comprobante de pago ${p.servicio ?? ''} · folio ${p.folio}',
                      cuerpo: 'Comprobante de tu pago de ${p.producto ?? p.servicio ?? 'servicio'} por '
                          '${formatMoney(p.monto)}. Folio: ${p.folio}.',
                    ),
                  if (p.resultado == ResultadoPago.pendiente) ...[
                    const MessageBanner(
                      kind: BannerKind.warning,
                      message: 'El proveedor aún no confirma este pago. El monto queda retenido; '
                          'consulta el estado más tarde con el botón de actualizar.',
                    ),
                    const SizedBox(height: 8),
                    ContactoSoporte(upc: _envio?.upc, folio: p.folio, tema: 'Pago pendiente'),
                    const SizedBox(height: 12),
                    OutlinedButton.icon(
                      onPressed: _consultando ? null : _consultar,
                      icon: const Icon(Icons.sync),
                      label: const Text('Consultar estado'),
                    ),
                  ],
                  const SizedBox(height: 16),
                  if (!widget.desdeHistorial) ...[
                    LoadingButton(label: 'Ver historial', icon: Icons.receipt_long, onPressed: () => _irA(1)),
                    const SizedBox(height: 8),
                    TextButton(onPressed: () => _irA(0), child: const Text('Volver al catálogo')),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
      ),
    );
  }
}
