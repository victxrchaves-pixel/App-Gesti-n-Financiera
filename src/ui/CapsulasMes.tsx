import { useState, type CSSProperties } from 'react';
import { formatMoney } from '../lib/money';
import { usePrimeraVez } from './entrada';
import { Cifra } from './Panel';

export interface MesCapsula {
  clave: string;
  etiqueta: string;
  nombre: string;
  enCurso?: boolean;
  ingresos: number;
  gastos: number;
}

/**
 * Una cápsula por mes, sin ejes ni rejilla: su altura es lo que entra, el relleno oscuro lo que
 * sale y el hueco de arriba lo que te queda. Al tocar un mes, su cifra sale arriba en grande.
 */
export function CapsulasMes({ datos, titulo }: { datos: MesCapsula[]; titulo: string }) {
  const [elegido, setElegido] = useState(datos.length - 1);
  const entrar = usePrimeraVez('CapsulasMes');
  const tope = Math.max(1, ...datos.map((d) => Math.max(d.ingresos, d.gastos)));
  const actual = datos[Math.min(elegido, datos.length - 1)];
  if (!actual) return null;
  const balance = actual.ingresos - actual.gastos;
  return (
    <div className="capsulas">
      <div className="capsulas-cabeza" aria-live="polite">
        <span className="capsulas-mes primera-mayuscula">
          {actual.nombre}
          {actual.enCurso ? ' · en curso' : ''}
        </span>
        <Cifra className={`capsulas-cifra${balance < 0 ? ' danger-text' : ''}`} cents={balance} signo="siempre" />
        <span className="capsulas-detalle">
          <span>
            <i data-tipo="entra" aria-hidden="true" />
            Entra {formatMoney(actual.ingresos)}
          </span>
          <span>
            <i data-tipo="sale" aria-hidden="true" />
            Sale {formatMoney(actual.gastos)}
          </span>
        </span>
      </div>
      <div className="capsulas-zona" role="group" aria-label={titulo} data-entrar={entrar || undefined}>
        {datos.map((d, i) => {
          const alto = Math.max(d.ingresos, d.gastos);
          const relleno = alto > 0 ? Math.min(1, d.gastos / alto) : 0;
          return (
            <button
              key={d.clave}
              type="button"
              className="capsulas-col"
              aria-pressed={i === elegido}
              aria-label={`${d.nombre}: entra ${formatMoney(d.ingresos)}, sale ${formatMoney(d.gastos)}`}
              onClick={() => setElegido(i)}
              style={{ '--i': i } as CSSProperties}
            >
              <span className="capsulas-hueco">
                <span
                  className="capsulas-capsula"
                  style={{ height: `${Math.max(alto > 0 ? 8 : 0, (alto / tope) * 100)}%` }}
                >
                  <span className="capsulas-relleno" style={{ height: `${relleno * 100}%` }} />
                </span>
              </span>
              <span className="capsulas-etiqueta">{d.etiqueta}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
