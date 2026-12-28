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
export function Agenda() {
  const hoy = useHoy(),
    [mes, cambiar] = useState(hoy.slice(0, 7)),
    [dia, ver] = useState(''),
    [filtro, filtrar] = useState(''),
    [cobro, cobrar] = useState<Factura>();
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
            const porCobrar = e.factura && !e.factura.cobradaEn && e.factura.fecha <= hoy ? e.factura : undefined;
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
