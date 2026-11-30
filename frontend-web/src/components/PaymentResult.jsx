import { useState } from 'react';
import DetailList from './DetailList';
import ProductLogo from './ProductLogo';
import StatusBadge from './StatusBadge';
import ComprobanteFallo from './ComprobanteFallo';
import EnviarComprobanteCorreo from './EnviarComprobanteCorreo';
import ContactoSoporte from './ContactoSoporte';
import { formatoFecha, formatoMoneda } from '../utils/formato';
import { falloDesdePago } from '../utils/comprobanteFallo';
import { operacionesLocales } from '../utils/operacionesLocales';

const ESTILO = {
  EXITOSO: { icono: '✓', titulo: '¡Pago exitoso!', clase: 'exito' },
  RECHAZADO: { icono: '✕', titulo: 'Pago rechazado', clase: 'error' },
  PENDIENTE: { icono: '⏳', titulo: 'Pago en proceso', clase: 'aviso' },
};

/**
 * Comprobante: se usa al terminar un pago y en el detalle del historial. `envio` = {upc, fechaEnvio} con que se mandó
 * el pago desde este navegador (si no llega, se busca por folio en las operaciones guardadas). `producto` (opcional)
 * da la categoría para la leyenda del comprobante de rechazo.
 */
export default function PaymentResult({ pago, envio: envioInicial, producto, children }) {
  const e = ESTILO[pago.resultado] ?? ESTILO.PENDIENTE;
  const envio = envioInicial ?? operacionesLocales.porFolio(pago.folio);
  const [copiado, setCopiado] = useState(false);
  const rechazado = pago.resultado === 'RECHAZADO';

  const copiarFolio = async () => {
    try {
      await navigator.clipboard.writeText(pago.folio);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setCopiado(false);
    }
  };

  return (
    <>
      <div className="tarjeta comprobante">
        <div className={`resultado-icono resultado-${e.clase}`} aria-hidden>{e.icono}</div>
        <h2>{e.titulo}</h2>
        {/* En un rechazo el comprobante de abajo ya lo explica: no se repite el mensaje aquí */}
        {pago.mensaje && !rechazado && <p className="texto-suave">{pago.mensaje}</p>}
        {pago.resultado === 'PENDIENTE' && <ContactoSoporte upc={envio?.upc} folio={pago.folio} tema="Pago pendiente" />}
        <div className="comprobante-servicio">
          <ProductLogo nombre={[pago.servicio, pago.producto].filter(Boolean).join(' ')} tamano={48} />
          <strong>{pago.producto || pago.servicio}</strong>
        </div>
        <p className="monto-grande">{formatoMoneda(pago.monto)}</p>
        <DetailList
          filas={[
            ['Estado', <StatusBadge key="b" resultado={pago.resultado} />],
            ['Folio', <code key="f">{pago.folio}</code>],
            ['Folio del proveedor', pago.folioProveedor && <code key="fp">{pago.folioProveedor}</code>],
            ['Autorización Gestopago', pago.autorizacionProveedor && <code key="ag">{pago.autorizacionProveedor}</code>],
            ['Servicio', pago.servicio],
            ['Producto', pago.producto],
            ['Referencia', pago.referencia],
            ['Forma de pago', pago.tarjeta ? `Tarjeta de débito ${pago.tarjeta} · contado` : null],
            ['Autorización bancaria', pago.autorizacion && <code key="a">{pago.autorizacion}</code>],
            ['Fecha', formatoFecha(pago.fechaOperacion)],
            ['UPC enviado', envio && !rechazado ? <code key="u">{envio.upc}</code> : null],
            ['Fecha y hora de envío', envio && !rechazado ? formatoFecha(envio.fechaEnvio) : null],
          ]}
        />
        <div className="acciones-comprobante no-imprimir">
          <button type="button" className="btn btn-texto" onClick={copiarFolio} aria-live="polite">{copiado ? '✓ Folio copiado' : '📋 Copiar folio'}</button>
          {pago.resultado === 'EXITOSO' && (
            <>
              <button type="button" className="btn btn-texto" onClick={() => window.print()}>🖨️ Imprimir o guardar comprobante (PDF)</button>
              <EnviarComprobanteCorreo
                nombreArchivo={`comprobante-${pago.folio}.pdf`}
                asunto={`Comprobante de pago ${pago.servicio ?? ''} · folio ${pago.folio}`}
                cuerpo={`Comprobante de tu pago de ${pago.producto ?? pago.servicio ?? 'servicio'} por ${formatoMoneda(pago.monto)}. Folio: ${pago.folio}.`}
              />
            </>
          )}
        </div>
        {!rechazado && children}
      </div>
      {rechazado && (
        <>
          <ComprobanteFallo fallo={falloDesdePago(pago, { envio, producto })} />
          {children && <div className="tarjeta comprobante no-imprimir">{children}</div>}
        </>
      )}
    </>
  );
}
