import { useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import Modal from './Modal';
import Field from './Field';
import Button from './Button';
import { validadores } from '../utils/validacion';
import { revisarCorreo, revisarFormato, sugerir } from '../utils/correoDominio';

const validarCorreo = validadores.correo(revisarFormato);

/**
 * "Enviar comprobante por correo", como en la app móvil: pide el correo (propone el de la cuenta) y revisa que el
 * dominio exista y reciba correo (registro MX). Un navegador no puede adjuntar archivos a un correo, así que primero
 * abre "Imprimir / Guardar como PDF" para guardar el comprobante y luego abre la app de correo con el destinatario,
 * el asunto y el texto ya escritos, pidiendo adjuntar el PDF guardado.
 */
export default function EnviarComprobanteCorreo({ asunto, cuerpo, nombreArchivo }) {
  const { perfil } = useAuth();
  const [abierto, setAbierto] = useState(false);
  const [correo, setCorreo] = useState('');
  const [error, setError] = useState(null);
  const [sugerencia, setSugerencia] = useState(null);
  const [revisando, setRevisando] = useState(false);

  const abrir = () => {
    setCorreo(perfil?.correo ?? '');
    setError(null);
    setSugerencia(null);
    setAbierto(true);
  };

  const enviar = async (e) => {
    e.preventDefault();
    const t = correo.trim();
    const err = validarCorreo(t);
    if (err) {
      setError(err);
      return;
    }
    setRevisando(true);
    const r = await revisarCorreo(t);
    setRevisando(false);
    if (!r.valido) {
      setError(r.mensaje);
      return;
    }
    setAbierto(false);
    // Se deja cerrar el diálogo antes de imprimir; window.print() espera a que el usuario guarde el PDF
    setTimeout(() => {
      window.print();
      const texto = `${cuerpo}\n\nAdjunta a este correo el comprobante en PDF que acabas de guardar (${nombreArchivo}).`;
      window.location.href = `mailto:${encodeURIComponent(t)}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(texto)}`;
    }, 100);
  };

  return (
    <>
      <button type="button" className="btn btn-texto no-imprimir" onClick={abrir}>✉️ Enviar comprobante por correo</button>
      <Modal abierto={abierto} titulo="Enviar comprobante" onCerrar={() => setAbierto(false)}>
        <form onSubmit={enviar} noValidate className="formulario">
          <p className="texto-suave">
            Primero se abre <strong>Imprimir → Guardar como PDF</strong> para guardar el comprobante; después se abre tu app de
            correo con el destinatario y el asunto listos para que adjuntes el PDF.
          </p>
          <Field label="Correo de destino" type="email" inputMode="email" autoComplete="email" autoFocus maxLength={100}
            value={correo} error={error}
            onBlur={() => setError(validarCorreo(correo.trim()))}
            onChange={(ev) => {
              // En vivo: el error aparece al escribir y se quita en cuanto el correo es válido
              setCorreo(ev.target.value);
              setError(validarCorreo(ev.target.value.trim()));
              setSugerencia(sugerir(ev.target.value.trim()));
            }} />
          {sugerencia && (
            <button type="button" className="btn-texto btn-enlace" onClick={() => { setCorreo(sugerencia); setSugerencia(null); }}>
              ¿Quisiste decir {sugerencia}?
            </button>
          )}
          <div className="acciones">
            <Button type="button" variante="secundario" onClick={() => setAbierto(false)}>Cancelar</Button>
            <Button type="submit" cargando={revisando}>{revisando ? 'Revisando…' : 'Enviar'}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
