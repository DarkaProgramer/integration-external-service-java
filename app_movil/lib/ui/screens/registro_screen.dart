import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../core/network/api_exception.dart';
import '../../core/utils/correo_dominio.dart';
import '../../core/utils/extranjero.dart';
import '../../core/utils/formatters.dart';
import '../../core/utils/identidad_mx.dart';
import '../../core/utils/validators.dart';
import '../../data/catalogos_registro.dart';
import '../../data/models/registro.dart';
import '../../data/repositories/codigos_postales_repository.dart';
import '../../data/repositories/ubicaciones_repository.dart';
import '../../state/auth_controller.dart';
import '../widgets/app_text_field.dart';
import '../widgets/common.dart';
import '../widgets/selector_con_otro.dart';
import '../widgets/state_views.dart';

/// Alta de usuario por etapas: datos personales, contacto, domicilio, trabajo y contraseña.
/// Pide los mismos datos que `RegistroRequestDto` del backend, con sus mismos límites.
class RegistroScreen extends StatefulWidget {
  const RegistroScreen({super.key});

  @override
  State<RegistroScreen> createState() => _RegistroScreenState();
}

class _Paso {
  const _Paso(this.titulo, this.icono, this.campos);

  final String titulo;
  final IconData icono;

  /// Campos del backend que se capturan en este paso (para regresar al paso si el API marca un error).
  final Set<String> campos;
}

class _RegistroScreenState extends State<RegistroScreen> {
  static const _pasos = [
    _Paso('Datos personales', Icons.person_outline, {
      'nombre', 'segundoNombre', 'apellidoPaterno', 'apellidoMaterno', 'fechaNacimiento', 'curp', 'rfc', 'sexo',
      'nacionalidad', 'estadoCivil',
    }),
    _Paso('Contacto', Icons.contact_mail_outlined, {'correo', 'telefonoMovil', 'telefonoAlternativo'}),
    _Paso('Domicilio', Icons.home_outlined, {'domicilio'}),
    _Paso('Trabajo', Icons.work_outline, {'ocupacion', 'empresa', 'ingresoMensual'}),
    _Paso('Contraseña', Icons.lock_outline, {'password'}),
  ];

  /// Campos de cada paso en el orden en que aparecen: al tocar "Siguiente" se marca solo el primero inválido
  /// ("de uno en uno"); los demás se quedan sin marcar hasta que el usuario llega a ellos.
  static const _orden = [
    ['nombre', 'segundoNombre', 'apellidoPaterno', 'apellidoMaterno', 'fecha', 'sexo', 'nacionalidad', 'entidad',
      'estadoCivil', 'curp', 'rfc'],
    ['correo', 'telefonoMovil', 'telefonoAlternativo'],
    ['codigoPostal', 'estado', 'municipio', 'colonia', 'calle', 'numeroExterior', 'numeroInterior'],
    ['ocupacion', 'empresa', 'rango'],
    ['password', 'password2'],
  ];

  final _forms = List.generate(_pasos.length, (_) => GlobalKey<FormState>());
  final _c = <String, TextEditingController>{};
  final _llaves = <String, GlobalKey<FormFieldState<String>>>{};
  final _focos = <String, FocusNode>{};

  GlobalKey<FormFieldState<String>> k(String campo) => _llaves.putIfAbsent(campo, GlobalKey<FormFieldState<String>>.new);
  FocusNode f(String campo) => _focos.putIfAbsent(campo, FocusNode.new);
  int _paso = 0;
  DateTime? _fechaNacimiento;
  String? _sexo;
  String? _estadoCivil;
  String? _entidad;
  String? _rango;
  bool _enviando = false;
  bool _revisandoCorreo = false;
  String? _error;
  String? _errorCorreo;
  String? _sugerenciaCorreo;

  // CURP y RFC se calculan solos mientras el usuario no los edite a mano
  bool _curpManual = false;
  bool _rfcManual = false;

  final _ubicaciones = UbicacionesRepository();
  final _codigosPostales = CodigosPostalesRepository();
  final _dominio = CorreoDominio();
  List<EstadoMx>? _estadosMx;
  List<String> _colonias = const [];
  String? _avisoCp;
  bool _buscandoCp = false;

  TextEditingController c(String k) => _c.putIfAbsent(k, TextEditingController.new);

  bool get _esMexico => UbicacionesRepository.esMexico(c('pais').text);
  List<String> get _opcionesEstado =>
      _esMexico ? (_estadosMx ?? const <EstadoMx>[]).map((e) => e.nombre).toList() : const [];
  List<String> get _opcionesMunicipio {
    if (!_esMexico || _estadosMx == null) return const [];
    for (final e in _estadosMx!) {
      if (e.nombre == c('estado').text) return e.municipios;
    }
    return const [];
  }

  @override
  void initState() {
    super.initState();
    c('nacionalidad').text = 'Mexicana';
    // El domicilio siempre es de México (no se elige el país)
    c('pais').text = UbicacionesRepository.mexico;
    _cargarUbicaciones();
  }

  @override
  void dispose() {
    for (final ctrl in _c.values) {
      ctrl.dispose();
    }
    for (final foco in _focos.values) {
      foco.dispose();
    }
    super.dispose();
  }

  Future<void> _cargarUbicaciones() async {
    try {
      final e = await _ubicaciones.estadosDeMexico();
      if (mounted) setState(() => _estadosMx = e);
    } catch (_) {
      if (mounted) setState(() => _estadosMx = const []);
    }
  }

  // ───────────────────────── CURP y RFC ─────────────────────────

  String get _nombres => '${c('nombre').text} ${c('segundoNombre').text}'.trim();

  /// Nacionalidad mexicana: CURP y RFC obligatorios y calculados. Extranjero: opcionales (ver [Extranjero]).
  bool get _mexicana => Extranjero.esNacionalidadMexicana(c('nacionalidad').text);

  void _recalcularClaves() {
    if (!_mexicana) {
      // Extranjero: se borran los valores calculados (lo escrito a mano se conserva) y no se pide el lugar de nacimiento
      if (!_curpManual) c('curp').clear();
      if (!_rfcManual) c('rfc').clear();
      _entidad = null;
      return;
    }
    final f = _fechaNacimiento;
    if (f == null || c('nombre').text.trim().length < 2 || c('apellidoPaterno').text.trim().length < 2) return;
    if (!_rfcManual) {
      final rfc = IdentidadMx.rfc(
          nombres: _nombres,
          apellidoPaterno: c('apellidoPaterno').text,
          apellidoMaterno: c('apellidoMaterno').text,
          fechaNacimiento: f);
      if (rfc != null) c('rfc').text = rfc;
    }
    if (!_curpManual && _sexo != null && _entidad != null) {
      final curp = IdentidadMx.curp(
          nombres: _nombres,
          apellidoPaterno: c('apellidoPaterno').text,
          apellidoMaterno: c('apellidoMaterno').text,
          fechaNacimiento: f,
          sexo: _sexo!,
          entidad: _entidad!);
      if (curp != null) c('curp').text = curp;
    }
  }

  void _datoPersonalCambio([_]) => setState(_recalcularClaves);

  Future<void> _elegirFecha() async {
    final hoy = DateTime.now();
    final f = await showDatePicker(
      context: context,
      initialDate: _fechaNacimiento ?? DateTime(hoy.year - 25),
      firstDate: DateTime(1900),
      lastDate: DateTime(hoy.year - 18, hoy.month, hoy.day),
      helpText: 'Fecha de nacimiento',
    );
    if (f != null) {
      setState(() {
        _fechaNacimiento = f;
        c('fecha').text = formatDate(f);
        _recalcularClaves();
      });
    }
  }

  // ───────────────────────── Código postal ─────────────────────────

  Future<void> _buscarCp(String cp) async {
    if (cp.length != 5) {
      if (_colonias.isNotEmpty || _avisoCp != null) {
        setState(() {
          _colonias = const [];
          _avisoCp = null;
        });
      }
      return;
    }
    if (!_esMexico) return;
    setState(() => _buscandoCp = true);
    InfoCodigoPostal? info;
    try {
      info = await _codigosPostales.buscar(cp);
    } catch (_) {
      info = null;
    }
    if (!mounted) return;
    if (c('codigoPostal').text != cp) {
      setState(() => _buscandoCp = false);
      return;
    }
    setState(() {
      _buscandoCp = false;
      if (info == null) {
        _colonias = const [];
        _avisoCp = 'No encontramos ese código postal. Revisa el número o escribe tu domicilio a mano.';
        return;
      }
      _avisoCp = null;
      c('estado').text = info.estado;
      c('municipio').text = info.municipio;
      _colonias = info.colonias;
      if (!_colonias.contains(c('colonia').text)) {
        c('colonia').text = _colonias.length == 1 ? _colonias.first : '';
      }
    });
  }

  // ───────────────────────── Navegación entre pasos ─────────────────────────

  Future<bool> _validarPaso(int i) async {
    FocusScope.of(context).unfocus();
    // De uno en uno: solo se marca (y se enfoca) el primer campo inválido del paso, en el orden en que aparecen
    String? primero;
    for (final campo in _orden[i]) {
      final estado = _llaves[campo]?.currentState;
      if (estado != null && !estado.isValid) {
        primero = campo;
        break;
      }
    }
    if (primero != null) {
      _llaves[primero]!.currentState!.validate();
      setState(() => _error = 'Revisa el campo marcado en rojo.');
      final ctx = _llaves[primero]!.currentContext;
      if (ctx != null) {
        Scrollable.ensureVisible(ctx, alignment: 0.3, duration: const Duration(milliseconds: 250));
      }
      // Los campos de lista y la fecha se abren al tocarlos: solo se desplaza hasta ellos
      if (!const {'fecha', 'sexo', 'entidad', 'estadoCivil', 'rango'}.contains(primero)) {
        _focos[primero]?.requestFocus();
      }
      return false;
    }
    if (i == 1) {
      // El dominio del correo debe existir y recibir correo
      setState(() {
        _revisandoCorreo = true;
        _errorCorreo = null;
      });
      final r = await _dominio.revisar(c('correo').text.trim());
      if (!mounted) return false;
      setState(() {
        _revisandoCorreo = false;
        _errorCorreo = r.valido ? null : r.mensaje;
      });
      if (!r.valido) {
        _llaves['correo']?.currentState?.validate();
        setState(() => _error = r.mensaje);
        _focos['correo']?.requestFocus();
        return false;
      }
    }
    setState(() => _error = null);
    return true;
  }

  Future<void> _siguiente() async {
    if (!await _validarPaso(_paso)) return;
    if (_paso < _pasos.length - 1) {
      setState(() => _paso++);
    } else {
      await _registrar();
    }
  }

  void _anterior() {
    if (_paso == 0) return;
    setState(() {
      _paso--;
      _error = null;
    });
  }

  /// Tocar un paso del encabezado: hacia atrás siempre; hacia adelante solo uno a la vez y validando.
  Future<void> _irAPaso(int i) async {
    if (i == _paso || _enviando) return;
    if (i < _paso) {
      setState(() {
        _paso = i;
        _error = null;
      });
    } else if (i == _paso + 1) {
      await _siguiente();
    }
  }

  Future<void> _registrar() async {
    setState(() {
      _enviando = true;
      _error = null;
    });
    final data = RegistroData(
      nombre: c('nombre').text,
      segundoNombre: c('segundoNombre').text,
      apellidoPaterno: c('apellidoPaterno').text,
      apellidoMaterno: c('apellidoMaterno').text,
      fechaNacimiento: _fechaNacimiento!,
      curp: c('curp').text,
      rfc: c('rfc').text,
      sexo: _sexo!,
      nacionalidad: c('nacionalidad').text,
      estadoCivil: _estadoCivil!,
      correo: c('correo').text,
      telefonoMovil: c('telefonoMovil').text,
      telefonoAlternativo: c('telefonoAlternativo').text,
      calle: c('calle').text,
      numeroExterior: c('numeroExterior').text,
      numeroInterior: c('numeroInterior').text,
      colonia: c('colonia').text,
      municipio: c('municipio').text,
      estado: c('estado').text,
      codigoPostal: c('codigoPostal').text,
      pais: c('pais').text,
      ocupacion: c('ocupacion').text,
      empresa: c('empresa').text,
      ingresoMensual: RangoIngreso.porId(_rango)!.valor,
      password: c('password').text,
    );
    try {
      await context.read<AuthController>().registrar(data);
      if (mounted) Navigator.of(context).popUntil((r) => r.isFirst);
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.fullMessage;
        // Regresa al paso del primer campo que marcó el backend
        for (final campo in e.details.keys) {
          final raiz = campo.split('.').first;
          final i = _pasos.indexWhere((p) => p.campos.contains(raiz));
          if (i >= 0) {
            _paso = i;
            break;
          }
        }
      });
    } finally {
      if (mounted) setState(() => _enviando = false);
    }
  }

  // ───────────────────────── Interfaz ─────────────────────────

  Widget _par(Widget a, Widget b) => LayoutBuilder(
        builder: (context, box) => box.maxWidth >= 520
            ? Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Expanded(child: a),
                const SizedBox(width: 12),
                Expanded(child: b),
              ])
            : Column(children: [a, b]),
      );

  Widget _dropdown({
    required String campo,
    required String label,
    required String? value,
    required List<DropdownMenuItem<String>> items,
    required ValueChanged<String?> onChanged,
    String? helper,
  }) =>
      Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: DropdownButtonFormField<String>(
          key: k(campo),
          focusNode: f(campo),
          // En vivo: al elegir una opción el error se quita (no hay que esperar a "Siguiente")
          autovalidateMode: AutovalidateMode.onUserInteraction,
          value: value,
          isExpanded: true,
          decoration: InputDecoration(labelText: label, helperText: helper, helperMaxLines: 2),
          items: items,
          onChanged: onChanged,
          validator: (v) => v == null ? 'Elige una opción' : null,
        ),
      );

  Widget _encabezado(ThemeData theme) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('Paso ${_paso + 1} de ${_pasos.length}', style: theme.textTheme.labelLarge),
        const SizedBox(height: 4),
        Text(_pasos[_paso].titulo, style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w700)),
        const SizedBox(height: 12),
        Row(
          children: [
            for (var i = 0; i < _pasos.length; i++) ...[
              if (i > 0) const SizedBox(width: 6),
              Expanded(
                child: Tooltip(
                  message: _pasos[i].titulo,
                  child: InkWell(
                    borderRadius: BorderRadius.circular(8),
                    onTap: () => _irAPaso(i),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 4),
                      child: Column(
                        children: [
                          Icon(i < _paso ? Icons.check_circle : _pasos[i].icono,
                              color: i <= _paso ? theme.colorScheme.primary : theme.colorScheme.outline),
                          const SizedBox(height: 4),
                          AnimatedContainer(
                            duration: const Duration(milliseconds: 250),
                            height: 4,
                            decoration: BoxDecoration(
                              color:
                                  i <= _paso ? theme.colorScheme.primary : theme.colorScheme.surfaceContainerHighest,
                              borderRadius: BorderRadius.circular(2),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ],
        ),
        const SizedBox(height: 16),
      ],
    );
  }

  Widget? _botonRecalcular(bool manual, VoidCallback reiniciar) => manual
      ? IconButton(
          tooltip: 'Calcular con mis datos',
          icon: const Icon(Icons.auto_fix_high),
          onPressed: () => setState(() {
            reiniciar();
            _recalcularClaves();
          }),
        )
      : null;

  Widget _pasoDatosPersonales() {
    final mayus = [UpperCaseFormatter()];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _par(
          AppTextField(
              controller: c('nombre'), fieldKey: k('nombre'), focusNode: f('nombre'),
              label: 'Nombre *',
              maxLength: 50,
              textCapitalization: TextCapitalization.words,
              onChanged: _datoPersonalCambio,
              validator: (v) => Validators.name(v, campo: 'El nombre')),
          AppTextField(
              controller: c('segundoNombre'), fieldKey: k('segundoNombre'), focusNode: f('segundoNombre'),
              label: 'Segundo nombre (opcional)',
              maxLength: 50,
              textCapitalization: TextCapitalization.words,
              onChanged: _datoPersonalCambio,
              validator: (v) => Validators.name(v, optional: true)),
        ),
        _par(
          AppTextField(
              controller: c('apellidoPaterno'), fieldKey: k('apellidoPaterno'), focusNode: f('apellidoPaterno'),
              label: 'Apellido paterno *',
              maxLength: 50,
              textCapitalization: TextCapitalization.words,
              onChanged: _datoPersonalCambio,
              validator: (v) => Validators.name(v, campo: 'El apellido paterno')),
          AppTextField(
              controller: c('apellidoMaterno'), fieldKey: k('apellidoMaterno'), focusNode: f('apellidoMaterno'),
              label: 'Apellido materno *',
              maxLength: 50,
              textCapitalization: TextCapitalization.words,
              onChanged: _datoPersonalCambio,
              validator: (v) => Validators.name(v, campo: 'El apellido materno')),
        ),
        _par(
          AppTextField(
            controller: c('fecha'), fieldKey: k('fecha'), focusNode: f('fecha'),
            label: 'Fecha de nacimiento *',
            prefixIcon: Icons.cake_outlined,
            readOnly: true,
            onTap: _elegirFecha,
            validator: (_) => _fechaNacimiento == null ? 'Elige tu fecha de nacimiento' : null,
          ),
          _dropdown(
            campo: 'sexo',
            label: 'Sexo *',
            value: _sexo,
            items: const [
              DropdownMenuItem(value: 'F', child: Text('Femenino')),
              DropdownMenuItem(value: 'M', child: Text('Masculino')),
            ],
            onChanged: (v) => setState(() {
              _sexo = v;
              _recalcularClaves();
            }),
          ),
        ),
        // La nacionalidad va antes del lugar de nacimiento: para extranjeros no se pide (CURP y RFC son opcionales)
        _par(
          SelectorConOtro(
            controller: c('nacionalidad'), fieldKey: k('nacionalidad'), focusNode: f('nacionalidad'),
            label: 'Nacionalidad *',
            opciones: CatalogosRegistro.nacionalidades,
            hint: 'Escribe tu nacionalidad',
            validator: (v) => Validators.texto(v, max: 50, campo: 'La nacionalidad'),
            onChanged: (_) => setState(_recalcularClaves),
          ),
          _mexicana ? _dropdownEntidad() : _dropdownEstadoCivil(),
        ),
        if (_mexicana) _dropdownEstadoCivil(),
        if (!_mexicana) ...[
          const MessageBanner(kind: BannerKind.info, message: Extranjero.leyendaNacionalidad),
          const SizedBox(height: 12),
        ],
        _par(
          AppTextField(
              controller: c('curp'), fieldKey: k('curp'), focusNode: f('curp'),
              label: _mexicana ? 'CURP *' : 'CURP (opcional)',
              maxLength: 18,
              inputFormatters: mayus,
              textCapitalization: TextCapitalization.characters,
              helper: !_mexicana
                  ? 'Opcional para extranjeros'
                  : _curpManual
                      ? 'Capturada a mano. Toca el botón para calcularla otra vez.'
                      : 'Se calcula con tus datos. Compárala con tu CURP oficial: el penúltimo carácter lo asigna RENAPO.',
              onChanged: (_) {
                if (!_curpManual) setState(() => _curpManual = true);
              },
              suffix: _mexicana ? _botonRecalcular(_curpManual, () => _curpManual = false) : null,
              validator: _mexicana ? Validators.curp : Validators.curpOpcional),
          AppTextField(
              controller: c('rfc'), fieldKey: k('rfc'), focusNode: f('rfc'),
              label: _mexicana ? 'RFC *' : 'RFC (opcional)',
              maxLength: 13,
              inputFormatters: mayus,
              textCapitalization: TextCapitalization.characters,
              helper: !_mexicana
                  ? 'Opcional para extranjeros'
                  : _rfcManual
                      ? 'Capturado a mano. Toca el botón para calcularlo otra vez.'
                      : 'Se calcula con tus datos, incluida la homoclave del SAT.',
              onChanged: (_) {
                if (!_rfcManual) setState(() => _rfcManual = true);
              },
              suffix: _mexicana ? _botonRecalcular(_rfcManual, () => _rfcManual = false) : null,
              validator: _mexicana ? Validators.rfc : Validators.rfcOpcional),
        ),
      ],
    );
  }

  Widget _dropdownEntidad() => _dropdown(
        campo: 'entidad',
        label: 'Lugar de nacimiento *',
        helper: 'Se usa para calcular tu CURP',
        value: _entidad,
        items: [
          for (final e in IdentidadMx.entidades.entries) DropdownMenuItem(value: e.key, child: Text(e.value)),
        ],
        onChanged: (v) => setState(() {
          _entidad = v;
          _recalcularClaves();
        }),
      );

  Widget _dropdownEstadoCivil() => _dropdown(
        campo: 'estadoCivil',
        label: 'Estado civil *',
        value: _estadoCivil,
        items: CatalogosRegistro.estadosCiviles.map((e) => DropdownMenuItem(value: e, child: Text(e))).toList(),
        onChanged: (v) => setState(() => _estadoCivil = v),
      );

  Widget _cargandoSufijo() => const Padding(
      padding: EdgeInsets.all(12),
      child: SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)));

  Widget _pasoContacto() {
    final digitos = [FilteringTextInputFormatter.digitsOnly];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AppTextField(
            controller: c('correo'), fieldKey: k('correo'), focusNode: f('correo'),
            label: 'Correo electrónico *',
            prefixIcon: Icons.mail_outline,
            keyboardType: TextInputType.emailAddress,
            autofillHints: const [AutofillHints.email],
            maxLength: 100,
            helper: 'Revisamos que el dominio exista y reciba correos',
            suffix: _revisandoCorreo ? _cargandoSufijo() : null,
            onChanged: (v) => setState(() {
              _errorCorreo = null;
              _sugerenciaCorreo = CorreoDominio.sugerir(v.trim());
            }),
            validator: (v) => Validators.email(v) ?? _errorCorreo),
        if (_sugerenciaCorreo != null)
          Align(
            alignment: Alignment.centerLeft,
            child: Transform.translate(
              offset: const Offset(0, -8),
              child: TextButton.icon(
                icon: const Icon(Icons.spellcheck),
                onPressed: () => setState(() {
                  c('correo').text = _sugerenciaCorreo!;
                  _sugerenciaCorreo = null;
                }),
                label: Text('¿Quisiste decir $_sugerenciaCorreo?'),
              ),
            ),
          ),
        _par(
          AppTextField(
              controller: c('telefonoMovil'), fieldKey: k('telefonoMovil'), focusNode: f('telefonoMovil'),
              label: 'Teléfono móvil *',
              keyboardType: TextInputType.phone,
              maxLength: 10,
              inputFormatters: digitos,
              validator: (v) => Validators.phone(v)),
          AppTextField(
              controller: c('telefonoAlternativo'), fieldKey: k('telefonoAlternativo'), focusNode: f('telefonoAlternativo'),
              label: 'Teléfono alternativo (opcional)',
              keyboardType: TextInputType.phone,
              maxLength: 10,
              inputFormatters: digitos,
              validator: (v) => Validators.phone(v, optional: true)),
        ),
      ],
    );
  }

  Widget _pasoDomicilio() {
    final digitos = [FilteringTextInputFormatter.digitsOnly];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // El domicilio siempre está en México (también para extranjeros que viven aquí): el país no se elige
        Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: Text.rich(
            const TextSpan(text: 'País: ', children: [
              TextSpan(text: UbicacionesRepository.mexico, style: TextStyle(fontWeight: FontWeight.w600)),
            ]),
            style: Theme.of(context).textTheme.bodySmall,
          ),
        ),
        AppTextField(
          controller: c('codigoPostal'), fieldKey: k('codigoPostal'), focusNode: f('codigoPostal'),
          label: 'Código postal *',
          keyboardType: TextInputType.number,
          maxLength: 5,
          inputFormatters: digitos,
          helper: 'Al escribirlo llenamos estado, municipio y colonias',
          suffix: _buscandoCp ? _cargandoSufijo() : null,
          onChanged: _buscarCp,
          validator: Validators.postalCode,
        ),
        if (_avisoCp != null) ...[
          MessageBanner(kind: BannerKind.warning, message: _avisoCp!),
          const SizedBox(height: 12),
        ],
        _par(
          SelectorConOtro(
            key: ValueKey('estado-$_esMexico-${_opcionesEstado.length}'),
            controller: c('estado'), fieldKey: k('estado'), focusNode: f('estado'),
            label: 'Estado *',
            opciones: _opcionesEstado,
            cargando: _esMexico && _estadosMx == null,
            hint: 'Escribe el estado o provincia',
            validator: (v) => Validators.texto(v, max: 100, campo: 'El estado'),
            onChanged: (_) => setState(() => c('municipio').clear()),
          ),
          SelectorConOtro(
            key: ValueKey('municipio-${c('estado').text}-${_opcionesMunicipio.length}'),
            controller: c('municipio'), fieldKey: k('municipio'), focusNode: f('municipio'),
            label: 'Municipio o alcaldía *',
            opciones: _opcionesMunicipio,
            cargando: _esMexico && _estadosMx == null,
            enabled: !(_esMexico && c('estado').text.isEmpty && (_estadosMx?.isNotEmpty ?? false)),
            hint: _esMexico && c('estado').text.isEmpty ? 'Primero elige el estado' : 'Escribe el municipio o ciudad',
            validator: (v) => Validators.texto(v, max: 100, campo: 'El municipio'),
            onChanged: (_) => setState(() {}),
          ),
        ),
        SelectorConOtro(
          key: ValueKey('colonia-${_colonias.length}-${c('codigoPostal').text}'),
          controller: c('colonia'), fieldKey: k('colonia'), focusNode: f('colonia'),
          label: 'Colonia *',
          opciones: _colonias,
          hint: _esMexico && _colonias.isEmpty ? 'Escribe el código postal para ver las colonias' : 'Escribe la colonia',
          validator: (v) => Validators.texto(v, max: 100, campo: 'La colonia'),
          onChanged: (_) => setState(() {}),
        ),
        AppTextField(
            controller: c('calle'), fieldKey: k('calle'), focusNode: f('calle'),
            label: 'Calle *',
            maxLength: 100,
            textCapitalization: TextCapitalization.words,
            validator: (v) => Validators.texto(v, max: 100, campo: 'La calle')),
        _par(
          AppTextField(
              controller: c('numeroExterior'), fieldKey: k('numeroExterior'), focusNode: f('numeroExterior'),
              label: 'Número exterior *',
              maxLength: 20,
              validator: (v) => Validators.maxLength(v, 20, campo: 'El número exterior')),
          AppTextField(
              controller: c('numeroInterior'), fieldKey: k('numeroInterior'), focusNode: f('numeroInterior'),
              label: 'Número interior (opcional)',
              maxLength: 20,
              validator: (v) => Validators.maxLength(v, 20, optional: true)),
        ),
      ],
    );
  }

  Widget _pasoTrabajo() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SelectorConOtro(
          controller: c('ocupacion'), fieldKey: k('ocupacion'), focusNode: f('ocupacion'),
          label: 'Ocupación o profesión *',
          opciones: CatalogosRegistro.ocupaciones,
          hint: 'Escribe tu ocupación',
          validator: (v) => Validators.texto(v, max: 60, campo: 'La ocupación'),
          onChanged: (_) => setState(() {}),
        ),
        SelectorConOtro(
          controller: c('empresa'), fieldKey: k('empresa'), focusNode: f('empresa'),
          label: 'Empresa *',
          opciones: CatalogosRegistro.empresas,
          hint: 'Escribe el nombre de la empresa',
          validator: (v) => Validators.texto(v, max: 80, campo: 'La empresa'),
          onChanged: (_) => setState(() {}),
        ),
        _dropdown(
          campo: 'rango',
          label: 'Ingreso mensual *',
          helper: 'Elige el rango de tu ingreso mensual neto',
          value: _rango,
          items: [
            for (final r in RangoIngreso.todos) DropdownMenuItem(value: r.id, child: Text(r.etiqueta)),
          ],
          onChanged: (v) => setState(() => _rango = v),
        ),
      ],
    );
  }

  Widget _pasoContrasena() {
    final rango = RangoIngreso.porId(_rango);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        PasswordField(
          controller: c('password'), fieldKey: k('password'), focusNode: f('password'),
          helper: 'De 8 a 72 caracteres, con al menos una letra y un número',
          validator: Validators.newPassword,
          textInputAction: TextInputAction.next,
          autofillHints: const [AutofillHints.newPassword],
        ),
        PasswordField(
          controller: c('password2'), fieldKey: k('password2'), focusNode: f('password2'),
          label: 'Confirmar contraseña',
          validator: (v) => v != c('password').text ? 'Las contraseñas no coinciden' : null,
          autofillHints: const [AutofillHints.newPassword],
        ),
        const SizedBox(height: 8),
        SectionCard(
          children: [
            Text('Revisa tus datos', style: Theme.of(context).textTheme.titleSmall),
            const Divider(),
            InfoRow(
                label: 'Nombre',
                value: [_nombres, c('apellidoPaterno').text, c('apellidoMaterno').text].join(' ').trim()),
            InfoRow(label: 'CURP', value: c('curp').text.trim().isEmpty ? 'No aplica' : c('curp').text),
            InfoRow(label: 'RFC', value: c('rfc').text.trim().isEmpty ? 'No aplica' : c('rfc').text),
            InfoRow(label: 'Correo', value: c('correo').text),
            InfoRow(label: 'Teléfono', value: c('telefonoMovil').text),
            InfoRow(
                label: 'Domicilio',
                value: '${c('calle').text} ${c('numeroExterior').text}, ${c('colonia').text}, '
                    'CP ${c('codigoPostal').text}, ${c('municipio').text}, ${c('estado').text}'),
            InfoRow(label: 'Trabajo', value: '${c('ocupacion').text} · ${c('empresa').text}'),
            if (rango != null) InfoRow(label: 'Ingreso mensual', value: rango.etiqueta),
          ],
        ),
      ],
    );
  }

  Widget _contenidoPaso() => switch (_paso) {
        0 => _pasoDatosPersonales(),
        1 => _pasoContacto(),
        2 => _pasoDomicilio(),
        3 => _pasoTrabajo(),
        _ => _pasoContrasena(),
      };

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final ultimo = _paso == _pasos.length - 1;
    return PopScope(
      // "Atrás" regresa al paso anterior; en el primero sale del registro
      canPop: _paso == 0,
      onPopInvoked: (didPop) {
        if (!didPop) _anterior();
      },
      child: Scaffold(
        appBar: AppBar(title: const Text('Crear cuenta')),
        body: SafeArea(
          child: ListView(
            children: [
              ResponsiveBody(
                maxWidth: 720,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    _encabezado(theme),
                    // Cada paso tiene su propio formulario; los datos se conservan en los controladores
                    Form(key: _forms[_paso], child: _contenidoPaso()),
                    if (_error != null) ...[
                      const SizedBox(height: 4),
                      MessageBanner(message: _error!),
                    ],
                    const SizedBox(height: 16),
                    LoadingButton(
                      label: ultimo ? 'Crear cuenta' : 'Siguiente',
                      icon: ultimo ? Icons.check : Icons.arrow_forward,
                      loading: _enviando || _revisandoCorreo,
                      onPressed: _siguiente,
                    ),
                    if (_paso > 0) ...[
                      const SizedBox(height: 8),
                      TextButton.icon(
                        onPressed: _enviando ? null : _anterior,
                        icon: const Icon(Icons.arrow_back),
                        label: const Text('Anterior'),
                      ),
                    ],
                    const SizedBox(height: 24),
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

/// Convierte a mayúsculas mientras se escribe (CURP y RFC).
class UpperCaseFormatter extends TextInputFormatter {
  @override
  TextEditingValue formatEditUpdate(TextEditingValue oldValue, TextEditingValue newValue) =>
      newValue.copyWith(text: newValue.text.toUpperCase());
}
