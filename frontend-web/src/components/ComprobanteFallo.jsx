import { useState } from 'react';
import DetailList from './DetailList';
import EnviarComprobanteCorreo from './EnviarComprobanteCorreo';
import ContactoSoporte from './ContactoSoporte';
import { mostrarMotivo } from '../utils/comprobanteFallo';
import { formatoFecha, formatoMoneda } from '../utils/formato';

/**
 * Datos de una operación no procesada (igual que comprobante_fallo_view.dart): motivo, código, autorización, UPC y
 * hora de envío, folio, leyenda, imprimir/guardar PDF y enviar por correo.
 */
export default function ComprobanteFallo({ fallo: f }) {
  const [copiado, setCopiado] = useState(false);
  const nombreArchivo = `operacion-no-procesada-${f.upc ?? f.folio ?? 'pago'}.pdf`;
  const copiarUpc = async () => {
    try {
      await navigator.clipboard.writeText(f.upc);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setCopiado(false);
    }
  };

  return (
    <section className="tarjeta comprobante-fallo" aria-labelledby="titulo-fallo">
      <p className="titulo-fallo" id="titulo-fallo">OPERACIÓN NO VÁLIDA</p>
      <strong>{f.producto}</strong>
      <p className="explicacion" role="alert">{f.explicacion}</p>
      <ContactoSoporte upc={f.upc} folio={f.folio} />
      <DetailList
        filas={[
          ['Servicio', f.servicio],
          ['Importe', f.monto != null ? formatoMoneda(f.monto) : null],
          ['Referencia', f.referencia],
          ['Código de error', <code key="c">{f.codigoError}</code>],
          ['Motivo', mostrarMotivo(f) ? f.motivo : null],
          ['Autorización del proveedor', f.autorizacion || 'Sin autorización (no se aplicó)'],
          ['Autorización bancaria (cargo reembolsado)', f.autorizacionBancaria && <code key="ab">{f.autorizacionBancaria}</code>],
          ['UPC enviado', f.upc && <code key="u">{f.upc}</code>],
          ['Fecha y hora de envío', f.fechaEnvio ? formatoFecha(f.fechaEnvio) : null],
          ['Folio', f.folio && <code key="f">{f.folio}</code>],
        ]}
      />
      <p className="leyenda">{f.leyenda}</p>
      <div className="acciones-comprobante no-imprimir">
        {f.upc && (
          <button type="button" className="btn btn-texto" onClick={copiarUpc} aria-live="polite">
            {copiado ? '✓ UPC copiado' : '📋 Copiar UPC'}
          </button>
        )}
        <button type="button" className="btn btn-texto" onClick={() => window.print()}>🖨️ Imprimir o guardar comprobante (PDF)</button>
        <EnviarComprobanteCorreo
          nombreArchivo={nombreArchivo}
          asunto={`Operación no procesada: ${f.producto}`}
          cuerpo={`Comprobante de la operación no procesada (${f.producto}). Código de error: ${f.codigoError}.${f.upc ? ` UPC: ${f.upc}.` : ''}`}
        />
      </div>
    </section>
  );
}
