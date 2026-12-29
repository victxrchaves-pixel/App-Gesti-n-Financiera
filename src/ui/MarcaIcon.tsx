import type { CSSProperties } from 'react';
import type { Marca } from '../lib/marcas';

/** ¿Va mejor el logotipo en negro que en blanco sobre este color? (fondos claros: amarillo, verde lima…) */
function fondoClaro(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16);
  const canal = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const l = 0.2126 * canal((n >> 16) & 255) + 0.7152 * canal((n >> 8) & 255) + 0.0722 * canal(n & 255);
  return l > 0.45;
}

/**
 * Logotipo de una marca en un círculo de su color, del mismo tamaño que los iconos de categoría.
 * Sin logotipo libre, sus siglas («BBVA», «D+») con su color.
 */
export function MarcaIcon({ marca, size = 42 }: { marca: Marca; size?: number }) {
  const tinta = fondoClaro(marca.color) ? '#111111' : '#ffffff';
  const url = marca.logo ? `url(${import.meta.env.BASE_URL}icons/marcas/${marca.logo}.svg)` : null;
  return (
    <span
      className="marca-icon"
      style={{ '--marca-color': marca.color, '--marca-tinta': tinta, '--marca-size': `${size}px` } as CSSProperties}
      aria-hidden="true"
      title={marca.nombre}
    >
      {url ? (
        <span className="marca-icon-logo" style={{ maskImage: url, WebkitMaskImage: url }} />
      ) : (
        <span className={`marca-icon-sigla marca-icon-sigla-${Math.min(marca.sigla.length, 3)}`}>{marca.sigla}</span>
      )}
    </span>
  );
}
