import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/models/comprobante_fallo.dart';
import '../../state/nav_controller.dart';
import '../widgets/common.dart';
import '../widgets/comprobante_fallo_view.dart';

/// Pantalla para un pago que el servicio no procesó y del que no hay folio (p. ej. duplicado o servicio caído).
class PagoNoProcesadoScreen extends StatelessWidget {
  const PagoNoProcesadoScreen({super.key, required this.fallo});

  final ComprobanteFallo fallo;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    void irA(int tab) {
      context.read<NavController>().ir(tab);
      Navigator.of(context).popUntil((r) => r.isFirst);
    }

    return Scaffold(
      appBar: AppBar(title: const Text('Pago no procesado')),
      body: SafeArea(
        child: ListView(
          children: [
            ResponsiveBody(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const SizedBox(height: 8),
                  Icon(Icons.cancel_outlined, size: 80, color: theme.colorScheme.error),
                  const SizedBox(height: 8),
                  Text('El pago no se procesó',
                      textAlign: TextAlign.center,
                      style: theme.textTheme.headlineSmall
                          ?.copyWith(color: theme.colorScheme.error, fontWeight: FontWeight.w700)),
                  const SizedBox(height: 16),
                  ComprobanteFalloView(fallo: fallo),
                  const SizedBox(height: 16),
                  LoadingButton(label: 'Ver historial', icon: Icons.receipt_long, onPressed: () => irA(1)),
                  const SizedBox(height: 8),
                  TextButton(onPressed: () => irA(0), child: const Text('Volver al catálogo')),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
