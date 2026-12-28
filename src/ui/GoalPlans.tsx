import { Foto } from './Foto';
import { dineroMeta, porcentajeMeta } from '../lib/goalMoney';
import { iconoMeta } from '../lib/iconos';
import { GoalActions } from './GoalActions';
import { newId } from '../lib/id';
import { COLORES_UX, vivo } from '../lib/colors';
import { TripBreakdown } from './TripBreakdown';
import { saldoParaReservar } from '../lib/balances';
import { parseDecimal } from '../lib/investments';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useAportesMetas, useMetas, useCuentas, useMovimientos } from '../db/hooks';
import { borrarMeta, aportarMeta, guardarMeta, sincronizarMetas } from '../db/goals';
import type { Meta, Cuenta, Movimiento, AporteMeta } from '../db/types';
import { todayISO, monthKey, monthLabel, addMonths } from '../lib/dates';
import { centsToInput, formatMoney } from '../lib/money';
import { Modal, useConfirm, useToast } from './Modal';
import { AmountInput, useAmountField } from './AmountInput';
import { ColorPicker } from './ColorPicker';
import { Progress } from './Progress';
import { Icon } from './Icon';
import { useEsMovil } from './hoja';
import { Cifra } from './Panel';
import { Segmented } from './Segmented';
import { PageHeader } from '../layout/Shell';

const PROPUESTAS = [
  { nombre: 'Viajes', objetivo: 150000, mensual: 10000, icono: 'viaje' },
  { nombre: 'Ahorro general', objetivo: 300000, mensual: 10000, icono: 'ahorro' },
  { nombre: 'Fondo de emergencia', objetivo: 300000, mensual: 15000, icono: 'escudo' },
];
function FormMeta({
  actual,
  sugerida,
  mes,
  cerrar,
}: {
  actual?: Meta;
  sugerida?: (typeof PROPUESTAS)[number];
  mes: string;
  cerrar: () => void;
}) {
  const cuentas = useCuentas().filter(
    (c) =>
      c.ambito === 'personal' &&
      !c.eliminada &&
      !c.archivada &&
      (!c.cuentaPadreId || c.id === actual?.cuentaOrigenId) &&
      c.id !== actual?.cuentaAhorroId,
  );
  const [foto, imagen] = useState(actual?.foto);
  const [cuentaOrigenId, setCuentaOrigenId] = useState(
    actual?.cuentaOrigenId ?? cuentas.find((c) => c.tipo === 'banco')?.id ?? '',
  );
  const [origenEditado, setOrigenEditado] = useState(false);
  useEffect(() => {
    if (!actual && !origenEditado && cuentas.some((c) => c.tipo === 'banco'))
      setCuentaOrigenId(cuentas.find((c) => c.tipo === 'banco')!.id);
  }, [cuentas, actual, origenEditado]);
  const [categoriaAhorro, setCategoriaAhorro] = useState(
    actual?.categoriaAhorro ?? (sugerida?.nombre === 'Viajes' ? 'viajes' : 'ahorro'),
  );
  const [modoImporte, setModoImporte] = useState(actual?.porcentaje != null ? 'porcentaje' : 'fijo');
  const [porcentaje, setPorcentaje] = useState(String(actual?.porcentaje ?? 10));
  const referencia = useAmountField(actual?.baseMensual ?? 200000);
  const [nombre, setNombre] = useState(actual?.nombre ?? sugerida?.nombre ?? '');
  const objetivo = useAmountField(actual?.objetivo ?? sugerida?.objetivo);
  const inicial = useAmountField(actual?.inicial ?? 0);
  const mensual = useAmountField(actual?.mensual ?? sugerida?.mensual ?? 10000);
  const [desde, setDesde] = useState(actual?.mesInicio ?? mes);
  const [automatica, setAutomatica] = useState(actual?.automatica ?? true);
  const [activa, setActiva] = useState(actual?.activa ?? true);
  const [color, setColor] = useState<string | null>(actual?.color ?? null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const confirmar = useConfirm();
  return (
    <Modal titulo={actual ? 'Editar meta' : 'Crear meta de ahorro'} onClose={cerrar}>
      <form
        className="modal-body"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          setError('');
          try {
            const objetivoCents = objetivo.texto.trim() === '' ? 0 : objetivo.cents;
            if ([objetivoCents, inicial.cents, mensual.cents].some((v) => v === null))
              throw new Error('Revisa los importes.');
            if (modoImporte === 'porcentaje' && (parseDecimal(porcentaje) === null || referencia.cents === null))
              throw new Error('Revisa el porcentaje y el ingreso mensual.');
            await guardarMeta(
              {
                foto,
                cuentaOrigenId: cuentaOrigenId || null,
                categoriaAhorro,
                porcentaje: modoImporte === 'porcentaje' ? parseDecimal(porcentaje) : null,
                baseMensual: modoImporte === 'porcentaje' ? referencia.cents : null,
                nombre,
                objetivo: objetivoCents!,
                inicial: inicial.cents!,
                mensual: mensual.cents!,
                mesInicio: desde,
                automatica,
                activa,
                color,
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
          <label className="field-label" htmlFor="goal-name">
            Nombre de la meta
          </label>
          <input
            className="input"
            id="goal-name"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            required
            maxLength={80}
            data-autofocus
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="goal-origin">
            Desde qué cuenta reservar
          </label>
          <select
            className="select"
            id="goal-origin"
            value={cuentaOrigenId}
            onChange={(e) => {
              setOrigenEditado(true);
              setCuentaOrigenId(e.target.value);
            }}
          >
            <option value="">Solo seguimiento · sin mover dinero</option>
            {cuentas.map((c) => (
              <option value={c.id} key={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
          <span className="field-hint">
            La reserva va a una división de tu cuenta general de ahorro. Todas las metas se reúnen en «Ahorro»; no se
            envían órdenes a tu banco.
          </span>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="goal-kind">
            Tipo de ahorro
          </label>
          <select
            id="goal-kind"
            className="select"
            value={categoriaAhorro}
            onChange={(e) => setCategoriaAhorro(e.target.value)}
          >
            <option value="ahorro">Ahorro general</option>
            <option value="viajes">Ahorro de viajes</option>
            <option value="otros">Otro destino</option>
          </select>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="goal-amount-mode">
            Cómo repartir
          </label>
          <select
            id="goal-amount-mode"
            className="select"
            value={modoImporte}
            onChange={(e) => setModoImporte(e.target.value)}
          >
            <option value="fijo">Un importe fijo cada mes</option>
            <option value="porcentaje">Un porcentaje de mi ingreso mensual de referencia</option>
          </select>
        </div>
        {modoImporte === 'porcentaje' && (
          <div className="field-row">
            <div className="field">
              <label className="field-label" htmlFor="goal-reference">
                Ingreso mensual de referencia
              </label>
              <AmountInput id="goal-reference" texto={referencia.texto} onChange={referencia.setTexto} />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="goal-percent">
                Porcentaje para esta meta
              </label>
              <input
                className="input"
                id="goal-percent"
                inputMode="decimal"
                value={porcentaje}
                onChange={(e) => setPorcentaje(e.target.value)}
              />
              <span className="field-hint">
                Resultado: {formatMoney(Math.round(((referencia.cents ?? 0) * (parseDecimal(porcentaje) ?? 0)) / 100))}
                /mes. El ingreso de referencia lo defines tú.
              </span>
            </div>
          </div>
        )}
        <div className="field-row">
          <div className="field">
            <label className="field-label" htmlFor="goal-target">
              Quiero reunir
            </label>
            <AmountInput id="goal-target" texto={objetivo.texto} onChange={objetivo.setTexto} />
            <span className="field-hint">Déjalo vacío si no tiene una cifra concreta.</span>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="goal-monthly">
              Destinar cada mes
            </label>
            {modoImporte === 'fijo' ? (
              <AmountInput id="goal-monthly" texto={mensual.texto} onChange={mensual.setTexto} />
            ) : (
              <output id="goal-monthly" className="input">
                {formatMoney(Math.round(((referencia.cents ?? 0) * (parseDecimal(porcentaje) ?? 0)) / 100))}
              </output>
            )}
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label className="field-label" htmlFor="goal-initial">
              Ahorro previo (solo seguimiento)
            </label>
            <AmountInput id="goal-initial" texto={inicial.texto} onChange={inicial.setTexto} />
            <span className="field-hint">
              Lo ahorrado antes de estas reservas. No crea saldo adicional en tus cuentas.
            </span>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="goal-start">
              Desde qué mes
            </label>
            <input
              id="goal-start"
              className="input"
              type="month"
              min="2000-01"
              max="9999-12"
              value={desde}
              onChange={(e) => setDesde(e.target.value)}
              required
            />
          </div>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="goal-mode">
            Cómo se llena la meta
          </label>
          <select
            id="goal-mode"
            className="select"
            value={automatica ? 'plan' : 'manual'}
            onChange={(e) => setAutomatica(e.target.value === 'plan')}
          >
            <option value="plan">Reservar solo la cuota del mes actual</option>
            <option value="manual">Solo cuando confirme una aportación</option>
          </select>
        </div>
        <p className="finance-notice">
          {cuentaOrigenId
            ? 'Las reservas se reflejan como transferencias desde tu cuenta de origen hacia esta meta dentro de la cuenta general de ahorro. Solo se reserva la cuota del mes actual, al abrir Neto y si hay saldo. Los atrasos se recuperan cuando tú lo confirmes. '
            : 'Sin cuenta de origen, solo puedes anotar ahorro que ya has realizado; no modifica el disponible de tus cuentas. '}
          {automatica
            ? 'Los meses pendientes no se cobran automáticamente.'
            : 'Solo se registran al confirmar una aportación.'}{' '}
          Cambiar la cuota afecta a los meses aún no registrados.
        </p>
        {actual && (
          <label className="goal-check">
            <input type="checkbox" checked={activa} onChange={(e) => setActiva(e.target.checked)} />
            Mantener activa la asignación mensual
          </label>
        )}
        <Foto valor={foto} cambiar={imagen} />
        <ColorPicker
          etiqueta="Color de la meta"
          valor={color ?? (categoriaAhorro === 'viajes' ? COLORES_UX.inversion : COLORES_UX.ingreso)}
          onChange={setColor}
          restablecer={() => setColor(null)}
        />
        {error && (
          <div role="alert" className="form-error">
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
                  await confirmar({
                    titulo: 'Eliminar meta',
                    mensaje:
                      'Se eliminará la meta y sus asignaciones de ahorro. Tus cuentas y movimientos se conservarán.',
                    confirmar: 'Eliminar',
                    peligro: true,
                  })
                ) {
                  try {
                    await borrarMeta(actual.id);
                    cerrar();
                  } catch {
                    setError('No se pudo eliminar.');
                  }
                }
              }}
            >
              Eliminar
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={cerrar}>
            Cancelar
          </button>
          <button className="btn btn-primary" disabled={busy}>
            Guardar meta
          </button>
        </div>
      </form>
    </Modal>
  );
}
function FormAporte({ meta, mes, importe, cerrar }: { meta: Meta; mes: string; importe: number; cerrar: () => void }) {
  const cantidad = useAmountField(importe);
  const [inicio, setInicio] = useState(mes);
  const [numero, setNumero] = useState(1);
  const [fecha, setFecha] = useState(todayISO());
  const [grupoId] = useState(newId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const aportes = useAportesMetas().filter((a) => a.metaId === meta.id && a.origen !== 'plan');
  const meses = Array.from({ length: numero }, (_, i) => addMonths(inicio, i));
  const base = Math.floor((cantidad.cents ?? 0) / numero);
  const resto = (cantidad.cents ?? 0) % numero;
  return (
    <Modal titulo={`Aportar y repartir · ${meta.nombre}`} onClose={cerrar}>
      <form
        className="modal-body"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          try {
            await aportarMeta(meta.id, cantidad.cents ?? 0, meses, fecha, grupoId);
            cerrar();
          } catch (e) {
            setError(e instanceof Error ? e.message : 'No se pudo registrar.');
          } finally {
            setBusy(false);
          }
        }}
      >
        <p>
          Registra el dinero que aportas ahora. Puedes atribuirlo a varios meses, por ejemplo 300 € repartidos en tres
          cuotas de 100 €.
        </p>
        <div className="field">
          <label className="field-label" htmlFor="goal-contribution">
            Importe total aportado ahora
          </label>
          <AmountInput id="goal-contribution" texto={cantidad.texto} onChange={cantidad.setTexto} />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="goal-contribution-date">
            Fecha real de la aportación
          </label>
          <input
            type="date"
            id="goal-contribution-date"
            className="input"
            max={todayISO()}
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            required
          />
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            setInicio(addMonths(monthKey(todayISO()), -2));
            setNumero(3);
            cantidad.setTexto(centsToInput(meta.mensual * 3));
          }}
        >
          Repartir entre los últimos tres meses
        </button>
        <div className="field-row">
          <div className="field">
            <label className="field-label" htmlFor="goal-share-start">
              Primer mes del reparto
            </label>
            <input
              type="month"
              id="goal-share-start"
              className="input"
              min="2000-01"
              max="9999-12"
              value={inicio}
              onChange={(e) => setInicio(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="goal-share-count">
              Número de meses
            </label>
            <select
              id="goal-share-count"
              className="select"
              value={numero}
              onChange={(e) => setNumero(Number(e.target.value))}
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </select>
          </div>
        </div>
        <ul className="contribution-split">
          {meses.map((m, i) => (
            <li key={m}>
              <span>
                {monthLabel(m)}
                <small>
                  {formatMoney(aportes.filter((a) => a.mes === m).reduce((s, a) => s + a.importe, 0))} ya registrados
                </small>
              </span>
              <strong>+{formatMoney(base + (i < resto ? 1 : 0))}</strong>
            </li>
          ))}
        </ul>
        <p className="field-hint">
          {meta.cuentaOrigenId
            ? 'Se crea una sola transferencia real por el total, con la fecha indicada.'
            : 'Se anota únicamente ahorro ya realizado, sin cambiar saldos de cuentas.'}{' '}
          Los meses son etiquetas de reparto; no se crean movimientos futuros ni se sustituyen aportaciones anteriores.
        </p>
        {error && (
          <div role="alert" className="form-error">
            {error}
          </div>
        )}
        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={cerrar}>
            Cancelar
          </button>
          <button className="btn btn-primary" disabled={busy}>
            Confirmar aportación
          </button>
        </div>
      </form>
    </Modal>
  );
}
export function GoalPlans({ mes = monthKey(todayISO()), completo = false }: { mes?: string; completo?: boolean }) {
  const metas = useMetas();
  const cuentas = useCuentas();
  const movimientos = useMovimientos();
  const aportes = useAportesMetas();
  const [form, setForm] = useState<{ actual?: Meta; sugerida?: (typeof PROPUESTAS)[number] } | null>(null);
  const [aporte, setAporte] = useState<Meta | null>(null);
  const [elegirDestino, setElegirDestino] = useState(false);
  const [detalleId, setDetalleId] = useState<string | null>(null);
  const [principalId, setPrincipalId] = useState<string | null>(null);
  const avisar = useToast();
  const esMovil = useEsMovil();
  const [vistaMovil, setVistaMovil] = useState<'metas' | 'ideas'>('metas');
  useEffect(() => {
    void sincronizarMetas().catch(() => avisar('No se pudieron actualizar las asignaciones de ahorro.'));
  }, [avisar]);
  const totalMes = metas.filter((m) => m.activa && m.mesInicio <= mes).reduce((s, m) => s + m.mensual, 0);
  const panel = useRef<HTMLElement>(null);
  const detalle = metas.find((m) => m.id === detalleId);
  const principal = metas.find((m) => m.id === principalId) ?? metas[0];
  const pila = principal ? [...metas.filter((m) => m.id !== principal.id), principal] : [];
  const abrir = (m: Meta) => {
    setPrincipalId(m.id);
    setDetalleId(m.id);
  };
  const enfocarTarjeta = (id: string | null) =>
    requestAnimationFrame(() => {
      const tarjeta = [...(panel.current?.querySelectorAll<HTMLButtonElement>('[data-meta-id]') ?? [])].find(
        (el) => el.dataset.metaId === id,
      );
      tarjeta?.focus({ preventScroll: true });
      tarjeta?.scrollIntoView({ block: 'nearest' });
    });
  const seleccionar = (m: Meta) => {
    if (m.id === principal?.id) {
      abrir(m);
      return;
    }
    setPrincipalId(m.id);
    enfocarTarjeta(m.id);
  };
  const cerrarDetalle = () => {
    const id = detalleId;
    setDetalleId(null);
    enfocarTarjeta(id);
  };
  const ventanas = (
    <>
      {detalle && (
        <Modal amplio titulo={`Meta · ${detalle.nombre}`} onClose={cerrarDetalle}>
          <div className="modal-body goal-detail">
            <GoalTile
              meta={detalle}
              cuentas={cuentas}
              movimientos={movimientos}
              aportes={aportes}
              editar={() => setForm({ actual: detalle })}
              aportar={() => setAporte(detalle)}
            />
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={cerrarDetalle}>
                Cerrar detalle
              </button>
            </div>
          </div>
        </Modal>
      )}
      {elegirDestino && (
        <Modal titulo="Escoge el destino del ahorro" onClose={() => setElegirDestino(false)}>
          <div className="modal-body">
            <p>Elige la meta que recibirá tu asignación mensual; después indica la cuenta de origen y el reparto.</p>
            {metas.map((m) => (
              <button
                className="goal-suggestion"
                key={m.id}
                onClick={() => {
                  setElegirDestino(false);
                  setForm({ actual: m });
                }}
              >
                <Icon name="metas" />
                <span>{m.nombre}</span>
                <Icon name="flecha" />
              </button>
            ))}
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setElegirDestino(false)}>
                Cerrar
              </button>
            </div>
          </div>
        </Modal>
      )}
      {form && <FormMeta actual={form.actual} sugerida={form.sugerida} mes={mes} cerrar={() => setForm(null)} />}
      {aporte && <FormAporte meta={aporte} mes={mes} importe={aporte.mensual} cerrar={() => setAporte(null)} />}
    </>
  );

  if (completo && esMovil) {
    const dineros = new Map(metas.map((m) => [m.id, dineroMeta(m, aportes, cuentas, movimientos)]));
    const disponible = [...dineros.values()].reduce((s, d) => s + d.disponible, 0);
    const conObjetivo = metas.filter((m) => m.objetivo > 0);
    const objetivoTotal = conObjetivo.reduce((s, m) => s + m.objetivo, 0);
    const progresoTotal = conObjetivo.reduce((s, m) => s + Math.min(m.objetivo, dineros.get(m.id)?.progreso ?? 0), 0);
    const pctTotal = objetivoTotal > 0 ? Math.round((progresoTotal / objetivoTotal) * 100) : null;
    const sugeridas = PROPUESTAS.filter((p) => !metas.some((m) => m.nombre === p.nombre));
    return (
      <>
        <PageHeader
          titulo="Metas"
          acciones={
            <button type="button" className="cuentas-nueva" onClick={() => setForm({})} aria-label="Nueva meta">
              <Icon name="mas" size={20} stroke={2.2} />
            </button>
          }
        />
        <section className="cuentas-cima" aria-label="Tu ahorro en metas">
          <div className="cuentas-cima-fila">
            <span>Ahorrado en tus metas</span>
            <span>Cada mes</span>
          </div>
          <div className="cuentas-cima-fila cuentas-cima-cifras">
            <Cifra className="cuentas-cifra" cents={disponible} />
            <Cifra className="cuentas-cambio" cents={totalMes} />
          </div>
          {pctTotal !== null && (
            <>
              <div
                className="metas-barra"
                role="progressbar"
                aria-label="Progreso de todas tus metas"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.min(100, pctTotal)}
              >
                <span style={{ width: `${Math.min(100, pctTotal)}%` }} />
              </div>
              <div className="metas-barra-pie">
                <span>{pctTotal} % de tus objetivos</span>
                <span>
                  de <Cifra cents={objetivoTotal} />
                </span>
              </div>
            </>
          )}
        </section>

        <section className="cuentas-mes" aria-label="Resumen">
          <div>
            <span>Metas activas</span>
            <span className="cuentas-mes-cifra">{metas.filter((m) => m.activa).length}</span>
          </div>
          <div>
            <span>Te falta</span>
            <Cifra className="cuentas-mes-cifra" cents={Math.max(0, objetivoTotal - progresoTotal)} />
          </div>
        </section>

        <section className="cuentas-hoja">
          {sugeridas.length > 0 && (
            <Segmented
              opciones={[
                { valor: 'metas', texto: 'Tus metas' },
                { valor: 'ideas', texto: 'Ideas' },
              ]}
              valor={vistaMovil}
              onChange={setVistaMovil}
              block
              etiqueta="Ver"
            />
          )}
          {vistaMovil === 'ideas' && sugeridas.length > 0 ? (
            <div className="metas-ideas">
              {sugeridas.map((p) => (
                <button type="button" className="metas-idea" key={p.nombre} onClick={() => setForm({ sugerida: p })}>
                  <span className="metas-idea-icono" aria-hidden="true">
                    <Icon name={p.icono} size={20} />
                  </span>
                  <span className="metas-idea-texto">
                    {p.nombre}
                    <small>Propuesta: {formatMoney(p.mensual)} al mes</small>
                  </span>
                  <Icon name="mas" size={18} />
                </button>
              ))}
              <p className="metas-nota">
                Estas propuestas son editables. Las transferencias de ahorro no cuentan como gasto en tus presupuestos.
              </p>
            </div>
          ) : metas.length === 0 ? (
            <div className="cuentas-vacio">
              <strong>Aún no tienes metas</strong>
              <span>Crea una meta y empieza a separar tu ahorro.</span>
              <button type="button" className="btn btn-primary" onClick={() => setForm({})}>
                Nueva meta
              </button>
            </div>
          ) : (
            <>
              <div className="presu-pila cuentas-pila">
                {metas.map((m) => {
                  const d = dineros.get(m.id)!;
                  const pct = porcentajeMeta(d.progreso, m.objetivo);
                  const viaje =
                    m.categoriaAhorro === 'viajes' || m.nombre.toLowerCase().includes('viaj') || !!m.desglose?.length;
                  const estado = !m.activa
                    ? 'Pausada'
                    : pct === null
                      ? 'Sin objetivo'
                      : pct >= 100
                        ? 'Conseguida'
                        : `${pct} % ${viaje ? 'financiado' : 'conseguido'}`;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className="presu-ficha cuenta-ficha"
                      data-meta-id={m.id}
                      onClick={() => abrir(m)}
                      aria-haspopup="dialog"
                      aria-label={`Ver meta ${m.nombre}: ${formatMoney(d.disponible)} disponibles. ${estado}`}
                    >
                      <span className="cuenta-ficha-cima">
                        <span className="presu-ficha-icono" aria-hidden="true">
                          <Icon name={iconoMeta(m)} size={17} stroke={2} />
                        </span>
                        <span className="presu-ficha-etiqueta">{estado}</span>
                        <span className="cuenta-ficha-mes">
                          {m.mensual > 0 ? `${formatMoney(m.mensual)} / mes` : 'Sin cuota'}
                        </span>
                      </span>
                      <span className="presu-ficha-fila">
                        <span className="presu-ficha-nombre">{m.nombre}</span>
                        <Cifra className="presu-ficha-cifra" cents={d.disponible} />
                      </span>
                      <span className="cuenta-ficha-pie">
                        <span className="cuenta-ficha-ultimo">
                          {pct === null ? 'Reúne lo que reservas' : `Objetivo ${formatMoney(m.objetivo)}`}
                        </span>
                        {pct !== null && (
                          <span className="meta-ficha-barra" aria-hidden="true">
                            <span style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
              <button type="button" className="metas-asignar" onClick={() => setElegirDestino(true)}>
                <Icon name="transferencia" size={18} />
                Asignar ahorro a una meta
              </button>
            </>
          )}
        </section>
        {ventanas}
      </>
    );
  }

  return (
    <section ref={panel} className={`savings-panel${completo ? ' savings-full' : ' savings-deck-panel'}`}>
      <div className="savings-heading">
        <span className="section-symbol">
          <Icon name="metas" size={28} />
        </span>
        <div>
          <h2>Tu dinero para después</h2>
          <p>Escoge una meta para ver su detalle.</p>
        </div>
      </div>
      {completo && (
        <div className="savings-overview">
          <div className="savings-monthly">
            <span>Cuota de ahorro mensual</span>
            <strong>{formatMoney(totalMes)}</strong>
          </div>
          <div className="savings-monthly">
            <span>Disponible en tus metas</span>
            <strong>
              {formatMoney(metas.reduce((s, m) => s + dineroMeta(m, aportes, cuentas, movimientos).disponible, 0))}
            </strong>
          </div>
          <div className="savings-monthly">
            <span>Metas activas</span>
            <strong>{metas.filter((m) => m.activa).length}</strong>
          </div>
        </div>
      )}
      {completo ? (
        <div className="goal-list goal-preview-grid">
          {metas.map((m) => (
            <article className="goal-preview-card" key={m.id}>
              {m.foto && <img className="neto-photo" alt="" src={m.foto} />}
              <GoalPreview meta={m} dinero={dineroMeta(m, aportes, cuentas, movimientos)} abrir={() => abrir(m)} />
            </article>
          ))}
        </div>
      ) : metas.length > 0 ? (
        <>
          <div
            className="goal-deck"
            role="group"
            aria-label="Metas de ahorro superpuestas"
            style={{ paddingTop: (pila.length - 1) * 76 }}
          >
            {pila.map((m, i) => (
              <GoalPreview
                key={m.id}
                meta={m}
                dinero={dineroMeta(m, aportes, cuentas, movimientos)}
                abrir={() => seleccionar(m)}
                pila
                principal={m.id === principal.id}
                style={{ top: m.id === principal.id ? undefined : i * 76, zIndex: i + 1 }}
              />
            ))}
          </div>
          <p className="goal-deck-hint">
            Pulsa una tarjeta pequeña para ver su resumen. Vuelve a pulsar la principal para abrir el detalle.
          </p>
        </>
      ) : (
        <div className="goal-deck-empty">
          <Icon name="metas" size={32} />
          <p>Crea una meta y empieza a separar tu ahorro.</p>
        </div>
      )}
      <div className="goal-collection-actions">
        <button className={`btn ${completo ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setForm({})}>
          <Icon name="mas" size={16} />
          Nueva meta
        </button>
        {completo && metas.length > 0 && (
          <button className="btn btn-secondary" onClick={() => setElegirDestino(true)}>
            <Icon name="transferencia" size={16} />
            Asignar ahorro a una meta
          </button>
        )}
        {!completo && (
          <a className="text-link" href="#/metas">
            Ver todas mis metas <Icon name="flecha" size={16} />
          </a>
        )}
      </div>
      {completo && PROPUESTAS.some((p) => !metas.some((m) => m.nombre === p.nombre)) && (
        <section className="goal-ideas" aria-labelledby="ideas-metas">
          <h2 className="card-title" id="ideas-metas">
            Ideas para empezar
          </h2>
          <div className="goal-suggestions">
            {PROPUESTAS.filter((p) => !metas.some((m) => m.nombre === p.nombre)).map((p) => (
              <button className="goal-suggestion" key={p.nombre} onClick={() => setForm({ sugerida: p })}>
                <Icon name={p.icono} size={20} />
                <span>
                  {p.nombre}
                  <small>Propuesta: {formatMoney(p.mensual)}/mes</small>
                </span>
                <Icon name="mas" size={16} />
              </button>
            ))}
          </div>
        </section>
      )}
      {completo && (
        <p className="field-hint">
          Estas propuestas son editables. Las transferencias de ahorro no cuentan como gasto en tus presupuestos.
        </p>
      )}
      {ventanas}
    </section>
  );
}

function GoalPreview({
  meta,
  dinero,
  abrir,
  pila = false,
  principal = false,
  style,
}: {
  meta: Meta;
  dinero: ReturnType<typeof dineroMeta>;
  abrir: () => void;
  pila?: boolean;
  principal?: boolean;
  style?: CSSProperties;
}) {
  const viaje =
    meta.categoriaAhorro === 'viajes' || meta.nombre.toLowerCase().includes('viaj') || !!meta.desglose?.length;
  const color = vivo(meta.color ?? (viaje ? COLORES_UX.inversion : COLORES_UX.ingreso));
  const pct = porcentajeMeta(dinero.progreso, meta.objetivo);
  return (
    <button
      type="button"
      className={pila ? 'goal-deck-card' : 'goal-preview'}
      style={{ ...style, '--goal-color': color } as CSSProperties}
      data-meta-id={meta.id}
      data-principal={pila ? principal : undefined}
      aria-haspopup={!pila || principal ? 'dialog' : undefined}
      aria-pressed={pila ? principal : undefined}
      title={meta.nombre}
      aria-label={`${pila && !principal ? 'Seleccionar' : 'Ver'} meta ${meta.nombre}`}
      onClick={abrir}
    >
      <span className="goal-preview-heading">
        <span className="goal-mark" style={{ color }}>
          <Icon name={iconoMeta(meta)} size={22} />
        </span>
        <span className="goal-preview-name">{meta.nombre}</span>
        <Icon name="derecha" size={18} />
      </span>
      <span className="goal-preview-amount">
        <span>Disponible</span>
        <strong>{formatMoney(dinero.disponible)}</strong>
      </span>
      {pila && principal && (
        <span className="goal-deck-progress">
          {pct === null ? (
            <span className="goal-progress-caption">
              <span>Sin objetivo</span>
              <span>Reúne lo que reservas</span>
            </span>
          ) : (
            <>
              <span className="goal-progress-caption">
                <span>
                  {pct} % {viaje ? 'financiado' : 'conseguido'}
                </span>
                <span>Objetivo {formatMoney(meta.objetivo)}</span>
              </span>
              <span
                className="goal-preview-track"
                role="progressbar"
                aria-label={`Progreso de ${meta.nombre}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.max(0, Math.min(100, pct))}
              >
                <span style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
              </span>
            </>
          )}
          <span className="goal-preview-link">
            Ver detalle <Icon name="flecha" size={15} />
          </span>
        </span>
      )}
      {!pila && (
        <span className="goal-preview-progress">
          <span>{pct === null ? 'Sin objetivo' : `Objetivo ${formatMoney(meta.objetivo)}`}</span>
          {pct !== null && (
            <span className="goal-preview-track" aria-hidden="true">
              <span style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
            </span>
          )}
          <span className="goal-preview-link">
            Ver detalle <Icon name="flecha" size={15} />
          </span>
        </span>
      )}
    </button>
  );
}

function GoalTile({
  meta: m,
  cuentas,
  movimientos,
  aportes,
  editar,
  aportar,
}: {
  meta: Meta;
  cuentas: Cuenta[];
  movimientos: Movimiento[];
  aportes: AporteMeta[];
  editar: () => void;
  aportar: () => void;
}) {
  const dinero = dineroMeta(m, aportes, cuentas, movimientos);
  const viaje = m.categoriaAhorro === 'viajes' || m.nombre.toLowerCase().includes('viaj') || !!m.desglose?.length;
  const color = vivo(m.color ?? (viaje ? COLORES_UX.inversion : COLORES_UX.ingreso));
  const bolsillo = cuentas.find((c) => c.id === m.cuentaAhorroId);
  const cuentaAhorro = bolsillo?.cuentaPadreId ? cuentas.find((c) => c.id === bolsillo.cuentaPadreId) : bolsillo;
  const acciones = (
    <>
      <div className="goal-footer">
        <span>{formatMoney(m.mensual)} / mes</span>
        <button className="btn btn-secondary" onClick={aportar}>
          <Icon name="mas" size={16} />
          Aportar / recuperar meses
        </button>
      </div>
      <GoalActions meta={m} disponible={dinero.disponible} />
    </>
  );
  return (
    <article className="goal-tile">
      <div className="goal-main">
        {m.foto && (
          <img src={m.foto} alt="" style={{ width: '100%', height: 156, objectFit: 'cover', borderRadius: 16 }} />
        )}
        <div className="goal-top">
          <span className="goal-mark" style={{ color }}>
            <Icon name={iconoMeta(m)} size={23} />
          </span>
          <h3>
            {m.nombre}
            <small className="goal-kind">
              {viaje ? 'Viajes' : m.categoriaAhorro === 'otros' ? 'Otro destino' : 'Ahorro general'}
              {!m.activa ? ' · Pausada' : ''}
            </small>
          </h3>
          <button className="btn btn-ghost btn-icon" onClick={editar} aria-label={`Editar meta ${m.nombre}`}>
            <Icon name="editar" size={18} />
          </button>
        </div>
        {m.cuentaOrigenId && (
          <p className="goal-route">
            {cuentas.find((c) => c.id === m.cuentaOrigenId)?.nombre ?? 'Cuenta de origen'}{' '}
            <Icon name="flecha" size={14} /> {cuentaAhorro?.nombre ?? m.nombre}
          </p>
        )}
        <div className="goal-totals">
          <span>Disponible en esta meta</span>
          <strong>{formatMoney(dinero.disponible)}</strong>
        </div>
        {m.objetivo > 0 ? (
          <>
            <div className="goal-progress-caption">
              <span>
                {porcentajeMeta(dinero.progreso, m.objetivo)} % {viaje ? 'financiado' : 'conseguido'}
              </span>
              <span>Objetivo {formatMoney(m.objetivo)}</span>
            </div>
            <Progress valor={dinero.progreso} total={m.objetivo} etiqueta={`Progreso de ${m.nombre}`} color={color} />
          </>
        ) : (
          <div className="goal-progress-caption">
            <span>Sin objetivo</span>
            <span>Reúne lo que reservas</span>
          </div>
        )}
        {m.objetivo > dinero.progreso && (
          <p className="field-hint">
            {m.mensual > 0 && m.activa
              ? 'Estimación · ' +
                monthLabel(addMonths(monthKey(todayISO()), Math.ceil((m.objetivo - dinero.progreso) / m.mensual))) +
                ' · '
              : ''}
            Para llegar en un año, reserva {formatMoney(Math.ceil((m.objetivo - dinero.progreso) / 12))} al mes.
          </p>
        )}
        <div className="goal-money-details">
          <span>
            Acumulado <b>{formatMoney(dinero.aportado)}</b>
          </span>
          <span>
            Gastado <b>{formatMoney(dinero.gastado)}</b>
          </span>
          {dinero.retirado > 0 && (
            <span>
              Repartido a otro destino <b>{formatMoney(dinero.retirado)}</b>
            </span>
          )}
        </div>
        {acciones}
        {m.cuentaOrigenId &&
          m.activa &&
          m.automatica &&
          m.mesInicio <= monthKey(todayISO()) &&
          !aportes.some((a) => a.metaId === m.id && a.mes === monthKey(todayISO()) && a.origen !== 'plan') &&
          (m.objetivo === 0 || dinero.disponible < m.objetivo) && (
            <p className="field-hint">
              Reserva pendiente. Disponible en origen:{' '}
              {formatMoney(saldoParaReservar(m.cuentaOrigenId, cuentas, movimientos))}. Se intentará de nuevo cuando
              haya saldo.
            </p>
          )}
      </div>
      {viaje && <TripBreakdown meta={m} />}
    </article>
  );
}
