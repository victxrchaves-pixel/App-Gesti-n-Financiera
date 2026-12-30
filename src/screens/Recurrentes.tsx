import { useCategoriasEspacio } from '../ui/Espacio';
import { useState } from 'react';
import { useCuentas, useMovimientos, usePagosFijos, usePagosRegistrados, useSuscripciones } from '../db/hooks';
import type { PagoFijo, Suscripcion } from '../db/types';
import { db } from '../db/db';
import { guardarPagoFijo, registrarPago, omitirPeriodo } from '../db/recurring';
import { config } from '../config/neto.config';
import { todayISO, shortDate, monthKey } from '../lib/dates';
import { PageHeader } from '../layout/Shell';
import { AmountInput, useAmountField } from '../ui/AmountInput';
import { Modal, useConfirm, useToast } from '../ui/Modal';
import { Icon } from '../ui/Icon';
import { Segmented } from '../ui/Segmented';
import { RecurrenteIcon } from '../ui/RecurrenteIcon';
import { ServiceIcon } from '../ui/ServiceIcon';
import { FormularioSuscripcion } from './Suscripciones';
import { MovimientoForm } from '../ui/MovimientoForm';
import type { Movimiento } from '../db/types';
import { fichasRecurrentes, type Ficha } from '../lib/recurring';
import { useEsMovil } from '../ui/hoja';
import { Cifra } from '../ui/Panel';
import { CampoSubcategoria } from '../ui/CampoSubcategoria';
import { proponerSubcategoria } from '../lib/subcategorias';
function FormFijo({ actual, tipo, cerrar }: { actual?: PagoFijo; tipo: 'gasto' | 'ingreso'; cerrar: () => void }) {
  const cuentas = useCuentas().filter(
    (c) => !c.eliminada && !c.archivada && !c.cuentaPadreId && !c.ahorroGeneral && c.ambito === 'personal',
  );
  const categorias = useCategoriasEspacio().filter((c) => c.tipo === tipo);
  const confirmar = useConfirm();
  const [nombre, setNombre] = useState(actual?.nombre ?? '');
  const importe = useAmountField(actual?.importe);
  const [cuenta, setCuenta] = useState(actual?.cuentaId ?? '');
  const [categoria, setCategoria] = useState(actual?.categoriaId ?? '');
  // undefined: sin tocar (se propone por el nombre); '' : ninguna a propósito.
  const [sub, setSub] = useState<string | undefined>(actual ? (actual.subcategoriaId ?? '') : undefined);
  const movimientos = useMovimientos();
  const categoriaElegida = categorias.find((c) => c.id === categoria) ?? categorias[0];
  const subcategoriaId = sub ?? proponerSubcategoria(categoriaElegida, nombre, movimientos) ?? '';
  const [periodo, setPeriodo] = useState<Suscripcion['periodo']>(actual?.periodo ?? 'mensual');
  const [fecha, setFecha] = useState(actual?.proximaFecha ?? todayISO());
  const [activo, setActivo] = useState(actual?.activo ?? true);
  // Las fichas nuevas se apuntan solas; las que ya existían siguen como estaban.
  const [automatico, setAutomatico] = useState(actual ? !!actual.automatico : true);
  const [nota, setNota] = useState(actual?.nota ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      titulo={actual ? 'Editar recurrente' : tipo === 'gasto' ? 'Nuevo pago fijo' : 'Nuevo ingreso recurrente'}
      onClose={cerrar}
    >
      <form
        className="modal-body"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          try {
            await guardarPagoFijo(
              {
                nombre,
                tipo,
                importe: importe.cents ?? 0,
                cuentaId: (cuentas.some((c) => c.id === cuenta) ? cuenta : cuentas[0]?.id) || '',
                categoriaId: (categorias.some((c) => c.id === categoria) ? categoria : categorias[0]?.id) || '',
                subcategoriaId: subcategoriaId || undefined,
                periodo,
                proximaFecha: fecha,
                diaCobro: actual && fecha === actual.proximaFecha ? actual.diaCobro : Number(fecha.slice(-2)),
                activo,
                automatico,
                nota,
              },
              actual?.id,
            );
            cerrar();
          } catch (e) {
            setError(e instanceof Error ? e.message : 'No se pudo guardar.');
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="field">
          <label className="field-label" htmlFor="fixed-name">
            Nombre
          </label>
          <input
            id="fixed-name"
            className="input"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            maxLength={80}
            required
            placeholder={tipo === 'gasto' ? 'Alquiler, luz, gimnasio…' : 'Nómina, alquiler cobrado…'}
            data-autofocus
          />
        </div>
        <div className="field-row">
          <div className="field">
            <label className="field-label" htmlFor="fixed-amount">
              Importe de referencia
            </label>
            <AmountInput id="fixed-amount" texto={importe.texto} onChange={importe.setTexto} />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="fixed-period">
              Periodicidad
            </label>
            <select
              id="fixed-period"
              className="select"
              value={periodo}
              onChange={(e) => setPeriodo(e.target.value as Suscripcion['periodo'])}
            >
              {config.suscripciones.periodos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label className="field-label" htmlFor="fixed-account">
              Cuenta
            </label>
            <select
              id="fixed-account"
              className="select"
              value={(cuentas.some((c) => c.id === cuenta) ? cuenta : cuentas[0]?.id) || ''}
              onChange={(e) => setCuenta(e.target.value)}
            >
              {cuentas.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="fixed-category">
              Categoría
            </label>
            <select
              id="fixed-category"
              className="select"
              value={(categorias.some((c) => c.id === categoria) ? categoria : categorias[0]?.id) || ''}
              onChange={(e) => {
                setCategoria(e.target.value);
                setSub(undefined);
              }}
            >
              {categorias.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </div>
        </div>
        <CampoSubcategoria
          id="fixed-subcategory"
          categoria={categoriaElegida}
          valor={subcategoriaId}
          onChange={setSub}
        />
        <div className="field">
          <label className="field-label" htmlFor="fixed-date">
            Fecha de referencia del periodo
          </label>
          <input
            type="date"
            id="fixed-date"
            className="input"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            required
          />
          <span className="field-hint">
            Solo organiza la ficha. No se registra dinero hasta que confirmes «{tipo === 'gasto' ? 'Pagado' : 'Cobrado'}
            ».
          </span>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="fixed-note">
            Notas
          </label>
          <input
            id="fixed-note"
            className="input"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            maxLength={250}
          />
        </div>
        <label className="goal-check">
          <input type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} />
          Ficha activa
        </label>
        <label className="goal-check">
          <input type="checkbox" checked={automatico} onChange={(e) => setAutomatico(e.target.checked)} />
          Apuntar automáticamente cada periodo
        </label>
        <p className="field-hint">
          {automatico
            ? 'Se apunta solo el día que toca, con este importe. Si un mes cambia (la luz, por ejemplo), corrígelo en Movimientos.'
            : 'Neto te avisará el día que toca y tú confirmas el importe real con «Pagado» o «Cobrado».'}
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
              onClick={async () => {
                if (
                  await confirmar({
                    titulo: 'Eliminar recurrente',
                    mensaje: 'Se eliminará la ficha. Sus pagos y movimientos ya registrados se conservarán.',
                    confirmar: 'Eliminar',
                    peligro: true,
                  })
                ) {
                  await db.pagosFijos.delete(actual.id);
                  cerrar();
                }
              }}
            >
              Eliminar
            </button>
          )}
          <button className="btn btn-ghost" type="button" onClick={cerrar}>
            Cancelar
          </button>
          <button className="btn btn-primary" disabled={busy || !cuentas.length || !categorias.length}>
            Guardar
          </button>
        </div>
      </form>
    </Modal>
  );
}
export function FormPago({ item, cerrar }: { item: Ficha; cerrar: () => void }) {
  const cuentas = useCuentas().filter(
    (c) => !c.eliminada && !c.archivada && !c.cuentaPadreId && !c.ahorroGeneral && c.ambito === 'personal',
  );
  const categorias = useCategoriasEspacio().filter((c) => c.tipo === item.tipo);
  const avisar = useToast();
  const confirmar = useConfirm();
  const importe = useAmountField(item.importe);
  const [fecha, setFecha] = useState(todayISO());
  const [cuenta, setCuenta] = useState(item.cuentaId ?? '');
  const [categoria, setCategoria] = useState(item.categoriaId ?? '');
  const categoriaId =
    (categorias.some((c) => c.id === categoria)
      ? categoria
      : categorias.find((c) => c.nombre === (item.origen === 'suscripcion' ? 'Suscripciones' : item.categoria))?.id) ||
    categorias[0]?.id ||
    '';
  const categoriaElegida = categorias.find((c) => c.id === categoriaId);
  // La de la ficha si sigue en su categoría; en una suscripción, la que encaje con su nombre.
  const [sub, setSub] = useState<string | undefined>(undefined);
  const subcategoriaId =
    sub ??
    (item.origen === 'fijo'
      ? categoriaId === item.categoriaId
        ? (item.subcategoriaId ?? '')
        : ''
      : (proponerSubcategoria(categoriaElegida, item.nombre) ?? ''));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Modal titulo={`${item.tipo === 'gasto' ? 'Marcar pagado' : 'Marcar cobrado'} · ${item.nombre}`} onClose={cerrar}>
      <form
        className="modal-body"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          try {
            await registrarPago({
              origen: item.origen,
              recurrenteId: item.id,
              periodoFecha: item.proximaFecha,
              fecha,
              importe: importe.cents ?? 0,
              cuentaId: (cuentas.some((c) => c.id === cuenta) ? cuenta : cuentas[0]?.id) || '',
              categoriaId,
              subcategoriaId: subcategoriaId || null,
            });
            avisar(item.tipo === 'gasto' ? 'Pago registrado' : 'Ingreso registrado');
            cerrar();
          } catch (e) {
            setError(e instanceof Error ? e.message : 'No se pudo registrar.');
          } finally {
            setBusy(false);
          }
        }}
      >
        <p>
          Confirma únicamente si el dinero ya se ha {item.tipo === 'gasto' ? 'cargado' : 'ingresado'}. Periodo de
          referencia: {shortDate(item.proximaFecha)}.
        </p>
        <div className="field">
          <label className="field-label" htmlFor="paid-amount">
            Importe real
          </label>
          <AmountInput id="paid-amount" texto={importe.texto} onChange={importe.setTexto} />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="paid-date">
            Fecha real
          </label>
          <input
            type="date"
            id="paid-date"
            className="input"
            max={todayISO()}
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            required
          />
        </div>
        <div className="field-row">
          <div className="field">
            <label className="field-label" htmlFor="paid-account">
              Cuenta del movimiento
            </label>
            <select
              id="paid-account"
              className="select"
              value={(cuentas.some((c) => c.id === cuenta) ? cuenta : cuentas[0]?.id) || ''}
              onChange={(e) => setCuenta(e.target.value)}
            >
              {cuentas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="paid-category">
              Categoría del movimiento
            </label>
            <select
              id="paid-category"
              className="select"
              value={categoriaId}
              onChange={(e) => {
                setCategoria(e.target.value);
                setSub('');
              }}
            >
              {categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </div>
        </div>
        <CampoSubcategoria
          id="paid-subcategory"
          categoria={categoriaElegida}
          valor={subcategoriaId}
          onChange={setSub}
        />
        <p className="field-hint">
          Se creará un movimiento real y se avanzará el periodo de la ficha en la misma operación.
        </p>
        {error && (
          <div role="alert" className="form-error">
            {error}
          </div>
        )}
        <div className="modal-footer">
          <button
            className="btn btn-ghost left"
            type="button"
            disabled={busy}
            onClick={async () => {
              if (
                !(await confirmar({
                  titulo: 'Omitir este periodo',
                  mensaje:
                    'Se avanzará al siguiente periodo sin registrar dinero. Úsalo solo si este pago o ingreso no se va a realizar.',
                  confirmar: 'Omitir periodo',
                }))
              )
                return;
              setBusy(true);
              try {
                await omitirPeriodo(item.origen, item.id, item.proximaFecha);
                avisar('Periodo omitido sin registrar dinero');
                cerrar();
              } catch (e) {
                setError(e instanceof Error ? e.message : 'No se pudo omitir.');
              } finally {
                setBusy(false);
              }
            }}
          >
            No se ha realizado
          </button>
          <button className="btn btn-ghost" type="button" onClick={cerrar}>
            Cancelar
          </button>
          <button className="btn btn-primary" disabled={busy || !cuentas.length || !categorias.length}>
            {item.tipo === 'gasto' ? 'Confirmar pago' : 'Confirmar cobro'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
export function Recurrentes({ soloSuscripciones = false }: { soloSuscripciones?: boolean }) {
  const fijos = usePagosFijos();
  const subs = useSuscripciones().filter((s) => s.ambito === 'personal');
  const cats = useCategoriasEspacio();
  const registros = usePagosRegistrados();
  const movimientos = useMovimientos();
  const [tab, setTab] = useState<'gasto' | 'ingreso'>('gasto');
  const [filtro, setFiltro] = useState(soloSuscripciones ? 'suscripcion' : 'todos');
  const [categoriaFiltro, setCategoriaFiltro] = useState('');
  const [form, setForm] = useState<{ actual?: PagoFijo; tipo: 'gasto' | 'ingreso' } | null>(null);
  const [subForm, setSubForm] = useState<{ actual?: Suscripcion; servicioInicial?: string } | null>(null);
  const [pago, setPago] = useState<Ficha | null>(null);
  const [historial, setHistorial] = useState(false);
  const [editarMov, setEditarMov] = useState<Movimiento | null>(null);
  const esMovil = useEsMovil();
  const fichas = fichasRecurrentes(fijos, subs, cats);
  const visibles = fichas
    .filter(
      (f) =>
        f.tipo === tab &&
        f.activo &&
        (filtro === 'todos' || f.origen === filtro) &&
        (!categoriaFiltro || f.categoria === categoriaFiltro),
    )
    .sort((a, b) => a.proximaFecha.localeCompare(b.proximaFecha) || a.nombre.localeCompare(b.nombre));
  const mapMov = new Map(movimientos.map((m) => [m.id, m]));
  const realizados = registros.filter(
    (r) => mapMov.has(r.movimientoId) && mapMov.get(r.movimientoId)!.fecha <= todayISO(),
  );
  const esteMes = realizados.filter((r) => monthKey(mapMov.get(r.movimientoId)!.fecha) === monthKey(todayISO()));
  const modales = (
    <>
      {form && <FormFijo {...form} cerrar={() => setForm(null)} />}{' '}
      {subForm && (
        <FormularioSuscripcion
          {...subForm}
          ambito="personal"
          categorias={[...new Set([...config.suscripciones.categorias, ...subs.map((s) => s.categoria)])]}
          cerrar={() => setSubForm(null)}
        />
      )}{' '}
      {pago && <FormPago item={pago} cerrar={() => setPago(null)} />}{' '}
      {editarMov && <MovimientoForm movimiento={editarMov} onClose={() => setEditarMov(null)} />}
    </>
  );
  const pagadoMes = esteMes
    .filter((r) => mapMov.get(r.movimientoId)?.tipo === 'gasto')
    .reduce((t, r) => t + mapMov.get(r.movimientoId)!.importe, 0);
  const cobradoMes = esteMes
    .filter((r) => mapMov.get(r.movimientoId)?.tipo === 'ingreso')
    .reduce((t, r) => t + mapMov.get(r.movimientoId)!.importe, 0);

  const hoy = todayISO();
  const finMes = `${monthKey(hoy)}-31`;
  const esGasto = tab === 'gasto';
  const alMes = (f: Ficha) => Math.round(f.importe / (f.periodo === 'anual' ? 12 : f.periodo === 'trimestral' ? 3 : 1));
  const registroDelMes = (f: Ficha) => esteMes.find((r) => r.origen === f.origen && r.recurrenteId === f.id);
  const activasTab = fichas.filter((f) => f.tipo === tab && f.activo);
  const fijoMes = activasTab.reduce((t, f) => t + alMes(f), 0);
  const pendientesMes = activasTab.filter((f) => !registroDelMes(f) && f.proximaFecha <= finMes);
  const hechasMes = activasTab.filter((f) => registroDelMes(f));
  const faltaMes = pendientesMes.reduce((t, f) => t + f.importe, 0);
  const hechoMes = esGasto ? pagadoMes : cobradoMes;
  const cuentaMes = hechasMes.length + pendientesMes.length;
  const pctHecho = cuentaMes > 0 ? Math.round((hechasMes.length / cuentaMes) * 100) : 0;
  const porPeriodo = (f: Ficha) => (f.periodo === 'mensual' ? 'mes' : f.periodo === 'anual' ? 'año' : 'trimestre');
  const verbo = esGasto ? 'Pagado' : 'Cobrado';
  const porPagar = visibles.filter((f) => !registroDelMes(f) && f.proximaFecha <= finMes);
  const pagadas = visibles.filter((f) => registroDelMes(f));
  const masAdelante = visibles.filter((f) => !registroDelMes(f) && f.proximaFecha > finMes);
  const editar = (f: Ficha) =>
    f.origen === 'suscripcion'
      ? setSubForm({ actual: subs.find((x) => x.id === f.id) })
      : setForm({ actual: fijos.find((p) => p.id === f.id), tipo: f.tipo });
  const icono = (f: Ficha) =>
    f.origen === 'suscripcion' ? (
      <ServiceIcon id={f.servicioId} nombre={f.nombre} />
    ) : (
      <RecurrenteIcon nombre={f.nombre} tipo={f.tipo === 'ingreso' ? 'ingreso' : 'gasto'} categoriaId={f.categoriaId} />
    );
  const tarjeta = (f: Ficha, pendiente: boolean) => {
    const vencido = pendiente && f.proximaFecha < hoy;
    return (
      <article
        key={f.origen + f.id}
        className="presu-ficha cuenta-ficha recur-ficha"
        data-estado={vencido ? 'vencido' : pendiente ? 'pendiente' : 'despues'}
      >
        <button
          type="button"
          className="recur-ficha-tocar"
          aria-label={`Editar ${f.nombre}`}
          onClick={() => editar(f)}
        />
        <span className="cuenta-ficha-cima">
          <span className="presu-ficha-icono recur-ficha-icono" aria-hidden="true">
            {icono(f)}
          </span>
          <span className="presu-ficha-etiqueta">
            {f.origen === 'suscripcion' ? 'Suscripción' : f.tipo === 'ingreso' ? 'Ingreso' : 'Pago fijo'} ·{' '}
            {f.subcategoria ?? f.categoria}
          </span>
          <span className="cuenta-ficha-mes recur-ficha-cuando">
            {vencido
              ? `Venció el ${shortDate(f.proximaFecha)}`
              : `${f.automatico ? 'Se apunta el' : 'Toca el'} ${shortDate(f.proximaFecha)}`}
          </span>
        </span>
        <span className="presu-ficha-fila">
          <span className="presu-ficha-nombre">{f.nombre}</span>
          <span className="recur-ficha-precio">
            <Cifra className="presu-ficha-cifra" cents={f.importe} />
            <small>/{porPeriodo(f)}</small>
          </span>
        </span>
        {!pendiente && (
          <span className="cuenta-ficha-pie">
            <span className="cuenta-ficha-ultimo">No toca este mes</span>
          </span>
        )}
        {pendiente && (
          <span className="cuenta-ficha-pie">
            <span className="cuenta-ficha-ultimo">
              {vencido
                ? `Sin ${esGasto ? 'pagar' : 'cobrar'} todavía`
                : `${esGasto ? 'Por pagar' : 'Por cobrar'} este mes`}
            </span>
            <button
              type="button"
              className="recur-ficha-hecho"
              aria-label={`${verbo} ${f.nombre}`}
              onClick={() => setPago(f)}
            >
              <Icon name="check" size={14} />
              {verbo}
            </button>
          </span>
        )}
      </article>
    );
  };
  const cabeza = (titulo: string, lista: Ficha[], cents: number) => (
    <h2 className="recur-grupo">
      <span>
        {titulo} <small>{lista.length}</small>
      </span>
      <Cifra className="recur-grupo-cifra" cents={cents} />
    </h2>
  );
  const cabecera = (
    <PageHeader
      titulo="Recurrentes"
      acciones={
        esMovil ? (
          <button
            type="button"
            className="cuentas-nueva"
            aria-label={esGasto ? 'Nuevo pago fijo' : 'Nuevo ingreso'}
            onClick={() => setForm({ tipo: tab })}
          >
            <Icon name="mas" size={20} />
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={() => setForm({ tipo: tab })}>
            <Icon name="mas" size={16} />
            {esGasto ? 'Nuevo pago fijo' : 'Nuevo ingreso'}
          </button>
        )
      }
    />
  );
  const cima = (
    <section className="cuentas-cima" aria-label="Este mes">
      <div className="cuentas-cima-fila">
        <span>{esGasto ? 'Te queda por pagar este mes' : 'Te queda por cobrar este mes'}</span>
        <span>{verbo}</span>
      </div>
      <div className="cuentas-cima-fila cuentas-cima-cifras">
        <Cifra className="cuentas-cifra" cents={faltaMes} />
        <Cifra className="cuentas-cambio" cents={hechoMes} />
      </div>
      {cuentaMes > 0 && (
        <>
          <div
            className="metas-barra recur-barra"
            role="progressbar"
            aria-label={`Parte ${esGasto ? 'pagada' : 'cobrada'} este mes`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pctHecho}
          >
            <span style={{ width: `${pctHecho}%` }} />
          </div>
          <div className="metas-barra-pie">
            <span>
              {hechasMes.length} de {hechasMes.length + pendientesMes.length} {esGasto ? 'pagados' : 'cobrados'}
            </span>
            <span>{pctHecho} %</span>
          </div>
        </>
      )}
      <div className="informes-periodo">
        <Segmented
          block
          etiqueta="Tipo de recurrente"
          opciones={[
            { valor: 'gasto', texto: 'Pagos' },
            { valor: 'ingreso', texto: 'Ingresos' },
          ]}
          valor={tab}
          onChange={(v) => {
            setTab(v);
            setFiltro('todos');
            setCategoriaFiltro('');
          }}
        />
      </div>
    </section>
  );
  const mesHoja = (
    <section className="cuentas-mes" aria-label="Lo fijo">
      <div>
        <span>{esGasto ? 'Pagas cada mes' : 'Cobras cada mes'}</span>
        <Cifra className="cuentas-mes-cifra" cents={fijoMes} />
      </div>
      <div>
        <span>Al año</span>
        <Cifra className="cuentas-mes-cifra" cents={fijoMes * 12} />
      </div>
    </section>
  );
  const lista = (
    <>
      {esGasto && fichas.some((f) => f.tipo === 'gasto') && (
        <div className="movs-tipos recur-tipos" role="group" aria-label="Qué pagos ver">
          {(
            [
              ['todos', 'Todos'],
              ['fijo', 'Pagos fijos'],
              ['suscripcion', 'Suscripciones'],
            ] as const
          ).map(([v, t]) => (
            <button key={v} type="button" className="chip" aria-pressed={filtro === v} onClick={() => setFiltro(v)}>
              {t}
            </button>
          ))}
        </div>
      )}
      {!visibles.length ? (
        <div className="cuentas-vacio">
          <strong>{esGasto ? 'Organiza tus pagos habituales' : 'Ten tus ingresos habituales a mano'}</strong>
          <span>
            Guarda una ficha con {esMovil ? '+' : `«${esGasto ? 'Nuevo pago fijo' : 'Nuevo ingreso'}»`} y confirma cada
            cargo o abono cuando se produzca.
          </span>
        </div>
      ) : (
        <>
          {porPagar.length > 0 && (
            <section className="recur-seccion" aria-label={esGasto ? 'Por pagar' : 'Por cobrar'}>
              {cabeza(
                esGasto ? 'Por pagar' : 'Por cobrar',
                porPagar,
                porPagar.reduce((t, f) => t + f.importe, 0),
              )}
              <div className="presu-pila cuentas-pila">{porPagar.map((f) => tarjeta(f, true))}</div>
            </section>
          )}
          {pagadas.length > 0 && (
            <section className="recur-seccion" aria-label={`${verbo} este mes`}>
              {cabeza(
                `${verbo} este mes`,
                pagadas,
                pagadas.reduce((t, f) => t + (mapMov.get(registroDelMes(f)!.movimientoId)?.importe ?? 0), 0),
              )}
              <div className="recur-pagadas">
                {pagadas.map((f) => {
                  const m = mapMov.get(registroDelMes(f)!.movimientoId)!;
                  return (
                    <button
                      key={f.origen + f.id}
                      type="button"
                      className="recur-pagada"
                      aria-label={`${f.nombre}, ${verbo.toLowerCase()} el ${shortDate(m.fecha)}`}
                      onClick={() => setEditarMov(m)}
                    >
                      <span className="recur-pagada-check" aria-hidden="true">
                        <Icon name="check" size={16} />
                      </span>
                      <span className="recur-pagada-texto">
                        <b>{f.nombre}</b>
                        <small>
                          {verbo} el {shortDate(m.fecha)}
                        </small>
                      </span>
                      <Cifra className="recur-pagada-cifra" cents={m.importe} />
                    </button>
                  );
                })}
              </div>
            </section>
          )}
          {masAdelante.length > 0 && (
            <section className="recur-seccion" aria-label="Más adelante">
              {cabeza(
                'Más adelante',
                masAdelante,
                masAdelante.reduce((t, f) => t + f.importe, 0),
              )}
              <div className="presu-pila cuentas-pila">{masAdelante.map((f) => tarjeta(f, false))}</div>
            </section>
          )}
        </>
      )}
    </>
  );
  const acciones = (
    <div className="recur-acciones">
      <button type="button" className="metas-asignar" onClick={() => setSubForm({})}>
        <Icon name="suscripciones" size={18} />
        <span>Añadir suscripción</span>
        <Icon name="derecha" size={16} />
      </button>
      <button
        type="button"
        className="metas-asignar"
        aria-expanded={historial}
        onClick={() => setHistorial(!historial)}
      >
        <Icon name="movimientos" size={18} />
        <span>Historial de registros</span>
        <Icon name={historial ? 'abajo' : 'derecha'} size={16} />
      </button>
    </div>
  );
  const historialLista = (
    <>
      {historial && (
        <div className="recur-historial">
          {!realizados.length ? (
            <p className="metas-nota">Todavía no has confirmado ningún cargo o abono aquí.</p>
          ) : (
            realizados.slice(0, 30).map((r) => {
              const m = mapMov.get(r.movimientoId)!;
              return (
                <button key={r.id} type="button" className="metas-idea" onClick={() => setEditarMov(m)}>
                  <span className="metas-idea-texto">
                    <b>{m.nota}</b>
                    <small>{shortDate(m.fecha)}</small>
                  </span>
                  <Cifra className="recur-historial-cifra" cents={m.importe} />
                </button>
              );
            })
          )}
        </div>
      )}
    </>
  );
  if (esMovil)
    return (
      <>
        {cabecera}
        {cima}
        {mesHoja}
        <section className="cuentas-hoja recur-hoja">
          {lista}
          {acciones}
          {historialLista}
        </section>
        {modales}
      </>
    );
  // En el ordenador, lo del mes, las acciones y el historial a la izquierda; las fichas a la derecha.
  return (
    <>
      {cabecera}
      <div className="cuentas-escena recur-escena">
        <div className="cuentas-columna">
          <div className="cuentas-lado">
            {cima}
            {mesHoja}
          </div>
          <section className="recur-lado-acciones" aria-label="Más opciones">
            {acciones}
            {historialLista}
          </section>
        </div>
        <div className="cuentas-cuerpo">
          <section className="cuentas-hoja recur-hoja">{lista}</section>
        </div>
      </div>
      {modales}
    </>
  );
}
