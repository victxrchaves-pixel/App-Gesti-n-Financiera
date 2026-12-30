import { Foto, prepararImagen } from './Foto';
import { etiquetaFecha } from '../lib/teclado';
import { CifraTecleada, TecladoNumerico } from './Teclado';
import { Icon } from './Icon';
import { iconoCategoria } from '../lib/iconos';
import { iconoSubcategoria, proponerSubcategoria, subcategoriasDe } from '../lib/subcategorias';
import { colorCategoria } from '../config/neto.config';
import { useEspacio, useCategoriasEspacio } from './Espacio';
import { useMemo, useState } from 'react';
import { useAjustes, useCuentas, useMovimientos } from '../db/hooks';
import {
  actualizarMovimiento,
  borrarMovimiento,
  crearMovimiento,
  validarMovimiento,
  type DatosMovimiento,
} from '../db/repo';
import type { Cuenta, Movimiento, Subcategoria, TipoMovimiento } from '../db/types';
import { RegistrarDevolucion } from './RegistrarDevolucion';
import { parseMoney, formatMoney, codigoMoneda } from '../lib/money';
import { aPrincipal, convertir, monedaDeCuenta } from '../lib/cambio';
import { todayISO } from '../lib/dates';
import { AmountInput, useAmountField } from './AmountInput';
import { Modal, useConfirm, useToast } from './Modal';
import { Segmented } from './Segmented';

const TIPOS = [
  { valor: 'gasto', texto: 'Gasto' },
  { valor: 'ingreso', texto: 'Ingreso' },
  { valor: 'transferencia', texto: 'Transferencia' },
] as const;

const CLAVE_ULTIMA_CUENTA = 'neto.ultimaCuenta';

function leerUltimaCuenta(): string | null {
  try {
    return localStorage.getItem(CLAVE_ULTIMA_CUENTA);
  } catch {
    return null;
  }
}

function OpcionesCuentas({ cuentas, autonomo }: { cuentas: Cuenta[]; autonomo: boolean }) {
  if (!autonomo)
    return (
      <>
        {cuentas.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nombre}
          </option>
        ))}
      </>
    );
  return (
    <>
      {(['personal', 'negocio'] as const).map((a) => {
        const lista = cuentas.filter((c) => c.ambito === a);
        return lista.length ? (
          <optgroup key={a} label={a === 'personal' ? 'Personal' : 'Negocio'}>
            {lista.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </optgroup>
        ) : null;
      })}
    </>
  );
}

export function MovimientoForm({
  movimiento,
  tipoInicial,
  cuentaPreferida,
  destinoPreferido,
  importeInicial,
  notaInicial,
  onClose,
}: {
  movimiento?: Movimiento;
  tipoInicial?: TipoMovimiento;
  /** Cuenta ya elegida al abrir el formulario (por ejemplo, desde la ficha de una cuenta). */
  cuentaPreferida?: string;
  /** Destino ya elegido para una transferencia (por ejemplo, «Me pago a mí»). */
  destinoPreferido?: string;
  /** Importe ya escrito al abrir (céntimos), por ejemplo lo que Neto propone pasarte. */
  importeInicial?: number;
  /** Nota ya escrita al abrir. */
  notaInicial?: string;
  onClose: () => void;
}) {
  const ajustes = useAjustes();
  const autonomo = ajustes?.autonomo ?? false;
  const todasCuentas = useCuentas();
  const cuentas = useMemo(
    () =>
      todasCuentas.filter(
        (c) =>
          (!c.eliminada && !c.archivada && !c.cuentaPadreId && !c.ahorroGeneral) ||
          c.id === movimiento?.cuentaId ||
          c.id === movimiento?.cuentaDestinoId,
      ),
    [todasCuentas, movimiento],
  );
  const espacio = useEspacio();
  // La cuenta de origen es siempre del espacio en el que estás; el destino de una transferencia
  // puede ser del otro (por ejemplo, pasarte dinero del negocio a lo personal).
  const cuentasEspacio = useMemo(
    () => cuentas.filter((c) => c.ambito === espacio || c.id === movimiento?.cuentaId),
    [cuentas, espacio, movimiento?.cuentaId],
  );
  const categorias = useCategoriasEspacio();
  const movimientos = useMovimientos();
  const confirmar = useConfirm();
  const avisar = useToast();

  const [tipo, setTipo] = useState<TipoMovimiento>(movimiento?.tipo ?? tipoInicial ?? 'gasto');
  const [fecha, setFecha] = useState(movimiento?.fecha ?? todayISO());
  const ultima = cuentaPreferida ?? leerUltimaCuenta();
  // Hasta que la persona elija, se proponen cuentas con los datos ya cargados (las cuentas llegan
  // un instante después de abrir el formulario).
  const [cuentaElegida, setCuentaId] = useState<string | null>(movimiento?.cuentaId ?? null);
  const [destinoElegido, setDestinoId] = useState<string | null>(movimiento?.cuentaDestinoId ?? null);
  const cuentaId =
    cuentaElegida ?? (cuentasEspacio.some((c) => c.id === ultima) ? ultima! : (cuentasEspacio[0]?.id ?? ''));
  const destinoId =
    destinoElegido ??
    (destinoPreferido && cuentas.some((c) => c.id === destinoPreferido && c.id !== cuentaId)
      ? destinoPreferido
      : (cuentasEspacio.find((c) => c.id !== cuentaId)?.id ?? ''));
  // Cada cuenta apunta en su moneda: el importe se escribe en la de la cuenta de origen y, en una
  // transferencia a una cuenta de otra moneda, también lo que llega (lo que dio el banco).
  const principal = codigoMoneda();
  const monedaOrigen = monedaDeCuenta(cuentas.find((c) => c.id === cuentaId));
  const monedaDestino = monedaDeCuenta(cuentas.find((c) => c.id === destinoId));
  const origenOtra = monedaOrigen !== principal;
  const importe = useAmountField(movimiento?.importeCuenta ?? movimiento?.importe ?? importeInicial, monedaOrigen);
  const llega = useAmountField(
    movimiento?.importeDestino ?? (movimiento?.importeCuenta !== undefined ? movimiento.importe : undefined),
    monedaDestino,
  );
  const mostrarLlega = tipo === 'transferencia' && !!destinoId && monedaDestino !== monedaOrigen;
  const tecleado = importe.cents ?? 0;
  const llegaCents = mostrarLlega ? (llega.cents ?? 0) : 0;
  const estimado = origenOtra && tecleado > 0 ? aPrincipal(tecleado, monedaOrigen, fecha) : null;
  const llegaria = mostrarLlega && tecleado > 0 ? convertir(tecleado, monedaOrigen, monedaDestino, fecha) : null;
  const [categoriaId, setCategoriaId] = useState<string | undefined>(movimiento?.categoriaId);
  // undefined: aún sin tocar (vale la propuesta); null: «sin subcategoría» elegido a propósito.
  const [subElegida, setSubElegida] = useState<string | null | undefined>(
    movimiento ? (movimiento.subcategoriaId ?? null) : undefined,
  );
  const [ticket, foto] = useState(movimiento?.ticket);
  const [nota, setNota] = useState(movimiento?.nota ?? notaInicial ?? '');
  const [busy, setBusy] = useState(false);
  const [devolver, setDevolver] = useState(false);
  const [quiereDividir, setDividir] = useState(!!movimiento?.reparto?.length);
  const dividir = quiereDividir && !origenOtra;
  const [partes, setPartes] = useState(
    () =>
      movimiento?.reparto?.map((p) => ({
        categoriaId: p.categoriaId,
        texto: String(p.importe / 100).replace('.', ','),
      })) ?? [
        { categoriaId: '', texto: '' },
        { categoriaId: '', texto: '' },
      ],
  );
  const [todasCategorias, setTodasCategorias] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // En el móvil, un movimiento nuevo se apunta con el teclado propio y los detalles en pastillas.
  // «Más» abre el formulario completo con lo ya escrito; al editar se usa siempre el completo.
  const [rapido, setRapido] = useState(
    () => !movimiento && typeof window !== 'undefined' && window.matchMedia?.('(max-width: 640px)').matches === true,
  );
  const [notaAbierta, setNotaAbierta] = useState(false);
  const [estadoFoto, setEstadoFoto] = useState('');

  const catsTipo = categorias.filter((c) => c.tipo === (tipo === 'ingreso' ? 'ingreso' : 'gasto'));
  const frecuentes = [...catsTipo].sort(
    (a, b) =>
      movimientos.filter(
        (m) => m.tipo === tipo && (m.categoriaId === b.id || m.reparto?.some((p) => p.categoriaId === b.id)),
      ).length -
      movimientos.filter(
        (m) => m.tipo === tipo && (m.categoriaId === a.id || m.reparto?.some((p) => p.categoriaId === a.id)),
      ).length,
  );
  const visibles = todasCategorias ? frecuentes : frecuentes.filter((c, i) => i < 6 || c.id === categoriaId);
  // El reparto suma en la moneda principal: en una cuenta en otra moneda no se divide.
  const reparto =
    dividir && tipo !== 'transferencia'
      ? partes.map((p) => ({ categoriaId: p.categoriaId, importe: parseMoney(p.texto) ?? 0 }))
      : undefined;
  const sumaReparto = reparto?.reduce((s, p) => s + p.importe, 0) ?? 0;
  const categoriaValida = catsTipo.some((c) => c.id === categoriaId) ? categoriaId : undefined;
  const categoriaElegida = catsTipo.find((c) => c.id === categoriaValida);
  const subcategorias = dividir || tipo === 'transferencia' ? [] : subcategoriasDe(categoriaElegida);
  const subPropuesta = subElegida === undefined ? proponerSubcategoria(categoriaElegida, nota, movimientos) : undefined;
  const subcategoriaId = subcategorias.find((s) => s.id === (subElegida === undefined ? subPropuesta : subElegida))?.id;
  const elegirCategoria = (id: string) => {
    if (id !== categoriaValida) setSubElegida(undefined);
    setCategoriaId(id);
    setError(null);
  };

  const datos: DatosMovimiento = {
    tipo,
    fecha,
    // Desde una cuenta en otra moneda, el importe en la principal lo calcula Neto al cambio del día,
    // salvo que se diga lo que llega a una cuenta en la principal.
    importe: origenOtra ? (mostrarLlega && monedaDestino === principal ? llegaCents : 0) : tecleado,
    importeCuenta: origenOtra ? tecleado : undefined,
    importeDestino: mostrarLlega && monedaDestino !== principal && llegaCents > 0 ? llegaCents : undefined,
    cuentaId: cuentaId || (cuentas[0]?.id ?? ''),
    cuentaDestinoId: tipo === 'transferencia' ? destinoId : undefined,
    categoriaId: tipo === 'transferencia' ? undefined : (reparto?.[0]?.categoriaId ?? categoriaValida),
    subcategoriaId,
    nota,
    ticket: tipo === 'gasto' ? ticket : undefined,
    reparto,
  };

  const sugerida =
    nota.trim().length > 2 && !categoriaValida && !dividir && tipo !== 'transferencia'
      ? catsTipo.find(
          (c) =>
            c.id ===
            movimientos.find(
              (m) =>
                m.tipo === tipo && m.cuentaId === cuentaId && m.nota.trim().toLowerCase() === nota.trim().toLowerCase(),
            )?.categoriaId,
        )
      : undefined;
  const guardar = async (duplicar = false) => {
    if (busy) return;
    const e =
      (importe.cents === null && importe.texto !== '') || (mostrarLlega && llega.cents === null && llega.texto !== '')
        ? 'Revisa el importe: no es una cifra válida.'
        : validarMovimiento({ ...datos, importe: datos.importe || datos.importeCuenta || 0 });
    if (e) return setError(e);
    setBusy(true);
    try {
      if (movimiento && !duplicar) await actualizarMovimiento(movimiento.id, datos);
      else await crearMovimiento(datos);
      try {
        localStorage.setItem(CLAVE_ULTIMA_CUENTA, datos.cuentaId);
      } catch {
        /* sin almacenamiento local: no pasa nada */
      }
      avisar(duplicar ? 'Movimiento duplicado' : movimiento ? 'Movimiento actualizado' : 'Movimiento guardado');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.');
    } finally {
      setBusy(false);
    }
  };

  const eliminar = async () => {
    if (!movimiento) return;
    const ok = await confirmar({
      titulo: 'Borrar movimiento',
      mensaje:
        movimiento.metaId ||
        movimiento.facturaId ||
        movimiento.gastoNegocioId ||
        movimiento.devolucionDe ||
        movimiento.operacionId ||
        movimiento.origen === 'recurrente'
          ? 'Este registro vinculado no pasará a la papelera.'
          : 'Podrás recuperarlo en Ajustes.',
      confirmar: 'Borrar',
      peligro: true,
    });
    if (!ok) return;
    try {
      await borrarMovimiento(movimiento.id);
      avisar('Movimiento borrado');
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo borrar.');
    }
  };

  if (movimiento?.devolucionDe)
    return (
      <Modal titulo="Devolución registrada" onClose={onClose}>
        <div className="modal-body">
          <p>
            Has recibido {formatMoney(movimiento.importe)} como devolución de un gasto. Reduce el gasto de sus
            categorías y no cuenta como un ingreso nuevo.
          </p>
          <p className="field-hint">Para corregirla, anúlala y vuelve a registrarla desde el gasto original.</p>
          {error && <p role="alert">{error}</p>}
          <div className="modal-footer">
            <button className="btn btn-danger" onClick={() => void eliminar()}>
              Anular devolución
            </button>
            <button className="btn btn-secondary" onClick={onClose}>
              Cerrar
            </button>
          </div>
        </div>
      </Modal>
    );

  if (cuentas.length === 0) {
    return (
      <Modal titulo="Nuevo movimiento" onClose={onClose} pequeno>
        <p className="muted">Antes de apuntar movimientos necesitas al menos una cuenta.</p>
        <div className="modal-footer">
          <button className="btn btn-ghost" onClick={onClose}>
            Cerrar
          </button>
          <a className="btn btn-primary" href="#/cuentas" onClick={onClose}>
            Crear una cuenta
          </a>
        </div>
      </Modal>
    );
  }

  if (rapido) {
    const cuenta = cuentas.find((c) => c.id === cuentaId);
    const destino = cuentas.find((c) => c.id === destinoId);
    const hoy = todayISO();
    const accion =
      tipo === 'gasto' ? 'Guardar gasto' : tipo === 'ingreso' ? 'Guardar ingreso' : 'Guardar transferencia';
    return (
      <Modal
        titulo="Nuevo movimiento"
        onClose={onClose}
        clase="modal-rapido"
        cabecera={
          <div className="rapido-tipos" role="group" aria-label="Tipo de movimiento">
            {TIPOS.map((t) => (
              <button
                key={t.valor}
                type="button"
                className="rapido-tipo"
                aria-pressed={tipo === t.valor}
                data-autofocus={tipo === t.valor ? true : undefined}
                autoFocus={tipo === t.valor}
                onClick={() => {
                  setTipo(t.valor);
                  setError(null);
                }}
              >
                {t.valor === 'transferencia' ? 'Mover' : t.texto}
              </button>
            ))}
          </div>
        }
      >
        <form
          className="modal-body rapido"
          onSubmit={(e) => {
            e.preventDefault();
            void guardar();
          }}
        >
          <div className="rapido-importe">
            <CifraTecleada texto={importe.texto} moneda={monedaOrigen} />
            {(estimado !== null || llegaria !== null) && (
              <span className="rapido-cambio">
                {llegaria !== null
                  ? `Llegan ≈ ${formatMoney(llegaria, { moneda: monedaDestino })}`
                  : `≈ ${formatMoney(estimado!)}`}{' '}
                al cambio del día
              </span>
            )}
            <label className="rapido-cuenta">
              <span>
                {tipo === 'transferencia' ? 'Desde ' : ''}
                {cuenta?.nombre ?? 'Elige una cuenta'}
              </span>
              <Icon name="derecha" size={14} stroke={2} />
              <select
                aria-label={tipo === 'transferencia' ? 'Desde' : 'Cuenta'}
                value={cuentaId}
                onChange={(e) => setCuentaId(e.target.value)}
              >
                <OpcionesCuentas cuentas={cuentasEspacio} autonomo={false} />
              </select>
            </label>
          </div>

          {tipo === 'transferencia' ? (
            <div className="rapido-fila">
              <label className="chip rapido-pastilla rapido-elegir">
                <Icon name="transferencia" size={16} stroke={2} />
                <span>{destino ? `Hacia ${destino.nombre}` : 'Elige la cuenta de destino'}</span>
                <select aria-label="Hacia" value={destinoId} onChange={(e) => setDestinoId(e.target.value)}>
                  <option value="" disabled>
                    Elige una cuenta
                  </option>
                  <OpcionesCuentas cuentas={cuentas.filter((c) => c.id !== cuentaId)} autonomo={autonomo} />
                </select>
              </label>
            </div>
          ) : (
            <div className="rapido-categorias" role="group" aria-label="Categoría">
              {frecuentes.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="chip"
                  aria-pressed={c.id === categoriaValida}
                  onClick={() => elegirCategoria(c.id)}
                >
                  <span className="chip-icon" style={{ color: colorCategoria(c.color) }}>
                    <Icon name={iconoCategoria(c)} size={16} stroke={2} />
                  </span>
                  {c.nombre}
                </button>
              ))}
            </div>
          )}
          {subcategorias.length > 0 && (
            <ElegirSubcategoria
              clase="rapido-categorias rapido-subcategorias"
              subcategorias={subcategorias}
              valor={subcategoriaId}
              color={colorCategoria(categoriaElegida?.color)}
              onChange={setSubElegida}
            />
          )}

          <div className="rapido-fila">
            <label className="chip rapido-pastilla rapido-elegir">
              <Icon name="calendario" size={16} stroke={2} />
              <span>{etiquetaFecha(fecha, hoy)}</span>
              <input
                type="date"
                aria-label="Fecha"
                max={hoy}
                value={fecha}
                onChange={(e) => e.target.value && setFecha(e.target.value)}
              />
            </label>
            {!notaAbierta && (
              <button type="button" className="chip rapido-pastilla" onClick={() => setNotaAbierta(true)}>
                <Icon name="editar" size={16} stroke={2} />
                <span className="rapido-nota-texto">{nota.trim() || 'Nota'}</span>
              </button>
            )}
            {tipo === 'gasto' && (
              <span className="rapido-ticket">
                <label className="chip rapido-pastilla rapido-elegir">
                  {ticket ? (
                    <img className="rapido-miniatura" src={ticket} alt="" />
                  ) : (
                    <Icon name="camara" size={16} stroke={2} />
                  )}
                  <span>{estadoFoto === 'Procesando…' ? 'Preparando…' : 'Ticket'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    aria-label={ticket ? 'Cambiar foto del ticket' : 'Añadir foto del ticket'}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      e.target.value = '';
                      setEstadoFoto('Procesando…');
                      try {
                        foto(await prepararImagen(file, true));
                        setEstadoFoto('');
                      } catch (err) {
                        setEstadoFoto(err instanceof Error ? err.message : 'La imagen no se puede leer.');
                      }
                    }}
                  />
                </label>
                {ticket && (
                  <button
                    type="button"
                    className="rapido-quitar"
                    aria-label="Quitar foto del ticket"
                    onClick={() => foto(undefined)}
                  >
                    <Icon name="cerrar" size={14} stroke={2} />
                  </button>
                )}
              </span>
            )}
            <button
              type="button"
              className="chip rapido-pastilla rapido-mas"
              aria-label="Más opciones"
              title="Más opciones"
              onClick={() => setRapido(false)}
            >
              <Icon name="otra" size={18} stroke={2} />
            </button>
          </div>

          {notaAbierta && (
            <input
              className="input rapido-nota"
              aria-label="Nota"
              value={nota}
              onChange={(e) => setNota(e.target.value)}
              onBlur={() => setNotaAbierta(false)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  setNotaAbierta(false);
                }
              }}
              enterKeyHint="done"
              placeholder="Opcional, p. ej. «Mercadona»"
              maxLength={140}
              autoFocus
            />
          )}
          {sugerida && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setCategoriaId(sugerida.id)}>
              Usar categoría habitual · {sugerida.nombre}
            </button>
          )}
          {estadoFoto && estadoFoto !== 'Procesando…' && (
            <p className="field-error" role="status">
              {estadoFoto}
            </p>
          )}
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}

          <div className="modal-footer rapido-pie">
            <TecladoNumerico
              moneda={monedaOrigen}
              texto={importe.texto}
              onCambio={(t) => {
                importe.setTexto(t);
                setError(null);
              }}
            />
            <button type="submit" className="btn btn-primary rapido-guardar" disabled={busy}>
              {busy ? 'Guardando…' : accion}
            </button>
          </div>
        </form>
      </Modal>
    );
  }

  return (
    <Modal titulo={movimiento ? 'Editar movimiento' : 'Nuevo movimiento'} onClose={onClose}>
      <form
        className="modal-body"
        onSubmit={(e) => {
          e.preventDefault();
          void guardar();
        }}
      >
        <Segmented
          opciones={TIPOS}
          valor={tipo}
          onChange={(t) => {
            setTipo(t);
            setDividir(false);
            setTodasCategorias(false);
            setPartes([
              { categoriaId: '', texto: '' },
              { categoriaId: '', texto: '' },
            ]);
            setError(null);
          }}
          block
          etiqueta="Tipo de movimiento"
        />

        <div className="field">
          <label className="field-label" htmlFor="mf-importe">
            Importe
          </label>
          <AmountInput
            id="mf-importe"
            moneda={monedaOrigen}
            texto={importe.texto}
            onChange={(t) => {
              importe.setTexto(t);
              setError(null);
            }}
            grande
            autoFocus
          />
          {estimado !== null && !mostrarLlega && (
            <span className="field-hint">≈ {formatMoney(estimado)} al cambio del día del movimiento.</span>
          )}
        </div>

        <div className="field-row">
          <div className="field">
            <label className="field-label" htmlFor="mf-fecha">
              Fecha
            </label>
            <input
              id="mf-fecha"
              className="input"
              type="date"
              max={todayISO()}
              value={fecha}
              onChange={(e) => e.target.value && setFecha(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="mf-cuenta">
              {tipo === 'transferencia' ? 'Desde' : 'Cuenta'}
            </label>
            <select id="mf-cuenta" className="select" value={cuentaId} onChange={(e) => setCuentaId(e.target.value)}>
              <OpcionesCuentas cuentas={cuentasEspacio} autonomo={false} />
            </select>
          </div>
        </div>

        {tipo === 'transferencia' ? (
          <>
            <div className="field">
              <label className="field-label" htmlFor="mf-destino">
                Hacia
              </label>
              <select
                id="mf-destino"
                className="select"
                value={destinoId}
                onChange={(e) => setDestinoId(e.target.value)}
              >
                <option value="" disabled>
                  Elige una cuenta
                </option>
                <OpcionesCuentas cuentas={cuentas.filter((c) => c.id !== cuentaId)} autonomo={autonomo} />
              </select>
              <span className="field-hint">
                {autonomo && cuentas.find((c) => c.id === destinoId)?.ambito !== espacio
                  ? espacio === 'negocio'
                    ? 'Te pasas dinero del negocio a lo personal: en Personal cuenta como ingreso.'
                    : 'Pasas dinero de lo personal al negocio.'
                  : 'Mover dinero entre tus cuentas no cuenta como gasto ni como ingreso.'}
              </span>
            </div>
            {mostrarLlega && (
              <div className="field mf-llega">
                <label className="field-label" htmlFor="mf-llega">
                  Llega
                </label>
                <AmountInput
                  id="mf-llega"
                  moneda={monedaDestino}
                  texto={llega.texto}
                  onChange={(t) => {
                    llega.setTexto(t);
                    setError(null);
                  }}
                />
                <span className="field-hint">
                  {llegaria !== null
                    ? `Al cambio del día serían ≈ ${formatMoney(llegaria, { moneda: monedaDestino })}. `
                    : ''}
                  Si tu banco te dio otra cifra, escríbela.
                </span>
              </div>
            )}
          </>
        ) : (
          <div className="field">
            <div className="movement-category-heading">
              <span className="field-label">{dividir ? 'Reparto por categorías' : 'Categorías frecuentes'}</span>
              {!origenOtra && (
                <button className="btn btn-ghost btn-sm" type="button" onClick={() => setDividir(!dividir)}>
                  {dividir ? 'Usar una categoría' : 'Dividir importe'}
                </button>
              )}
            </div>
            {dividir ? (
              <div className="movement-splits">
                {partes.map((p, i) => (
                  <div className="movement-split" key={i}>
                    <div className="field">
                      <label className="sr-only" htmlFor={`split-cat-${i}`}>
                        Categoría del reparto {i + 1}
                      </label>
                      <select
                        id={`split-cat-${i}`}
                        className="select"
                        value={p.categoriaId}
                        onChange={(e) =>
                          setPartes((ps) => ps.map((p, j) => (j === i ? { ...p, categoriaId: e.target.value } : p)))
                        }
                      >
                        <option value="">Elige categoría</option>
                        {catsTipo.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nombre}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label className="sr-only" htmlFor={`split-amount-${i}`}>
                        Importe del reparto {i + 1}
                      </label>
                      <AmountInput
                        id={`split-amount-${i}`}
                        texto={p.texto}
                        onChange={(texto) => setPartes((ps) => ps.map((p, j) => (j === i ? { ...p, texto } : p)))}
                      />
                    </div>
                    {partes.length > 2 && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        aria-label={`Quitar reparto ${i + 1}`}
                        onClick={() => setPartes((ps) => ps.filter((_, j) => j !== i))}
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
                <div className="split-summary">
                  <span>
                    Repartido {formatMoney(sumaReparto)} de {formatMoney(importe.cents ?? 0)}
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setPartes((ps) => [...ps, { categoriaId: '', texto: '' }])}
                  >
                    Añadir categoría
                  </button>
                </div>
                <p className="field-hint">
                  Es un solo pago. El reparto se refleja en cada categoría y presupuesto sin duplicar el movimiento.
                </p>
              </div>
            ) : (
              <>
                <div className="chips" role="group" aria-label="Categoría">
                  {visibles.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className="chip"
                      aria-pressed={c.id === categoriaValida}
                      onClick={() => elegirCategoria(c.id)}
                    >
                      <span className="chip-icon" style={{ color: colorCategoria(c.color) }}>
                        <Icon name={iconoCategoria(c)} size={16} stroke={2} />
                      </span>
                      {c.nombre}
                    </button>
                  ))}
                </div>
                {subcategorias.length > 0 && (
                  <ElegirSubcategoria
                    clase="chips subcategorias"
                    subcategorias={subcategorias}
                    valor={subcategoriaId}
                    color={colorCategoria(categoriaElegida?.color)}
                    onChange={setSubElegida}
                  />
                )}
                {frecuentes.length > 6 && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setTodasCategorias(!todasCategorias)}
                  >
                    {todasCategorias ? 'Ver frecuentes' : 'Ver todas las categorías'}
                  </button>
                )}
              </>
            )}
          </div>
        )}

        <div className="field">
          <label className="field-label" htmlFor="mf-nota">
            Nota
          </label>
          <input
            id="mf-nota"
            className="input"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            placeholder="Opcional, p. ej. «Mercadona»"
            maxLength={140}
          />
        </div>

        {sugerida && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setCategoriaId(sugerida.id)}>
            Usar categoría habitual · {sugerida.nombre}
          </button>
        )}
        {tipo === 'gasto' && <Foto ticket valor={ticket} cambiar={foto} />}
        <p className="field-hint">
          Para aportar o gastar dinero de una meta, hazlo desde{' '}
          <a href="#/metas" onClick={onClose}>
            Metas
          </a>
          .
        </p>
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}

        <div className="modal-footer">
          {movimiento &&
            !movimiento.facturaId &&
            !movimiento.gastoNegocioId &&
            !movimiento.metaId &&
            !movimiento.operacionId && (
              <button type="button" disabled={busy} className="btn btn-secondary" onClick={() => void guardar(true)}>
                Duplicar
              </button>
            )}
          {movimiento?.tipo === 'gasto' && (
            <button type="button" className="btn btn-secondary" onClick={() => setDevolver(true)}>
              Registrar devolución
            </button>
          )}
          {movimiento && (
            <button type="button" className="btn btn-danger left" onClick={eliminar}>
              Borrar
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </form>
      {devolver && movimiento && <RegistrarDevolucion gasto={movimiento} cerrar={() => setDevolver(false)} />}
    </Modal>
  );
}

/** Subcategorías de la categoría elegida: opcionales; tocar la marcada la quita. */
function ElegirSubcategoria({
  subcategorias,
  valor,
  color,
  clase,
  onChange,
}: {
  subcategorias: Subcategoria[];
  valor: string | undefined;
  color: string;
  clase: string;
  onChange: (id: string | null) => void;
}) {
  return (
    <div className={clase} role="group" aria-label="Subcategoría (opcional)">
      {subcategorias.map((s) => (
        <button
          key={s.id}
          type="button"
          className="chip chip-sub"
          aria-pressed={s.id === valor}
          onClick={() => onChange(s.id === valor ? null : s.id)}
        >
          <span className="chip-icon" style={{ color }}>
            <Icon name={iconoSubcategoria(s)} size={14} stroke={2} />
          </span>
          {s.nombre}
        </button>
      ))}
    </div>
  );
}
