import type { CSSProperties, KeyboardEvent } from 'react';
import { tinta } from '../lib/colors';
import { formatMoney } from '../lib/money';
import { Icon, type IconName } from './Icon';
import { usePrimeraVez } from './entrada';

export type PorcionRueda = {
  id: string;
  categoriaId: string;
  nombre: string;
  icono: IconName;
  /** Color digital de la categoría: claro, con texto oscuro encima. */
  color: string;
  gastado: number;
  limite: number;
};

const ANCHO = 360;
const ALTO = 300;
const CX = ANCHO / 2;
const CY = ALTO / 2;
const R = 94;
const R0 = 50;
/** Separación entre porciones, medida a lo largo del anillo. */
const SEPARACION = 6;
const ESQUINA = 9;

const punto = (r: number, a: number) => `${(CX + r * Math.cos(a)).toFixed(2)},${(CY + r * Math.sin(a)).toFixed(2)}`;

/**
 * Porción del anillo entre `a0` y `a1`, separada de sus vecinas. Se dibuja encogida `k` por cada lado y el trazo
 * del mismo color, con uniones redondas, la devuelve a su tamaño con las esquinas redondeadas.
 */
function porcion(a0: number, a1: number, k: number) {
  const ri = R0 + k;
  const ro = R - k;
  const lados = (r: number) => {
    const d = (SEPARACION / 2 + k) / r;
    const medio = (a0 + a1) / 2;
    return a1 - a0 - 2 * d > 0.0005 ? [a0 + d, a1 - d] : [medio, medio];
  };
  const [b0, b1] = lados(ro);
  const [c0, c1] = lados(ri);
  const grandeFuera = b1 - b0 > Math.PI ? 1 : 0;
  const grandeDentro = c1 - c0 > Math.PI ? 1 : 0;
  const fuera = b1 > b0 ? ` A${ro},${ro} 0 ${grandeFuera} 1 ${punto(ro, b1)}` : '';
  const dentro = c1 > c0 ? ` A${ri},${ri} 0 ${grandeDentro} 0 ${punto(ri, c0)}` : '';
  return `M${punto(ro, b0)}${fuera} L${punto(ri, c1)}${dentro} Z`;
}

/** Ángulo de cada porción según su parte del total, con un mínimo para que las pequeñas se vean. */
function angulos(valores: number[]) {
  const total = valores.reduce((s, v) => s + v, 0);
  const vuelta = 2 * Math.PI;
  const minimo = (SEPARACION + 5) / R0;
  if (!total) return valores.map(() => vuelta / valores.length);
  let base = valores.map((v) => (v / total) * vuelta);
  const pequenas = base.filter((a) => a < minimo).length;
  if (pequenas && pequenas < valores.length) {
    const resto = vuelta - pequenas * minimo;
    const grandes = base.filter((a) => a >= minimo).reduce((s, a) => s + a, 0);
    base = base.map((a) => (a < minimo ? minimo : (a / grandes) * resto));
  }
  return base;
}

/**
 * Anillo de presupuestos: cada porción es la parte de lo gastado que se lleva una categoría (o, si aún no has
 * gastado nada, la parte del plan que le das). Dentro, el porcentaje y el icono; fuera, el nombre.
 */
export function RuedaPresupuestos({
  porciones,
  onElegir,
}: {
  porciones: PorcionRueda[];
  onElegir: (categoriaId: string) => void;
}) {
  const dibujar = usePrimeraVez('RuedaPresupuestos');
  const totalGastado = porciones.reduce((s, p) => s + Math.max(0, p.gastado), 0);
  const porGasto = totalGastado > 0;
  // Lo que no lleva nada gastado no ocupa sitio en el anillo (sigue en las fichas de debajo).
  const visibles = porciones.filter((p) => (porGasto ? p.gastado : p.limite) > 0);
  if (!visibles.length) return null;
  const valores = visibles.map((p) => (porGasto ? p.gastado : p.limite));
  const total = valores.reduce((s, v) => s + v, 0);
  const tamanos = angulos(valores);
  // Geometría de cada porción y de su nombre por fuera.
  let angulo = -Math.PI / 2;
  const trozos = visibles.map((p, i) => {
    const a0 = angulo;
    const a1 = angulo + tamanos[i];
    angulo = a1;
    const medio = (a0 + a1) / 2;
    const cos = Math.cos(medio);
    const sin = Math.sin(medio);
    const rFuera = R + 12;
    // Cada nombre va del lado de su porción; las de arriba y abajo, hacia fuera, sin centrarse.
    const ancla: 'start' | 'end' = cos >= 0 ? 'start' : 'end';
    return {
      p,
      a0,
      a1,
      cos,
      sin,
      ancla,
      fx: CX + rFuera * cos,
      fy: CY + rFuera * sin + (sin > 0.25 ? 12 : sin < -0.25 ? -4 : 4),
    };
  });
  // Los nombres de un mismo lado se separan para no pisarse.
  const LINEA = 17;
  for (const lado of ['start', 'end'] as const) {
    const grupo = trozos.filter((t) => t.ancla === lado).sort((a, b) => a.fy - b.fy);
    for (let i = 1; i < grupo.length; i++) grupo[i].fy = Math.max(grupo[i].fy, grupo[i - 1].fy + LINEA);
    if (grupo.length) grupo[0].fy = Math.max(grupo[0].fy, 14);
    for (let i = 1; i < grupo.length; i++) grupo[i].fy = Math.max(grupo[i].fy, grupo[i - 1].fy + LINEA);
    const fondo = ALTO - 4;
    if (grupo.length && grupo[grupo.length - 1].fy > fondo) {
      grupo[grupo.length - 1].fy = fondo;
      for (let i = grupo.length - 2; i >= 0; i--) grupo[i].fy = Math.min(grupo[i].fy, grupo[i + 1].fy - LINEA);
    }
  }
  const teclas = (e: KeyboardEvent, categoriaId: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onElegir(categoriaId);
    }
  };
  return (
    <figure className="rueda-marco">
      <figcaption className="rueda-titulo">
        {porGasto ? 'En qué se va lo gastado' : 'Cómo repartes tu plan'}
        <span>{formatMoney(porGasto ? totalGastado : total)}</span>
      </figcaption>
      <svg
        className="rueda"
        viewBox={`0 0 ${ANCHO} ${ALTO}`}
        data-dibujar={dibujar || undefined}
        role="group"
        aria-label={porGasto ? 'Reparto de lo gastado por categoría' : 'Reparto del plan por categoría'}
      >
        {trozos.map(({ p, a0, a1, cos, sin, ancla, fx, fy }, i) => {
          const parte = total ? valores[i] / total : 0;
          const porcentaje = `${Math.round(parte * 100).toLocaleString('es-ES')} %`;
          // Esquinas más pequeñas en las porciones finas, para que no se cierren sobre sí mismas.
          const k = Math.max(1.5, Math.min(ESQUINA, ((a1 - a0) * R0 - SEPARACION) / 2 - 0.5));
          const rMedio = (R + R0) / 2;
          const arco = (a1 - a0) * rMedio - SEPARACION;
          const conIcono = arco >= 46;
          const conCifra = arco >= 30;
          return (
            <g
              key={p.id}
              className="rueda-porcion"
              style={{ '--c': p.color, '--c-tinta': tinta(p.color), '--i': i } as CSSProperties}
              role="button"
              tabIndex={0}
              aria-label={`${p.nombre}: ${porcentaje} ${porGasto ? 'de lo gastado' : 'del plan'}, ${formatMoney(p.gastado)} de ${formatMoney(p.limite)}. Ver gastos`}
              onClick={() => onElegir(p.categoriaId)}
              onKeyDown={(e) => teclas(e, p.categoriaId)}
            >
              <path className="rueda-trozo" d={porcion(a0, a1, k)} style={{ strokeWidth: 2 * k }} />
              {conCifra && (
                <g
                  className="rueda-dentro"
                  transform={`translate(${(CX + rMedio * cos).toFixed(1)} ${(CY + rMedio * sin).toFixed(1)})`}
                  aria-hidden="true"
                >
                  {conIcono && (
                    <g transform="translate(-8 -18)">
                      <Icon name={p.icono} size={16} stroke={2.2} />
                    </g>
                  )}
                  <text y={conIcono ? 11 : 5} textAnchor="middle">
                    {porcentaje}
                  </text>
                </g>
              )}
              <text className="rueda-fuera" x={fx.toFixed(1)} y={fy.toFixed(1)} textAnchor={ancla} aria-hidden="true">
                <tspan className="rueda-fuera-nombre">{p.nombre}</tspan>
                {!conCifra && <tspan className="rueda-fuera-cifra"> {porcentaje}</tspan>}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
