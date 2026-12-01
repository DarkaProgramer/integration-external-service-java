import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import AuthLayout from './AuthLayout';
import Field from '../components/Field';
import SelectorConOtro from '../components/SelectorConOtro';
import DetailList from '../components/DetailList';
import Spinner from '../components/Spinner';
import { ubicacionesApi } from '../api/ubicacionesApi';
import { codigosPostalesApi } from '../api/codigosPostalesApi';
import Button from '../components/Button';
import Alert, { ErrorApi } from '../components/Alert';
import { fechaMaximaNacimiento, validadores as r, validar } from '../utils/validacion';
import { primerInvalido } from '../utils/validacionEnVivo';
import { useValidacionEnVivo } from '../hooks/useValidacionEnVivo';
import { ENTIDADES, calcularCurp, calcularRfc } from '../utils/identidadMx';
import { revisarCorreo, revisarFormato, sugerir } from '../utils/correoDominio';
import { EMPRESAS, ESTADOS_CIVILES, NACIONALIDADES, OCUPACIONES, RANGOS_INGRESO, rangoPorId } from '../data/catalogosRegistro';

/**
 * Alta de usuario en 5 pasos, igual que la app móvil (registro_screen.dart): datos personales, contacto, domicilio,
 * trabajo y contraseña (con resumen). Mismos campos, límites y mensajes; `campos` son los del backend para regresar
 * al paso del primer error que marque el API.
 */
const PASOS = [
  {
    titulo: 'Datos personales',
    icono: '👤',
    campos: ['nombre', 'segundoNombre', 'apellidoPaterno', 'apellidoMaterno', 'fechaNacimiento', 'curp', 'rfc', 'sexo', 'nacionalidad', 'estadoCivil'],
    esquema: {
      nombre: [r.nombre('El nombre')],
      segundoNombre: [r.nombre('El segundo nombre', { opcional: true })],
      apellidoPaterno: [r.nombre('El apellido paterno')],
      apellidoMaterno: [r.nombre('El apellido materno')],
      fechaNacimiento: [r.fechaNacimiento()],
      sexo: [r.opcion()],
      entidad: [r.opcion()],
      nacionalidad: [r.texto({ max: 50, campo: 'La nacionalidad' })],
      estadoCivil: [r.opcion()],
      curp: [r.curp()],
      rfc: [r.rfc()],
    },
  },
  {
    titulo: 'Contacto',
    icono: '✉️',
    campos: ['correo', 'telefonoMovil', 'telefonoAlternativo'],
    esquema: {
      correo: [r.correo(revisarFormato)],
      telefonoMovil: [r.telefono()],
      telefonoAlternativo: [r.telefono({ opcional: true })],
    },
  },
  {
    titulo: 'Domicilio',
    icono: '🏠',
    campos: ['domicilio'],
    esquema: {
      pais: [r.texto({ max: 50, campo: 'El país' })],
      codigoPostal: [r.codigoPostal()],
      estado: [r.texto({ max: 100, campo: 'El estado' })],
      municipio: [r.texto({ max: 100, campo: 'El municipio' })],
      colonia: [r.texto({ max: 100, campo: 'La colonia' })],
      calle: [r.texto({ max: 100, campo: 'La calle' })],
      numeroExterior: [r.maximo(20, { campo: 'El número exterior' })],
      numeroInterior: [r.maximo(20, { opcional: true })],
    },
  },
  {
    titulo: 'Trabajo',
    icono: '💼',
    campos: ['ocupacion', 'empresa', 'ingresoMensual'],
    esquema: {
      ocupacion: [r.texto({ max: 60, campo: 'La ocupación' })],
      empresa: [r.texto({ max: 80, campo: 'La empresa' })],
      rango: [r.opcion()],
    },
  },
  {
    titulo: 'Contraseña',
    icono: '🔒',
    campos: ['password'],
    esquema: {
      password: [r.passwordNueva()],
      password2: [(x, todo) => (x !== todo.password ? 'Las contraseñas no coinciden' : null)],
    },
  },
];

const INICIAL = {
  nombre: '', segundoNombre: '', apellidoPaterno: '', apellidoMaterno: '', fechaNacimiento: '', sexo: '', entidad: '',
  curp: '', rfc: '', nacionalidad: 'Mexicana', estadoCivil: '', correo: '', telefonoMovil: '', telefonoAlternativo: '',
  pais: 'México', codigoPostal: '', estado: '', municipio: '', colonia: '', calle: '', numeroExterior: '', numeroInterior: '',
  ocupacion: '', empresa: '', rango: '', password: '', password2: '',
};

const DOMICILIO = ['calle', 'numeroExterior', 'numeroInterior', 'colonia', 'municipio', 'estado', 'codigoPostal', 'pais'];
const DATOS_CLAVES = new Set(['nombre', 'segundoNombre', 'apellidoPaterno', 'apellidoMaterno', 'fechaNacimiento', 'sexo', 'entidad']);
const SOLO_DIGITOS = new Set(['telefonoMovil', 'telefonoAlternativo', 'codigoPostal']);

/** Todas las reglas juntas: los errores se calculan en vivo y solo se muestran en los campos tocados. */
const ESQUEMA_TOTAL = Object.assign({}, ...PASOS.map((p) => p.esquema));
const validarTodo = (valores) => validar(valores, ESQUEMA_TOTAL);

const nombresDe = (v) => `${v.nombre} ${v.segundoNombre}`.trim();

/** Recalcula CURP y RFC (los que no se capturaron a mano), igual que la app móvil. */
function conClaves(v, manual) {
  if (!v.fechaNacimiento || v.nombre.trim().length < 2 || v.apellidoPaterno.trim().length < 2) return v;
  const datos = { nombres: nombresDe(v), apellidoPaterno: v.apellidoPaterno, apellidoMaterno: v.apellidoMaterno, fechaNacimiento: v.fechaNacimiento };
  const nuevo = { ...v };
  if (!manual.rfc) {
    const rfc = calcularRfc(datos);
    if (rfc) nuevo.rfc = rfc;
  }
  if (!manual.curp && v.sexo && v.entidad) {
    const curp = calcularCurp({ ...datos, sexo: v.sexo, entidad: v.entidad });
    if (curp) nuevo.curp = curp;
  }
  return nuevo;
}

function armarSolicitud(v) {
  const limpio = (x) => (typeof x === 'string' ? x.trim() : x);
  const opcional = (x) => (limpio(x) ? limpio(x) : undefined);
  const domicilio = Object.fromEntries(DOMICILIO.map((k) => [k, k === 'numeroInterior' ? opcional(v[k]) : limpio(v[k])]));
  return {
    nombre: limpio(v.nombre), segundoNombre: opcional(v.segundoNombre), apellidoPaterno: limpio(v.apellidoPaterno),
    apellidoMaterno: limpio(v.apellidoMaterno), fechaNacimiento: v.fechaNacimiento, curp: limpio(v.curp).toUpperCase(),
    rfc: limpio(v.rfc).toUpperCase(), sexo: v.sexo, nacionalidad: limpio(v.nacionalidad), estadoCivil: v.estadoCivil,
    correo: limpio(v.correo), telefonoMovil: limpio(v.telefonoMovil), telefonoAlternativo: opcional(v.telefonoAlternativo),
    domicilio, ocupacion: limpio(v.ocupacion), empresa: limpio(v.empresa), ingresoMensual: rangoPorId(v.rango)?.valor,
    password: v.password,
  };
}

export default function RegisterPage() {
  const { registro } = useAuth();
  const navigate = useNavigate();
  const formRef = useRef(null);
  const [paso, setPaso] = useState(0);
  const [v, setV] = useState(INICIAL);
  const [manual, setManual] = useState({ curp: false, rfc: false });
  const { errores: erroresVivos, todos: erroresTodos, tocar } = useValidacionEnVivo(v, validarTodo);
  const [errorCorreoMx, setErrorCorreoMx] = useState(null); // dominio inexistente o sin MX (se revisa al salir del campo)
  const revisionCorreo = useRef(0);
  const [aviso, setAviso] = useState(null); // mensaje general bajo el formulario
  const [error, setError] = useState(null); // ApiError del registro
  const [enviando, setEnviando] = useState(false);
  const [revisandoCorreo, setRevisandoCorreo] = useState(false);
  const [sugerencia, setSugerencia] = useState(null);
  const [estadosMx, setEstadosMx] = useState(null); // null = cargando; [] = no se pudo cargar (se escribe a mano)
  const [colonias, setColonias] = useState([]);
  const [avisoCp, setAvisoCp] = useState(null);
  const [buscandoCp, setBuscandoCp] = useState(false);
  const [enfocar, setEnfocar] = useState(null); // {campo} a enfocar tras validar
  const errores = { ...erroresVivos, correo: erroresVivos.correo ?? errorCorreoMx ?? undefined };

  // Catálogo de estados y municipios de México: se descarga al llegar al paso del domicilio.
  useEffect(() => {
    if (paso !== 2 || estadosMx) return undefined;
    let vigente = true;
    ubicacionesApi.estadosDeMexico()
      .then((lista) => vigente && setEstadosMx(lista))
      .catch(() => vigente && setEstadosMx([]));
    return () => { vigente = false; };
  }, [paso, estadosMx]);

  // Al cambiar de paso: el foco va al primer campo (teclado y lectores de pantalla).
  useEffect(() => {
    formRef.current?.querySelector('input:not([disabled]), select:not([disabled])')?.focus();
  }, [paso]);

  // Después de validar: el foco va al campo con error (de uno en uno) y se desplaza hasta él.
  useLayoutEffect(() => {
    if (!enfocar) return;
    const el = formRef.current?.querySelector(`[name="${enfocar.campo}"]`);
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el?.focus({ preventScroll: true });
  }, [enfocar]);

  const esMexico = ubicacionesApi.esMexico(v.pais);
  const opcionesEstado = useMemo(() => (esMexico && estadosMx ? estadosMx.map((e) => e.nombre) : []), [esMexico, estadosMx]);
  const opcionesMunicipio = useMemo(
    () => (esMexico && estadosMx ? estadosMx.find((e) => e.nombre === v.estado)?.municipios ?? [] : []),
    [esMexico, estadosMx, v.estado],
  );

  // Al cambiar de país se limpian estado, municipio y colonia; al cambiar de estado, el municipio.
  const DEPENDIENTES = { pais: ['estado', 'municipio', 'colonia'], estado: ['municipio'] };
  const cambiarValor = (name, value) => {
    setV((prev) => {
      let nuevo = { ...prev, [name]: value };
      if (prev[name] !== value) (DEPENDIENTES[name] ?? []).forEach((k) => { nuevo[k] = ''; });
      if (DATOS_CLAVES.has(name)) nuevo = conClaves(nuevo, manual);
      return nuevo;
    });
    if (name === 'pais') setColonias([]);
    if (name === 'correo') setErrorCorreoMx(null);
    tocar(name);
  };

  const cambiar = (e) => {
    const { name } = e.target;
    let { value } = e.target;
    if (SOLO_DIGITOS.has(name)) value = value.replace(/\D/g, '');
    if (name === 'curp' || name === 'rfc') {
      value = value.toUpperCase();
      setManual((m) => ({ ...m, [name]: true }));
    }
    if (name === 'correo') setSugerencia(sugerir(value.trim()));
    cambiarValor(name, value);
    if (name === 'codigoPostal') buscarCp(value);
  };

  const recalcular = (clave) => {
    const nuevoManual = { ...manual, [clave]: false };
    setManual(nuevoManual);
    setV((prev) => conClaves(prev, nuevoManual));
  };

  async function buscarCp(cp) {
    if (cp.length !== 5) {
      setColonias([]);
      setAvisoCp(null);
      return;
    }
    if (!esMexico) return;
    setBuscandoCp(true);
    let info = null;
    try {
      info = await codigosPostalesApi.buscar(cp);
    } catch {
      info = null;
    }
    setBuscandoCp(false);
    if (!info) {
      setColonias([]);
      setAvisoCp('No encontramos ese código postal. Revisa el número o escribe tu domicilio a mano.');
      return;
    }
    setAvisoCp(null);
    setColonias(info.colonias);
    setV((prev) => {
      if (prev.codigoPostal !== cp) return prev; // ya escribió otro código
      const colonia = info.colonias.includes(prev.colonia) ? prev.colonia : info.colonias.length === 1 ? info.colonias[0] : '';
      return { ...prev, estado: info.estado, municipio: info.municipio, colonia };
    });
  }

  const campo = (name, label, props = {}) => (
    <Field label={label} name={name} value={v[name]} onChange={cambiar} onBlur={() => salir(name)} error={errores[name]} {...props} />
  );

  /** Al salir de un campo se marca como tocado; el correo además revisa su dominio (MX) una sola vez, sin bloquear. */
  async function salir(name) {
    tocar(name);
    if (name !== 'correo' || erroresTodos.correo) return;
    const correo = v.correo.trim();
    const turno = ++revisionCorreo.current;
    setRevisandoCorreo(true);
    const res = await revisarCorreo(correo);
    if (turno !== revisionCorreo.current) return; // ya escribió otra cosa
    setRevisandoCorreo(false);
    setErrorCorreoMx(res.valido ? null : res.mensaje);
  }

  async function validarPaso(i) {
    // De uno en uno: solo se marca el primer campo inválido del paso (en el orden en que aparecen)
    const campo = primerInvalido(erroresTodos, Object.keys(PASOS[i].esquema));
    if (campo) {
      tocar(campo);
      setAviso('Revisa el campo marcado en rojo.');
      setEnfocar({ campo });
      return false;
    }
    if (i === 1) {
      // El dominio del correo debe existir y recibir correo (si no hay internet, no se bloquea)
      const turno = ++revisionCorreo.current;
      setRevisandoCorreo(true);
      const res = await revisarCorreo(v.correo.trim());
      if (turno === revisionCorreo.current) setRevisandoCorreo(false);
      if (!res.valido) {
        setErrorCorreoMx(res.mensaje);
        tocar('correo');
        setAviso(res.mensaje);
        setEnfocar({ campo: 'correo' });
        return false;
      }
    }
    setAviso(null);
    return true;
  }

  const irAlPaso = (i) => {
    setPaso(i);
    setAviso(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const siguiente = async (e) => {
    e?.preventDefault();
    if (enviando || revisandoCorreo) return;
    if (!(await validarPaso(paso))) return;
    if (paso < PASOS.length - 1) {
      irAlPaso(paso + 1);
      return;
    }
    setEnviando(true);
    setError(null);
    try {
      await registro(armarSolicitud(v));
      navigate('/', { replace: true });
    } catch (err) {
      setError(err);
      setEnviando(false);
      // Regresa al paso del primer campo que marcó el backend
      for (const k of Object.keys(err.detalles ?? {})) {
        const raiz = k.split('.')[0];
        const idx = PASOS.findIndex((p) => p.campos.includes(raiz));
        if (idx >= 0) {
          if (idx !== paso) irAlPaso(idx);
          break;
        }
      }
    }
  };

  /** Tocar un paso del encabezado: hacia atrás siempre; hacia adelante solo uno a la vez y validando. */
  const tocarPaso = (i) => {
    if (i === paso || enviando) return;
    if (i < paso) irAlPaso(i);
    else if (i === paso + 1) siguiente();
  };

  const rango = rangoPorId(v.rango);
  const ultimo = paso === PASOS.length - 1;
  const botonCalcular = (clave) => (manual[clave] ? (
    <button type="button" className="btn btn-secundario btn-chico" onClick={() => recalcular(clave)} title="Calcular con mis datos">
      Calcular con mis datos
    </button>
  ) : null);

  return (
    <AuthLayout titulo="Crea tu cuenta" ancho>
      <nav className="pasos-registro" aria-label="Pasos del registro">
        <p className="texto-suave texto-chico">Paso {paso + 1} de {PASOS.length}</p>
        <h2 className="pasos-titulo">{PASOS[paso].titulo}</h2>
        <ol>
          {PASOS.map((p, i) => (
            <li key={p.titulo} className={i < paso ? 'hecho' : i === paso ? 'actual' : ''}>
              <button type="button" onClick={() => tocarPaso(i)} aria-current={i === paso ? 'step' : undefined}
                disabled={enviando || i > paso + 1} title={p.titulo}>
                <span aria-hidden>{i < paso ? '✓' : p.icono}</span>
                <small>{p.titulo}</small>
              </button>
            </li>
          ))}
        </ol>
      </nav>
      <ErrorApi error={error} />
      <form ref={formRef} onSubmit={siguiente} noValidate className="formulario">
        {paso === 0 && (
          <div className="rejilla-2">
            {campo('nombre', 'Nombre *', { autoComplete: 'given-name', maxLength: 50, contador: true })}
            {campo('segundoNombre', 'Segundo nombre (opcional)', { autoComplete: 'additional-name', maxLength: 50, contador: true })}
            {campo('apellidoPaterno', 'Apellido paterno *', { autoComplete: 'family-name', maxLength: 50, contador: true })}
            {campo('apellidoMaterno', 'Apellido materno *', { maxLength: 50, contador: true })}
            {campo('fechaNacimiento', 'Fecha de nacimiento *', { type: 'date', min: '1900-01-01', max: fechaMaximaNacimiento(), autoComplete: 'bday' })}
            {campo('sexo', 'Sexo *', {
              as: 'select',
              children: (<><option value="">Selecciona…</option><option value="F">Femenino</option><option value="M">Masculino</option></>),
            })}
            {campo('entidad', 'Lugar de nacimiento *', {
              as: 'select',
              ayuda: 'Se usa para calcular tu CURP',
              children: (<><option value="">Selecciona…</option>{Object.entries(ENTIDADES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</>),
            })}
            <SelectorConOtro label="Nacionalidad *" name="nacionalidad" value={v.nacionalidad} opciones={NACIONALIDADES}
              onChange={cambiarValor} onBlur={(e) => salir(e.target.name)} error={errores.nacionalidad} placeholder="Escribe tu nacionalidad" maxLength={50} contador />
            {campo('estadoCivil', 'Estado civil *', {
              as: 'select',
              className: 'col-completa',
              children: (<><option value="">Selecciona…</option>{ESTADOS_CIVILES.map((o) => <option key={o}>{o}</option>)}</>),
            })}
            {campo('curp', 'CURP *', {
              maxLength: 18, autoComplete: 'off', spellCheck: false, placeholder: 'ABCD001122HDFRRN09',
              ayuda: manual.curp
                ? 'Capturada a mano. Usa el botón para calcularla otra vez.'
                : 'Se calcula con tus datos. Compárala con tu CURP oficial: el penúltimo carácter lo asigna RENAPO.',
              accesorio: botonCalcular('curp'),
            })}
            {campo('rfc', 'RFC *', {
              maxLength: 13, autoComplete: 'off', spellCheck: false, placeholder: 'ABCD001122XX0',
              ayuda: manual.rfc ? 'Capturado a mano. Usa el botón para calcularlo otra vez.' : 'Se calcula con tus datos, incluida la homoclave del SAT.',
              accesorio: botonCalcular('rfc'),
            })}
          </div>
        )}
        {paso === 1 && (
          <div className="rejilla-2">
            {campo('correo', 'Correo electrónico *', {
              type: 'email', autoComplete: 'email', inputMode: 'email', maxLength: 100, className: 'col-completa',
              ayuda: revisandoCorreo ? 'Revisando el dominio…' : 'Revisamos que el dominio exista y reciba correos',
              accesorio: revisandoCorreo ? <Spinner chico /> : null,
            })}
            {sugerencia && (
              <div className="col-completa sugerencia-correo">
                <button type="button" className="btn-texto btn-enlace" onClick={() => { cambiarValor('correo', sugerencia); setSugerencia(null); }}>
                  ¿Quisiste decir {sugerencia}?
                </button>
              </div>
            )}
            {campo('telefonoMovil', 'Teléfono móvil *', { type: 'tel', inputMode: 'numeric', maxLength: 10, autoComplete: 'tel-national' })}
            {campo('telefonoAlternativo', 'Teléfono alternativo (opcional)', { type: 'tel', inputMode: 'numeric', maxLength: 10 })}
          </div>
        )}
        {paso === 2 && (
          <div className="rejilla-2">
            <SelectorConOtro label="País *" name="pais" value={v.pais} opciones={ubicacionesApi.paises()} className="col-completa"
              onChange={cambiarValor} onBlur={(e) => salir(e.target.name)} error={errores.pais} placeholder="Escribe el país" maxLength={50} autoComplete="country-name" />
            {campo('codigoPostal', 'Código postal *', {
              inputMode: 'numeric', maxLength: 5, autoComplete: 'postal-code', className: 'col-completa',
              ayuda: buscandoCp ? 'Buscando el código postal…' : esMexico ? 'Al escribirlo llenamos estado, municipio y colonias' : undefined,
              accesorio: buscandoCp ? <Spinner chico /> : null,
            })}
            {avisoCp && <div className="col-completa"><Alert tipo="aviso">{avisoCp}</Alert></div>}
            <SelectorConOtro key={`estado-${esMexico}-${opcionesEstado.length}`} label="Estado *" name="estado" value={v.estado}
              opciones={opcionesEstado} onChange={cambiarValor} onBlur={(e) => salir(e.target.name)} error={errores.estado} maxLength={100}
              cargando={esMexico && estadosMx === null} placeholder="Escribe el estado o provincia" />
            <SelectorConOtro key={`municipio-${v.estado}-${opcionesMunicipio.length}`} label="Municipio o alcaldía *" name="municipio"
              value={v.municipio} opciones={opcionesMunicipio} onChange={cambiarValor} onBlur={(e) => salir(e.target.name)} error={errores.municipio} maxLength={100}
              cargando={esMexico && estadosMx === null} disabled={esMexico && !v.estado && Boolean(estadosMx?.length)}
              placeholder={esMexico && !v.estado ? 'Primero elige el estado' : 'Escribe el municipio o ciudad'} />
            <SelectorConOtro key={`colonia-${colonias.length}-${v.codigoPostal}`} label="Colonia *" name="colonia" value={v.colonia}
              opciones={colonias} onChange={cambiarValor} onBlur={(e) => salir(e.target.name)} error={errores.colonia} maxLength={100} contador className="col-completa"
              placeholder={esMexico && colonias.length === 0 ? 'Escribe el código postal para ver las colonias' : 'Escribe la colonia'} />
            {campo('calle', 'Calle *', { className: 'col-completa', autoComplete: 'address-line1', maxLength: 100, contador: true })}
            {campo('numeroExterior', 'Número exterior *', { maxLength: 20 })}
            {campo('numeroInterior', 'Número interior (opcional)', { maxLength: 20, autoComplete: 'address-line2' })}
          </div>
        )}
        {paso === 3 && (
          <div className="rejilla-2">
            <SelectorConOtro label="Ocupación o profesión *" name="ocupacion" value={v.ocupacion} opciones={OCUPACIONES} className="col-completa"
              onChange={cambiarValor} onBlur={(e) => salir(e.target.name)} error={errores.ocupacion} placeholder="Escribe tu ocupación" maxLength={60} contador />
            <SelectorConOtro label="Empresa *" name="empresa" value={v.empresa} opciones={EMPRESAS} className="col-completa"
              onChange={cambiarValor} onBlur={(e) => salir(e.target.name)} error={errores.empresa} placeholder="Escribe el nombre de la empresa" maxLength={80} contador
              autoComplete="organization" />
            {campo('rango', 'Ingreso mensual *', {
              as: 'select',
              className: 'col-completa',
              ayuda: 'Elige el rango de tu ingreso mensual neto',
              children: (<><option value="">Selecciona…</option>{RANGOS_INGRESO.map((o) => <option key={o.id} value={o.id}>{o.etiqueta}</option>)}</>),
            })}
          </div>
        )}
        {paso === 4 && (
          <>
            <div className="rejilla-2">
              {campo('password', 'Contraseña *', { type: 'password', autoComplete: 'new-password', maxLength: 72, ayuda: 'De 8 a 72 caracteres, con al menos una letra y un número' })}
              {campo('password2', 'Confirmar contraseña *', { type: 'password', autoComplete: 'new-password', maxLength: 72 })}
            </div>
            <section className="tarjeta resumen-registro" aria-label="Revisa tus datos">
              <h3>Revisa tus datos</h3>
              <DetailList
                filas={[
                  ['Nombre', [nombresDe(v), v.apellidoPaterno, v.apellidoMaterno].join(' ').trim()],
                  ['CURP', v.curp],
                  ['RFC', v.rfc],
                  ['Correo', v.correo],
                  ['Teléfono', v.telefonoMovil],
                  ['Domicilio', `${v.calle} ${v.numeroExterior}, ${v.colonia}, CP ${v.codigoPostal}, ${v.municipio}, ${v.estado}`],
                  ['Trabajo', `${v.ocupacion} · ${v.empresa}`],
                  ['Ingreso mensual', rango?.etiqueta],
                ]}
              />
            </section>
          </>
        )}
        {aviso && <Alert tipo="error">{aviso}</Alert>}
        <div className="acciones">
          {paso > 0 && <Button type="button" variante="secundario" onClick={() => irAlPaso(paso - 1)} disabled={enviando}>← Anterior</Button>}
          <Button type="submit" cargando={enviando || revisandoCorreo}>{ultimo ? 'Crear cuenta' : 'Siguiente →'}</Button>
        </div>
      </form>
      <p className="texto-centro">¿Ya tienes cuenta? <Link to="/login">Inicia sesión</Link></p>
    </AuthLayout>
  );
}
