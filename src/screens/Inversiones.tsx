import { COLORES_INVERSION } from '../lib/colors';
import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { config } from '../config/neto.config';
import { useHistorialCartera, useInversiones } from '../db/hooks';
import { aplicarCotizaciones, borrarInversion, guardarInversion } from '../db/finance';
import type { Inversion } from '../db/types';
import { todayISO, isISODate, monthKey, lastMonths, monthLabel, monthShortLabel } from '../lib/dates';
import { formatMoney, formatPrecio } from '../lib/money';
import { parseDecimal, valorInversion } from '../lib/investments';
import { cargarCotizaciones, fechaPrecio, precioAntiguo, type Cotizacion } from '../lib/quotes';
import { PageHeader } from '../layout/Shell';
import { Icon } from '../ui/Icon';
import { InversionDetalle } from '../ui/InversionDetalle';
import { InversionIcon } from '../ui/InversionIcon';
import { BuscadorActivos } from '../ui/BuscadorActivos';
import { Sparkline } from '../ui/Sparkline';
import { historialEnRango } from '../lib/mercado';

/** Icono de cada tipo de inversión (nombres de src/lib/iconos.ts). */
const ICONO_TIPO: Record<string, string> = {
  cripto: 'cripto',
  divisa: 'efectivo',
  accion: 'inversion',
  fondo: 'presupuestos',
  otra: 'otros',
};
import { AmountInput, useAmountField } from '../ui/AmountInput';
import { Modal, useConfirm, useToast } from '../ui/Modal';
import { Segmented } from '../ui/Segmented';
import { Cifra } from '../ui/Panel';
import { CapsulasValor } from '../ui/CapsulasMes';
import { useEsMovil } from '../ui/hoja';

/** Meses de la evolución de la cartera. */
const MESES_EVOLUCION = 6;
import { contar } from '../lib/plural';

function Formulario({
  actual,
  cotizaciones,
  cerrar,
}: {
  actual?: Inversion;
  cotizaciones: Cotizacion[];
  cerrar: () => void;
}) {
  const [activo, setActivo] = useState(actual?.activoId ?? '');
  // Al añadir se empieza buscando; al editar, se ve el activo elegido y se puede cambiar.
  const [eligiendo, setEligiendo] = useState(!actual);
  const [nombre, setNombre] = useState(actual?.nombre ?? '');
  const [tipo, setTipo] = useState<Inversion['tipo']>(actual?.tipo ?? 'otra');
  const [cantidad, setCantidad] = useState(actual?.cantidad.toString() ?? '');
  const coste = useAmountField(actual?.coste);
  const [precio, setPrecio] = useState(actual?.precioEUR.toString() ?? '');
  const [fecha, setFecha] = useState(actual?.precioFecha.slice(0, 10) ?? todayISO());
  const [nota, setNota] = useState(actual?.nota ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const quote = cotizaciones.find((q) => q.id === activo);
  const confirmar = useConfirm();
  const avisar = useToast();
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const unidades = parseDecimal(cantidad);
      if (unidades === null || unidades <= 0)
        throw new Error('Introduce una cantidad positiva, sin separadores de miles.');
      if (activo && !quote) throw new Error('Espera a que se cargue la cotización o selecciona valoración manual.');
      const valor = quote?.precioEUR ?? parseDecimal(precio);
      if (valor === null) throw new Error('Introduce un precio por unidad válido en euros.');
      if (coste.cents === null || coste.cents < 0)
        throw new Error('Introduce el coste total de compra en euros (puede ser 0).');
      if (!activo && (!fecha || !isISODate(fecha) || fecha > todayISO()))
        throw new Error('Elige una fecha de valoración válida, hasta hoy.');
      await guardarInversion(
        {
          nombre,
          tipo: quote?.tipo ?? tipo,
          activoId: activo || null,
          cantidad: unidades,
          coste: coste.cents,
          precioEUR: valor,
          precioFecha: quote?.fecha ?? fecha,
          fuente: quote?.fuente ?? 'Manual',
          nota,
        },
        actual?.id,
      );
      avisar(actual ? 'Posición actualizada' : 'Inversión añadida');
      cerrar();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal titulo={actual ? 'Editar posición' : 'Añadir inversión'} onClose={cerrar}>
      <form className="modal-body" onSubmit={guardar}>
        {eligiendo ? (
          <div className="field">
            <label className="field-label" htmlFor="inv-asset">
              Busca la inversión
            </label>
            <BuscadorActivos
              cotizaciones={cotizaciones}
              onElegir={(q) => {
                setActivo(q.id);
                setNombre(q.nombre);
                setTipo(q.tipo);
                setEligiendo(false);
              }}
              onManual={() => {
                setActivo('');
                setEligiendo(false);
              }}
            />
          </div>
        ) : (
          <div className="field">
            <span className="field-label">Activo</span>
            <div className="activos-elegido">
              {quote || actual?.activoId ? (
                <InversionIcon
                  inversion={{ activoId: activo || null, nombre, tipo: quote?.tipo ?? tipo }}
                  icono={ICONO_TIPO[quote?.tipo ?? tipo] ?? 'otros'}
                  color="#71717a"
                  size={34}
                />
              ) : (
                <span className="activos-manual" aria-hidden="true">
                  <Icon name="otros" size={18} />
                </span>
              )}
              <span className="activos-texto">
                <span className="activos-nombre">
                  {quote ? quote.nombre : activo ? `${actual?.nombre ?? activo}` : 'Otra inversión'}
                </span>
                <span className="activos-sub">
                  {quote
                    ? `${quote.simbolo} · ${formatPrecio(quote.precioEUR)} · ${quote.fuente}`
                    : activo
                      ? 'Cotización no disponible ahora mismo'
                      : 'Valoración manual: pones tú el precio'}
                </span>
              </span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEligiendo(true)}>
                Cambiar
              </button>
            </div>
          </div>
        )}
        {!eligiendo && (
          <>
            <div className="field">
              <label className="field-label" htmlFor="inv-name">
                Nombre de la posición
              </label>
              <input
                id="inv-name"
                className="input"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                maxLength={80}
                required
                placeholder="Mi cartera de Bitcoin, fondo indexado…"
              />
            </div>
            {!activo && (
              <div className="field">
                <label className="field-label" htmlFor="inv-type">
                  Tipo
                </label>
                <select
                  id="inv-type"
                  className="select"
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value as Inversion['tipo'])}
                >
                  {config.inversiones.tipos.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nombre}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="field-row">
              <div className="field">
                <label className="field-label" htmlFor="inv-quantity">
                  Cantidad / unidades
                </label>
                <input
                  id="inv-quantity"
                  className="input"
                  inputMode="decimal"
                  value={cantidad}
                  onChange={(e) => setCantidad(e.target.value)}
                  required
                  placeholder="0,25"
                />
                <span className="field-hint">Hasta 12 decimales, sin separadores de miles.</span>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="inv-cost">
                  Coste total de compra (€)
                </label>
                <AmountInput id="inv-cost" texto={coste.texto} onChange={coste.setTexto} />
                <span className="field-hint">Lo pagado por todas estas unidades, incluidas comisiones.</span>
              </div>
            </div>
            {!activo ? (
              <div className="field-row">
                <div className="field">
                  <label className="field-label" htmlFor="inv-price">
                    Precio por unidad (€)
                  </label>
                  <input
                    id="inv-price"
                    className="input"
                    inputMode="decimal"
                    value={precio}
                    onChange={(e) => setPrecio(e.target.value)}
                    required
                    placeholder="123,45"
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="inv-date">
                    Fecha de valoración
                  </label>
                  <input
                    id="inv-date"
                    className="input"
                    type="date"
                    value={fecha}
                    onChange={(e) => setFecha(e.target.value)}
                    required
                  />
                </div>
              </div>
            ) : (
              quote && (
                <div className="finance-notice">
                  {new Intl.NumberFormat('es-ES', {
                    style: 'currency',
                    currency: 'EUR',
                    maximumFractionDigits: 6,
                  }).format(quote.precioEUR)}{' '}
                  por unidad · {fechaPrecio(quote.fecha)}
                  <br />
                  <span className="field-hint">
                    {quote.fuente}
                    {precioAntiguo(quote.fecha) ? ' · Precio anterior a 48 horas' : ''}
                  </span>
                </div>
              )
            )}
            <div className="field">
              <label className="field-label" htmlFor="inv-note">
                Notas
              </label>
              <input
                id="inv-note"
                className="input"
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                maxLength={250}
                placeholder="Plataforma o información de la posición"
              />
            </div>
            <p className="field-hint">
              Registrar una posición no hace una compra ni mueve el saldo de tus cuentas. Su valor suma aparte en tu
              patrimonio, en Cuentas.
            </p>
          </>
        )}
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
                    titulo: 'Eliminar posición',
                    mensaje: `Se eliminará «${actual.nombre}» de tu cartera actual. Su valor anterior seguirá en el histórico. Esto no vende el activo.`,
                    confirmar: 'Eliminar',
                    peligro: true,
                  })
                ) {
                  try {
                    await borrarInversion(actual.id);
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
          {!eligiendo && (
            <button className="btn btn-primary" disabled={busy}>
              {busy ? 'Guardando…' : 'Guardar'}
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}

export function Inversiones() {
  const inversiones = useInversiones();
  const historial = useHistorialCartera();
  const [cotizaciones, setCotizaciones] = useState<Cotizacion[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<{ actual?: Inversion } | null>(null);
  const [filtro, setFiltro] = useState('');
  const [detalle, setDetalle] = useState<string | null>(null);
  const [vista, setVista] = useState<'cartera' | 'evolucion'>('cartera');
  const esMovil = useEsMovil();
  const avisar = useToast();
  const actualizar = useCallback(
    async (signal?: AbortSignal, manual = false) => {
      setBusy(true);
      setError('');
      try {
        const precios = await cargarCotizaciones(signal);
        if (signal?.aborted) return;
        await aplicarCotizaciones(precios);
        if (signal?.aborted) return;
        setCotizaciones(precios);
        if (manual) avisar('Cotizaciones consultadas. Revisa la fecha de cada activo.');
      } catch (e) {
        if (!signal?.aborted)
          setError(e instanceof Error ? e.message : 'No se pudo actualizar. Se conservan tus precios guardados.');
      } finally {
        if (!signal?.aborted) setBusy(false);
      }
    },
    [avisar],
  );
  useEffect(() => {
    const controller = new AbortController();
    void actualizar(controller.signal);
    return () => controller.abort();
  }, [actualizar]);
  // Valor por unidad que Neto ha guardado cada día, para inversiones sin cotización de mercado.
  const historialUnidad = (i: Inversion) =>
    historial
      .filter((h) => h.valores[i.id] !== undefined && i.cantidad > 0)
      .map((h) => ({ fecha: h.fecha.slice(0, 10), precioEUR: h.valores[i.id] / 100 / i.cantidad }));
  const total = inversiones.reduce((s, i) => s + valorInversion(i), 0);
  const coste = inversiones.reduce((s, i) => s + i.coste, 0);
  const reparto = config.inversiones.tipos
    .map((t) => ({
      id: t.id,
      nombre: t.nombre,
      importe: inversiones.filter((v) => v.tipo === t.id).reduce((s, v) => s + valorInversion(v), 0),
      color: COLORES_INVERSION[t.id],
    }))
    .filter((p) => p.importe > 0);
  const antiguas = inversiones.filter((i) => precioAntiguo(i.precioFecha)).length;
  const automaticasSinPrecio = inversiones.filter(
    (i) => i.activoId && !cotizaciones.some((q) => q.id === i.activoId),
  ).length;
  // Sin inversiones, la pantalla solo explica cómo empezar: nada de cifras vacías a cero.
  const vacia = !inversiones.length;
  const ganancia = total - coste;
  const pct = coste > 0 ? (ganancia / coste) * 100 : null;
  const textoPct = (n: number) =>
    `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toLocaleString('es-ES', { maximumFractionDigits: 1 })} %`;
  const sumaReparto = reparto.reduce((t, p) => t + p.importe, 0);
  // Lo que valía la cartera al cerrar cada uno de los últimos meses (el último valor guardado de cada mes).
  const mesActual = monthKey(todayISO());
  const porMes = lastMonths(mesActual, MESES_EVOLUCION)
    .map((m) => {
      const delMes = historial.filter((h) => h.fecha.slice(0, 7) === m);
      return delMes.length ? { mes: m, valor: delMes[delMes.length - 1].total } : null;
    })
    .filter((x): x is { mes: string; valor: number } => x !== null);
  const cambioEvolucion = porMes.length > 1 ? porMes[porMes.length - 1].valor - porMes[0].valor : 0;
  const tiposConInversion = config.inversiones.tipos.filter((t) => inversiones.some((i) => i.tipo === t.id));
  const visibles = inversiones.filter((i) => !filtro || i.tipo === filtro);

  const cabecera = (
    <PageHeader
      titulo="Inversión"
      acciones={
        // Sin inversiones, la hoja ya trae su botón «Añadir inversión»: en el móvil no se repite arriba.
        esMovil && vacia ? undefined : esMovil ? (
          <button type="button" className="cuentas-nueva" aria-label="Añadir inversión" onClick={() => setForm({})}>
            <Icon name="mas" size={20} />
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={() => setForm({})}>
            <Icon name="mas" size={16} />
            Añadir inversión
          </button>
        )
      }
    />
  );
  const aviso = error ? (
    <div className="finance-notice inv-aviso" role="alert">
      {error}
    </div>
  ) : null;
  const cima = (
    <section className="cuentas-cima" aria-label="Tu cartera">
      <div className="cuentas-cima-fila">
        <span>Lo que vale tu cartera</span>
        <span>{ganancia === 0 ? 'Sin cambios' : ganancia > 0 ? 'Has ganado' : 'Has perdido'}</span>
      </div>
      <div className="cuentas-cima-fila cuentas-cima-cifras">
        <Cifra className="cuentas-cifra" cents={total} />
        <Cifra className={`cuentas-cambio${ganancia < 0 ? ' danger-text' : ''}`} cents={ganancia} signo="siempre" />
      </div>
      {sumaReparto > 0 && (
        <>
          <div
            className="cuentas-barra"
            role="img"
            aria-label={reparto.map((p) => `${p.nombre} ${formatMoney(p.importe)}`).join(', ')}
          >
            {reparto.map((p) => (
              <span key={p.id} style={{ flexGrow: p.importe / sumaReparto, '--parte': p.color } as CSSProperties} />
            ))}
          </div>
          <ul className="cuentas-leyenda">
            {reparto.map((p) => (
              <li key={p.id} style={{ '--parte': p.color } as CSSProperties}>
                <i aria-hidden="true" />
                {p.nombre}
                <Cifra className="cuentas-leyenda-cifra" cents={p.importe} />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
  const mesHoja = (
    <section className="cuentas-mes" aria-label="Lo que pusiste">
      <div>
        <span>Lo que pusiste</span>
        <Cifra className="cuentas-mes-cifra" cents={coste} />
      </div>
      <div>
        <span>Rentabilidad</span>
        <span className={`cuentas-mes-cifra inv-rentabilidad${pct !== null && pct < 0 ? ' danger-text' : ''}`}>
          {pct === null ? '—' : textoPct(pct)}
        </span>
      </div>
    </section>
  );
  const avisosPrecio =
    antiguas > 0 || (!busy && automaticasSinPrecio > 0) ? (
      <p className="metas-nota inv-nota">
        {antiguas > 0 &&
          `${contar(antiguas, 'posición tiene', 'posiciones tienen')} precios anteriores a ${config.inversiones.antiguedadAvisoHoras} horas. `}
        {!busy &&
          automaticasSinPrecio > 0 &&
          `${contar(automaticasSinPrecio, 'posición conserva', 'posiciones conservan')} el precio guardado porque no hay una cotización disponible en el catálogo. `}
        Consulta la fecha y la fuente antes de interpretar el total.
      </p>
    ) : null;
  const actualizarBoton = (
    <button
      type="button"
      className="metas-asignar inv-actualizar"
      disabled={busy}
      onClick={() => void actualizar(undefined, true)}
    >
      <Icon name="recurrentes" size={18} />
      <span>{busy ? 'Consultando precios…' : 'Actualizar precios'}</span>
    </button>
  );
  const notas = (
    <>
      <p className="metas-nota inv-nota">
        La subida o bajada compara con lo que pusiste. No incluye ventas, dividendos ni impuestos.
      </p>
      <p className="metas-nota inv-nota">
        Precios publicados aproximadamente cada 6 horas, sujetos a disponibilidad y horario del mercado. Las divisas
        usan el último cambio de referencia del BCE; las acciones en otra moneda se convierten a euros. Las posiciones
        manuales se actualizan al editar su valoración. No se envían tus posiciones a los proveedores.
      </p>
    </>
  );
  const lista = (
    <>
      {tiposConInversion.length > 1 && (
        <div className="movs-tipos inv-tipos" role="group" aria-label="Qué inversiones ver">
          {[{ id: '', nombre: 'Todas' }, ...tiposConInversion].map((t) => (
            <button
              key={t.id || 'todas'}
              type="button"
              className="chip"
              aria-pressed={filtro === t.id}
              onClick={() => setFiltro(t.id)}
            >
              {t.nombre}
            </button>
          ))}
        </div>
      )}
      <div className="presu-pila cuentas-pila">
        {visibles.map((i) => {
          const valor = valorInversion(i);
          const serie = historialEnRango(
            cotizaciones.find((q) => q.id === i.activoId)?.historial ?? historialUnidad(i),
            config.inversiones.diasMiniGrafica,
            todayISO(),
          );
          const cambio = valor - i.coste;
          const tipo = config.inversiones.tipos.find((t) => t.id === i.tipo)?.nombre ?? 'Inversión';
          return (
            <button
              key={i.id}
              type="button"
              className="presu-ficha cuenta-ficha inv-ficha"
              onClick={() => setDetalle(i.id)}
              aria-label={`${i.nombre}, ${tipo}: vale ${formatMoney(valor)}, ${cambio === 0 ? 'sin cambios' : `${formatMoney(cambio, { signo: 'siempre' })} desde que la compraste`}. Ver el detalle`}
            >
              <span className="cuenta-ficha-cima">
                <span className="presu-ficha-icono inv-ficha-icono" aria-hidden="true">
                  <InversionIcon
                    inversion={i}
                    icono={ICONO_TIPO[i.tipo] ?? 'inversion'}
                    color={COLORES_INVERSION[i.tipo]}
                    size={34}
                  />
                </span>
                <span className="presu-ficha-etiqueta">
                  {tipo} · {i.activoId ? 'Cotización' : 'Manual'}
                </span>
                <span className="cuenta-ficha-mes">
                  {i.coste > 0 ? textoPct((cambio / i.coste) * 100) : formatMoney(cambio, { signo: 'siempre' })}
                </span>
              </span>
              <span className="presu-ficha-fila">
                <span className="presu-ficha-nombre">{i.nombre}</span>
                <Cifra className="presu-ficha-cifra" cents={valor} />
              </span>
              <span className="cuenta-ficha-pie">
                <span className="cuenta-ficha-ultimo">
                  {i.cantidad.toLocaleString('es-ES', { maximumFractionDigits: 12 })} × {formatPrecio(i.precioEUR)} ·{' '}
                  {fechaPrecio(i.precioFecha)}
                </span>
                {new Set(serie.map((x) => x.precioEUR)).size > 1 && (
                  <Sparkline puntos={serie} dias={config.inversiones.diasMiniGrafica} width={76} height={26} />
                )}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
  const evolucion = (
    <div className="cuentas-evolucion">
      {porMes.length > 1 ? (
        <p>
          Desde {monthLabel(porMes[0].mes)} tu cartera ha {cambioEvolucion >= 0 ? 'ganado' : 'perdido'}{' '}
          <Cifra className="cuentas-evolucion-cifra" cents={Math.abs(cambioEvolucion)} />
        </p>
      ) : (
        <p>Neto guarda lo que vale tu cartera cada día que la abres; aquí verás cómo cambia mes a mes.</p>
      )}
      {porMes.length > 1 && (
        <CapsulasValor
          soloAlElegir={!esMovil}
          titulo={`Lo que valía tu cartera al cerrar cada mes`}
          datos={porMes.map((e) => ({
            clave: e.mes,
            etiqueta: monthShortLabel(e.mes),
            nombre: monthLabel(e.mes),
            enCurso: e.mes === mesActual,
            valor: e.valor,
          }))}
        />
      )}
      <p className="metas-nota inv-nota">
        Incluye compras, ventas y cambios de cantidad: no es una rentabilidad ajustada por aportaciones. El detalle de
        cada inversión muestra su precio de mercado.
      </p>
    </div>
  );
  const vacio = (
    <div className="cuentas-vacio">
      <strong>Empieza a reunir tus inversiones</strong>
      <span>
        Añade cripto, divisas, acciones, fondos u otros activos y verás cuánto valen hoy y cómo cambian. Todo se guarda
        cifrado en tu cuenta.
      </span>
      <button type="button" className="btn btn-primary" onClick={() => setForm({})}>
        Añadir inversión
      </button>
    </div>
  );
  const modales = (
    <>
      {detalle &&
        (() => {
          const i = inversiones.find((x) => x.id === detalle);
          if (!i) return null;
          return (
            <InversionDetalle
              inversion={i}
              cotizacion={cotizaciones.find((q) => q.id === i.activoId)}
              historialPropio={historialUnidad(i)}
              icono={ICONO_TIPO[i.tipo] ?? 'inversion'}
              color={COLORES_INVERSION[i.tipo]}
              onEditar={() => {
                setDetalle(null);
                setForm({ actual: i });
              }}
              onClose={() => setDetalle(null)}
            />
          );
        })()}
      {form && <Formulario actual={form.actual} cotizaciones={cotizaciones} cerrar={() => setForm(null)} />}
    </>
  );

  if (vacia)
    return (
      <>
        {cabecera}
        {esMovil ? (
          <section className="cuentas-hoja inv-hoja">
            {aviso}
            {vacio}
          </section>
        ) : (
          <div className="cuentas-escena inv-escena">
            <div className="cuentas-lado">
              {aviso}
              {vacio}
            </div>
          </div>
        )}
        {modales}
      </>
    );
  if (esMovil)
    return (
      <>
        {cabecera}
        {cima}
        {mesHoja}
        <section className="cuentas-hoja inv-hoja">
          {aviso}
          <Segmented
            opciones={[
              { valor: 'cartera', texto: 'Inversiones' },
              { valor: 'evolucion', texto: 'Evolución' },
            ]}
            valor={vista}
            onChange={setVista}
            block
            etiqueta="Ver"
          />
          {vista === 'evolucion' ? (
            evolucion
          ) : (
            <>
              {lista}
              {avisosPrecio}
              {actualizarBoton}
              {notas}
            </>
          )}
        </section>
        {modales}
      </>
    );
  // En el ordenador, la cartera y su evolución a la izquierda; las inversiones a la derecha.
  return (
    <>
      {cabecera}
      <div className="cuentas-escena inv-escena">
        <div className="cuentas-columna">
          <div className="cuentas-lado">
            {cima}
            {mesHoja}
          </div>
          <section className="inv-lado-acciones" aria-label="Precios">
            {actualizarBoton}
            {avisosPrecio}
          </section>
          <section className="cuentas-evolucion-hoja" aria-labelledby="inv-evolucion-titulo">
            <h2 className="card-title" id="inv-evolucion-titulo">
              Evolución
            </h2>
            {evolucion}
          </section>
        </div>
        <div className="cuentas-cuerpo">
          <section className="cuentas-hoja inv-hoja">
            {aviso}
            {lista}
            {notas}
          </section>
        </div>
      </div>
      {modales}
    </>
  );
}
