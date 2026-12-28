import type { ChangeEvent } from 'react';
import { Icon } from './Icon';

/** Selector de archivo propio: una fila con icono y texto en lugar del «Elegir archivo» del navegador.
    El input sigue dentro (oculto a la vista, no al teclado), así que se enfoca y se activa como siempre. */
export function ElegirArchivo({
  id,
  titulo,
  detalle,
  icono = 'archivo',
  aceptar,
  ocupado = false,
  onChange,
}: {
  id: string;
  titulo: string;
  detalle?: string;
  icono?: string;
  aceptar: string;
  ocupado?: boolean;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <label className={`elegir-archivo${ocupado ? ' is-busy' : ''}`} htmlFor={id}>
      <span className="elegir-archivo-icono" aria-hidden="true">
        <Icon name={icono} size={20} />
      </span>
      <span className="elegir-archivo-texto">
        <strong>{titulo}</strong>
        {detalle && <small>{detalle}</small>}
      </span>
      <input
        id={id}
        className="elegir-archivo-input"
        type="file"
        accept={aceptar}
        disabled={ocupado}
        onChange={onChange}
      />
    </label>
  );
}
