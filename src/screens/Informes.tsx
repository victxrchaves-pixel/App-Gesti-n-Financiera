import { Prevision } from '../ui/Prevision';
import { useState } from 'react';
import { useMovimientos, useCuentas, useHoy, useFacturas, useGastosNegocio } from '../db/hooks';
import { monthShortLabel, monthLabel, monthKey, lastMonths } from '../lib/dates';
import { ultimosMeses } from '../lib/stats';
import { totalesFactura } from '../lib/facturas';
import { config } from '../config/neto.config';
import { PageHeader } from '../layout/Shell';
import { Segmented } from '../ui/Segmented';
import { formatMoney } from '../lib/money';
import { useEsMovil } from '../ui/hoja';
import { Cifra } from '../ui/Panel';
import { CapsulasMes } from '../ui/CapsulasMes';
import { InformeCategorias } from '../ui/InformeCategorias';
import { useCategoriasEspacio } from '../ui/Espacio';
export function Informes({ negocio = false }: { negocio?: boolean }) {
  const [periodo, setPeriodo] = useState<string>(config.inicio.periodoInicial);
  const [vista, setVista] = useState<'evolucion' | 'categorias' | 'meses' | 'prevision'>('evolucion');
  const categorias = useCategoriasEspacio();
  const esMovil = useEsMovil();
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
  const entra = serie.reduce((n, s) => n + s.ingresos, 0);
  const sale = serie.reduce((n, s) => n + s.gastos, 0);
  const balance = entra - sale;
  const pct = entra > 0 ? Math.round((balance / entra) * 100) : null;
  const textoPeriodo = meses === 12 ? 'el último año' : `los últimos ${meses} meses`;
  const cima = (
    <section className="cuentas-cima" aria-label="Resumen del periodo">
      <div className="cuentas-cima-fila">
        <span>
          {negocio ? 'Resultado' : 'Ahorrado'} en {textoPeriodo}
        </span>
        <span>Media al mes</span>
      </div>
      <div className="cuentas-cima-fila cuentas-cima-cifras">
        <Cifra className={`cuentas-cifra${balance < 0 ? ' danger-text' : ''}`} cents={balance} />
        <Cifra className="cuentas-cambio" cents={Math.round(balance / Math.max(1, serie.length))} />
      </div>
      {pct !== null && (
        <>
          <div
            className="metas-barra"
            role="progressbar"
            aria-label="Parte de lo que entra que te queda"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.max(0, Math.min(100, pct))}
          >
            <span style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
          </div>
          <div className="metas-barra-pie">
            <span>{pct >= 0 ? `Te queda el ${pct} % de lo que entra` : `Sale un ${-pct} % más de lo que entra`}</span>
          </div>
        </>
      )}
      <div className="informes-periodo">
        <Segmented
          opciones={config.inicio.periodosGrafico}
          valor={periodo}
          onChange={setPeriodo}
          block
          etiqueta="Periodo"
        />
      </div>
    </section>
  );
  const mesHoja = (
    <section className="cuentas-mes" aria-label="Lo que entra y sale">
      <div>
        <span>{negocio ? 'Facturado' : 'Entró'}</span>
        <Cifra className="cuentas-mes-cifra" cents={entra} />
      </div>
      <div>
        <span>{negocio ? 'Gastos' : 'Salió'}</span>
        <Cifra className="cuentas-mes-cifra" cents={sale} />
      </div>
    </section>
  );
  const evolucion = (
    <div className="informes-grafico">
      <CapsulasMes
        key={periodo}
        titulo={`Lo que entra y sale cada mes en ${textoPeriodo}`}
        datos={serie.map((s) => ({
          clave: s.mes,
          etiqueta: monthShortLabel(s.mes),
          nombre: monthLabel(s.mes),
          enCurso: s.mes === mes,
          ingresos: s.ingresos,
          gastos: s.gastos,
        }))}
      />
    </div>
  );
  const porMes = (
    <div className="presu-pila cuentas-pila">
      {[...serie].reverse().map((s) => {
        const b = s.ingresos - s.gastos;
        const p = s.ingresos > 0 ? Math.round((b / s.ingresos) * 100) : null;
        return (
          <div key={s.mes} className="presu-ficha cuenta-ficha informes-ficha">
            <span className="cuenta-ficha-cima">
              <span className="presu-ficha-etiqueta">{s.mes === mes ? 'En curso' : 'Cerrado'}</span>
              {p !== null && <span className="cuenta-ficha-mes">{p >= 0 ? `Ahorro ${p} %` : `${p} %`}</span>}
            </span>
            <span className="presu-ficha-fila">
              <span className="presu-ficha-nombre primera-mayuscula">{monthLabel(s.mes)}</span>
              <Cifra
                className={`presu-ficha-cifra${b < 0 ? ' cuenta-ficha-negativo' : ''}`}
                cents={b}
                signo="siempre"
              />
            </span>
            <span className="cuenta-ficha-pie">
              <span className="cuenta-ficha-ultimo">
                Entra {formatMoney(s.ingresos)} · Sale {formatMoney(s.gastos)}
              </span>
              {p !== null && (
                <span className="meta-ficha-barra" aria-hidden="true">
                  <span style={{ width: `${Math.max(0, Math.min(100, p))}%` }} />
                </span>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
  const porCategoria = !negocio && (
    <InformeCategorias
      movimientos={movimientos}
      cuentas={cuentas}
      categorias={categorias}
      meses={lastMonths(mes, meses)}
    />
  );
  if (esMovil)
    return (
      <>
        <PageHeader titulo="Informes" />
        {cima}
        {mesHoja}
        <section className="cuentas-hoja informes-hoja">
          <Segmented
            opciones={[
              { valor: 'evolucion', texto: 'Evolución' },
              ...(negocio ? [] : [{ valor: 'categorias' as const, texto: 'Categorías' }]),
              { valor: 'meses', texto: 'Por mes' },
              { valor: 'prevision', texto: 'Previsión' },
            ]}
            valor={vista}
            onChange={setVista}
            block
            etiqueta="Ver"
          />
          {vista === 'evolucion' && evolucion}
          {vista === 'categorias' && porCategoria}
          {vista === 'prevision' && <Prevision negocio={negocio} />}
          {vista === 'meses' && porMes}
        </section>
      </>
    );
  // En el ordenador se ve todo a la vez: el resumen y la previsión a la izquierda; la evolución y los meses a la derecha.
  return (
    <>
      <PageHeader titulo="Informes" />
      <div className="cuentas-escena informes-escena">
        <div className="cuentas-columna">
          <div className="cuentas-lado">
            {cima}
            {mesHoja}
          </div>
          <section className="cuentas-evolucion-hoja informes-prevision-hoja">
            <Prevision negocio={negocio} />
          </section>
        </div>
        <div className="cuentas-cuerpo">
          <section className="cuentas-evolucion-hoja" aria-labelledby="informes-evolucion-titulo">
            <h2 className="card-title" id="informes-evolucion-titulo">
              Evolución
            </h2>
            {evolucion}
          </section>
          {porCategoria && (
            <section className="cuentas-hoja" aria-labelledby="informes-categorias-titulo">
              <h2 className="card-title informes-meses-titulo" id="informes-categorias-titulo">
                En qué se va
              </h2>
              {porCategoria}
            </section>
          )}
          <section className="cuentas-hoja" aria-labelledby="informes-meses-titulo">
            <h2 className="card-title informes-meses-titulo" id="informes-meses-titulo">
              Por mes
            </h2>
            {porMes}
          </section>
        </div>
      </div>
    </>
  );
}
