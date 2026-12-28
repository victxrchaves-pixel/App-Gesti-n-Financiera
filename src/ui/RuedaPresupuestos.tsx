import type { CSSProperties, KeyboardEvent } from 'react';
import { formatMoney } from '../lib/money';
import { Icon, type IconName } from './Icon';
import { usePrimeraVez } from './entrada';

export type PorcionRueda = {
  id: string;
  categoriaId: string;
  nombre: string;
  icono: IconName;
  /** Color de la categoría, ya oscurecido lo justo para llevar texto blanco encima. */
  color: string;
  gastado: number;
  limite: number;
};

const LADO = 320;
const C = LADO / 2;
const R = 156;
const HUECO_CENTRO = 26;
/** Separación entre porciones y radio de las esquinas. */
const SEPARACION = 5;
const ESQUINA = 9;
/** Margen de la parte gastada dentro de su porción, como en un pétalo dentro de otro. */
const MARGEN = 7;

const punto = (r: number, a: number) => `${(C + r * Math.cos(a)).toFixed(2)},${(C + r * Math.sin(a)).toFixed(2)}`;

/**
 * Porción de anillo entre los radios r0 y r1 y los ángulos a0 y a1, con sus lados separados `hueco` de los
 * vecinos. Se dibuja encogida `ESQUINA` por cada lado: el trazo del mismo color con uniones redondas la devuelve a
 * su tamaño con las esquinas redondeadas.
 */
function porcion(r0: number, r1: number, a0: number, a1: number, hueco: number) {
  const ri = r0 + ESQUINA;
  const ro = r1 - ESQUINA;
  if (ro <= ri + 1) return '';
  const desvio = (r: number) => (hueco / 2 + ESQUINA) / r;
  const medio = (a0 + a1) / 2;
  const angulos = (r: number) => {
    const d = desvio(r);
    return a1 - a0 - 2 * d > 0.001 ? [a0 + d, a1 - d] : [medio, medio];
  };
  const [b0, b1] = angulos(ro);
  const [c0, c1] = angulos(ri);
  if (b1 - b0 < 0.001) return '';
  const grandeFuera = b1 - b0 > Math.PI ? 1 : 0;
  const grandeDentro = c1 - c0 > Math.PI ? 1 : 0;
  const dentro = c1 > c0 ? ` A${ri},${ri} 0 ${grandeDentro} 0 ${punto(ri, c0)}` : '';
  return `M${punto(ro, b0)} A${ro},${ro} 0 ${grandeFuera} 1 ${punto(ro, b1)} L${punto(ri, c1)}${dentro} Z`;
}

/**
 * Rueda de presupuestos: una porción igual por sobre. La parte clara es el límite y la de color, lo gastado; cuanto
 * más gastas, más se acerca al borde. Cada porción lleva el icono de su categoría y el porcentaje.
 */
export function RuedaPresupuestos({
  porciones,
  onElegir,
}: {
  porciones: PorcionRueda[];
  onElegir: (categoriaId: string) => void;
}) {
  const dibujar = usePrimeraVez('RuedaPresupuestos');
  if (!porciones.length) return null;
  const paso = (2 * Math.PI) / porciones.length;
  const inicio = -Math.PI / 2;
  const teclas = (e: KeyboardEvent, categoriaId: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onElegir(categoriaId);
    }
  };
  return (
    <svg
      className="rueda"
      viewBox={`0 0 ${LADO} ${LADO}`}
      data-dibujar={dibujar || undefined}
      role="group"
      aria-label="Rueda de presupuestos: cuánto llevas gastado de cada límite"
    >
      {porciones.map((p, i) => {
        const a0 = inicio + i * paso;
        const a1 = a0 + paso;
        const pct = p.limite > 0 ? p.gastado / p.limite : 0;
        const lleno = Math.min(1, pct);
        const rValor = HUECO_CENTRO + (R - MARGEN - HUECO_CENTRO) * lleno;
        const medio = (a0 + a1) / 2;
        // La etiqueta va entera dentro de lo gastado (en blanco) o entera en la parte clara (en color), nunca a
        // caballo entre las dos.
        const sobreValor = rValor - HUECO_CENTRO > 78;
        const rEtiqueta = sobreValor ? Math.max(HUECO_CENTRO + 44, rValor - 36) : (rValor + R) / 2 + 2;
        const x = C + rEtiqueta * Math.cos(medio);
        const y = C + rEtiqueta * Math.sin(medio);
        const valor = porcion(HUECO_CENTRO, rValor, a0, a1, SEPARACION + 2 * MARGEN);
        const porcentaje = `${Math.round(pct * 100).toLocaleString('es-ES')} %`;
        return (
          <g
            key={p.id}
            className="rueda-porcion"
            style={{ '--c': p.color, '--i': i } as CSSProperties}
            role="button"
            tabIndex={0}
            aria-label={`${p.nombre}: ${porcentaje} usado, ${formatMoney(p.gastado)} de ${formatMoney(p.limite)}. Ver gastos`}
            onClick={() => onElegir(p.categoriaId)}
            onKeyDown={(e) => teclas(e, p.categoriaId)}
          >
            <path className="rueda-pista" d={porcion(HUECO_CENTRO, R, a0, a1, SEPARACION)} />
            {valor && <path className="rueda-valor" d={valor} />}
            <g
              className="rueda-etiqueta"
              data-sobre={sobreValor ? 'valor' : 'pista'}
              transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}
              aria-hidden="true"
            >
              <g transform="translate(-10 -21)">
                <Icon name={p.icono} size={20} stroke={2} />
              </g>
              <text y="15" textAnchor="middle">
                {porcentaje}
              </text>
            </g>
          </g>
        );
      })}
    </svg>
  );
}
