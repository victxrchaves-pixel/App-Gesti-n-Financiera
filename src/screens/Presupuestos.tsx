import { useCategoriasEspacio } from '../ui/Espacio';
import { useEffect } from 'react';
import { BudgetReview } from '../ui/BudgetReview';
import { type CSSProperties } from 'react';
import { ColorPicker } from '../ui/ColorPicker';
import { useRef, useState } from 'react';
import { useCuentas, useMovimientos, usePresupuestos } from '../db/hooks';
import type { Categoria, Movimiento, Presupuesto } from '../db/types';
import { asegurarPlanMes, borrarPresupuesto, copiarPresupuestos, guardarPresupuesto } from '../db/budgets';
import { clavePresupuesto, estadoPresupuesto, gastosPresupuesto, mesValido, resumenPresupuestos } from '../lib/budgets';
import { aspectoPresupuesto, subcategoriaDe, subcategoriasDe } from '../lib/subcategorias';
import { addMonths, monthKey, monthLabel, todayISO } from '../lib/dates';
import { formatMoney } from '../lib/money';
import { colorCategoria, config } from '../config/neto.config';
import { PageHeader } from '../layout/Shell';
import { AmountInput, useAmountField } from '../ui/AmountInput';
import { Icon } from '../ui/Icon';
import { PlanPorcentajes } from '../ui/PlanPorcentajes';
import { iconoCategoria } from '../lib/iconos';
import { CategoryIcon } from '../ui/CategoryIcon';
import { Modal, useConfirm, useToast } from '../ui/Modal';
import { GoalPlans } from '../ui/GoalPlans';
import { Progress } from '../ui/Progress';
import { db } from '../db/db';
import { crearCategoria } from '../db/repo';
import { MovimientoForm } from '../ui/MovimientoForm';
import { MovimientoRow } from '../ui/MovimientoRow';
import { contar } from '../lib/plural';
import { RuedaPresupuestos } from '../ui/RuedaPresupuestos';
import { Cifra, TextoCifra } from '../ui/Panel';

function Formulario({
  mes,
  categorias,
  actual,
  inicialCategoria,
  inicialSubcategoria,
  existentes,
  cerrar,
}: {
  mes: string;
  categorias: Categoria[];
  actual?: Presupuesto;
  inicialCategoria?: string;
  inicialSubcategoria?: string;
  existentes: Presupuesto[];
  cerrar: () => void;
}) {
  const [categoriaId, setCategoriaId] = useState(actual?.categoriaId ?? inicialCategoria ?? categorias[0]?.id ?? '');
  const [subcategoriaId, setSubcategoriaId] = useState(actual?.subcategoriaId ?? inicialSubcategoria ?? '');
  const categoria = categorias.find((c) => c.id === categoriaId);
  const subcategorias = subcategoriasDe(categoria);
  const ocupado = (sub: string) =>
    existentes.some((p) => p.id !== actual?.id && p.categoriaId === categoriaId && (p.subcategoriaId ?? '') === sub);
  const importe = useAmountField(actual?.limite);
  const [nueva, setNueva] = useState('');
  const [color, setColor] = useState<string | null>(actual?.color ?? null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const confirmar = useConfirm();
  const avisar = useToast();
  return (
    <Modal titulo={actual ? 'Editar presupuesto' : 'Nuevo presupuesto'} onClose={cerrar}>
      <form
        className="modal-body"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          setError('');
          try {
            await db.transaction('rw', db.categorias, db.presupuestos, db.planesMes, async () => {
              let id = categoriaId;
              if (id === '__new') {
                if (!nueva.trim()) throw new Error('Escribe el nombre de la categoría.');
                const existente = (await db.categorias.toArray()).find(
                  (c) => c.tipo === 'gasto' && c.nombre.toLowerCase() === nueva.trim().toLowerCase(),
                );
                id = existente?.id ?? (await crearCategoria(nueva.trim(), 'gasto', '#707070'));
              }
              await asegurarPlanMes(mes);
              await guardarPresupuesto(
                {
                  mes,
                  categoriaId: id,
                  subcategoriaId: id === categoriaId && subcategoriaId ? subcategoriaId : undefined,
                  limite: importe.cents ?? 0,
                  color,
                },
                actual?.id,
              );
            });
            avisar('Presupuesto guardado');
            cerrar();
          } catch (e) {
            setError(e instanceof Error ? e.message : 'No se pudo guardar.');
          } finally {
            setBusy(false);
          }
        }}
      >
        <p className="field-hint">Finanzas personales · {monthLabel(mes)}</p>
        <div className="field">
          <label className="field-label" htmlFor="budget-category">
            Categoría
          </label>
          <select
            id="budget-category"
            className="select"
            value={categoriaId}
            onChange={(e) => {
              setCategoriaId(e.target.value);
              setSubcategoriaId('');
            }}
            required
            data-autofocus
          >
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
            <option value="__new">Otra categoría…</option>
          </select>
        </div>
        {subcategorias.length > 0 && (
          <div className="field">
            <label className="field-label" htmlFor="budget-subcategory">
              Subcategoría <span className="field-optional">(opcional)</span>
            </label>
            <select
              id="budget-subcategory"
              className="select"
              value={subcategoriaId}
              onChange={(e) => setSubcategoriaId(e.target.value)}
            >
              <option value="" disabled={ocupado('')}>
                Toda la categoría{ocupado('') ? ' (ya tiene límite)' : ''}
              </option>
              {subcategorias.map((sub) => (
                <option key={sub.id} value={sub.id} disabled={ocupado(sub.id)}>
                  {sub.nombre}
                  {ocupado(sub.id) ? ' (ya tiene límite)' : ''}
                </option>
              ))}
            </select>
            {subcategoriaId && (
              <span className="field-hint">
                Solo cuentan los gastos de {subcategoriaDe(categoria, subcategoriaId)?.nombre}. Si {categoria?.nombre}{' '}
                también tiene límite, este va dentro de él y no se suma dos veces.
              </span>
            )}
          </div>
        )}
        {categoriaId === '__new' && (
          <div className="field">
            <label className="field-label" htmlFor="budget-new">
              Nombre de la categoría
            </label>
            <input
              id="budget-new"
              className="input"
              value={nueva}
              onChange={(e) => setNueva(e.target.value)}
              maxLength={40}
              required
            />
          </div>
        )}
        <div className="field">
          <label className="field-label" htmlFor="budget-limit">
            Límite mensual
          </label>
          <AmountInput id="budget-limit" texto={importe.texto} onChange={importe.setTexto} grande />
          <span className="field-hint">
            Este límite se repetirá el mes siguiente. Podrás ajustarlo cuando lo necesites.
          </span>
        </div>
        <ColorPicker
          etiqueta="Color del presupuesto"
          valor={color ?? categorias.find((c) => c.id === categoriaId)?.color ?? '#707070'}
          onChange={setColor}
          restablecer={() => setColor(null)}
          textoRestablecer="Usar color de categoría"
        />
        <p className="field-hint">
          Los gastos de esta categoría se suman automáticamente desde Movimientos. Crear un presupuesto no mueve dinero.
        </p>
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <div className="modal-footer">
          {actual && (
            <button
              type="button"
              className="btn btn-ghost left"
              disabled={busy}
              onClick={async () => {
                if (
                  !(await confirmar({
                    titulo: 'Eliminar presupuesto',
                    mensaje:
                      'Se eliminará este límite y dejará de repetirse desde este mes. Tus movimientos y los meses anteriores se conservarán.',
                    confirmar: 'Eliminar',
                    peligro: true,
                  }))
                )
                  return;
                setBusy(true);
                try {
                  await borrarPresupuesto(actual.id);
                  avisar('Presupuesto eliminado');
                  cerrar();
                } catch {
                  setError('No se pudo eliminar.');
                } finally {
                  setBusy(false);
                }
              }}
            >
              Eliminar
            </button>
          )}
          <button className="btn btn-ghost" type="button" onClick={cerrar}>
            Cancelar
          </button>
          <button className="btn btn-primary" disabled={busy}>
            {busy ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function PlanMes({ mes }: { mes: string }) {
  const categorias = useCategoriasEspacio();
  const cuentas = useCuentas();
  const movimientos = useMovimientos();
  const presupuestos = usePresupuestos(mes).filter((p) => p.mes === mes);
  const anterior = addMonths(mes, -1);
  const previos = usePresupuestos(anterior).filter((p) => p.mes === anterior);
  const [form, setForm] = useState<{ actual?: Presupuesto; categoriaId?: string; subcategoriaId?: string } | null>(
    null,
  );
  const [porPorcentajes, setPorPorcentajes] = useState(false);
  const [detalle, setDetalle] = useState<string | null>(null);
  const [movimiento, setMovimiento] = useState<{ actual?: Movimiento } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const confirmar = useConfirm();
  const avisar = useToast();
  useEffect(() => {
    void asegurarPlanMes(mes).catch((e) =>
      setError(e instanceof Error ? e.message : 'No se pudo repetir el presupuesto.'),
    );
  }, [mes]);
  const hoy = todayISO();
  const gastos = gastosPresupuesto(movimientos, cuentas, mes, hoy);
  const resumen = resumenPresupuestos(presupuestos, gastos);
  const mapa = new Map(categorias.map((c) => [c.id, c]));
  const mapaCuentas = new Map(cuentas.map((c) => [c.id, c]));
  const conLimite = new Set(presupuestos.filter((p) => !p.subcategoriaId).map((p) => p.categoriaId));
  const disponibles = categorias.filter((c) => c.tipo === 'gasto' && !conLimite.has(c.id));
  // Todas: una categoría con límite aún admite límites para sus subcategorías.
  const categoriasForm = categorias.filter(
    (c) =>
      c.tipo === 'gasto' && (c.id === form?.actual?.categoriaId || !conLimite.has(c.id) || subcategoriasDe(c).length),
  );
  const primera = form?.categoriaId ?? disponibles[0]?.id;
  if (primera) categoriasForm.sort((a, b) => Number(b.id === primera) - Number(a.id === primera));
  const cubiertos = new Set(presupuestos.map(clavePresupuesto));
  const avisos = [...resumen.filas, ...resumen.subfilas].filter(
    (p) => (p.gastado / p.limite) * 100 >= config.presupuestos.avisoPorcentaje,
  );
  const sinLimite = new Map<string, number>();
  for (const g of gastos)
    if (
      !g.categoriaId ||
      (!conLimite.has(g.categoriaId) && !(g.subcategoriaId && cubiertos.has(`${g.categoriaId}|${g.subcategoriaId}`)))
    )
      sinLimite.set(g.categoriaId ?? '', (sinLimite.get(g.categoriaId ?? '') ?? 0) + g.importe);
  // El detalle es de una categoría («id») o de una subcategoría («id|sub»).
  const [detalleCat, detalleSub] = (detalle ?? '').split('|');
  const movimientosDetalle = gastos
    .filter((g) => (g.categoriaId ?? '') === detalleCat && (!detalleSub || g.subcategoriaId === detalleSub))
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
  const nombreDetalle = detalleSub
    ? (subcategoriaDe(mapa.get(detalleCat), detalleSub)?.nombre ?? 'Subcategoría')
    : (mapa.get(detalleCat)?.nombre ?? 'Sin categoría');
  const ordenadas = [...resumen.filas].sort(
    (a, b) => (mapa.get(a.categoriaId)?.orden ?? 0) - (mapa.get(b.categoriaId)?.orden ?? 0),
  );
  const rueda = presupuestos.length > 0 && (
    <RuedaPresupuestos
      porciones={ordenadas.map((p) => {
        const cat = mapa.get(p.categoriaId);
        const { nombre, icono } = aspectoPresupuesto(p, cat);
        return {
          id: p.id,
          categoriaId: clavePresupuesto(p),
          nombre,
          icono,
          color: colorCategoria(p.color ?? cat?.color),
          gastado: p.gastado,
          limite: p.limite,
        };
      })}
      onElegir={setDetalle}
    />
  );
  const pctTotal = resumen.limite ? Math.round((resumen.gastado / resumen.limite) * 100) : 0;
  return (
    <div className="stack">
      <BudgetReview mes={mes} />
      {/* En el móvil todo va en una columna; en el ordenador, el resumen a la izquierda y los sobres a la derecha. */}
      <div className="presu-escena">
        <div className="presu-lado">
          {presupuestos.length > 0 && (
            <section className="presu-total" aria-label="Resumen del plan">
              <span className="presu-total-label">
                {resumen.restante < 0 ? 'Te has pasado en' : 'Te queda por gastar'}
              </span>
              <strong className="presu-total-cifra">
                <Cifra cents={Math.abs(resumen.restante)} />
              </strong>
              <span className="presu-total-nota">
                de {formatMoney(resumen.limite)} · {pctTotal} % usado · {contar(presupuestos.length, 'sobre', 'sobres')}
              </span>
            </section>
          )}
          {rueda}
          <div className="budget-actions">
            <span className="field-hint">Tus límites se repiten cada mes. Puedes ajustarlos cuando quieras.</span>
            <div>
              {/* Solo aparece cuando hay algo que copiar: un botón apagado parecía roto. */}
              {previos.some((p) => !cubiertos.has(clavePresupuesto(p))) && (
                <button
                  className="btn btn-secondary"
                  disabled={busy}
                  onClick={async () => {
                    if (
                      !(await confirmar({
                        titulo: 'Copiar presupuestos',
                        mensaje: `Se añadirán a ${monthLabel(mes)} los límites de ${monthLabel(anterior)} que todavía no existan. Se conservarán los límites actuales y no se copiarán movimientos.`,
                        confirmar: 'Copiar límites',
                      }))
                    )
                      return;
                    setBusy(true);
                    setError('');
                    try {
                      const n = await copiarPresupuestos(anterior, mes);
                      avisar(contar(n, 'presupuesto copiado', 'presupuestos copiados'));
                    } catch (e) {
                      setError(e instanceof Error ? e.message : 'No se pudo copiar.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Copiar mes anterior
                </button>
              )}
              <button className="btn btn-secondary" onClick={() => setPorPorcentajes(true)}>
                <Icon name="intereses" size={16} />
                Según mis ingresos
              </button>
              <button className="btn btn-primary" onClick={() => setForm({})}>
                <Icon name="mas" size={16} />
                Nuevo presupuesto
              </button>
            </div>
          </div>
          {error && (
            <div className="finance-notice" role="alert">
              {error}
            </div>
          )}
          <div className="plan-overview" hidden={presupuestos.length > 0}>
            <div>
              <span className="eyebrow">Tu plan para gastar</span>
              <strong>{formatMoney(resumen.limite)}</strong>
              <span>
                {presupuestos.length} {presupuestos.length === 1 ? 'sobre' : 'sobres'} · {formatMoney(resumen.gastado)}{' '}
                utilizados
              </span>
            </div>
            <div className="plan-free">
              <span>{resumen.restante < 0 ? 'Exceso' : 'Queda por gastar'}</span>
              <b>{formatMoney(Math.abs(resumen.restante))}</b>
            </div>
            <Progress valor={resumen.gastado} total={resumen.limite} etiqueta="Consumo total del plan" />
          </div>
        </div>
        <div className="presu-cuerpo">
          <div className="budget-workspace budget-with-goals">
            <div className="stack budget-main-column">
              {avisos.length > 0 && (
                <div className="finance-notice" role="status">
                  <strong>
                    {avisos.length} {avisos.length === 1 ? 'categoría necesita' : 'categorías necesitan'} atención.
                  </strong>{' '}
                  {avisos
                    .map(
                      (p) =>
                        `${aspectoPresupuesto(p, mapa.get(p.categoriaId)).nombre}: ${estadoPresupuesto(p.gastado, p.limite).toLowerCase()}`,
                    )
                    .join(' · ')}
                  .
                </div>
              )}
              {!presupuestos.length ? (
                <>
                  <section className="card plan-auto-cta">
                    <span className="plan-auto-icon">
                      <Icon name="intereses" size={22} />
                    </span>
                    <div>
                      <h2 className="card-title">¿No sabes por dónde empezar?</h2>
                      <p className="field-hint">
                        Dinos cuánto ingresas al mes y Neto reparte un límite para cada categoría por porcentajes. Luego
                        puedes ajustarlo todo.
                      </p>
                    </div>
                    <button className="btn btn-secondary" onClick={() => setPorPorcentajes(true)}>
                      Crear según mis ingresos
                    </button>
                  </section>
                  <div className="plan-get-started">
                    <h2 className="card-title">O escoge tus sobres uno a uno</h2>
                    <p className="field-hint">
                      Ya tienes propuestas debajo: elige las que quieras usar y ajusta su límite.
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <section>
                    <div className="card-header">
                      <h2 className="card-title">Tus límites por categoría</h2>
                      <span className="field-hint">Aviso a partir del {config.presupuestos.avisoPorcentaje} %</span>
                    </div>
                    <div className="presu-pila">
                      {resumen.filas
                        .sort((a, b) => (mapa.get(a.categoriaId)?.orden ?? 0) - (mapa.get(b.categoriaId)?.orden ?? 0))
                        .map((p) => {
                          const cat = mapa.get(p.categoriaId);
                          const { nombre, icono, deCategoria } = aspectoPresupuesto(p, cat);
                          const restante = p.limite - p.gastado;
                          const pct = (p.gastado / p.limite) * 100;
                          return (
                            <button
                              type="button"
                              className="presu-ficha"
                              key={p.id}
                              style={{ '--ficha': colorCategoria(p.color ?? cat?.color) } as CSSProperties}
                              onClick={() => setDetalle(clavePresupuesto(p))}
                              aria-label={`${nombre}${deCategoria ? ` (${deCategoria})` : ''}: ${restante < 0 ? `${formatMoney(-restante)} por encima del límite` : `quedan ${formatMoney(restante)} de ${formatMoney(p.limite)}`}. Ver gastos`}
                            >
                              <span className="presu-ficha-icono" aria-hidden="true">
                                <Icon name={icono} size={17} stroke={2} />
                              </span>
                              <span className="presu-ficha-etiqueta">
                                {/* Los límites de subcategoría van dentro del detalle de su categoría; solo sale
                                    aquí uno cuya categoría no tiene límite, y se nombra con ella. */}
                                {deCategoria ? `${deCategoria} · ` : ''}
                                {estadoPresupuesto(p.gastado, p.limite)}
                              </span>
                              <span className="presu-ficha-fila">
                                <span className="presu-ficha-nombre">{nombre}</span>
                                <TextoCifra className="presu-ficha-cifra" texto={formatMoney(restante)} />
                              </span>
                              {/* Lo gastado frente al límite; la cifra grande es lo que queda. */}
                              <span
                                className={`presu-ficha-barra${restante < 0 ? ' superada' : ''}`}
                                aria-hidden="true"
                              >
                                <span style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
                              </span>
                              <span className="presu-ficha-pie">
                                <span>Llevas {formatMoney(Math.max(0, p.gastado))}</span>
                                <span>
                                  {pct.toLocaleString('es-ES', { maximumFractionDigits: 0 })} % de{' '}
                                  {formatMoney(p.limite)}
                                </span>
                              </span>
                            </button>
                          );
                        })}
                    </div>
                  </section>
                </>
              )}
              {sinLimite.size > 0 && (
                <section className="card">
                  <div className="card-header">
                    <div>
                      <h2 className="card-title">Gastos sin presupuesto</h2>
                      <div className="card-sub">No están incluidos en el disponible del plan.</div>
                    </div>
                    <strong>{formatMoney(resumen.sinPresupuesto)}</strong>
                  </div>
                  {[...sinLimite].map(([id, importe]) => (
                    <div className="budget-unplanned" key={id}>
                      <button className="btn btn-ghost budget-unplanned-name" onClick={() => setDetalle(id)}>
                        <CategoryIcon
                          icono={mapa.get(id) ? iconoCategoria(mapa.get(id)!) : 'otros'}
                          color={colorCategoria(mapa.get(id)?.color)}
                          size={32}
                        />
                        <span className="unplanned-label">{mapa.get(id)?.nombre ?? 'Sin categoría'}</span>
                      </button>
                      <strong>{formatMoney(importe)}</strong>
                      {disponibles.some((c) => c.id === id) && (
                        <button
                          className="btn btn-secondary btn-sm"
                          aria-label={`Asignar límite a ${mapa.get(id)?.nombre}`}
                          onClick={() => setForm({ categoriaId: id })}
                        >
                          Asignar límite
                        </button>
                      )}
                    </div>
                  ))}
                </section>
              )}
              <section className="budget-picks">
                <h2 className="card-title">Elige qué incluir en tu plan</h2>
                <p className="field-hint">Empieza por estas categorías. Tú decides el límite de cada una.</p>
                <div className="pick-list">
                  {disponibles.map((c) => (
                    <button
                      key={c.id}
                      className="plan-pick"
                      title={c.nombre}
                      onClick={() => setForm({ categoriaId: c.id })}
                    >
                      <Icon name={iconoCategoria(c)} />
                      <span>{c.nombre}</span>
                      <Icon name="mas" size={16} />
                    </button>
                  ))}
                  <button className="plan-pick" onClick={() => setForm({ categoriaId: '__new' })}>
                    <Icon name="mas" />
                    <span>Otra categoría</span>
                  </button>
                </div>
              </section>
            </div>
            <aside className="budget-goal-column" aria-label="Metas de ahorro">
              <GoalPlans mes={mes} />
            </aside>
          </div>
        </div>
      </div>
      <p className="field-hint">
        Se cuentan los gastos de tus cuentas personales, incluido el historial de cuentas eliminadas, con fecha hasta
        hoy dentro del mes seleccionado. Las transferencias y los gastos del negocio quedan fuera. Una suscripción
        cuenta cuando confirmas su pago en Recurrentes. Los avisos se muestran dentro de la app.
      </p>
      {porPorcentajes && <PlanPorcentajes mes={mes} onClose={() => setPorPorcentajes(false)} />}
      {form && (
        <Formulario
          mes={mes}
          existentes={presupuestos}
          inicialSubcategoria={form.subcategoriaId}
          inicialCategoria={form.categoriaId ?? disponibles[0]?.id}
          categorias={categoriasForm}
          actual={form.actual}
          cerrar={() => setForm(null)}
        />
      )}
      {detalle !== null && (
        <Modal titulo={`Gastos de ${nombreDetalle}`} onClose={() => setDetalle(null)}>
          <div className="modal-body">
            <p className="field-hint">
              {monthLabel(mes)} · {formatMoney(movimientosDetalle.reduce((s, m) => s + m.importe, 0))}
            </p>
            {!detalleSub && resumen.subfilas.some((x) => x.categoriaId === detalleCat) && (
              <section className="presu-subs" aria-label="Límites de sus subcategorías">
                {resumen.subfilas
                  .filter((x) => x.categoriaId === detalleCat)
                  .map((x) => {
                    const cat = mapa.get(x.categoriaId);
                    const { nombre, icono } = aspectoPresupuesto(x, cat);
                    const color = colorCategoria(x.color ?? cat?.color);
                    const restante = x.limite - x.gastado;
                    return (
                      <button
                        type="button"
                        className="presu-sub"
                        key={x.id}
                        onClick={() => setDetalle(clavePresupuesto(x))}
                        aria-label={`${nombre}: ${restante < 0 ? `${formatMoney(-restante)} por encima del límite` : `quedan ${formatMoney(restante)} de ${formatMoney(x.limite)}`}. Ver gastos`}
                      >
                        <CategoryIcon icono={icono} color={color} size={32} />
                        <span className="presu-sub-main">
                          <span className="presu-sub-fila">
                            <b>{nombre}</b>
                            <span className={restante < 0 ? 'expense-text' : 'muted'}>
                              {formatMoney(x.gastado)} de {formatMoney(x.limite)}
                            </span>
                          </span>
                          <Progress valor={x.gastado} total={x.limite} etiqueta={`Límite de ${nombre}`} color={color} />
                        </span>
                      </button>
                    );
                  })}
              </section>
            )}
            {movimientosDetalle.length ? (
              <div className="list">
                {movimientosDetalle.map((m) => (
                  <MovimientoRow
                    key={m.id}
                    m={m}
                    categorias={mapa}
                    cuentas={mapaCuentas}
                    onClick={() => {
                      setDetalle(null);
                      setMovimiento({ actual: movimientos.find((x) => x.id === m.id) ?? m });
                    }}
                  />
                ))}
              </div>
            ) : (
              <div className="empty">Todavía no hay gastos en esta categoría este mes.</div>
            )}
            <div className="modal-footer">
              {(() => {
                const actual = presupuestos.find((p) => clavePresupuesto(p) === detalle);
                const libres = detalleSub
                  ? []
                  : subcategoriasDe(mapa.get(detalleCat)).filter((x) => !cubiertos.has(`${detalleCat}|${x.id}`));
                return (
                  <>
                    {libres.length > 0 && (
                      <button
                        className="btn btn-ghost"
                        onClick={() => {
                          setDetalle(null);
                          setForm({ categoriaId: detalleCat, subcategoriaId: libres[0].id });
                        }}
                      >
                        Límite de subcategoría
                      </button>
                    )}
                    {actual && (
                      <button
                        className="btn btn-secondary"
                        onClick={() => {
                          setDetalle(null);
                          setForm({ actual });
                        }}
                      >
                        Editar límite
                      </button>
                    )}
                  </>
                );
              })()}
              <button className="btn btn-secondary" onClick={() => setDetalle(null)}>
                Cerrar
              </button>
            </div>
          </div>
        </Modal>
      )}
      {movimiento && <MovimientoForm movimiento={movimiento.actual} onClose={() => setMovimiento(null)} />}
    </div>
  );
}

export function Presupuestos() {
  const [mes, setMes] = useState(monthKey(todayISO()));
  const selectorMes = useRef<HTMLInputElement>(null);
  const etiquetaMes = monthLabel(mes).replace(/^./, (c) => c.toUpperCase());
  return (
    <>
      <PageHeader titulo="Presupuestos" subtitulo="Haz espacio para lo que importa." />
      <div className="toolbar budget-toolbar">
        <div className="month-nav">
          <button
            className="btn btn-ghost btn-icon"
            disabled={mes <= '1900-01'}
            onClick={() => setMes(addMonths(mes, -1))}
            aria-label="Mes anterior"
          >
            <Icon name="izquierda" size={18} />
          </button>
          <label className="sr-only" htmlFor="budget-month">
            Mes del presupuesto
          </label>
          {/* El campo de mes del navegador escribe el mes en el idioma del sistema («November»),
              así que se muestra el nombre en castellano y el campo solo abre el calendario. */}
          <button
            type="button"
            className="btn btn-ghost month-label"
            onClick={() => {
              const campo = selectorMes.current;
              try {
                campo?.showPicker();
              } catch {
                campo?.focus();
              }
            }}
            title="Elegir otro mes"
          >
            {etiquetaMes}
            <Icon name="calendario" size={16} />
          </button>
          <input
            ref={selectorMes}
            id="budget-month"
            className="month-input-oculto"
            type="month"
            tabIndex={-1}
            value={mes}
            min="1900-01"
            max="9999-12"
            onChange={(e) => {
              if (mesValido(e.target.value) && e.target.value >= '1900-01') setMes(e.target.value);
            }}
          />
          <button
            className="btn btn-ghost btn-icon"
            disabled={mes >= '9999-12'}
            onClick={() => setMes(addMonths(mes, 1))}
            aria-label="Mes siguiente"
          >
            <Icon name="derecha" size={18} />
          </button>
        </div>
        {mes !== monthKey(todayISO()) && (
          <button className="btn btn-ghost" onClick={() => setMes(monthKey(todayISO()))}>
            Volver a este mes
          </button>
        )}
      </div>
      <PlanMes key={mes} mes={mes} />
    </>
  );
}
