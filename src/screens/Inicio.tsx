import { AvisoNegocio } from '../ui/AvisoNegocio';
import { AvailableDetails, HomeRecurring } from '../ui/HomeFinance';
import { BudgetReview } from '../ui/BudgetReview';
import { HomeBudgets } from '../ui/HomeBudgets';
import { useMemo, useRef, useState, type PointerEvent as EventoPuntero } from 'react';
import { colorCategoria, config } from '../config/neto.config';
import { useAjustes, useCuentas, useInversiones, useMapaCategorias, useMovimientos, useHoy } from '../db/hooks';
import { valorCartera } from '../lib/cartera';
import { cuentaPrincipal, patrimonio, dineroDisponible, esRepartoInterno, saldosPorCuenta } from '../lib/balances';
import { monedaDeCuenta } from '../lib/cambio';
import { guardarAjustes } from '../db/repo';
import { greeting, longDate, monthKey, monthLabel } from '../lib/dates';
import { formatMoney } from '../lib/money';
import { accesoRapido, ordenWidgets } from '../lib/personalizar';
import { gastoPorCategoria, ordenarMovimientos, resumenMes } from '../lib/stats';
import { PageHeader } from '../layout/Shell';
import { Donut, type Porcion } from '../ui/Donut';
import { Icon } from '../ui/Icon';
import { Cifra, ImporteGrande } from '../ui/Panel';
import { MovimientoForm } from '../ui/MovimientoForm';
import { MovimientoRow } from '../ui/MovimientoRow';
import { useEsMovil } from '../ui/hoja';
import { Modal } from '../ui/Modal';
import { OrdenResumen } from '../ui/OrdenResumen';
import { vibrar } from '../lib/haptica';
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
  const [eligiendoCuenta, setEligiendoCuenta] = useState(false);
  const esMovil = useEsMovil();
  const [filtro, setFiltro] = useState<'todos' | 'gasto' | 'ingreso'>('todos');
  const [ordenando, setOrdenando] = useState(false);
  // Mantener pulsada una tarjeta del resumen abre la lista para ordenarlas.
  const pulsacion = useRef<{ t: number; x: number; y: number } | null>(null);
  const trasPulsacionLarga = useRef(false);
  const pulsarFicha = {
    onPointerDown: (e: EventoPuntero) => {
      trasPulsacionLarga.current = false;
      const t = window.setTimeout(() => {
        pulsacion.current = null;
        trasPulsacionLarga.current = true;
        vibrar('umbral');
        setOrdenando(true);
      }, 500);
      pulsacion.current = { t, x: e.clientX, y: e.clientY };
    },
    onPointerMove: (e: EventoPuntero) => {
      const p = pulsacion.current;
      if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) {
        window.clearTimeout(p.t);
        pulsacion.current = null;
      }
    },
    onPointerUp: () => {
      if (pulsacion.current) window.clearTimeout(pulsacion.current.t);
      pulsacion.current = null;
    },
    onPointerCancel: () => {
      if (pulsacion.current) window.clearTimeout(pulsacion.current.t);
      pulsacion.current = null;
    },
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
    // Si la pulsación ha abierto la lista, el toque no abre además la tarjeta.
    onClickCapture: (e: { preventDefault: () => void; stopPropagation: () => void }) => {
      if (!trasPulsacionLarga.current) return;
      trasPulsacionLarga.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
  };
  const mes = monthKey(hoy);
  const ahora = new Date();

  const resumen = useMemo(() => resumenMes(movimientos, cuentas, mes), [movimientos, cuentas, mes]);
  const disponible = dineroDisponible(cuentas, movimientos);
  const inversiones = useInversiones();
  const cartera = valorCartera(inversiones);
  const total = useMemo(() => patrimonio(cuentas, movimientos, 'personal') + cartera, [cuentas, movimientos, cartera]);
  const mapaCuentas = useMemo(() => new Map(cuentas.map((c) => [c.id, c])), [cuentas]);
  const saldos = useMemo(() => saldosPorCuenta(cuentas, movimientos), [cuentas, movimientos]);
  // Arriba, en grande, el saldo de la cuenta principal; el patrimonio pasa a ser una tarjeta más.
  const principal = cuentaPrincipal(cuentas, ajustes?.cuentaPrincipalId);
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
  const cuentasPersonales = cuentas
    .filter((c) => c.ambito === 'personal' && !c.eliminada && !c.archivada && !c.cuentaPadreId)
    .sort((a, b) => a.orden - b.orden);
  const nombre = ajustes?.nombre ? `, ${ajustes.nombre}` : '';
  const fechaTexto = longDate(hoy);

  const acceso = accesoRapido(ajustes?.perfil);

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

  // Una hoja blanca arriba, la banda negra con las acciones y la hoja de movimientos encima. En el
  // ordenador es lo mismo dentro de un marco redondeado, y la hoja de abajo va a dos columnas.
  const fichas: { id: string; icono: IconName; texto: string; cents: number; href?: string; onClick?: () => void }[] =
    ordenWidgets(ajustes?.perfil, ajustes?.ordenResumen).map((w) =>
      w === 'patrimonio'
        ? { id: w, icono: 'banco', texto: 'Patrimonio', cents: total, href: '#/cuentas' }
        : w === 'disponible'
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
  // Dónde va tu dinero: en el móvil al final de la hoja; en el ordenador, debajo de los movimientos.
  const dondeVa = (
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
      {!esMovil && creditos.length > 0 && (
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
            El anillo muestra las categorías con gasto neto positivo. Estas devoluciones se restan del gasto total del
            mes.
          </small>
        </div>
      )}
    </section>
  );
  const lista = recientes.filter((m) => filtro === 'todos' || m.tipo === filtro);
  return (
    <>
      <h1 className="sr-only">Inicio</h1>
      <div className="inicio-escena">
        <section className="inicio-cima" aria-label="Tu cuenta principal">
          <AvisoNegocio />
          <div className="inicio-cima-fila">
            <span className="inicio-cima-label">
              {greeting(ahora.getHours())}
              {nombre}
            </span>
            <button
              type="button"
              className="inicio-pastilla"
              aria-haspopup="dialog"
              aria-label={`Cuenta principal: ${principal?.nombre ?? ''}. Cambiar`}
              onClick={() => setEligiendoCuenta(true)}
            >
              <span className="inicio-pastilla-texto">{principal?.nombre}</span>
              <Icon name="abajo" size={14} stroke={2.2} />
            </button>
          </div>
          <div className="neto-balance inicio-saldo">
            <ImporteGrande
              cents={principal ? (saldos.get(principal.id) ?? 0) : 0}
              moneda={monedaDeCuenta(principal)}
              ocultable
            />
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
                <a key={f.id} role="listitem" className="inicio-ficha" href={f.href} {...pulsarFicha}>
                  {dentro}
                </a>
              ) : (
                <button
                  key={f.id}
                  role="listitem"
                  type="button"
                  className="inicio-ficha"
                  onClick={f.onClick}
                  {...pulsarFicha}
                >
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
            {!esMovil && dondeVa}
          </section>
          <div className="inicio-hoja-lado">
            <HomeRecurring />
            <BudgetReview mes={mes} />
            {/* En el móvil, primero el gráfico de lo gastado y después el desglose por presupuesto. */}
            {esMovil && dondeVa}
            <HomeBudgets mes={mes} />
          </div>
        </div>
      </div>

      {ordenando && (
        <Modal titulo="Ordenar el resumen" onClose={() => setOrdenando(false)} pequeno>
          <p className="orden-resumen-ayuda">Arrastra las tarjetas para elegir cuál ves primero.</p>
          <OrdenResumen orden={ordenWidgets(ajustes?.perfil, ajustes?.ordenResumen)} />
        </Modal>
      )}
      {eligiendoCuenta && (
        <Modal titulo="Cuenta principal" onClose={() => setEligiendoCuenta(false)} pequeno>
          <p className="principal-ayuda">Su saldo es lo primero que ves al abrir Neto.</p>
          <div className="principal-lista" role="radiogroup" aria-label="Cuenta principal">
            {cuentasPersonales.map((c) => {
              const elegida = c.id === principal?.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={elegida}
                  className="principal-opcion"
                  onClick={() => {
                    vibrar('seleccion');
                    void guardarAjustes({ cuentaPrincipalId: c.id });
                    setEligiendoCuenta(false);
                  }}
                >
                  <span className="principal-nombre">{c.nombre}</span>
                  <Cifra className="principal-saldo" cents={saldos.get(c.id) ?? 0} moneda={monedaDeCuenta(c)} />
                  <span className="principal-marca" aria-hidden="true">
                    {elegida && <Icon name="check" size={18} stroke={2.4} />}
                  </span>
                </button>
              );
            })}
          </div>
          <a className="principal-todas" href="#/cuentas" onClick={() => setEligiendoCuenta(false)}>
            Ver todas las cuentas
            <Icon name="derecha" size={16} stroke={2} />
          </a>
        </Modal>
      )}
      {verDisponible && <AvailableDetails cerrar={() => setVerDisponible(false)} />}
      {form && <MovimientoForm tipoInicial={form.tipo} movimiento={form.movimiento} onClose={() => setForm(null)} />}
    </>
  );
}
