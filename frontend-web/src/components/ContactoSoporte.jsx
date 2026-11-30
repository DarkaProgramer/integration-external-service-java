import { SOPORTE, mailtoSoporte, telSoporte } from '../config/soporte';

/** Bloque "¿Necesitas ayuda? Atención a clientes" con correo (UPC en el asunto) y teléfono, igual que la app. */
export default function ContactoSoporte({ upc, folio, tema }) {
  return (
    <aside className="contacto-soporte" aria-label="Atención a clientes">
      <strong>🎧 {SOPORTE.titulo}</strong>
      <div className="contacto-acciones">
        <a href={mailtoSoporte({ upc, folio, tema })}>✉️ {SOPORTE.correo}</a>
        <a href={telSoporte()}>📞 {SOPORTE.telefono}</a>
      </div>
      <small>{SOPORTE.horario}</small>
    </aside>
  );
}
