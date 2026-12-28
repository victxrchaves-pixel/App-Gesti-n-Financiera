import { AvisoNegocio } from '../ui/AvisoNegocio';
import { AvailableDetails, HomeRecurring, BackupReminder } from '../ui/HomeFinance';
import { BudgetReview } from '../ui/BudgetReview';
import { HomeBudgets } from '../ui/HomeBudgets';
import { useMemo, useState, type CSSProperties } from 'react';
import { colorCategoria, config } from '../config/neto.config';
import { useAjustes, useCuentas, useMapaCategorias, useMovimientos, useHoy } from '../db/hooks';
import { patrimonio, dineroDisponible, esRepartoInterno, saldosPorCuenta } from '../lib/balances';
import { greeting, longDate, monthKey, monthLabel } from '../lib/dates';
import { formatMoney } from '../lib/money';
import { accesoRapido, ordenWidgets } from '../lib/personalizar';
import { gastoPorCategoria, ordenarMovimientos, resumenMes } from '../lib/stats';
import { PageHeader } from '../layout/Shell';
import { Donut, type Porcion } from '../ui/Donut';
import { Icon } from '../ui/Icon';
import { AccionesRedondas, Cifra, ImporteGrande, TarjetaLista } from '../ui/Panel';
import { MovimientoForm } from '../ui/MovimientoForm';
import { MovimientoRow } from '../ui/MovimientoRow';
import { useEsMovil } from '../ui/hoja';
import type { IconName } from '../ui/Icon';
import type { Movimiento, TipoMovimiento } from '../db/types';

export function Inicio() {
  const ajustes = useAjustes();
  const cuentas = useCuentas();
  const movimientos = useMovimientos();
  const categorias = useMapaCategorias();
  const [form, setForm] = useState<{ movimiento?: Movimiento; tipo?: TipoMovimiento } | null>(null);

  const hoy = useHoy();
  const [verDisponible, setVerDisponible] = useState(false);
  const esMovil = useEsMovil();
  const [filtro, setFiltro] = useState<'todos' | 'gasto' | 'ingreso'>('todos');
  const mes = monthKey(hoy);
  const ahora = new Date();

  const resumen = useMemo(() => resumenMes(movimientos, cuentas, mes), [movimientos, cuentas, mes]);
  const disponible = dineroDisponible(cuentas, movimientos);
  const total = useMemo(() => patrimonio(cuentas, movimientos, 'personal'), [cuentas, movimientos]);
  const mapaCuentas = useMemo(() => new Map(cuentas.map((c) => [c.id, c])), [cuentas]);
  const recientes = useMemo(
    () =>
      ordenarMovimientos(
        movimientos.filter(
          (m) =>
            m.fecha <= hoy && mapaCuentas.get(m.cuentaId)?.ambito === 'personal' && !esRepartoInterno(m, mapaCuentas),
        ),
      ).slice(0, config.inicio.ultimosMovimientos),
    [movimientos, mapaCuentas, hoy],
  );

  const porciones = useMemo<Porcion[]>(() => {
    const lista = gastoPorCategoria(movimientos, cuentas, mes).filter((p) => p.importe > 0);
    const max = config.inicio.maxCategoriasDona;
    const visibles = lista.length > max ? lista.slice(0, max - 1) : lista;
    const resto = lista.slice(visibles.length).reduce((s, x) => s + x.importe, 0);
    const out: Porcion[] = visibles.map((x) => {
      const c = x.categoriaId ? categorias.get(x.categoriaId) : undefined;
      return {
        id: x.categoriaId ?? 'sin',
        nombre: c?.nombre ?? 'Sin categoría',
        color: colorCategoria(c?.color),
        importe: x.importe,
      };
    });
    if (resto > 0) out.push({ id: 'resto', nombre: 'Resto', color: config.colorOtros, importe: resto });
    return out;
  }, [movimientos, cuentas, mes, categorias]);

  const creditos = gastoPorCategoria(movimientos, cuentas, mes).filter((p) => p.importe < 0);
  const cuentasPersonales = cuentas.filter(
    (c) => c.ambito === 'personal' && !c.eliminada && !c.archivada && !c.cuentaPadreId,
  );
  // Las cuentas que forman el patrimonio, de más a menos saldo, para la tarjeta de Inicio.
  const saldos = saldosPorCuenta(cuentas, movimientos);
  const cuentasOrdenadas = [...cuentasPersonales].sort((a, b) => (saldos.get(b.id) ?? 0) - (saldos.get(a.id) ?? 0));
  const positivo = cuentasOrdenadas.reduce((t, c) => t + Math.max(0, saldos.get(c.id) ?? 0), 0);
  const nombre = ajustes?.nombre ? `, ${ajustes.nombre}` : '';
  const fechaTexto = longDate(hoy);

  const acceso = accesoRapido(ajustes?.perfil);
  const nombreCuenta = (t: string) => config.tiposCuenta.find((x) => x.id === t)?.nombre ?? t;

  if (cuentasPersonales.length === 0)
    return (
      <>
        <PageHeader
          titulo={`${greeting(ahora.getHours())}${nombre}`}
          subtitulo={fechaTexto.charAt(0).toUpperCase() + fechaTexto.slice(1)}
        />
        <AvisoNegocio />
        <div className="card">
          <div className="empty">
            <div className="empty-title">Empieza creando tu primera cuenta</div>
            <div>Añade tu cuenta del banco, tu efectivo o tus ahorros con el saldo que tienen hoy.</div>
            <a className="btn btn-primary" href="#/cuentas">
              Ir a Cuentas
            </a>
          </div>
        </div>
      </>
    );

  const acciones = [
    { icono: 'gasto', texto: 'Gasto', onClick: () => setForm({ tipo: 'gasto' }) },
    { icono: 'ingreso', texto: 'Ingreso', onClick: () => setForm({ tipo: 'ingreso' }) },
    { icono: 'transferencia', texto: 'Mover', onClick: () => setForm({ tipo: 'transferencia' }) },
    { icono: acceso.icono, texto: acceso.texto, href: acceso.href },
  ] as const;

  if (esMovil) {
    // Móvil: una hoja blanca arriba, la banda negra con las acciones y la hoja de movimientos encima.
    const fichas: { id: string; icono: IconName; texto: string; cents: number; href?: string; onClick?: () => void }[] =
      ordenWidgets(ajustes?.perfil).map((w) =>
        w === 'disponible'
          ? {
              id: w,
              icono: 'cuentas',
              texto: 'Disponible',
              cents: disponible.disponible,
              onClick: () => setVerDisponible(true),
            }
          : w === 'gastado'
            ? {
                id: w,
                icono: 'gastos',
                texto: `Gastado en ${monthLabel(mes, false)}`,
                cents: resumen.gastos,
                href: '#/movimientos',
              }
            : w === 'ahorro'
              ? { id: w, icono: 'metas', texto: 'Ahorro', cents: disponible.ahorro, href: '#/metas' }
              : { id: w, icono: 'informes', texto: 'Balance del mes', cents: resumen.neto, href: '#/informes' },
      );
    const lista = recientes.filter((m) => filtro === 'todos' || m.tipo === filtro);
    return (
      <>
        <h1 className="sr-only">Inicio</h1>
        <section className="inicio-cima" aria-label="Tu patrimonio">
          <AvisoNegocio />
          <div className="inicio-cima-fila">
            <span className="inicio-cima-label">
              {greeting(ahora.getHours())}
              {nombre}
            </span>
            <a className="inicio-pastilla" href="#/cuentas">
              {cuentasPersonales.length === 1 ? '1 cuenta' : `${cuentasPersonales.length} cuentas`}
              <Icon name="derecha" size={14} stroke={2.2} />
            </a>
          </div>
          <div className="neto-balance inicio-saldo">
            <ImporteGrande cents={total} ocultable />
          </div>
          <div className="inicio-fichas" role="list" aria-label="Resumen">
            {fichas.map((f) => {
              const dentro = (
                <>
                  <span className="inicio-ficha-cabeza">
                    <span className="inicio-ficha-icono" aria-hidden="true">
                      <Icon name={f.icono} size={16} stroke={2} />
                    </span>
                    {f.texto}
                  </span>
                  <Cifra className={`inicio-ficha-cifra${f.cents < 0 ? ' expense-text' : ''}`} cents={f.cents} />
                </>
              );
              return f.href ? (
                <a key={f.id} role="listitem" className="inicio-ficha" href={f.href}>
                  {dentro}
                </a>
              ) : (
                <button key={f.id} role="listitem" type="button" className="inicio-ficha" onClick={f.onClick}>
                  {dentro}
                </button>
              );
            })}
            <a role="listitem" className="inicio-ficha inicio-ficha-mas" href="#/presupuestos">
              <span className="inicio-ficha-cabeza">Presupuestos</span>
              <Icon name="derecha" size={22} stroke={1.8} />
            </a>
          </div>
        </section>

        <div className="inicio-banda" role="group" aria-label="Acciones rápidas">
          {acciones.map((a) => {
            const dentro = (
              <>
                <span className="inicio-accion-icono" aria-hidden="true">
                  <Icon name={a.icono} size={18} stroke={2} />
                </span>
                {a.texto}
              </>
            );
            return 'href' in a ? (
              <a key={a.texto} className="inicio-accion" href={a.href}>
                {dentro}
              </a>
            ) : (
              <button key={a.texto} type="button" className="inicio-accion" onClick={a.onClick}>
                {dentro}
              </button>
            );
          })}
        </div>

        <div className="inicio-hoja">
          <span className="inicio-asa" aria-hidden="true" />
          <section className="inicio-movimientos" aria-labelledby="inicio-mov">
            <div className="inicio-hoja-cabeza">
              <h2 id="inicio-mov">Movimientos</h2>
              <a className="inicio-pastilla" href="#/movimientos">
                Ver todos
                <Icon name="derecha" size={14} stroke={2.2} />
              </a>
            </div>
            <div className="inicio-filtros" role="group" aria-label="Filtrar movimientos">
              {(
                [
                  ['todos', 'Todos'],
                  ['gasto', 'Gastos'],
                  ['ingreso', 'Ingresos'],
                ] as const
              ).map(([v, t]) => (
                <button key={v} type="button" className="chip" aria-pressed={filtro === v} onClick={() => setFiltro(v)}>
                  {t}
                </button>
              ))}
            </div>
            {lista.length === 0 ? (
              <p className="inicio-vacio">
                {recientes.length === 0
                  ? 'Aún no has apuntado ningún movimiento.'
                  : filtro === 'gasto'
                    ? 'No hay gastos entre los últimos movimientos.'
                    : 'No hay ingresos entre los últimos movimientos.'}
              </p>
            ) : (
              <div className="list">
                {lista.map((m) => (
                  <MovimientoRow
                    key={m.id}
                    m={m}
                    categorias={categorias}
                    cuentas={mapaCuentas}
                    onClick={() => setForm({ movimiento: m })}
                  />
                ))}
              </div>
            )}
          </section>
          <HomeRecurring />
          <BudgetReview mes={mes} />
          <HomeBudgets mes={mes} />
          <section className="card category-card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Dónde va tu dinero</h2>
                <div className="card-sub">Gastos de {monthLabel(mes, false)}</div>
              </div>
            </div>
            {porciones.length === 0 ? (
              <div className="empty">
                <div>Todavía no hay gastos este mes.</div>
              </div>
            ) : (
              <Donut porciones={porciones} titulo={`Gasto por categoría en ${monthLabel(mes)}`} />
            )}
          </section>
          <BackupReminder />
        </div>

        {verDisponible && <AvailableDetails cerrar={() => setVerDisponible(false)} />}
        {form && <MovimientoForm tipoInicial={form.tipo} movimiento={form.movimiento} onClose={() => setForm(null)} />}
      </>
    );
  }

  return (
    <>
      <h1 className="sr-only">Inicio</h1>
      <AvisoNegocio />
      <section className="card home-hero" aria-label="Tu patrimonio">
        <div className="neto-balance">
          <span className="home-hero-label">
            {greeting(ahora.getHours())}
            {nombre} · Patrimonio
          </span>
          <ImporteGrande cents={total} ocultable />
        </div>
        <a className="pill-link" href="#/cuentas">
          {cuentasPersonales.length === 1 ? '1 cuenta' : `${cuentasPersonales.length} cuentas`}
          <Icon name="derecha" size={16} />
        </a>
        <AccionesRedondas acciones={acciones} />
      </section>

      <div className="home-columns">
        <HomeRecurring />
        <BudgetReview mes={mes} />
        <div className="home-main">
          <TarjetaLista
            className="home-movements"
            titulo="Movimientos"
            enlace={{ texto: 'Ver todos', href: '#/movimientos' }}
          >
            {recientes.length === 0 ? (
              <div className="empty">
                <div>Aún no has apuntado ningún movimiento.</div>
              </div>
            ) : (
              <div className="list">
                {recientes.map((m) => (
                  <MovimientoRow
                    key={m.id}
                    m={m}
                    categorias={categorias}
                    cuentas={mapaCuentas}
                    onClick={() => setForm({ movimiento: m })}
                  />
                ))}
              </div>
            )}
          </TarjetaLista>

          <TarjetaLista className="home-accounts" titulo="Cuentas" enlace={{ texto: 'Ver todas', href: '#/cuentas' }}>
            {cuentasOrdenadas.length <= config.inicio.cuentasEnTarjetas ? (
              <div className="account-cards" style={{ '--n': cuentasOrdenadas.length } as CSSProperties}>
                {cuentasOrdenadas.map((c) => {
                  const saldo = saldos.get(c.id) ?? 0;
                  return (
                    <a key={c.id} className="account-card" href="#/cuentas">
                      <span className="account-row-icon" aria-hidden="true">
                        <Icon name={c.ahorroGeneral ? 'ahorro' : c.tipo} size={20} />
                      </span>
                      <span className="account-card-text">
                        <strong>{c.nombre}</strong>
                        <small>
                          {c.ahorroGeneral ? 'Ahorro y metas' : nombreCuenta(c.tipo)}
                          {cuentasOrdenadas.length > 1 && positivo > 0 && saldo > 0
                            ? ` · ${Math.round((saldo / positivo) * 100)} %`
                            : ''}
                        </small>
                      </span>
                      <span className={`account-card-amount${saldo < 0 ? ' expense-text' : ''}`}>
                        {formatMoney(saldo)}
                      </span>
                    </a>
                  );
                })}
              </div>
            ) : (
              <ul className="account-rows">
                {cuentasOrdenadas.map((c) => (
                  <li key={c.id}>
                    <a href="#/cuentas">
                      <span className="account-row-icon" aria-hidden="true">
                        <Icon name={c.ahorroGeneral ? 'ahorro' : c.tipo} size={20} />
                      </span>
                      <span className="account-row-text">
                        <strong>{c.nombre}</strong>
                        <small>
                          {c.ahorroGeneral ? 'Ahorro y metas' : nombreCuenta(c.tipo)}
                          {positivo > 0 && (saldos.get(c.id) ?? 0) > 0
                            ? ` · ${Math.round(((saldos.get(c.id) ?? 0) / positivo) * 100)} %`
                            : ''}
                        </small>
                      </span>
                      <span className={`account-row-amount${(saldos.get(c.id) ?? 0) < 0 ? ' expense-text' : ''}`}>
                        {formatMoney(saldos.get(c.id) ?? 0)}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </TarjetaLista>
        </div>

        <aside className="home-side" aria-label="Resumen">
          <div className="widget-grid">
            {ordenWidgets(ajustes?.perfil).map((w, i) => {
              const clase = i === 0 && ajustes?.perfil?.prioridad ? 'widget widget-principal' : 'widget';
              if (w === 'disponible')
                return (
                  <button key={w} type="button" className={clase} onClick={() => setVerDisponible(true)}>
                    <span className="widget-label">Disponible</span>
                    <strong>{formatMoney(disponible.disponible)}</strong>
                    <small>Para gastar · Ver cómo</small>
                  </button>
                );
              if (w === 'gastado')
                return (
                  <a key={w} className={clase} href="#/movimientos">
                    <span className="widget-label">Gastado en {monthLabel(mes, false)}</span>
                    <strong>{formatMoney(resumen.gastos)}</strong>
                    <small className="income-text">+{formatMoney(resumen.ingresos)} ingresos</small>
                  </a>
                );
              if (w === 'ahorro')
                return (
                  <a key={w} className={clase} href="#/metas">
                    <span className="widget-label">Ahorro</span>
                    <strong>{formatMoney(disponible.ahorro)}</strong>
                    <small>Repartido en tus metas</small>
                  </a>
                );
              return (
                <div key={w} className={clase}>
                  <span className="widget-label">Balance del mes</span>
                  <strong className={resumen.neto < 0 ? 'expense-text' : undefined}>{formatMoney(resumen.neto)}</strong>
                  <small>Ingresos menos gastos</small>
                </div>
              );
            })}
          </div>

          <HomeBudgets mes={mes} />
        </aside>

        <section className="card category-card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Dónde va tu dinero</h2>
              <div className="card-sub">Gastos de {monthLabel(mes, false)}</div>
            </div>
          </div>
          {porciones.length === 0 ? (
            <div className="empty">
              <div>Todavía no hay gastos este mes.</div>
            </div>
          ) : (
            <Donut porciones={porciones} titulo={`Gasto por categoría en ${monthLabel(mes)}`} />
          )}
          {creditos.length > 0 && (
            <div className="category-refunds">
              <p>Devoluciones que superan los gastos de su categoría este mes:</p>
              <dl className="finance-breakdown">
                {creditos.map((p) => (
                  <div key={p.categoriaId}>
                    <dt>{categorias.get(p.categoriaId ?? '')?.nombre ?? 'Sin categoría'}</dt>
                    <dd>{formatMoney(-p.importe)}</dd>
                  </div>
                ))}
              </dl>
              <small>
                El anillo muestra las categorías con gasto neto positivo. Estas devoluciones se restan del gasto total
                del mes.
              </small>
            </div>
          )}
        </section>

        <BackupReminder />
      </div>

      {verDisponible && <AvailableDetails cerrar={() => setVerDisponible(false)} />}
      {form && <MovimientoForm tipoInicial={form.tipo} movimiento={form.movimiento} onClose={() => setForm(null)} />}
    </>
  );
}
