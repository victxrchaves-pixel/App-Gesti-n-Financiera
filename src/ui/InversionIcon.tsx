import type { Inversion } from '../db/types';
import { marcaDeInversion, simboloDivisa } from '../lib/marcas';
import { CategoryIcon } from './CategoryIcon';
import { MarcaIcon } from './MarcaIcon';

/**
 * Icono de una inversión: el logotipo del activo si se reconoce (Bitcoin, Apple, Vanguard…), el símbolo
 * de la divisa ($, £, ¥) o, si no, el icono de su tipo.
 */
export function InversionIcon({
  inversion,
  icono,
  color,
  size,
}: {
  inversion: Pick<Inversion, 'activoId' | 'nombre' | 'tipo'>;
  icono: string;
  color: string;
  size: number;
}) {
  const marca = marcaDeInversion(inversion);
  if (marca) return <MarcaIcon marca={marca} size={size} />;
  const simbolo = inversion.tipo === 'divisa' ? simboloDivisa(inversion.activoId) : null;
  if (simbolo)
    return (
      <MarcaIcon
        marca={{
          id: inversion.activoId!,
          nombre: inversion.nombre,
          color: '#111111',
          logo: '',
          sigla: simbolo,
          aColor: false,
          ancho: false,
        }}
        size={size}
      />
    );
  return <CategoryIcon icono={icono} color={color} size={size} />;
}
