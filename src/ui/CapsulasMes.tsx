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

export interface ValorCapsula {
  clave: string;
  etiqueta: string;
  nombre: string;
  enCurso?: boolean;
  valor: number;
}

/**
 * La misma gráfica de cápsulas para un solo valor por mes (el patrimonio): la cápsula entera es lo
 * que tenías al cerrar el mes y arriba sale su cifra y cuánto cambió respecto al anterior.
 * Con `soloAlElegir`, esa cifra no sale hasta que pulsas un mes (y se va al volver a pulsarlo):
 * sirve donde la del mes en curso ya está a la vista, como el patrimonio de Cuentas en el ordenador.
 */
export function CapsulasValor({
  datos,
  titulo,
  soloAlElegir = false,
}: {
  datos: ValorCapsula[];
  titulo: string;
  soloAlElegir?: boolean;
}) {
  const [elegido, setElegido] = useState(datos.length - 1);
  const [visto, setVisto] = useState(!soloAlElegir);
  const entrar = usePrimeraVez('CapsulasValor');
  const tope = Math.max(1, ...datos.map((d) => d.valor));
  const i = Math.min(elegido, datos.length - 1);
  const actual = datos[i];
  if (!actual) return null;
  const cambio = i > 0 ? actual.valor - datos[i - 1].valor : null;
  return (
    <div className="capsulas">
      <div className="capsulas-cabeza" aria-live="polite">
        {visto && (
          <>
            <span className="capsulas-mes primera-mayuscula">
              {actual.nombre}
              {actual.enCurso ? ' · en curso' : ''}
            </span>
            <Cifra className="capsulas-cifra" cents={actual.valor} />
            {cambio !== null && (
              <span className="capsulas-detalle">
                <span>{formatMoney(cambio, { signo: 'siempre' })} respecto al mes anterior</span>
              </span>
            )}
          </>
        )}
      </div>
      <div className="capsulas-zona" role="group" aria-label={titulo} data-entrar={entrar || undefined}>
        {datos.map((d, k) => (
          <button
            key={d.clave}
            type="button"
            className="capsulas-col"
            aria-pressed={k === i}
            aria-label={`${d.nombre}: ${formatMoney(d.valor)}`}
            onClick={() => {
              if (soloAlElegir && visto && k === i) {
                setVisto(false);
                return;
              }
              setElegido(k);
              setVisto(true);
            }}
            style={{ '--i': k } as CSSProperties}
          >
            <span className="capsulas-hueco">
              <span
                className="capsulas-capsula"
                style={{ height: `${d.valor > 0 ? Math.max(8, (d.valor / tope) * 100) : 0}%` }}
              >
                <span className="capsulas-relleno" style={{ height: '100%' }} />
              </span>
            </span>
            <span className="capsulas-etiqueta">{d.etiqueta}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
