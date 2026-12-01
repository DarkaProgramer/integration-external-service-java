import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { catalogoApi } from '../api/catalogoApi';
import { pagosApi } from '../api/pagosApi';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../auth/AuthContext';
import Button from '../components/Button';
import Field from '../components/Field';
import Spinner from '../components/Spinner';
import Alert, { ErrorApi } from '../components/Alert';
import ProductLogo from '../components/ProductLogo';
import DetailList from '../components/DetailList';
import PaymentResult from '../components/PaymentResult';
import EmptyState from '../components/EmptyState';
import { formatoMoneda, nuevaIdempotencyKey } from '../utils/formato';
import { ayudaReferencia, etiquetaReferencia, limpiarMonto, limpiarReferencia, validarReferencia } from '../utils/validacion';
import { tarjetaParaApi, validarTarjeta } from '../utils/tarjeta';
import { tarjetasApi } from '../api/tarjetasApi';
import FormularioTarjeta, { TARJETA_VACIA, descripcionTarjeta } from '../components/FormularioTarjeta';
import Modal from '../components/Modal';
import ComprobanteFallo from '../components/ComprobanteFallo';
import { generarUpc, horaLocalIso } from '../utils/upc';
import { esPagoNoProcesado, falloDesdeError } from '../utils/comprobanteFallo';
import { operacionesLocales } from '../utils/operacionesLocales';
import { primerInvalido } from '../utils/validacionEnVivo';
import { useValidacionEnVivo } from '../hooks/useValidacionEnVivo';

const VIGENCIA_VALIDACION_MS = 10 * 60 * 1000;
const PASOS = ['Referencia', 'Pago con tarjeta', 'Comprobante'];
const NUEVA = 'nueva';

/** Monto variable: mismas reglas que antes (mínimo, máximo y 2 decimales); si hay adeudo o precio fijo, no aplica. */
function errorMonto(monto, producto, adeudo) {
  if (adeudo != null || !producto.montoVariable) return null;
  const n = Number(monto);
  if (!monto || !(n > 0)) return 'Escribe el monto a pagar';
  if (producto.montoMinimo && n < producto.montoMinimo) return `El monto mínimo es ${formatoMoneda(producto.montoMinimo)}`;
  if (producto.montoMaximo && n > producto.montoMaximo) return `El monto máximo es ${formatoMoneda(producto.montoMaximo)}`;
  if (!/^\d+(\.\d{1,2})?$/.test(String(monto))) return 'Máximo dos decimales';
  return null;
}

function mensajeValidacion(error) {
  if (error?.status === 503) {
    return 'No se pudo validar la referencia con el proveedor (Gestopago) en este momento. Por seguridad no se puede pagar sin validarla; intenta más tarde.';
  }
  return error?.message;
}

export default function PayPage() {
  const { identificador } = useParams();
  const navigate = useNavigate();
  const { perfil } = useAuth();
  const { datos: producto, cargando, error: errorProducto, recargar } = useAsync(() => catalogoApi.producto(identificador), [identificador]);

  const [paso, setPaso] = useState(0);
  const [referencia, setReferencia] = useState('');
  const [monto, setMonto] = useState('');
  const [validacion, setValidacion] = useState(null); // {validacionId, referencia, precio, montoAdeudo, venceEn}
  const [validando, setValidando] = useState(false);
  const [errorValidacion, setErrorValidacion] = useState(null);
  const [pagando, setPagando] = useState(false);
  const [errorPago, setErrorPago] = useState(null);
  const [resultado, setResultado] = useState(null);
  const [consultando, setConsultando] = useState(false);
  const [restante, setRestante] = useState(0);
  // Datos de la tarjeta: solo en memoria durante el pago (no se guardan en el navegador ni en el servidor)
  const [tarjeta, setTarjeta] = useState(TARJETA_VACIA);
  const llaveIdempotencia = useRef(null);
  // UPC de la operación y hora local del primer envío: se generan una vez y se reutilizan en los reintentos
  const upcOperacion = useRef(null);
  const envioOperacion = useRef(null);
  const [envioResultado, setEnvioResultado] = useState(null);
  const [fallo, setFallo] = useState(null); // comprobante de "Pago no procesado"
  const [confirmando, setConfirmando] = useState(false);
  // Tarjetas guardadas (solo marca, terminación y vencimiento) y la que se eligió para este pago
  const { datos: tarjetasGuardadas, cargando: cargandoTarjetas, recargar: recargarTarjetas } = useAsync(() => tarjetasApi.listar().catch(() => []), []);
  const [seleccion, setSeleccion] = useState(null); // token de una tarjeta guardada o NUEVA
  const [cvvGuardada, setCvvGuardada] = useState('');
  const [guardarTarjeta, setGuardarTarjeta] = useState(true);
  const usables = (tarjetasGuardadas ?? []).filter((t) => !t.vencida);
  const idsUsables = usables.map((t) => t.id).join(',');

  // Validación en vivo y de uno en uno (igual que la app): cada campo muestra su error al tocarlo y se quita al corregirlo
  const valoresForm = useMemo(() => ({ ...tarjeta, referencia, monto, cvvGuardada }), [tarjeta, referencia, monto, cvvGuardada]);
  const validarTodo = useCallback((vals) => {
    if (!producto) return {};
    const errs = {};
    const errRef = validarReferencia(vals.referencia, producto.referencia);
    if (errRef) errs.referencia = errRef;
    const errMonto = errorMonto(vals.monto, producto, validacion?.montoAdeudo ? Number(validacion.montoAdeudo) : null);
    if (errMonto) errs.monto = errMonto;
    const nueva = seleccion === NUEVA || !idsUsables.split(',').includes(seleccion);
    if (nueva) Object.assign(errs, validarTarjeta(vals));
    else if (!/^\d{3}$/.test(vals.cvvGuardada)) errs.cvvGuardada = 'Escribe los 3 dígitos del reverso';
    return errs;
  }, [producto, validacion, seleccion, idsUsables]);
  const { errores, todos, tocar, reiniciar: reiniciarValidacion } = useValidacionEnVivo(valoresForm, validarTodo);
  const enfocarCampo = (campo) => requestAnimationFrame(() => {
    const el = document.querySelector(`.pago [name="${campo}"]`);
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el?.focus({ preventScroll: true });
  });

  // Si tiene tarjetas guardadas se propone la más reciente; si no, el formulario de tarjeta nueva.
  useEffect(() => {
    if (seleccion == null && tarjetasGuardadas) setSeleccion(usables[0]?.id ?? NUEVA);
  }, [tarjetasGuardadas]); // eslint-disable-line react-hooks/exhaustive-deps

  // Cuenta regresiva de la validación (10 min, un solo uso).
  useEffect(() => {
    if (!validacion || paso !== 1) return undefined;
    const tick = () => setRestante(Math.max(0, validacion.venceEn - Date.now()));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [validacion, paso]);

  if (cargando) return <Spinner texto="Cargando servicio…" />;
  if (errorProducto) return <ErrorApi error={errorProducto} onReintentar={recargar} />;
  if (!producto) {
    return <EmptyState icono="?" titulo="Servicio no encontrado" accion={<Link className="btn btn-primario" to="/">Ver catálogo</Link>}>Puede que ya no esté disponible.</EmptyState>;
  }

  // Pago de contado: si el proveedor informa un adeudo se paga completo, en un solo cargo a la tarjeta de débito.
  const adeudo = validacion?.montoAdeudo ? Number(validacion.montoAdeudo) : null;
  const montoFinal = adeudo ?? (producto.montoVariable ? Number(monto) : Number(validacion?.precio ?? producto.precio));
  const usarNueva = seleccion === NUEVA || !usables.some((t) => t.id === seleccion);
  const elegir = (id) => {
    setSeleccion(id);
    setCvvGuardada('');
    reiniciarValidacion();
    setErrorPago(null);
  };
  const cambiarTarjeta = (campo, valor) => {
    setTarjeta((t) => ({ ...t, [campo]: valor }));
    tocar(campo);
  };
  const vencida = validacion && restante <= 0 && paso === 1;

  const validar = async (e) => {
    e.preventDefault();
    if (todos.referencia) {
      tocar('referencia');
      enfocarCampo('referencia');
      return;
    }
    setValidando(true);
    setErrorValidacion(null);
    try {
      const v = await pagosApi.validarReferencia({ idServicio: producto.idServicio, idProducto: producto.idProducto, referencia: referencia.trim() });
      setValidacion({ ...v, venceEn: Date.now() + VIGENCIA_VALIDACION_MS });
      if (producto.montoVariable && v.montoAdeudo) setMonto(String(v.montoAdeudo));
      llaveIdempotencia.current = nuevaIdempotencyKey();
      upcOperacion.current = generarUpc();
      envioOperacion.current = null;
      setPaso(1);
    } catch (err) {
      setErrorValidacion(err);
    } finally {
      setValidando(false);
    }
  };

  const descripcionMedio = () => {
    if (usarNueva) {
      const d = (tarjeta.numero ?? '').replace(/\D/g, '');
      return `tu tarjeta de débito •••• ${d.slice(-4)}`;
    }
    const t = usables.find((x) => x.id === seleccion);
    return t ? `tu tarjeta ${descripcionTarjeta(t)}` : 'tu tarjeta de débito';
  };

  /** Valida y pide confirmación explícita antes de cobrar (igual que la app móvil). */
  const pedirConfirmacion = () => {
    // De uno en uno: se marca y enfoca solo el primer campo con error, en el orden en que aparecen
    const orden = ['monto', ...(usarNueva ? ['numero', 'titular', 'vencimiento', 'cvv'] : ['cvvGuardada'])];
    const campo = primerInvalido(todos, orden);
    if (campo) {
      tocar(campo);
      enfocarCampo(campo);
      return;
    }
    if (!perfil?.numeroCuenta) {
      setErrorPago({ message: 'No se encontró tu número de cuenta. Cierra sesión y vuelve a entrar.' });
      return;
    }
    setConfirmando(true);
  };

  const pagar = async () => {
    setConfirmando(false);
    setPagando(true);
    setErrorPago(null);
    // Hora local del primer envío: es la que se imprime en el comprobante
    envioOperacion.current ??= { upc: upcOperacion.current ?? generarUpc(), fechaEnvio: horaLocalIso(new Date()) };
    const envio = envioOperacion.current;
    try {
      const pago = await pagosApi.pagar(
        {
          numeroCuenta: perfil?.numeroCuenta,
          idServicio: producto.idServicio,
          idProducto: producto.idProducto,
          referencia: referencia.trim(),
          validacionId: validacion.validacionId,
          monto: montoFinal,
          ...(usarNueva
            ? { tarjeta: tarjetaParaApi(tarjeta), guardarTarjeta }
            : { tarjetaGuardadaId: seleccion, cvv: cvvGuardada }),
        },
        llaveIdempotencia.current,
        { upc: envio.upc, horaLocal: envio.fechaEnvio },
      );
      const envioFinal = pago.folio ? { ...envio, folio: pago.folio } : envio;
      operacionesLocales.guardar(envioFinal);
      setEnvioResultado(envioFinal);
      setResultado(pago);
      setPaso(2);
      setTarjeta(TARJETA_VACIA);
      setCvvGuardada('');
      if (usarNueva && guardarTarjeta) recargarTarjetas();
      llaveIdempotencia.current = null;
    } catch (err) {
      // Error de red: se conserva la misma llave (y el mismo UPC) para que "Reintentar" no cobre dos veces.
      if (esPagoNoProcesado(err)) {
        // El servicio no procesó el pago y no hay folio: comprobante con el motivo, el código y el UPC enviado
        operacionesLocales.guardar(envio);
        setFallo(falloDesdeError(err, { producto, referenciaEnmascarada: validacion.referencia, monto: montoFinal, envio }));
        setTarjeta(TARJETA_VACIA);
        setCvvGuardada('');
        llaveIdempotencia.current = null;
        setPaso(2);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      setErrorPago(err);
      if (err?.status === 404 && !usarNueva) {
        setSeleccion(null);
        recargarTarjetas();
      }
    } finally {
      setPagando(false);
    }
  };

  const consultarEstado = async () => {
    setConsultando(true);
    try {
      setResultado(await pagosApi.consultar(resultado.folio));
    } catch (err) {
      setErrorPago(err);
    } finally {
      setConsultando(false);
    }
  };

  const reiniciar = () => {
    setPaso(0);
    setValidacion(null);
    setTarjeta(TARJETA_VACIA);
    setCvvGuardada('');
    setSeleccion(null);
    recargarTarjetas();
    setResultado(null);
    setFallo(null);
    setEnvioResultado(null);
    setErrorPago(null);
    setErrorValidacion(null);
    reiniciarValidacion();
  };

  const regla = producto.referencia;
  const ayudaRef = ayudaReferencia(regla);

  return (
    <div className="pago">
      <Link to="/" className="volver">← Catálogo</Link>
      <div className="tarjeta pago-producto">
        <ProductLogo url={producto.logoUrl} nombre={producto.servicio || producto.nombre} tamano={56} />
        <div>
          <h1>{producto.nombre}</h1>
          <p className="texto-suave">{producto.descripcion || producto.servicio}{producto.categoria ? ` · ${producto.categoria}` : ''}</p>
        </div>
      </div>

      <ol className="stepper">
        {PASOS.map((p, i) => <li key={p} className={i === paso ? 'actual' : i < paso ? 'hecho' : ''}><span>{i + 1}</span>{p}</li>)}
      </ol>

      {paso === 0 && (
        <form className="tarjeta formulario" onSubmit={validar} noValidate>
          <h2>Valida tu referencia</h2>
          <p className="texto-suave">Antes de pagar confirmamos con el proveedor que la referencia existe.</p>
          <Field label={etiquetaReferencia(regla)} value={referencia} autoFocus autoComplete="off"
            inputMode={regla?.soloDigitos ? 'numeric' : 'text'} maxLength={regla?.longitudMaxima || 40}
            placeholder={regla?.ejemplo ? `Ej. ${regla.ejemplo}` : undefined}
            name="referencia" onBlur={() => tocar('referencia')}
            onChange={(e) => { setReferencia(limpiarReferencia(e.target.value, regla)); tocar('referencia'); setErrorValidacion(null); }}
            error={errores.referencia} ayuda={ayudaRef} />
          {errorValidacion && (
            <Alert tipo="error" titulo={errorValidacion.status === 503 ? 'Validación no disponible' : 'No se pudo validar la referencia'}>
              {mensajeValidacion(errorValidacion)}
            </Alert>
          )}
          <Button type="submit" bloque cargando={validando}>{validando ? 'Validando…' : 'Validar referencia'}</Button>
          <p className="texto-chico texto-suave texto-centro">El botón de pagar se habilita solo cuando la referencia está validada.</p>
        </form>
      )}

      {paso === 1 && validacion && (
        <div className="tarjeta">
          <h2>Paga con tu tarjeta de débito</h2>
          <Alert tipo="exito">Referencia validada. {vencida ? '' : `Tienes ${Math.floor(restante / 60000)}:${String(Math.floor(restante / 1000) % 60).padStart(2, '0')} min para pagar.`}</Alert>
          {producto.montoVariable && adeudo == null && (
            <Field label="Monto a pagar (MXN)" inputMode="decimal" value={monto} maxLength={10} placeholder="0.00"
              name="monto" onBlur={() => tocar('monto')} onChange={(e) => { setMonto(limpiarMonto(e.target.value)); tocar('monto'); }} error={errores.monto}
              ayuda={validacion.montoAdeudo ? `Adeudo reportado: ${formatoMoneda(validacion.montoAdeudo)}` : undefined} />
          )}
          <DetailList
            filas={[
              ['Servicio', validacion.servicio || producto.servicio],
              ['Producto', validacion.producto || producto.nombre],
              ['Referencia', validacion.referencia],
              ['Adeudo total', adeudo != null ? formatoMoneda(adeudo) : null],
              ['Forma de pago', 'Tarjeta de débito, de contado (un solo cargo, sin meses ni crédito)'],
              ['Comisión', formatoMoneda(0)],
            ]}
          />
          <div className="total"><span>Total a pagar</span><strong>{montoFinal > 0 ? formatoMoneda(montoFinal) : '—'}</strong></div>
          <h3>Tarjeta de débito</h3>
          {cargandoTarjetas && !tarjetasGuardadas ? <Spinner texto="Buscando tus tarjetas…" /> : (
            <>
              {usables.length > 0 && (
                <ul className="lista-tarjetas" role="radiogroup" aria-label="Tarjetas guardadas">
                  {usables.map((t) => (
                    <li key={t.id} className={seleccion === t.id ? 'seleccionada' : ''}>
                      <label>
                        <input type="radio" name="tarjeta" checked={seleccion === t.id} onChange={() => elegir(t.id)} />
                        <span className="tarjeta-icono" aria-hidden>💳</span>
                        <div>
                          <strong>{descripcionTarjeta(t)}</strong>
                          <div className="texto-suave texto-chico">{t.titular} · Vence {t.vencimiento}</div>
                        </div>
                      </label>
                    </li>
                  ))}
                  <li className={usarNueva ? 'seleccionada' : ''}>
                    <label>
                      <input type="radio" name="tarjeta" checked={usarNueva} onChange={() => elegir(NUEVA)} />
                      <span className="tarjeta-icono" aria-hidden>＋</span>
                      <div><strong>Agregar una tarjeta nueva</strong></div>
                    </label>
                  </li>
                </ul>
              )}
              {!usarNueva && (
                <Field className="cvv-guardada" label="CVV" type="password" value={cvvGuardada} inputMode="numeric" autoComplete="cc-csc"
                  placeholder="123" maxLength={3} autoFocus error={errores.cvvGuardada}
                  name="cvvGuardada" onBlur={() => tocar('cvvGuardada')}
                  onChange={(e) => { setCvvGuardada(e.target.value.replace(/\D/g, '').slice(0, 3)); tocar('cvvGuardada'); }}
                  ayuda="Por seguridad se pide en cada pago" />
              )}
              {usarNueva && (
                <>
                  {usables.length === 0 && <p className="texto-suave texto-chico">No tienes tarjetas guardadas. Agrega tu tarjeta de débito para pagar.</p>}
                  <FormularioTarjeta tarjeta={tarjeta} errores={errores} onChange={cambiarTarjeta} onTocar={tocar} />
                  <label className="check-guardar">
                    <input type="checkbox" checked={guardarTarjeta} onChange={(e) => setGuardarTarjeta(e.target.checked)} />
                    Guardar esta tarjeta para mis próximos pagos
                  </label>
                </>
              )}
              <p className="texto-chico texto-suave">🔒 No guardamos el número completo ni el CVV: solo la marca, los últimos 4 dígitos y el vencimiento.</p>
            </>
          )}
          {vencida && <Alert tipo="aviso" titulo="La validación venció">Vuelve a validar la referencia para continuar.</Alert>}
          {errorPago && (
            <ErrorApi error={errorPago.esDeRed ? { ...errorPago, message: `${errorPago.message} Puedes reintentar: no se cobrará dos veces.` } : errorPago} />
          )}
          <div className="acciones">
            <Button variante="secundario" onClick={reiniciar} disabled={pagando}>Cambiar referencia</Button>
            {vencida
              ? <Button onClick={reiniciar}>Validar de nuevo</Button>
              : <Button onClick={errorPago?.esDeRed ? pagar : pedirConfirmacion} cargando={pagando} disabled={!validacion.validacionId}>{pagando ? 'Procesando pago…' : errorPago?.esDeRed ? 'Reintentar pago' : `Pagar ${montoFinal > 0 ? formatoMoneda(montoFinal) : ''}`}</Button>}
          </div>
          {pagando && <p className="texto-chico texto-suave texto-centro" role="status">Procesando con Gestopago, no cierres esta página…</p>}
          <Modal abierto={confirmando} titulo="¿Confirmas el pago?" onCerrar={() => setConfirmando(false)}
            pie={(
              <div className="acciones" style={{ marginTop: 0 }}>
                <Button variante="secundario" onClick={() => setConfirmando(false)}>Cancelar</Button>
                <Button onClick={pagar} autoFocus>Sí, pagar</Button>
              </div>
            )}>
            <p>
              Se cargarán <strong>{formatoMoneda(montoFinal)}</strong> a {descripcionMedio()}, de contado, para pagar{' '}
              <strong>{validacion.producto || producto.nombre}</strong> (referencia {validacion.referencia}).
            </p>
          </Modal>
        </div>
      )}

      {paso === 2 && fallo && (
        <div className="pago-no-procesado">
          <div className="tarjeta comprobante">
            <div className="resultado-icono resultado-error" aria-hidden>✕</div>
            <h2>El pago no se procesó</h2>
          </div>
          <ComprobanteFallo fallo={fallo} />
          <div className="acciones no-imprimir">
            <Button variante="secundario" onClick={() => navigate('/historial')}>Ver historial</Button>
            <Button onClick={() => navigate('/')}>Volver al catálogo</Button>
          </div>
        </div>
      )}

      {paso === 2 && resultado && (
        <PaymentResult pago={resultado} envio={envioResultado} producto={producto}>
          {errorPago && <ErrorApi error={errorPago} />}
          <div className="acciones">
            {resultado.resultado === 'PENDIENTE' && <Button variante="secundario" onClick={consultarEstado} cargando={consultando}>Consultar estado</Button>}
            <Button variante="secundario" onClick={() => navigate('/historial')}>Ver historial</Button>
            <Button onClick={() => navigate('/')}>Pagar otro servicio</Button>
          </div>
        </PaymentResult>
      )}
    </div>
  );
}
