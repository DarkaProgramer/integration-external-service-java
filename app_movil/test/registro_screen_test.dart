import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hasani_pagos/core/network/api_client.dart';
import 'package:hasani_pagos/core/storage/token_storage.dart';
import 'package:hasani_pagos/data/repositories/auth_repository.dart';
import 'package:hasani_pagos/state/auth_controller.dart';
import 'package:hasani_pagos/ui/screens/registro_screen.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:provider/provider.dart';

void main() {
  setUpAll(() => initializeDateFormatting('es_MX'));

  testWidgets('el registro va por pasos y no avanza con datos incompletos', (tester) async {
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    final api = ApiClient(baseUrl: 'http://localhost');
    final auth = AuthController(AuthRepository(api, TokenStorage()), api)..status = AuthStatus.unauthenticated;
    await tester.pumpWidget(ChangeNotifierProvider.value(
      value: auth,
      child: MaterialApp(theme: ThemeData(splashFactory: InkRipple.splashFactory), home: const RegistroScreen()),
    ));
    await tester.pumpAndSettle();

    expect(find.text('Paso 1 de 5'), findsOneWidget);
    final boton = find.widgetWithText(FilledButton, 'Siguiente');
    await tester.ensureVisible(boton);
    await tester.pumpAndSettle();
    await tester.tap(boton);
    await tester.pumpAndSettle();
    expect(find.text('Paso 1 de 5'), findsOneWidget);
    expect(find.text('El nombre es obligatorio'), findsOneWidget);

    // Con nombre y apellidos (sin fecha aún) el RFC todavía no se calcula
    await tester.enterText(find.widgetWithText(TextFormField, 'Nombre *'), 'Emma');
    await tester.enterText(find.widgetWithText(TextFormField, 'Apellido paterno *'), 'Gómez');
    await tester.enterText(find.widgetWithText(TextFormField, 'Apellido materno *'), 'Díaz');
    await tester.pump();
    expect(find.text('GODE561231GR8'), findsNothing);
  });
}
