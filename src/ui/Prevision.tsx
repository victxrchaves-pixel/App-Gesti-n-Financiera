import {
  useCuentas,
  useFacturas,
  useGastosNegocio,
  useHoy,
  useMovimientos,
  useSuscripciones,
  usePagosRegistrados,
  useMapaCategorias,
} from '../db/hooks';
import { addMonths, addDays, lastMonths, monthKey } from '../lib/dates';
import { resumenMes } from '../lib/stats';
import { patrimonio } from '../lib/balances';
import { agenda } from '../lib/agenda';
import { formatMoney } from '../lib/money';
export function Prevision({ negocio }: { negocio: boolean }) {
  const hoy = useHoy(),
    mes = monthKey(hoy),
    espacio = negocio ? 'negocio' : 'personal',
    cuentas = useCuentas(),
    movs = useMovimientos(),
    subs = useSuscripciones(),
    cats = useMapaCategorias(),
    fs = useFacturas(),
    gs = useGastosNegocio(),
    pagos = usePagosRegistrados();
  const saldo = patrimonio(cuentas, movs, espacio);
  const anteriores = lastMonths(addMonths(mes, -1), 3)
    .map((m) => resumenMes(movs, cuentas, m, espacio))
    .filter((m) => m.ingresos || m.gastos);
  const media = anteriores.length ? anteriores.reduce((s, m) => s + m.neto, 0) / anteriores.length : 0;
  const eventos = negocio
    ? [0, 1, 2, 3, 4]
        .flatMap((n) => agenda(addMonths(mes, n), hoy, fs, gs, movs, cuentas, subs, pagos))
        .filter((e) => e.fecha > hoy || (e.fecha === hoy && e.factura && !e.factura.cobradaEn))
    : [];
  const repetidas = new Set<string>(),
    vistos = new Set<string>();
  for (const s of subs.filter((s) => s.estado === 'activa' && s.ambito === espacio)) {
    const k = s.servicioId || s.nombre.trim().toLowerCase();
    if (vistos.has(k)) repetidas.add(s.nombre);
    vistos.add(k);
  }
  const ids = new Set(cuentas.filter((c) => c.ambito === espacio).map((c) => c.id));
  const gastos = movs.filter(
    (m) =>
      ids.has(m.cuentaId) &&
      m.tipo === 'gasto' &&
      !m.reparto &&
      m.categoriaId &&
      !m.metaId &&
      m.origen !== 'recurrente' &&
      m.fecha <= hoy &&
      m.fecha >= addMonths(mes, -3) + '-01',
  );
  const hist = new Map<string, number[]>();
  for (const m of gastos)
    if (m.fecha < mes + '-01') {
      const lista = hist.get(m.categoriaId!) ?? [];
      lista.push(m.importe);
      hist.set(m.categoriaId!, lista);
    }
  const alertas = gastos
    .filter((m) => {
      if (monthKey(m.fecha) !== mes) return false;
      const lista = hist.get(m.categoriaId!) ?? [];
      if (lista.length < 4) return false;
      const mediana = lista.sort((a, b) => a - b)[Math.floor(lista.length / 2)];
      return m.importe >= mediana * 2 && m.importe - mediana >= 2000;
    })
    .slice(0, 3);
  return (
    <section className="card biz-stack">
      <h2 className="card-title">Previsión de saldo</h2>
      {negocio || anteriores.length ? (
        <>
          <div className="neto-forecast">
            {[30, 60, 90].map((d) => {
              const cambio = negocio
                ? eventos
                    .filter((e) => e.fecha <= addDays(hoy, d))
                    .reduce(
                      (s, e) => s + (e.tipo === 'Cobros' || e.tipo === 'Vencimientos' ? 1 : -1) * (e.importe ?? 0),
                      0,
                    )
                : Math.round((media * d) / 30);
              return (
                <div key={d} className="widget">
                  <span className="widget-label">En {d} días</span>
                  <strong>{formatMoney(saldo + cambio)}</strong>
                </div>
              );
            })}
          </div>
          <small>
            {negocio
              ? 'Estimación con cobros pendientes no vencidos, gastos futuros y suscripciones. No descuenta impuestos ni presupuestos sin facturar.'
              : 'Estimación según el balance medio de los últimos ' +
                anteriores.length +
                ' meses con actividad de los tres anteriores.'}
          </small>
        </>
      ) : (
        <small>Necesitas al menos un mes anterior con movimientos.</small>
      )}
      {!negocio && media > 0 && saldo > 0 && (
        <p>Si mantienes ese ritmo, podrías reservar {formatMoney(Math.floor(Math.min(saldo, media / 2)))} al mes.</p>
      )}
      {[...repetidas].map((s) => (
        <a key={s} href={negocio ? '#/suscripciones-negocio' : '#/suscripciones'}>
          Posible suscripción duplicada · {s}
        </a>
      ))}
      {alertas.map((m) => (
        <a key={m.id} href={negocio ? '#/negocio-movimientos' : '#/movimientos'}>
          Gasto inusual · {m.nota || cats.get(m.categoriaId!)?.nombre} · {formatMoney(m.importe)}
        </a>
      ))}
    </section>
  );
}
