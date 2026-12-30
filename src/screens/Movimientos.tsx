import { subcategoriaDe, subcategoriasDe } from '../lib/subcategorias';
import { FilaDeslizable } from '../ui/FilaDeslizable';
import { useBorrarMovimiento } from '../ui/useBorrarMovimiento';
import { ImportCSV } from '../ui/ImportCSV';
import { csvMovimientos } from '../lib/exportar';
import { guardarArchivo } from '../lib/platform';
import { contar } from '../lib/plural';
import { useToast } from '../ui/Modal';
import { useMemo, useState } from 'react';
import { useCuentas, useMapaCategorias, useMovimientos } from '../db/hooks';
import { useEspacio, useCategoriasEspacio } from '../ui/Espacio';
import type { Movimiento, TipoMovimiento } from '../db/types';
import { addMonths, dayHeader, monthKey, monthLabel, todayISO } from '../lib/dates';
import { formatMoney } from '../lib/money';
import { clasificar, ordenarMovimientos } from '../lib/stats';
import { esRepartoInterno } from '../lib/balances';
import { PageHeader } from '../layout/Shell';
import { Icon } from '../ui/Icon';
import { MovimientoForm } from '../ui/MovimientoForm';
import { MovimientoRow } from '../ui/MovimientoRow';
import { useEsMovil } from '../ui/hoja';
import { Cifra, TextoCifra } from '../ui/Panel';
import { Switch } from '../ui/Switch';

type FiltroTipo = 'todos' | TipoMovimiento;
const TIPOS = [
  { valor: 'todos', texto: 'Todos' },
  { valor: 'gasto', texto: 'Gastos' },
  { valor: 'ingreso', texto: 'Ingresos' },
  { valor: 'transferencia', texto: 'Transferencias' },
] as const;

const normalizar = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

export function Movimientos() {
  const espacio = useEspacio();
  const borrar = useBorrarMovimiento();
  const todasCuentas = useCuentas();
  // Solo las cuentas de este espacio: lo personal y lo del negocio no se mezclan.
  const cuentas = useMemo(() => todasCuentas.filter((c) => c.ambito === espacio), [todasCuentas, espacio]);
  const todosMovimientos = useMovimientos();
  const categoriasLista = useCategoriasEspacio();
  const categorias = useMapaCategorias();
  const hoy = todayISO();
  const [importar, setImportar] = useState(false);
  const [verInternos, setVerInternos] = useState(false);
  const avisar = useToast();

  const [mes, setMes] = useState(monthKey(hoy));
  const [tipo, setTipo] = useState<FiltroTipo>('todos');
  const [cuentaId, setCuentaId] = useState('');
  const [categoriaId, setCategoriaId] = useState('');
  const [subcategoriaId, setSubcategoriaId] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [form, setForm] = useState<{ movimiento?: Movimiento } | null>(null);
  const esMovil = useEsMovil();
  const [verFiltros, setVerFiltros] = useState(false);

  const mapaCuentas = useMemo(() => new Map(todasCuentas.map((c) => [c.id, c])), [todasCuentas]);
  // Un movimiento es de este espacio si toca alguna de sus cuentas (un «Me pago a mí» sale en los dos).
  const movimientos = useMemo(
    () =>
      todosMovimientos.filter((m) =>
        [m.cuentaId, m.cuentaDestinoId].some((id) => id && mapaCuentas.get(id)?.ambito === espacio),
      ),
    [todosMovimientos, mapaCuentas, espacio],
  );
  const ambitoDe = (id: string | undefined) => (id ? mapaCuentas.get(id)?.ambito : undefined);

  const visibles = useMemo(() => {
    const q = normalizar(busqueda.trim());
    return ordenarMovimientos(
      movimientos.filter((m) => {
        if (q) {
          const texto = normalizar(
            `${m.reparto?.map((p) => categorias.get(p.categoriaId)?.nombre).join(' ') ?? ''} ${m.nota} ${m.categoriaId ? (categorias.get(m.categoriaId)?.nombre ?? '') : ''} ${subcategoriaDe(m.categoriaId ? categorias.get(m.categoriaId) : undefined, m.subcategoriaId)?.nombre ?? ''}`,
          );
          if (!texto.includes(q)) return false;
        } else if (monthKey(m.fecha) !== mes) return false;
        if (tipo !== 'todos' && m.tipo !== tipo) return false;
        if (
          cuentaId &&
          ![m.cuentaId, m.cuentaDestinoId].some(
            (id) => id === cuentaId || (id && mapaCuentas.get(id)?.cuentaPadreId === cuentaId),
          )
        )
          return false;
        if (categoriaId && m.categoriaId !== categoriaId && !m.reparto?.some((p) => p.categoriaId === categoriaId))
          return false;
        if (categoriaId && subcategoriaId && m.subcategoriaId !== subcategoriaId) return false;
        return true;
      }),
    );
  }, [movimientos, busqueda, mes, tipo, cuentaId, categoriaId, subcategoriaId, categorias, mapaCuentas]);
  const subcategoriasFiltro = subcategoriasDe(categoriaId ? categorias.get(categoriaId) : undefined);
  // Los repartos internos del ahorro (ahorro general ↔ metas) no cambian ningún saldo visible.
  const internos = useMemo(
    () => visibles.filter((m) => esRepartoInterno(m, mapaCuentas)).length,
    [visibles, mapaCuentas],
  );
  const filtrados = useMemo(
    () => (verInternos ? visibles : visibles.filter((m) => !esRepartoInterno(m, mapaCuentas))),
    [visibles, verInternos, mapaCuentas],
  );

  const totales = useMemo(() => {
    let ingresos = 0;
    let gastos = 0;
    for (const m of filtrados.filter((m) => m.fecha <= hoy)) {
      const c = clasificar(m, ambitoDe, espacio);
      ingresos += c.ingreso;
      gastos += c.gasto;
    }
    return { ingresos, gastos };
  }, [filtrados, mapaCuentas]);

  const grupos = useMemo(() => {
    const g = new Map<string, Movimiento[]>();
    for (const m of filtrados) g.set(m.fecha, [...(g.get(m.fecha) ?? []), m]);
    return [...g.entries()];
  }, [filtrados]);

  const buscando = busqueda.trim() !== '';
  // Exporta lo que se ve, con los filtros puestos: el mes, o todos los meses si se está buscando.
  const exportar = async () => {
    try {
      const ok = await guardarArchivo(
        `neto-movimientos-${buscando ? 'busqueda' : mes}.csv`,
        csvMovimientos(filtrados, categorias, mapaCuentas),
        { descripcion: 'Hoja de cálculo (CSV)', extension: 'csv', tipoMime: 'text/csv;charset=utf-8' },
      );
      if (ok) avisar(contar(filtrados.length, 'movimiento exportado', 'movimientos exportados'));
    } catch {
      avisar('No se pudo exportar.');
    }
  };
  const netoDia = (lista: Movimiento[]) =>
    lista
      .filter((m) => m.fecha <= hoy)
      .reduce((s, m) => {
        const c = clasificar(m, ambitoDe, espacio);
        return s + c.ingreso - c.gasto;
      }, 0);
  const filas = (lista: Movimiento[]) =>
    lista.map((m) => (
      <FilaDeslizable
        key={m.id}
        acciones={[{ texto: 'Borrar', icono: 'papelera', tono: 'peligro', alPulsar: () => void borrar(m) }]}
      >
        <MovimientoRow m={m} categorias={categorias} cuentas={mapaCuentas} onClick={() => setForm({ movimiento: m })} />
      </FilaDeslizable>
    ));
  const avisoFuturo = movimientos.some((m) => m.fecha > hoy) && (
    <div className="finance-notice">
      Hay registros antiguos con fecha futura. No cuentan en saldos ni resúmenes; abre cada uno para corregir su fecha.
    </div>
  );
  const nombreMes = monthLabel(mes).replace(/^./, (c) => c.toUpperCase());

  // Lo mismo en el móvil y en el ordenador; en el ordenador, el resumen y los filtros a la izquierda
  // y los días a la derecha.
  const activos = Number(!!cuentaId) + Number(!!categoriaId) + Number(!!subcategoriaId) + Number(verInternos);
  const balance = totales.ingresos - totales.gastos;
  return (
    <>
      <PageHeader
        titulo="Movimientos"
        acciones={
          esMovil ? undefined : (
            <button type="button" className="btn btn-primary movs-nuevo" onClick={() => setForm({})}>
              <Icon name="mas" size={16} stroke={2.2} />
              Nuevo movimiento
            </button>
          )
        }
      />
      {avisoFuturo}
      <div className="movs-escena">
        <div className="movs-lado">
          <section className="movs-cima" aria-label="Resumen">
            <div className="movs-cima-fila">
              <span className="movs-cima-label">{buscando ? 'En los resultados' : 'Balance del mes'}</span>
              {!buscando && (
                <div className="movs-mes">
                  <button type="button" onClick={() => setMes(addMonths(mes, -1))} aria-label="Mes anterior">
                    <Icon name="izquierda" size={16} />
                  </button>
                  <span>{nombreMes}</span>
                  <button type="button" onClick={() => setMes(addMonths(mes, 1))} aria-label="Mes siguiente">
                    <Icon name="derecha" size={16} />
                  </button>
                </div>
              )}
            </div>
            <strong className="movs-cifra">
              <Cifra cents={balance} />
            </strong>
            <div className="movs-fichas">
              <div className="movs-ficha">
                <span className="movs-ficha-cabeza">
                  <span className="movs-ficha-icono" data-tono="entra" aria-hidden="true">
                    <Icon name="ingreso" size={16} stroke={2.2} />
                  </span>
                  Entra
                </span>
                <Cifra className="movs-ficha-cifra" cents={totales.ingresos} />
              </div>
              <div className="movs-ficha">
                <span className="movs-ficha-cabeza">
                  <span className="movs-ficha-icono" data-tono="sale" aria-hidden="true">
                    <Icon name="gasto" size={16} stroke={2.2} />
                  </span>
                  Sale
                </span>
                <Cifra className="movs-ficha-cifra" cents={totales.gastos} />
              </div>
            </div>
          </section>

          <div className="movs-buscar">
            <input
              className="input input-search"
              placeholder="Buscar en todos los meses"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              aria-label="Buscar en todos los meses"
              enterKeyHint="search"
            />
            <button
              type="button"
              className="movs-filtros-boton"
              aria-expanded={verFiltros}
              aria-controls="movs-filtros"
              aria-label={activos ? `Filtros, ${activos} activos` : 'Filtros'}
              onClick={() => setVerFiltros((v) => !v)}
            >
              <Icon name="filtros" size={18} />
              {activos > 0 && <span className="movs-filtros-cuenta">{activos}</span>}
            </button>
          </div>
          {(verFiltros || !esMovil) && (
            <div className="movs-filtros" id="movs-filtros">
              <select
                className="select"
                value={cuentaId}
                onChange={(e) => setCuentaId(e.target.value)}
                aria-label="Cuenta"
              >
                <option value="">Todas las cuentas</option>
                {cuentas
                  .filter((c) => !c.eliminada && !c.cuentaPadreId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
              </select>
              <select
                className="select"
                value={categoriaId}
                onChange={(e) => {
                  setCategoriaId(e.target.value);
                  setSubcategoriaId('');
                }}
                aria-label="Categoría"
              >
                <option value="">Todas las categorías</option>
                {categoriasLista.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
              {subcategoriasFiltro.length > 0 && (
                <select
                  className="select"
                  value={subcategoriaId}
                  onChange={(e) => setSubcategoriaId(e.target.value)}
                  aria-label="Subcategoría"
                >
                  <option value="">Todas las subcategorías</option>
                  {subcategoriasFiltro.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nombre}
                    </option>
                  ))}
                </select>
              )}
              {internos > 0 && (
                <div className="movs-interno">
                  <span aria-hidden="true">
                    Ver {internos} reparto{internos === 1 ? '' : 's'} interno{internos === 1 ? '' : 's'} del ahorro
                  </span>
                  <Switch
                    activo={verInternos}
                    onChange={setVerInternos}
                    etiqueta={`Mostrar ${internos} reparto${internos === 1 ? '' : 's'} interno${internos === 1 ? '' : 's'} del ahorro`}
                  />
                </div>
              )}
              {espacio === 'personal' && (
                <button type="button" className="movs-importar" onClick={() => setImportar(true)}>
                  <Icon name="subir" size={16} />
                  Importar un CSV del banco
                </button>
              )}
              {filtrados.length > 0 && (
                <button type="button" className="movs-importar" onClick={() => void exportar()}>
                  <Icon name="descargar" size={16} />
                  Exportar {contar(filtrados.length, 'movimiento', 'movimientos')} a CSV
                </button>
              )}
            </div>
          )}
        </div>
        <div className="movs-lista">
          <div className="movs-tipos" role="group" aria-label="Tipo de movimiento">
            {TIPOS.map((t) => (
              <button
                key={t.valor}
                type="button"
                className="chip"
                aria-pressed={tipo === t.valor}
                onClick={() => setTipo(t.valor)}
              >
                {t.texto}
              </button>
            ))}
          </div>
          {buscando && (
            <p className="movs-resultados">
              {filtrados.length} resultado{filtrados.length === 1 ? '' : 's'} en todos los meses
            </p>
          )}

          {grupos.length === 0 ? (
            <div className="movs-vacio">
              <strong>{buscando ? 'Nada coincide con la búsqueda' : 'No hay movimientos'}</strong>
              {!buscando && <span>Apunta un gasto o un ingreso con el botón +.</span>}
            </div>
          ) : (
            grupos.map(([fecha, lista]) => {
              const neto = netoDia(lista);
              return (
                <section key={fecha} className="movs-dia" aria-label={dayHeader(fecha, hoy)}>
                  <h2 className="movs-dia-cabeza">
                    <span>{dayHeader(fecha, hoy)}</span>
                    {lista.length > 1 && neto !== 0 && <TextoCifra texto={formatMoney(neto, { signo: 'siempre' })} />}
                  </h2>
                  <div className="list">{filas(lista)}</div>
                </section>
              );
            })
          )}
        </div>
      </div>

      {importar && <ImportCSV cerrar={() => setImportar(false)} />}
      {form && <MovimientoForm movimiento={form.movimiento} onClose={() => setForm(null)} />}
    </>
  );
}
