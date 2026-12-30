import { formatEuros, formatMoney, formatPrecio } from '../lib/money';
import { dayHeader, shortDate, todayISO } from '../lib/dates';
import { curva } from '../lib/chartPath';
import { useId, useState } from 'react';
import { useWidth } from './useWidth';
import { usePrimeraVez } from './entrada';
export interface ValorGrafico {
  fecha: string;
  valor: number;
}
export function ValueChart({
  datos,
  etiqueta,
  precio = false,
  referencia,
  etiquetaValor = 'Valor de tu inversión',
  moneda,
}: {
  datos: ValorGrafico[];
  etiqueta: string;
  precio?: boolean;
  /** Línea horizontal de referencia, p. ej. el precio medio al que compraste. */
  referencia?: { valor: number; etiqueta: string } | null;
  /** Texto de la etiqueta flotante cuando no es un precio por unidad. */
  etiquetaValor?: string;
  /** Los valores son importes de esta moneda (el saldo de una cuenta), no euros de una inversión. */
  moneda?: string;
}) {
  const dibujar = usePrimeraVez('ValueChart');
  const [ref, width] = useWidth<HTMLDivElement>();
  const id = useId();
  const [seleccion, setSeleccion] = useState<number | null>(null);
  const puntos = datos.filter((d) => Number.isFinite(d.valor) && Number.isFinite(Date.parse(d.fecha)));
  if (!puntos.length)
    return (
      <div className="value-chart" ref={ref}>
        <div className="empty">
          <div>Aún no hay valoraciones registradas.</div>
          <div>El histórico empezará con tu primera inversión.</div>
        </div>
      </div>
    );
  const active = Math.min(seleccion ?? puntos.length - 1, puntos.length - 1);
  const selected = puntos[active];
  const h = 240;
  const left = 14;
  const right = Math.max(left + 1, width - 14);
  const valores = [...puntos.map((p) => p.valor), ...(referencia ? [referencia.valor] : [])];
  const max = Math.max(...valores);
  const min = Math.min(...valores);
  const pad = Math.max((max - min) * 0.15, max * 0.005, 0.000001);
  const low = Math.max(0, min - pad);
  const high = max + pad;
  const first = Date.parse(puntos[0].fecha);
  const last = Date.parse(puntos[puntos.length - 1].fecha);
  const x = (p: ValorGrafico) =>
    last === first ? width / 2 : left + ((Date.parse(p.fecha) - first) / (last - first)) * (right - left);
  const y = (value: number) => 68 + ((high - value) / (high - low)) * (h - 84);
  const path = curva(puntos.map((p) => ({ x: x(p), y: y(p.valor) })));
  const seleccionar = (clientX: number, rect: { left: number; width: number }) => {
    const posicion = ((clientX - rect.left) / rect.width) * width;
    let cercano = 0;
    for (let i = 1; i < puntos.length; i++)
      if (Math.abs(x(puntos[i]) - posicion) < Math.abs(x(puntos[cercano]) - posicion)) cercano = i;
    setSeleccion(cercano);
  };
  // Intl con es-ES no agrupa los miles de 4 cifras («3574,20 €»); formatEuros sí.
  const money = (value: number) =>
    moneda ? formatMoney(Math.round(value * 100), { moneda }) : precio ? formatPrecio(value) : formatEuros(value, 2);
  const fecha = dayHeader(selected.fecha.slice(0, 10), todayISO());
  if (puntos.length < 2)
    return (
      <div className="value-chart value-chart-single" ref={ref}>
        <div className="chart-period">{fecha}</div>
        <div className="mid-number">{money(selected.valor)}</div>
        <p className="field-hint">
          Es la primera valoración guardada. La evolución aparecerá aquí cuando Neto tenga valores de más días: se
          guarda uno cada día que abres la app.
        </p>
      </div>
    );
  return (
    <div className="value-chart" ref={ref}>
      <div className="chart-period">{fecha}</div>
      <div className="mid-number">{money(selected.valor)}</div>
      <div className="value-plot">
        <svg
          data-dibujar={dibujar || undefined}
          className="interactive-value-plot"
          onPointerMove={(e) => {
            if (e.pointerType !== 'touch') seleccionar(e.clientX, e.currentTarget.getBoundingClientRect());
          }}
          onPointerDown={(e) => seleccionar(e.clientX, e.currentTarget.getBoundingClientRect())}
          role="img"
          aria-label={etiqueta}
          viewBox={`0 0 ${width} ${h}`}
          width="100%"
          height={h}
        >
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-investment)" stopOpacity=".16" />
              <stop offset="100%" stopColor="var(--chart-investment)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[68, (h + 52) / 2, h - 16].map((v) => (
            <line key={v} x1={left} x2={right} y1={v} y2={v} stroke="var(--line)" strokeDasharray="3 6" />
          ))}
          {referencia && (
            <g className="chart-reference">
              <line
                x1={left}
                x2={right}
                y1={y(referencia.valor)}
                y2={y(referencia.valor)}
                stroke="var(--text-2)"
                strokeDasharray="6 5"
                strokeWidth="1.5"
              />
              <text x={left + 4} y={y(referencia.valor) - 7} fontSize="12" fill="var(--text-2)">
                {referencia.etiqueta} · {money(referencia.valor)}
              </text>
            </g>
          )}
          {puntos.length > 1 && (
            <path
              d={`${path} L${x(puntos[puntos.length - 1])},${h - 16} L${x(puntos[0])},${h - 16} Z`}
              fill={`url(#${id})`}
            />
          )}
          <path
            d={path}
            stroke="var(--chart-investment)"
            strokeWidth="2"
            fill="none"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <line
            x1={x(selected)}
            x2={x(selected)}
            y1="68"
            y2={h - 16}
            stroke="var(--line-strong)"
            strokeDasharray="3 4"
          />
          <circle cx={x(selected)} cy={y(selected.valor)} r="12" fill="var(--chart-investment)" opacity=".12" />
          <circle
            cx={x(selected)}
            cy={y(selected.valor)}
            r="5"
            fill="white"
            stroke="var(--chart-investment)"
            strokeWidth="2"
          />
        </svg>
        <div
          className="chart-floating-value investment-floating-value"
          style={{ left: Math.max(8, Math.min(width - 168, x(selected) - 80)) }}
        >
          <span>{precio ? 'Precio por unidad' : etiquetaValor}</span>
          <strong>{money(selected.valor)}</strong>
        </div>
      </div>
      {puntos.length > 1 ? (
        <>
          <label className="sr-only" htmlFor={`range-${id}`}>
            Seleccionar fecha de {etiqueta}
          </label>
          <input
            id={`range-${id}`}
            type="range"
            className="chart-slider"
            min="0"
            max={puntos.length - 1}
            value={active}
            aria-valuetext={`${selected.fecha.slice(0, 10)}: ${money(selected.valor)}`}
            onChange={(e) => setSeleccion(Number(e.target.value))}
          />
          <div className="chart-endpoints">
            <span>{shortDate(puntos[0].fecha.slice(0, 10))}</span>
            <span>{shortDate(puntos[puntos.length - 1].fecha.slice(0, 10))}</span>
          </div>
        </>
      ) : (
        <p className="field-hint">
          Primera valoración guardada. La línea aparecerá al registrar valoraciones en otros días.
        </p>
      )}
      <p className="field-hint">Escala ajustada al rango de valores mostrado.</p>
    </div>
  );
}
