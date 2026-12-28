import { useMemo, useState } from 'react';
import { PageHeader } from '../layout/Shell';
import { useAjustes, useCuentas, useGastosNegocio } from '../db/hooks';
import { csvGastos } from '../lib/exportar';
import { guardarArchivo } from '../lib/platform';
import { useToast } from '../ui/Modal';
import type { GastoNegocio } from '../db/types';
import { monthKey, monthLabel, shortDate, todayISO } from '../lib/dates';
import {
  enTrimestre,
  moverTrimestre,
  nombreTrimestre,
  perfilNegocio,
  trimestreDe,
  type Trimestre,
} from '../lib/facturas';
import {
  CATEGORIAS_GASTO,
  aniosDeReparto,
  categoriaGasto,
  cifrasGasto,
  gastoIRPFEnPeriodo,
  gastoIRPFPeriodo,
  resumirGastos,
} from '../lib/gastosNegocio';
import { finTrimestre, inicioTrimestre } from '../lib/impuestos';
import { formatMoney } from '../lib/money';
import { contar } from '../lib/plural';
import { GastoNegocioForm } from '../ui/GastoNegocioForm';
import { Icon } from '../ui/Icon';
import { Cifra } from '../ui/Panel';
import { useEsMovil } from '../ui/hoja';

const pct = (n: number) => `${n.toLocaleString('es-ES', { maximumFractionDigits: 2 })} %`;

/** Lo que se puede deducir de un gasto, en pocas palabras. */
function deducibleDe(g: GastoNegocio): { texto: string; no: boolean } {
  // Sin IVA en la factura (seguros, comisiones), solo importa el IRPF.
  const deducible =
    g.cuotaIVA === 0
      ? g.deducibleIRPF === 100
        ? 'Deducible entero'
        : `Deducible al ${pct(g.deducibleIRPF)}`
      : g.deducibleIVA === 100 && g.deducibleIRPF === 100
        ? 'Deducible entero'
        : g.deducibleIVA === g.deducibleIRPF
          ? `Deducible al ${pct(g.deducibleIRPF)}`
          : `IVA ${pct(g.deducibleIVA)} · IRPF ${pct(g.deducibleIRPF)}`;
  const no = g.deducibleIRPF === 0 && (g.deducibleIVA === 0 || g.cuotaIVA === 0);
  return {
    texto: no ? 'No deducible' : g.amortizacion ? `Se reparte en ${aniosDeReparto(g.amortizacion)} años` : deducible,
    no,
  };
}

function FilaGasto({ g, hoy, abrir }: { g: GastoNegocio; hoy: string; abrir: () => void }) {
  const c = categoriaGasto(g.categoria);
  const cifras = cifrasGasto(g);
  const d = deducibleDe(g);
  return (
    <li className="invoice-row">
      <button type="button" className="invoice-row-main" onClick={abrir}>
        <span className="invoice-row-icon" aria-hidden="true">
          <Icon name={c.icono} size={18} />
        </span>
        <span className="invoice-row-text">
          <span className="invoice-row-title">
            <strong>{g.proveedor}</strong>
            {g.concepto && <span className="faint expense-concept">{g.concepto}</span>}
          </span>
          <span className="invoice-row-sub">
            {shortDate(g.fecha, hoy)} · {c.nombre}
          </span>
        </span>
        <span className="invoice-row-amount">
          <strong>{formatMoney(-cifras.total)}</strong>
          <span className={`invoice-status${d.no ? ' is-vencida' : ''}`}>{d.texto}</span>
        </span>
      </button>
    </li>
  );
}

export function GastosNegocio() {
  const gastos = useGastosNegocio();
  const cuentas = useCuentas();
  const avisar = useToast();
  const ajustes = useAjustes();
  const perfil = perfilNegocio(ajustes?.negocio);
  const hoy = todayISO();
  const [trimestre, setTrimestre] = useState<Trimestre>(() => trimestreDe(hoy));
  const [categoria, setCategoria] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [form, setForm] = useState<{ gasto?: GastoNegocio } | null>(null);
  const esMovil = useEsMovil();

  const delTrimestre = useMemo(() => gastos.filter((g) => enTrimestre(g.fecha, trimestre)), [gastos, trimestre]);
  const resumen = resumirGastos(delTrimestre);
  // En el IRPF, el equipo caro cuenta repartido: lo que toca a este trimestre, aunque se comprara antes.
  const irpfTrimestre = gastoIRPFPeriodo(gastos, inicioTrimestre(trimestre), finTrimestre(trimestre));

  // Se exportan los gastos del trimestre y el equipo comprado antes que todavía se está repartiendo.
  const desde = inicioTrimestre(trimestre);
  const hasta = finTrimestre(trimestre);
  const paraExportar = gastos.filter(
    (g) => enTrimestre(g.fecha, trimestre) || (g.amortizacion && gastoIRPFEnPeriodo(g, desde, hasta) > 0),
  );
  const exportar = async () => {
    const mapa = new Map(cuentas.map((c) => [c.id, c]));
    const ok = await guardarArchivo(
      `neto-gastos-${trimestre.anio}-T${trimestre.t}.csv`,
      csvGastos(paraExportar, mapa, desde, hasta),
      { descripcion: 'Hoja de cálculo (CSV)', extension: 'csv', tipoMime: 'text/csv;charset=utf-8' },
    );
    if (ok) avisar(contar(paraExportar.length, 'gasto exportado', 'gastos exportados'));
  };

  const q = busqueda.trim().toLocaleLowerCase('es-ES');
  const buscando = q.length > 0;
  const lista = (buscando ? gastos : delTrimestre).filter((g) => {
    if (categoria && g.categoria !== categoria) return false;
    if (!q) return true;
    return [g.proveedor, g.concepto, g.numero, g.nota, categoriaGasto(g.categoria).nombre].some((t) =>
      t.toLocaleLowerCase('es-ES').includes(q),
    );
  });

  if (esMovil) {
    const corto = `${trimestre.t}T ${trimestre.anio}`;
    // Dónde se va el dinero del trimestre: las tres categorías más grandes y el resto junto.
    const porCategoria = new Map<string, number>();
    for (const g of delTrimestre)
      porCategoria.set(g.categoria, (porCategoria.get(g.categoria) ?? 0) + cifrasGasto(g).total);
    const orden = [...porCategoria.entries()].sort((a, b) => b[1] - a[1]);
    const tramos: { id: string; nombre: string; cents: number }[] = orden
      .slice(0, 3)
      .map(([id, cents]) => ({ id, nombre: categoriaGasto(id).nombre, cents }));
    const resto = orden.slice(3).reduce((n, [, c]) => n + c, 0);
    if (resto > 0) tramos.push({ id: 'resto', nombre: 'Otras', cents: resto });
    const totalCat = tramos.reduce((n, t) => n + t.cents, 0);
    // Las categorías para filtrar: las que tienen gastos en lo que se ve.
    const base = buscando ? gastos : delTrimestre;
    const categoriasVistas = CATEGORIAS_GASTO.filter((c) => base.some((g) => g.categoria === c.id));
    const meses = new Map<string, GastoNegocio[]>();
    for (const g of [...lista].sort((a, b) => b.fecha.localeCompare(a.fecha))) {
      const k = monthKey(g.fecha);
      meses.set(k, [...(meses.get(k) ?? []), g]);
    }
    return (
      <>
        <PageHeader
          titulo="Gastos"
          acciones={
            <button type="button" className="cuentas-nueva" aria-label="Registrar gasto" onClick={() => setForm({})}>
              <Icon name="mas" size={20} />
            </button>
          }
        />
        <section className="cuentas-cima" aria-label="Gastado en el trimestre">
          <div className="cuentas-cima-fila">
            <span>Gastado en el trimestre</span>
            {!buscando && (
              <div className="movs-mes" role="group" aria-label={nombreTrimestre(trimestre)}>
                <button
                  type="button"
                  onClick={() => setTrimestre(moverTrimestre(trimestre, -1))}
                  aria-label="Trimestre anterior"
                >
                  <Icon name="izquierda" size={16} />
                </button>
                <span>{corto}</span>
                <button
                  type="button"
                  onClick={() => setTrimestre(moverTrimestre(trimestre, 1))}
                  aria-label="Trimestre siguiente"
                >
                  <Icon name="derecha" size={16} />
                </button>
              </div>
            )}
          </div>
          <div className="cuentas-cima-fila cuentas-cima-cifras">
            <Cifra className="cuentas-cifra" cents={resumen.total} />
          </div>
          <p className="neg-nota">
            {resumen.gastos === 0
              ? 'Sin gastos este trimestre.'
              : `${contar(resumen.gastos, 'gasto', 'gastos')} · con IVA`}
          </p>
          {totalCat > 0 && (
            <div className="gastos-reparto">
              <div className="gastos-reparto-barra" aria-hidden="true">
                {tramos.map((t, i) => (
                  <span key={t.id} data-tono={i} style={{ flexGrow: t.cents }} />
                ))}
              </div>
              <ul className="gastos-reparto-leyenda" aria-label="Dónde se va">
                {tramos.map((t, i) => (
                  <li key={t.id}>
                    <span className="gastos-punto" data-tono={i} aria-hidden="true" />
                    {t.nombre}
                    <b>{Math.round((t.cents / totalCat) * 100)} %</b>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="cuentas-mes" aria-label={`Lo que deduces en el ${nombreTrimestre(trimestre)}`}>
          <div>
            <span>IVA que recuperas</span>
            <Cifra className="cuentas-mes-cifra" cents={resumen.ivaDeducible} />
          </div>
          <div>
            <span>Deducible en el IRPF</span>
            <Cifra className="cuentas-mes-cifra" cents={irpfTrimestre} />
          </div>
        </section>

        <section className="cuentas-hoja gastos-hoja" aria-label="Gastos">
          <div className="movs-buscar">
            <input
              className="input input-search"
              placeholder="Buscar en todos los gastos"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              aria-label="Buscar en todos los gastos"
              enterKeyHint="search"
            />
          </div>
          {categoriasVistas.length > 1 && (
            <div className="movs-tipos gastos-tipos" role="group" aria-label="Categoría">
              <button type="button" className="chip" aria-pressed={!categoria} onClick={() => setCategoria('')}>
                Todas
              </button>
              {categoriasVistas.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="chip"
                  aria-pressed={categoria === c.id}
                  onClick={() => setCategoria(categoria === c.id ? '' : c.id)}
                >
                  {c.nombre}
                </button>
              ))}
            </div>
          )}

          {lista.length === 0 ? (
            <div className="cuentas-vacio">
              <strong>
                {buscando
                  ? 'Ningún gasto coincide'
                  : gastos.length === 0
                    ? 'Aún no has registrado gastos del negocio'
                    : `No hay gastos en el ${corto}`}
              </strong>
              {gastos.length === 0 && (
                <>
                  <span>
                    Apunta cada factura o ticket del negocio: Neto separa el IVA que recuperas y lo que cuenta como
                    gasto en el IRPF.
                  </span>
                  <button className="btn btn-primary" onClick={() => setForm({})}>
                    <Icon name="mas" size={16} />
                    Registrar el primero
                  </button>
                </>
              )}
            </div>
          ) : (
            [...meses.entries()].map(([k, gs]) => (
              <section key={k} className="recur-seccion" aria-label={monthLabel(k)}>
                <h2 className="recur-grupo">
                  <span>
                    {monthLabel(k, k.slice(0, 4) !== hoy.slice(0, 4)).replace(/^./, (c) => c.toUpperCase())}{' '}
                    <small>{gs.length}</small>
                  </span>
                  <Cifra className="recur-grupo-cifra" cents={-gs.reduce((n, g) => n + cifrasGasto(g).total, 0)} />
                </h2>
                <div className="gastos-filas">
                  {gs.map((g) => {
                    const c = categoriaGasto(g.categoria);
                    const d = deducibleDe(g);
                    return (
                      <button key={g.id} type="button" className="gasto-fila" onClick={() => setForm({ gasto: g })}>
                        <span className="gasto-fila-icono" aria-hidden="true">
                          <Icon name={c.icono} size={18} />
                        </span>
                        <span className="gasto-fila-texto">
                          <b>{g.proveedor}</b>
                          <small>
                            {shortDate(g.fecha, hoy)} · {g.concepto || c.nombre}
                          </small>
                        </span>
                        <span className="gasto-fila-cifras">
                          <Cifra className="gasto-fila-cifra" cents={-cifrasGasto(g).total} />
                          <small className={d.no ? 'gasto-no' : undefined}>{d.texto}</small>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))
          )}

          <div className="recur-acciones">
            <button
              type="button"
              className="metas-asignar"
              onClick={() => void exportar()}
              disabled={paraExportar.length === 0}
            >
              <Icon name="descargar" size={18} />
              <span>Exportar el {corto} (CSV)</span>
              <Icon name="derecha" size={16} />
            </button>
          </div>
          {perfil.cuotaMensual > 0 && (
            <p className="gastos-cuota">
              En el IRPF también cuenta tu cuota de autónomos: {formatMoney(perfil.cuotaMensual)} al mes.
            </p>
          )}
        </section>
        {form && <GastoNegocioForm gasto={form.gasto} onClose={() => setForm(null)} />}
      </>
    );
  }

  return (
    <>
      <PageHeader
        titulo="Gastos"
        subtitulo="Las facturas y tickets de tu negocio, con lo que puedes deducir de cada uno."
        acciones={
          <>
            <button
              className="btn btn-secondary"
              onClick={() => void exportar()}
              disabled={paraExportar.length === 0}
              title={paraExportar.length === 0 ? 'No hay gastos en este trimestre' : undefined}
            >
              <Icon name="descargar" size={16} />
              Exportar
            </button>
            <button className="btn btn-primary" onClick={() => setForm({})}>
              <Icon name="mas" size={16} />
              Registrar gasto
            </button>
          </>
        }
      />

      <div className="toolbar">
        {!buscando && (
          <div className="month-nav">
            <button
              className="btn btn-ghost btn-icon"
              onClick={() => setTrimestre(moverTrimestre(trimestre, -1))}
              aria-label="Trimestre anterior"
            >
              <Icon name="izquierda" size={18} />
            </button>
            <span className="label">{nombreTrimestre(trimestre).replace(/^./, (c) => c.toUpperCase())}</span>
            <button
              className="btn btn-ghost btn-icon"
              onClick={() => setTrimestre(moverTrimestre(trimestre, 1))}
              aria-label="Trimestre siguiente"
            >
              <Icon name="derecha" size={18} />
            </button>
          </div>
        )}
        <select
          className="select"
          value={categoria}
          onChange={(e) => setCategoria(e.target.value)}
          aria-label="Categoría"
        >
          <option value="">Todas las categorías</option>
          {CATEGORIAS_GASTO.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
        <input
          className="input input-search"
          placeholder="Buscar"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          aria-label="Buscar en todos los gastos"
        />
      </div>

      {gastos.length > 0 && (
        <section className="recurring-summary invoice-summary" aria-label="Resumen de gastos">
          <div>
            <span className="summary-icon">
              <Icon name="gastos" size={20} />
            </span>
            <span>Gastado en el trimestre</span>
            <strong>{formatMoney(resumen.total)}</strong>
            <small>{contar(resumen.gastos, 'gasto', 'gastos')} · con IVA</small>
          </div>
          <div>
            <span className="summary-icon">
              <Icon name="impuestos" size={20} />
            </span>
            <span>IVA que puedes deducir</span>
            <strong>{formatMoney(resumen.ivaDeducible)}</strong>
            <small>Se resta del IVA que cobras en el 303.</small>
          </div>
          <div>
            <span className="summary-icon">
              <Icon name="cuentas" size={20} />
            </span>
            <span>Gasto deducible en el IRPF</span>
            <strong>{formatMoney(irpfTrimestre)}</strong>
            <small>
              {perfil.cuotaMensual > 0
                ? `Más tu cuota de autónomos, ${formatMoney(perfil.cuotaMensual)} al mes.`
                : 'Baja el beneficio por el que pagas IRPF.'}
            </small>
          </div>
        </section>
      )}

      <div className="card invoice-list-card">
        {lista.length === 0 ? (
          <div className="empty">
            <div className="empty-title">
              {buscando
                ? 'Ningún gasto coincide con la búsqueda'
                : gastos.length === 0
                  ? 'Aún no has registrado gastos del negocio'
                  : categoria
                    ? 'No hay gastos de esta categoría en este trimestre'
                    : 'No hay gastos en este trimestre'}
            </div>
            {gastos.length === 0 && (
              <>
                <div>
                  Apunta cada factura o ticket del negocio: Neto separa el IVA que recuperas y lo que cuenta como gasto
                  en el IRPF.
                </div>
                <button className="btn btn-primary" onClick={() => setForm({})}>
                  <Icon name="mas" size={16} />
                  Registrar el primero
                </button>
              </>
            )}
          </div>
        ) : (
          <ul className="invoice-list">
            {lista.map((g) => (
              <FilaGasto key={g.id} g={g} hoy={hoy} abrir={() => setForm({ gasto: g })} />
            ))}
          </ul>
        )}
      </div>

      {form && <GastoNegocioForm gasto={form.gasto} onClose={() => setForm(null)} />}
    </>
  );
}
