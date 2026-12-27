import { useEffect, useState } from 'react';
import { useAjustes } from '../db/hooks';
import { useCuenta } from './useCuenta';

export type Espacio = 'personal' | 'negocio';

/** Quién eres en cada espacio: tu foto y tu nombre, o el logotipo y el nombre del negocio. */
export function useIdentidad(espacio: Espacio) {
  const ajustes = useAjustes();
  const cuenta = useCuenta();
  if (espacio === 'negocio')
    return {
      nombre: ajustes?.emisor?.nombre?.trim() || 'Tu negocio',
      foto: ajustes?.emisor?.logo ?? null,
      forma: 'logo' as const,
    };
  return {
    nombre: ajustes?.nombre?.trim() || cuenta.nombre?.trim() || 'Tú',
    foto: ajustes?.foto ?? cuenta.foto ?? null,
    forma: 'persona' as const,
  };
}

/**
 * Foto redonda de la persona o logotipo del negocio. Sin imagen (o si no carga, p. ej. sin
 * conexión), muestra la inicial.
 */
export function Avatar({
  foto,
  nombre,
  forma = 'persona',
  size = 32,
}: {
  foto: string | null;
  nombre: string;
  forma?: 'persona' | 'logo';
  size?: number;
}) {
  const [fallo, setFallo] = useState(false);
  useEffect(() => setFallo(false), [foto]);
  const inicial = (nombre.trim()[0] ?? 'N').toUpperCase();
  return (
    <span
      className={`avatar avatar-${forma}${foto && !fallo ? ' con-foto' : ''}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}
      aria-hidden="true"
    >
      {foto && !fallo ? (
        <img src={foto} alt="" referrerPolicy="no-referrer" draggable={false} onError={() => setFallo(true)} />
      ) : (
        inicial
      )}
    </span>
  );
}

/** Recorta una imagen al cuadrado del centro y la reduce a `lado` píxeles (JPEG). */
export async function fotoCuadrada(file: File, lado = 256): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 8_000_000)
    throw new Error('Usa una foto PNG, JPG o WebP de hasta 8 MB.');
  const img = await createImageBitmap(file);
  try {
    const corte = Math.min(img.width, img.height);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.min(lado, corte);
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(
      img,
      (img.width - corte) / 2,
      (img.height - corte) / 2,
      corte,
      corte,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    return canvas.toDataURL('image/jpeg', 0.86);
  } finally {
    img.close();
  }
}

/** Reduce un logotipo para que quepa en 600 × 300 sin recortarlo (PNG, conserva la transparencia). */
export async function logoReducido(file: File): Promise<string> {
  if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 1_000_000)
    throw new Error('Usa un PNG o JPG de hasta 1 MB.');
  const img = await createImageBitmap(file);
  try {
    const escala = Math.min(1, 600 / img.width, 300 / img.height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * escala));
    canvas.height = Math.max(1, Math.round(img.height * escala));
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } finally {
    img.close();
  }
}
