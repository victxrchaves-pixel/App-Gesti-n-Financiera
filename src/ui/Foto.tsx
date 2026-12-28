import { useId, useState, type ChangeEvent } from 'react';
import { ElegirArchivo } from './ElegirArchivo';
import { Icon } from './Icon';

/** Reduce la imagen elegida y la devuelve como JPEG en data URL (los tickets, con más resolución). */
export async function prepararImagen(file: File, ticket: boolean): Promise<string> {
  if (file.size > 15000000) throw new Error('Elige una imagen de hasta 15 MB.');
  let img: ImageBitmap;
  try {
    img = await createImageBitmap(file);
  } catch {
    throw new Error('La imagen no se puede leer. Prueba con JPG o PNG.');
  }
  const canvas = document.createElement('canvas'),
    k = Math.min(1, (ticket ? 1800 : 1024) / Math.max(img.height, img.width));
  canvas.width = Math.max(1, img.width * k);
  canvas.height = Math.max(1, img.height * k);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  return canvas.toDataURL('image/jpeg', 0.84);
}

export function Foto({
  valor,
  cambiar,
  ticket = false,
}: {
  valor?: string;
  cambiar: (v?: string) => void;
  ticket?: boolean;
}) {
  const id = useId();
  const [estado, set] = useState('');
  const procesando = estado === 'Procesando…';

  const elegir = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    set('Procesando…');
    try {
      cambiar(await prepararImagen(file, ticket));
      set('');
    } catch (err) {
      set(err instanceof Error ? err.message : 'La imagen no se puede leer. Prueba con JPG o PNG.');
    }
  };

  return (
    <div className="field">
      <span className="field-label">
        {ticket ? 'Foto del ticket' : 'Imagen de la meta'} <span className="muted">· opcional</span>
      </span>
      {valor ? (
        <div className="foto-elegida">
          <a href={valor} download={ticket ? 'ticket.jpg' : 'meta.jpg'} className="foto-elegida-miniatura">
            <img alt={ticket ? 'Descargar ticket' : 'Descargar foto'} src={valor} />
          </a>
          <span className="foto-elegida-texto">
            <strong>{ticket ? 'Ticket añadido' : 'Imagen añadida'}</strong>
            <small>Toca para descargarla</small>
          </span>
          <label className="btn btn-secondary btn-sm" htmlFor={id}>
            Cambiar
            <input id={id} className="elegir-archivo-input" type="file" accept="image/*" onChange={elegir} />
          </label>
          <button
            type="button"
            className="btn btn-ghost btn-icon btn-sm"
            aria-label="Quitar foto"
            onClick={() => cambiar()}
          >
            <Icon name="papelera" size={18} />
          </button>
        </div>
      ) : (
        <ElegirArchivo
          id={id}
          icono="camara"
          titulo={procesando ? 'Preparando la foto…' : ticket ? 'Añadir foto del ticket' : 'Añadir una imagen'}
          detalle="Haz una foto o elige una de tu galería"
          aceptar="image/*"
          ocupado={procesando}
          onChange={elegir}
        />
      )}
      {estado && !procesando && (
        <small className="field-error" role="status">
          {estado}
        </small>
      )}
    </div>
  );
}
