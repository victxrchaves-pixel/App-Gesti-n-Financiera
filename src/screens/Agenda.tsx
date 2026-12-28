import { useState } from 'react';
import {
  useHoy,
  useFacturas,
  useCuentas,
  useGastosNegocio,
  useMovimientos,
  useSuscripciones,
  usePagosRegistrados,
} from '../db/hooks';
import { agenda, clases, type Evento } from '../lib/agenda';
import { addDays, addMonths, monthLabel, longDate } from '../lib/dates';
import { formatMoney } from '../lib/money';
import { PageHeader } from '../layout/Shell';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { CobroForm } from '../ui/CobroForm';
import type { Factura } from '../db/types';
import { FilaDeslizable } from '../ui/FilaDeslizable';
import { Icon } from '../ui/Icon';
import { Cifra } from '../ui/Panel';
import { useEsMovil } from '../ui/hoja';
export function Agenda() {
  const hoy = useHoy(),
    [mes, cambiar] = useState(hoy.slice(0, 7)),
    [dia, ver] = useState(''),
    [filtro, filtrar] = useState(''),
    [cobro, cobrar] = useState<Factura>(),
    movil = useEsMovil();
  const todos = agenda(
    mes,
    hoy,
    useFacturas(),
    useGastosNegocio(),
    useMovimientos(),
    useCuentas(),
    useSuscripciones(),
    usePagosRegistrados(),
  );
  const eventos = todos.filter((e) => !filtro || e.tipo === filtro);
  const primero = mes + '-01',
    offset = (new Date(primero + 'T12:00:00').getDay() + 6) % 7,
    n = Number(addDays(addMonths(mes, 1) + '-01', -1).slice(-2));
  const lista = eventos.filter((e) => !dia || e.fecha === dia);
  const ir = (m: string) => {
    cambiar(m);
    ver('');
  };
  const punto = (tipo: Evento['tipo']) => <i aria-hidden className={'biz-dot dot-' + clases.indexOf(tipo)} />;
  const rejilla = (
    <div className="biz-month">
      {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => (
        <small key={d}>{d}</small>
      ))}
      {Array.from({ length: n }, (_, i) => {
        const fecha = addDays(primero, i),
          hitos = eventos.filter((e) => e.fecha === fecha);
        return (
          <button
            key={fecha}
            aria-label={longDate(fecha) + ' · ' + hitos.length + ' eventos'}
            aria-current={fecha === hoy ? 'date' : undefined}
            aria-pressed={dia === fecha}
            style={{ gridColumnStart: i === 0 ? offset + 1 : undefined }}
            onClick={() => ver(fecha === dia ? '' : fecha)}
          >
            <b className="agenda-dia">{i + 1}</b>
            <span>
              {[...new Set(hitos.map((e) => e.tipo))].map((t) => (
                <span key={t}>{punto(t)}</span>
              ))}
            </span>
          </button>
        );
      })}
    </div>
  );
  const porCobrarDe = (e: Evento) =>
    e.factura && !e.factura.cobradaEn && e.factura.fecha <= hoy ? e.factura : undefined;

  if (movil) {
    const suma = (tipos: Evento['tipo'][]) =>
      todos.filter((e) => tipos.includes(e.tipo)).reduce((n, e) => n + Math.abs(e.importe ?? 0), 0);
    const porDia = new Map<string, Evento[]>();
    for (const e of lista) porDia.set(e.fecha, [...(porDia.get(e.fecha) ?? []), e]);
    const enMes = mes === hoy.slice(0, 7);
    return (
      <>
        <PageHeader titulo="Calendario" />
        <section className="cuentas-cima agenda-cima" aria-label={monthLabel(mes)}>
          <div className="cuentas-cima-fila">
            <span className="agenda-cima-mes">{monthLabel(mes)}</span>
            <div className="agenda-cima-nav">
              {!enMes && (
                <button
                  type="button"
                  className="agenda-hoy"
                  onClick={() => {
                    ir(hoy.slice(0, 7));
                    ver(hoy);
                    filtrar('');
                  }}
                >
                  Hoy
                </button>
              )}
              <div className="movs-mes" role="group" aria-label="Cambiar de mes">
                <button type="button" aria-label="Mes anterior" onClick={() => ir(addMonths(mes, -1))}>
                  <Icon name="izquierda" size={16} />
                </button>
                <button type="button" aria-label="Mes siguiente" onClick={() => ir(addMonths(mes, 1))}>
                  <Icon name="derecha" size={16} />
                </button>
              </div>
            </div>
          </div>
          {rejilla}
          <div className="movs-tipos agenda-tipos" role="group" aria-label="Qué ver">
            {clases.map((t) => (
              <button
                key={t}
                type="button"
                className="chip"
                aria-pressed={filtro === t}
                onClick={() => {
                  filtrar(filtro === t ? '' : t);
                  ver('');
                }}
              >
                {punto(t)}
                {t}
              </button>
            ))}
          </div>
        </section>

        <section className="cuentas-mes" aria-label={`Resumen de ${monthLabel(mes)}`}>
          <div>
            <span>Entra este mes</span>
            <Cifra className="cuentas-mes-cifra" cents={suma(['Cobros', 'Vencimientos'])} />
          </div>
          <div>
            <span>Sale este mes</span>
            <Cifra className="cuentas-mes-cifra" cents={suma(['Gastos', 'Impuestos', 'Suscripciones'])} />
          </div>
        </section>

        <section className="cuentas-hoja agenda-hoja" aria-label="Agenda">
          <div className="inicio-hoja-cabeza">
            <h2>{dia ? longDate(dia).replace(/^./, (c) => c.toUpperCase()) : filtro || 'Agenda del mes'}</h2>
            {(dia || filtro) && (
              <button
                type="button"
                className="inicio-pastilla"
                onClick={() => {
                  ver('');
                  filtrar('');
                }}
              >
                Ver todo
              </button>
            )}
          </div>
          {!lista.length ? (
            <div className="cuentas-vacio">
              <strong>{dia ? 'Nada este día' : 'Nada en este mes'}</strong>
              <span>Aquí salen tus cobros, gastos, vencimientos, impuestos y suscripciones del negocio.</span>
            </div>
          ) : (
            [...porDia.entries()].map(([fecha, es]) => (
              <section key={fecha} className="recur-seccion" aria-label={longDate(fecha)}>
                {!dia && (
                  <h3 className="agenda-dia-titulo">
                    {longDate(fecha).replace(/^./, (c) => c.toUpperCase())}
                    {fecha === hoy && <span>Hoy</span>}
                  </h3>
                )}
                <div className="agenda-filas">
                  {es.map((e, i) => {
                    const porCobrar = porCobrarDe(e);
                    return (
                      <div key={i} className="agenda-evento" data-pasado={e.fecha < hoy || undefined}>
                        <a className="agenda-evento-texto" href={'#/' + e.ruta}>
                          <b>{e.texto}</b>
                          <small>
                            {punto(e.tipo)} {e.tipo}
                          </small>
                        </a>
                        {e.importe !== undefined && <Cifra className="agenda-evento-cifra" cents={e.importe} />}
                        {porCobrar && (
                          <button
                            type="button"
                            className="neg-cobrar"
                            aria-label={`Cobrar ${e.texto}`}
                            onClick={() => cobrar(porCobrar)}
                          >
                            <Icon name="check" size={14} />
                            Cobrar
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))
          )}
          <p className="gastos-cuota">Los plazos fiscales son orientativos. Comprueba tu calendario tributario.</p>
        </section>
        {cobro && <CobroForm factura={cobro} onClose={() => cobrar(undefined)} />}
      </>
    );
  }
  return (
    <>
      <PageHeader titulo="Calendario" subtitulo="Cobros, pagos y plazos del negocio" />
      <div className="biz-agenda">
        <section className="card biz-stack">
          {/* Como en el Calendario de iOS: el mes a la izquierda; «Hoy» y las flechas, juntos a la derecha. */}
          <div className="biz-line agenda-mes">
            <h2 className="card-title">{monthLabel(mes)}</h2>
            <div className="agenda-mes-nav">
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  ir(hoy.slice(0, 7));
                  ver(hoy);
                  filtrar('');
                }}
              >
                Hoy
              </button>
              <button
                className="btn btn-ghost btn-icon"
                aria-label="Mes anterior"
                onClick={() => ir(addMonths(mes, -1))}
              >
                <ChevronLeft />
              </button>
              <button
                className="btn btn-ghost btn-icon"
                aria-label="Mes siguiente"
                onClick={() => ir(addMonths(mes, 1))}
              >
                <ChevronRight />
              </button>
            </div>
          </div>
          {rejilla}
          <div className="biz-actions">
            {clases.map((t) => (
              <button
                key={t}
                aria-pressed={filtro === t}
                className={'btn btn-sm ' + (filtro === t ? 'btn-primary' : 'btn-secondary')}
                onClick={() => {
                  filtrar(filtro === t ? '' : t);
                  ver('');
                }}
              >
                {punto(t)}
                {t}
              </button>
            ))}
          </div>
          <small>Los plazos fiscales son orientativos. Comprueba tu calendario tributario.</small>
        </section>
        <section className="card biz-stack">
          <div className="biz-line">
            <h2 className="card-title">{dia ? longDate(dia) : filtro || 'Agenda del mes'}</h2>
            {(dia || filtro) && (
              <button
                className="text-link"
                onClick={() => {
                  ver('');
                  filtrar('');
                }}
              >
                Ver todo
              </button>
            )}
          </div>
          {!lista.length && <p className="muted">Sin eventos para esta selección.</p>}
          {lista.map((e, i) => {
            const porCobrar = porCobrarDe(e);
            return (
              <FilaDeslizable
                key={i}
                acciones={
                  porCobrar
                    ? [{ texto: 'Cobrar', icono: 'check', tono: 'exito', alPulsar: () => cobrar(porCobrar) }]
                    : []
                }
              >
                <div className="agenda-fila">
                  <a className="agenda-fila-main" href={'#/' + e.ruta}>
                    <small>
                      {punto(e.tipo)} {longDate(e.fecha)} · {e.tipo}
                    </small>
                    <b>{e.texto}</b>
                  </a>
                  <div className="agenda-fila-lado">
                    {e.importe !== undefined && <b>{formatMoney(e.importe)}</b>}
                    {porCobrar && (
                      <button type="button" className="btn btn-sm btn-secondary" onClick={() => cobrar(porCobrar)}>
                        <Icon name="check" size={14} />
                        Cobrar
                      </button>
                    )}
                  </div>
                </div>
              </FilaDeslizable>
            );
          })}
        </section>
        {cobro && <CobroForm factura={cobro} onClose={() => cobrar(undefined)} />}
      </div>
    </>
  );
}
