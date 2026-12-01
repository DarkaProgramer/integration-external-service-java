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

  testWidgets('validación en vivo y de uno en uno', (tester) async {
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

    Future<void> siguiente() async {
      final boton = find.widgetWithText(FilledButton, 'Siguiente');
      await tester.ensureVisible(boton);
      await tester.pumpAndSettle();
      await tester.tap(boton);
      await tester.pumpAndSettle();
    }

    // Nada tocado: ningún campo en rojo
    expect(find.text('El nombre es obligatorio'), findsNothing);

    // Siguiente con el paso vacío: solo el primer campo inválido
    await siguiente();
    expect(find.text('El nombre es obligatorio'), findsOneWidget);
    expect(find.text('El apellido paterno es obligatorio'), findsNothing);
    expect(find.text('El apellido materno es obligatorio'), findsNothing);
    expect(find.text('Elige una opción'), findsNothing);
    expect(find.text('Revisa el campo marcado en rojo.'), findsOneWidget);

    // En vivo: "E" → mínimo 3; "Emma" → sin error
    final nombre = find.widgetWithText(TextFormField, 'Nombre *');
    await tester.enterText(nombre, 'E');
    await tester.pump();
    expect(find.text('Mínimo 3 caracteres'), findsOneWidget);
    await tester.enterText(nombre, 'Emma');
    await tester.pump();
    expect(find.text('Mínimo 3 caracteres'), findsNothing);
    expect(find.text('El nombre es obligatorio'), findsNothing);

    // Siguiente otra vez: ahora el apellido paterno, y solo ese
    await siguiente();
    expect(find.text('El apellido paterno es obligatorio'), findsOneWidget);
    expect(find.text('El apellido materno es obligatorio'), findsNothing);
  });

  testWidgets('nacionalidad extranjera: CURP/RFC opcionales, sin lugar de nacimiento y con leyenda', (tester) async {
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

    // Mexicana (predeterminada): se pide el lugar de nacimiento y la CURP es obligatoria
    expect(find.text('Lugar de nacimiento *'), findsOneWidget);
    expect(find.text('CURP *'), findsOneWidget);
    expect(find.textContaining('Si eres extranjero'), findsNothing);

    // Elige "Estadounidense" en la lista de nacionalidades
    final nacionalidad = find.widgetWithText(TextFormField, 'Nacionalidad *');
    await tester.ensureVisible(nacionalidad);
    await tester.tap(nacionalidad);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Estadounidense').last);
    await tester.pumpAndSettle();

    expect(find.text('Lugar de nacimiento *'), findsNothing);
    expect(find.text('CURP (opcional)'), findsOneWidget);
    expect(find.text('RFC (opcional)'), findsOneWidget);
    expect(find.textContaining('Si eres extranjero, la CURP y el RFC son opcionales'), findsOneWidget);
    expect(find.text('Opcional para extranjeros'), findsNWidgets(2));

    // Con nombre, apellidos y fecha no se calcula el RFC
    await tester.enterText(find.widgetWithText(TextFormField, 'Nombre *'), 'Emma');
    await tester.enterText(find.widgetWithText(TextFormField, 'Apellido paterno *'), 'Gómez');
    await tester.enterText(find.widgetWithText(TextFormField, 'Apellido materno *'), 'Díaz');
    await tester.pump();
    expect(find.text('GODE561231GR8'), findsNothing);
  });
}
