import type { CSSProperties } from 'react';
import type { Marca } from '../lib/marcas';

/** Luminancia relativa (0 negro, 1 blanco) de un color #RRGGBB. */
function luminancia(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const canal = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * canal((n >> 16) & 255) + 0.7152 * canal((n >> 8) & 255) + 0.0722 * canal(n & 255);
}

/** ¿Es casi gris? (negro, blanco, grises: sin un tono que conservar al aclararlo u oscurecerlo). */
function sinTono(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return Math.max(...c) - Math.min(...c) < 24;
}

/**
 * El color de la marca, retocado para que se lea sobre el círculo gris: los muy claros (amarillos, lima) se
 * oscurecen en el tema claro y los muy oscuros (negro, azul marino) se aclaran en el oscuro.
 */
export function tintas(color: string): { claro: string; oscuro: string } {
  const l = luminancia(color);
  const claro = l > 0.6 ? `color-mix(in srgb, ${color} 62%, #000)` : color;
  const oscuro = l > 0.1 ? color : sinTono(color) ? '#f4f4f5' : `color-mix(in srgb, ${color} 50%, #fff)`;
  return { claro, oscuro };
}

/**
 * Logotipo de una marca en un círculo gris, del mismo tamaño que los iconos de categoría: en el color de la
 * marca, o con sus colores si el logotipo tiene varios. Sin logotipo, sus siglas («BBVA») en su color.
 */
export function MarcaIcon({ marca, size = 42 }: { marca: Marca; size?: number }) {
  const { claro, oscuro } = tintas(marca.color);
  const archivo = marca.logo ? `${import.meta.env.BASE_URL}icons/marcas/${marca.logo}.svg` : null;
  const ancho = marca.ancho ? ' is-ancho' : '';
  return (
    <span
      className="marca-icon"
      style={
        {
          '--marca-tinta-claro': claro,
          '--marca-tinta-oscuro': oscuro,
          '--marca-size': `${size}px`,
        } as CSSProperties
      }
      aria-hidden="true"
      title={marca.nombre}
    >
      {archivo && marca.aColor ? (
        <img className={'marca-icon-color' + ancho} src={archivo} alt="" draggable={false} />
      ) : archivo ? (
        <span
          className={'marca-icon-logo' + ancho}
          style={{ maskImage: `url(${archivo})`, WebkitMaskImage: `url(${archivo})` }}
        />
      ) : (
        <span className={`marca-icon-sigla marca-icon-sigla-${Math.min(marca.sigla.length, 3)}`}>{marca.sigla}</span>
      )}
    </span>
  );
}
