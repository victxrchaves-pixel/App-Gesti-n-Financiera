import { Icon } from './Icon';

/** Tarjeta grande de elección, con icono y una marca cuando está elegida. */
export function Opcion({
  icono,
  titulo,
  desc,
  etiqueta,
  elegida,
  onClick,
  multiple = false,
}: {
  icono: string;
  titulo: string;
  desc: string;
  /** Una marca corta junto al título, como el descuento de un plan («−33 %»). */
  etiqueta?: string;
  elegida: boolean;
  onClick: () => void;
  multiple?: boolean;
}) {
  return (
    <button
      type="button"
      className="alta-opcion"
      role={multiple ? 'checkbox' : 'radio'}
      aria-checked={elegida}
      onClick={onClick}
    >
      <span className="alta-opcion-icono" aria-hidden="true">
        <Icon name={icono} size={22} />
      </span>
      <span className="alta-opcion-texto">
        <span className="alta-opcion-titulo">
          {titulo}
          {etiqueta && <span className="alta-opcion-etiqueta">{etiqueta}</span>}
        </span>
        <span className="alta-opcion-desc">{desc}</span>
      </span>
      <span className="alta-opcion-marca" aria-hidden="true">
        {elegida && <Icon name="check" size={14} stroke={2.5} />}
      </span>
    </button>
  );
}
