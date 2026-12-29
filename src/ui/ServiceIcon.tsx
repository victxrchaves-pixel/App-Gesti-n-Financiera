import { marcaPorId, reconocerMarca } from '../lib/marcas';
import { SERVICIOS } from '../lib/services';
import { MarcaIcon } from './MarcaIcon';

/** El servicio elegido de la lista y la marca del catálogo no siempre se llaman igual. */
const MARCA_DE_SERVICIO: Record<string, string> = { microsoft365: 'microsoft' };

/** Icono de una suscripción: el logotipo de su marca o, si no se reconoce, sus dos primeras letras. */
export function ServiceIcon({ id, nombre, size = 48 }: { id?: string | null; nombre: string; size?: number }) {
  const servicio = SERVICIOS.find((s) => s.id === id);
  const marca = marcaPorId(id ? (MARCA_DE_SERVICIO[id] ?? id) : null) ?? reconocerMarca(servicio?.nombre ?? nombre);
  if (marca) return <MarcaIcon marca={marca} size={size} />;
  return (
    <span className="service-icon" aria-hidden="true">
      <span>{nombre.slice(0, 2).toUpperCase()}</span>
    </span>
  );
}
