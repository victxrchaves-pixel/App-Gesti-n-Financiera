import { Prevision } from '../ui/Prevision';
import { useState } from 'react';
import { useMovimientos, useCuentas, useHoy, useFacturas, useGastosNegocio } from '../db/hooks';
import { monthShortLabel, monthLabel, monthKey, lastMonths } from '../lib/dates';
import { ultimosMeses } from '../lib/stats';
import { totalesFactura } from '../lib/facturas';
import { config } from '../config/neto.config';
import { PageHeader } from '../layout/Shell';
import { LineChart } from '../ui/LineChart';
import { Segmented } from '../ui/Segmented';
import { formatMoney } from '../lib/money';
export function Informes({ negocio = false }: { negocio?: boolean }) {
  const [periodo, setPeriodo] = useState<string>(config.inicio.periodoInicial);
  const meses = Number(periodo),
    mes = monthKey(useHoy()),
    movimientos = useMovimientos(),
    cuentas = useCuentas(),
    fs = useFacturas(),
    gs = useGastosNegocio();
  const serie = negocio
    ? lastMonths(mes, meses).map((m) => ({
        mes: m,
        ingresos: fs
          .filter((f) => f.fecha.startsWith(m))
          .reduce((n, f) => n + totalesFactura(f.lineas, f.retencion).base, 0),
        gastos: gs.filter((g) => g.fecha.startsWith(m)).reduce((n, g) => n + g.base, 0),
      }))
    : ultimosMeses(movimientos, cuentas, mes, meses);
  return (
    <>
      <PageHeader
        titulo="Informes"
        subtitulo={
          negocio ? 'Facturación y gastos sin IVA, por fecha de emisión' : 'Ingresos, gastos y ahorro personal'
        }
      />
      <div className="stack informes">
        <section className="card evolution-card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Tu evolución</h2>
              <div className="card-sub">Ingresos y gastos, mes a mes</div>
            </div>
            <Segmented
              opciones={config.inicio.periodosGrafico}
              valor={periodo}
              onChange={setPeriodo}
              etiqueta="Periodo del gráfico"
            />
          </div>
          <LineChart
            key={periodo}
            titulo={`Ingresos y gastos de los últimos ${meses} meses`}
            datos={serie.map((s) => ({
              clave: s.mes,
              etiqueta: monthShortLabel(s.mes),
              nombre: monthLabel(s.mes),
              enCurso: s.mes === mes,
              ingresos: s.ingresos,
              gastos: s.gastos,
            }))}
          />
        </section>
        <Prevision negocio={negocio} />
        <section className="lista-grupo informes-balance">
          <h2 className="lista-grupo-titulo">Balance por mes</h2>
          <div className="lista lista-sin-iconos">
            {[...serie].reverse().map((s) => (
              <div key={s.mes} className="lista-fila">
                <span className="lista-texto">
                  <span className="primera-mayuscula">{monthLabel(s.mes)}</span>
                  <small>
                    Ingresos {formatMoney(s.ingresos)} · Gastos {formatMoney(s.gastos)}
                  </small>
                </span>
                <b className={`lista-cifra${s.ingresos - s.gastos < 0 ? ' negativo' : ''}`}>
                  {formatMoney(s.ingresos - s.gastos)}
                </b>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
