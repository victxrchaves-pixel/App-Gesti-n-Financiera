import { VistaDocumento } from './VistaDocumento';
import { esHojaMovil } from './hoja';
import { CifraTecleada, TecladoNumerico } from './Teclado';
import { etiquetaFecha } from '../lib/teclado';
import { anticipos } from '../lib/facturas';
import { Envio } from './Comercial';
import { numerar, propuesta } from '../db/comercial';
import { useEffect, useState } from 'react';
import { config } from '../config/neto.config';
import { abonar, actualizarFactura, anularCobro, borrarFactura, crearFactura } from '../db/facturas';
import { useCuentas, useAjustes, useClientes, useFacturas } from '../db/hooks';
import type { Factura, TipoCliente } from '../db/types';
import { fiscalidadCliente, nombreImpuesto, tiposCliente, tiposImpuesto } from '../lib/fiscal';
import { longDate, todayISO } from '../lib/dates';
import { perfilNegocio, totalesFactura, vencimientoSugerido, type DatosFactura } from '../lib/facturas';
import { centsToInput, formatMoney, parseMoney } from '../lib/money';
import { AmountInput } from './AmountInput';
import { Icon } from './Icon';
import { Modal, useConfirm, useToast } from './Modal';
import { Segmented } from './Segmented';

interface LineaEditable {
  clave: number;
  concepto: string;
  base: string;
  tipoIVA: number;
}

const textoPct = (t: number) => `${t.toLocaleString('es-ES')} %`;

let claves = 0;
const nuevaLinea = (l?: { concepto: string; base: number; tipoIVA: number }, tipo = 21): LineaEditable => ({
  clave: ++claves,
  concepto: l?.concepto ?? '',
  base: l ? centsToInput(l.base) : '',
  tipoIVA: l?.tipoIVA ?? tipo,
});

export function FacturaForm({
  factura,
  oferta = false,
  inicial,
  onClose,
}: {
  oferta?: boolean;
  inicial?: import('../db/types').Cliente;
  factura?: Factura;
  onClose: () => void;
}) {
  const ajustes = useAjustes();
  const facturas = useFacturas();
  const clientes = useClientes();
  const confirmar = useConfirm();
  const avisar = useToast();
  const perfil = perfilNegocio(ajustes?.negocio);
  const hoy = todayISO();

  const [fecha, setFecha] = useState(factura?.fecha ?? hoy);
  const [numero, setNumero] = useState(factura?.numero ?? '');
  const [numeroTocado, setNumeroTocado] = useState(Boolean(factura));
  const [vencimiento, setVencimiento] = useState(factura?.vencimiento ?? vencimientoSugerido(hoy));
  const [vencTocado, setVencTocado] = useState(Boolean(factura));
  const [cliente, setCliente] = useState(factura?.clienteNombre ?? inicial?.nombre ?? '');
  // El NIF guardado del cliente llega cuando cargan los clientes; lo escrito a mano manda.
  const [nifEscrito, setNif] = useState<string | null>(factura?.clienteNif ?? inicial?.nif ?? null);
  const nifGuardado = (factura?.clienteId && clientes.find((c) => c.id === factura.clienteId)?.nif) || '';
  const nif = nifEscrito ?? nifGuardado;
  // A quién va: el de la factura, el de la ficha del cliente o el habitual del negocio.
  const clienteInicial =
    (factura?.clienteId && clientes.find((c) => c.id === factura.clienteId)) || inicial || undefined;
  const [tipoElegido, setTipoElegido] = useState<TipoCliente | null>(factura?.tipoCliente ?? null);
  const tipoDeFicha = (nombre: string) =>
    clientes.find((x) => x.nombre.toLocaleLowerCase('es-ES') === nombre.trim().toLocaleLowerCase('es-ES'))?.tipo;
  const tipoCliente: TipoCliente =
    tipoElegido ?? tipoDeFicha(cliente) ?? clienteInicial?.tipo ?? perfil.clientePorDefecto ?? 'nacional-empresa';
  const fiscalidad = fiscalidadCliente(perfil, tipoCliente, fecha);
  const imp = nombreImpuesto(perfil);
  const [lineas, setLineas] = useState<LineaEditable[]>(() =>
    factura
      ? factura.lineas.map((l) => nuevaLinea(l))
      : [
          nuevaLinea(
            undefined,
            fiscalidadCliente(perfil, inicial?.tipo ?? perfil.clientePorDefecto ?? 'nacional-empresa', hoy).impuesto,
          ),
        ],
  );
  // Factura nueva: los conceptos aún vacíos siguen el impuesto que toca (el perfil carga después).
  useEffect(() => {
    if (factura) return;
    setLineas((ls) =>
      ls.some((l) => !l.base && !l.concepto && l.tipoIVA !== fiscalidad.impuesto)
        ? ls.map((l) => (!l.base && !l.concepto ? { ...l, tipoIVA: fiscalidad.impuesto } : l))
        : ls,
    );
  }, [factura, fiscalidad.impuesto]);
  /** Al cambiar a quién va, el impuesto de cada concepto pasa al que toca (se puede cambiar después). */
  const aplicarTipo = (t: TipoCliente, elegido: boolean) => {
    if (elegido) setTipoElegido(t);
    setRetencion(null);
    const nuevo = fiscalidadCliente(perfil, t, fecha).impuesto;
    setLineas((ls) => ls.map((l) => ({ ...l, tipoIVA: nuevo })));
  };
  const [retencion, setRetencion] = useState<number | null>(factura?.retencion ?? null);
  const [nota, setNota] = useState(factura?.nota ?? '');
  const cuentas = useCuentas().filter((c) => !c.eliminada && !c.archivada && !c.cuentaPadreId);
  const [motivo, explicar] = useState(''),
    [cuenta, devolver] = useState(''),
    [previa, mostrar] = useState(false);
  const recibido = factura
    ? factura.cobradaEn
      ? totalesFactura(factura.lineas, factura.retencion).total
      : anticipos(factura)
    : 0;
  const [error, setError] = useState<string | null>(null);
  // En el móvil, una factura nueva de un concepto se hace con el teclado propio; «Más» abre el formulario completo.
  const [rapido, setRapido] = useState(() => !factura && !oferta && esHojaMovil());
  const [escribiendo, setEscribiendo] = useState<'cliente' | 'concepto' | null>(null);

  // Mientras la persona no lo cambie, el número sigue la serie del año de la factura.
  const [mensual, repetir] = useState(factura?.mensual ?? false);
  const numeroSugerido = oferta
    ? numerar(
        (ajustes?.ofertas ?? []).map((o) => o.numero),
        fecha,
        'P',
      )
    : numerar(
        facturas.filter((f) => !f.rectifica).map((f) => f.numero),
        fecha,
        ajustes?.emisor?.serie,
      );
  const numeroFinal = numeroTocado ? numero : numeroSugerido;
  const retencionFinal = retencion ?? fiscalidad.retencion;
  const retenciones = [...new Set([...config.autonomo.irpf.tipos, perfil.retencionPorDefecto ?? 0, retencionFinal])]
    .sort((a, b) => b - a)
    .map((t) => ({ valor: String(t), texto: t === 0 ? 'Sin retención' : textoPct(t) }));
  const tiposLinea = (actual: number) =>
    [...new Set([...tiposImpuesto(perfil), fiscalidad.impuesto, actual])].sort((a, b) => b - a);

  const lineasValidas = lineas.map((l) => ({
    concepto: l.concepto,
    base: parseMoney(l.base) ?? 0,
    tipoIVA: l.tipoIVA,
  }));
  const totales = totalesFactura(
    lineasValidas.filter((l) => l.base > 0),
    retencionFinal,
  );
  const clienteConocido = clientes.find(
    (c) => c.nombre.toLocaleLowerCase('es-ES') === cliente.trim().toLocaleLowerCase('es-ES'),
  );

  const cambiarLinea = (clave: number, cambios: Partial<LineaEditable>) => {
    setLineas((ls) => ls.map((l) => (l.clave === clave ? { ...l, ...cambios } : l)));
    setError(null);
  };

  const guardar = async () => {
    const malas = lineas.filter((l) => l.base !== '' && parseMoney(l.base) === null);
    if (malas.length) return setError('Escribe cada base como 1.234,56.');
    const datos: DatosFactura = {
      numero: numeroFinal,
      mensual,
      // Se guarda el día de emisión para que la serie mensual no se corra al pasar por meses cortos.
      diaMensual: mensual
        ? factura?.diaMensual && factura.fecha === fecha
          ? factura.diaMensual
          : Number(fecha.slice(8))
        : undefined,
      fecha,
      vencimiento,
      clienteNombre: cliente,
      clienteNif: nif,
      tipoCliente,
      lineas: lineasValidas.filter((l, i) => l.base > 0 || lineas[i].concepto.trim()),
      retencion: retencionFinal,
      nota,
    };
    try {
      if (factura) await actualizarFactura(factura.id, datos);
      else if (oferta) await propuesta(datos);
      else await crearFactura(datos);
      avisar(
        oferta ? 'Presupuesto creado' : factura ? 'Factura actualizada' : `Factura ${datos.numero.trim()} registrada`,
      );
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar la factura.');
    }
  };

  const eliminar = async () => {
    if (!factura) return;
    const ok = await confirmar({
      titulo: `Borrar la factura ${factura.numero}`,
      mensaje: factura.parciales?.length
        ? 'También se eliminarán todos los movimientos de cobro asociados.'
        : factura.movimientoId
          ? 'También se borrará el ingreso que se apuntó al cobrarla, y el saldo de esa cuenta bajará.'
          : 'Dejará de contar para tus impuestos.',
      confirmar: 'Borrar factura',
      peligro: true,
    });
    if (!ok) return;
    await borrarFactura(factura.id);
    avisar('Factura borrada');
    onClose();
  };

  const deshacerCobro = async () => {
    if (!factura) return;
    const ok = await confirmar({
      titulo: 'Volver a pendiente',
      mensaje: factura.parciales?.length
        ? 'También se eliminarán todos los movimientos de cobro asociados.'
        : factura.movimientoId
          ? 'Se borrará el ingreso que se apuntó al cobrarla.'
          : 'La factura volverá a contar como pendiente de cobro.',
      confirmar: 'Volver a pendiente',
    });
    if (!ok) return;
    await anularCobro(factura.id);
    avisar('Factura pendiente de cobro');
    onClose();
  };

  if (factura?.rectifica || factura?.anuladaPor)
    return (
      <Modal titulo={factura.numero} onClose={onClose}>
        <div className="modal-body">
          <b>{factura.rectifica ? 'Rectificativa total' : 'Factura rectificada'}</b>
          <p>{factura.nota}</p>
          <Envio f={factura} cliente={clientes.find((c) => c.id === factura.clienteId)} />
        </div>
      </Modal>
    );
  if (rapido) {
    const linea = lineas[0];
    const elegirCliente = (nombre: string) => {
      setCliente(nombre);
      const c = clientes.find((x) => x.nombre.toLocaleLowerCase('es-ES') === nombre.trim().toLocaleLowerCase('es-ES'));
      if (c) setNif(c.nif);
      if (c?.tipo && !tipoElegido) aplicarTipo(c.tipo, false);
      // Lo habitual con ese cliente: el concepto de su última factura, si aún no hay uno escrito.
      const ultima = facturas.find((f) => !f.rectifica && f.clienteNombre === nombre);
      if (ultima?.lineas[0]?.concepto && !linea.concepto.trim())
        cambiarLinea(linea.clave, { concepto: ultima.lineas[0].concepto });
      setError(null);
    };
    // Clientes a los que más facturas, primero.
    const veces = new Map<string, number>();
    for (const f of facturas) if (!f.rectifica) veces.set(f.clienteNombre, (veces.get(f.clienteNombre) ?? 0) + 1);
    const habituales = [...new Set([...veces.keys(), ...clientes.map((c) => c.nombre)])]
      .filter((n) => n && n !== cliente)
      .sort((a, b) => (veces.get(b) ?? 0) - (veces.get(a) ?? 0))
      .slice(0, 3);
    const campo = (cual: 'cliente' | 'concepto') =>
      escribiendo === cual && (
        <input
          className="input rapido-nota"
          aria-label={cual === 'cliente' ? 'Cliente' : 'Concepto'}
          list={cual === 'cliente' ? 'ff-clientes-rapido' : undefined}
          value={cual === 'cliente' ? cliente : linea.concepto}
          onChange={(e) =>
            cual === 'cliente' ? elegirCliente(e.target.value) : cambiarLinea(linea.clave, { concepto: e.target.value })
          }
          onBlur={() => setEscribiendo(null)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              setEscribiendo(null);
            }
          }}
          enterKeyHint="done"
          placeholder={cual === 'cliente' ? 'Nombre o razón social' : 'p. ej. Diseño de la web, diciembre'}
          maxLength={cual === 'cliente' ? 120 : 200}
          autoComplete="off"
          autoFocus
        />
      );
    return (
      <Modal
        titulo="Nueva factura"
        onClose={onClose}
        clase="modal-rapido"
        cabecera={<span className="rapido-titulo">Factura {numeroFinal}</span>}
      >
        <form
          className="modal-body rapido"
          onSubmit={(e) => {
            e.preventDefault();
            void guardar();
          }}
        >
          <div className="rapido-importe">
            <CifraTecleada texto={linea.base} etiqueta="Base sin impuestos" />
            {/* Lo que se cobra de verdad, con el impuesto y la retención que tocan a este cliente. */}
            <span className="rapido-total">
              {totales.base > 0
                ? `Total ${formatMoney(totales.total)} · ${linea.tipoIVA > 0 ? `${imp} ${linea.tipoIVA} %` : `sin ${imp}`}${
                    retencionFinal > 0 ? ` · IRPF −${retencionFinal} %` : ''
                  }`
                : `Base sin ${imp}`}
            </span>
          </div>

          <div className="rapido-fila" role="group" aria-label="Cliente">
            {habituales.map((n) => (
              <button key={n} type="button" className="chip rapido-pastilla" onClick={() => elegirCliente(n)}>
                {n}
              </button>
            ))}
            {escribiendo !== 'cliente' && (
              <button
                type="button"
                className="chip rapido-pastilla rapido-proveedor"
                aria-pressed={Boolean(cliente.trim())}
                onClick={() => setEscribiendo('cliente')}
              >
                <Icon name="clientes" size={16} stroke={2} />
                <span className="rapido-nota-texto">{cliente.trim() || 'Cliente'}</span>
              </button>
            )}
          </div>
          {campo('cliente')}
          <datalist id="ff-clientes-rapido">
            {clientes.map((c) => (
              <option key={c.id} value={c.nombre} />
            ))}
          </datalist>

          <div className="rapido-fila">
            {escribiendo !== 'concepto' && (
              <button
                type="button"
                className="chip rapido-pastilla rapido-proveedor"
                aria-pressed={Boolean(linea.concepto.trim())}
                onClick={() => setEscribiendo('concepto')}
              >
                <Icon name="editar" size={16} stroke={2} />
                <span className="rapido-nota-texto">{linea.concepto.trim() || 'Concepto'}</span>
              </button>
            )}
            <label className="chip rapido-pastilla rapido-elegir">
              <Icon name="calendario" size={16} stroke={2} />
              <span>{etiquetaFecha(fecha, hoy)}</span>
              <input
                type="date"
                aria-label="Fecha de la factura"
                value={fecha}
                onChange={(e) => {
                  const v = e.target.value;
                  if (!v) return;
                  setFecha(v);
                  if (!vencTocado) setVencimiento(vencimientoSugerido(v));
                }}
              />
            </label>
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
          {campo('concepto')}

          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}

          <div className="modal-footer rapido-pie">
            <TecladoNumerico texto={linea.base} onCambio={(t) => cambiarLinea(linea.clave, { base: t })} />
            <button type="submit" className="btn btn-primary rapido-guardar">
              Registrar factura
            </button>
          </div>
        </form>
      </Modal>
    );
  }

  return (
    <Modal
      titulo={oferta ? 'Nuevo presupuesto' : factura ? `Factura ${factura.numero}` : 'Registrar factura'}
      onClose={onClose}
      amplio
    >
      <form
        className="modal-body invoice-form"
        onSubmit={(e) => {
          e.preventDefault();
          void guardar();
        }}
      >
        {!factura && (
          <p className="field-hint invoice-form-intro">
            {oferta
              ? 'La fecha de vencimiento indica hasta cuándo es válida la oferta.'
              : 'Registra los datos de tu factura. Este documento no sustituye un sistema de facturación certificado.'}
          </p>
        )}
        {!!factura?.parciales?.length && (
          <div className="biz-stack">
            {factura.parciales.map((p, i) => (
              <small key={i}>
                Anticipo · {longDate(p.fecha, true)} · {formatMoney(p.importe)}
              </small>
            ))}
            {!factura.cobradaEn && (
              <button type="button" className="btn btn-secondary" onClick={() => void deshacerCobro()}>
                Anular anticipos
              </button>
            )}
          </div>
        )}
        {factura?.cobradaEn && (
          <div className="invoice-paid-note">
            <Icon name="check" size={16} />
            <span>
              Cobrada el {longDate(factura.cobradaEn, true)}
              {factura.movimientoId ? ' · el ingreso está apuntado en tu cuenta' : ''}
            </span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void deshacerCobro()}>
              Volver a pendiente
            </button>
          </div>
        )}

        <div className="field-row">
          <div className="field">
            <label className="field-label" htmlFor="ff-numero">
              Número
            </label>
            <input
              id="ff-numero"
              className="input"
              value={numeroFinal}
              onChange={(e) => {
                setNumero(e.target.value);
                setNumeroTocado(true);
                setError(null);
              }}
              maxLength={40}
              autoComplete="off"
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="ff-fecha">
              Fecha de la factura
            </label>
            <input
              id="ff-fecha"
              type="date"
              className="input"
              value={fecha}
              onChange={(e) => {
                const v = e.target.value;
                if (!v) return;
                setFecha(v);
                if (!vencTocado) setVencimiento(vencimientoSugerido(v));
                setError(null);
              }}
            />
          </div>
        </div>

        <div className="field-row">
          <div className="field">
            <label className="field-label" htmlFor="ff-cliente">
              Cliente
            </label>
            <input
              id="ff-cliente"
              className="input"
              list="ff-clientes"
              value={cliente}
              data-autofocus={!factura || undefined}
              onChange={(e) => {
                setCliente(e.target.value);
                const c = clientes.find(
                  (x) => x.nombre.toLocaleLowerCase('es-ES') === e.target.value.trim().toLocaleLowerCase('es-ES'),
                );
                if (c) setNif(c.nif);
                if (c?.tipo && !tipoElegido) aplicarTipo(c.tipo, false);
                setError(null);
              }}
              placeholder="Nombre o razón social"
              maxLength={120}
              autoComplete="off"
            />
            <datalist id="ff-clientes">
              {clientes.map((c) => (
                <option key={c.id} value={c.nombre} />
              ))}
            </datalist>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="ff-nif">
              NIF del cliente <span className="faint">(opcional)</span>
            </label>
            <input
              id="ff-nif"
              className="input"
              value={nif}
              onChange={(e) => setNif(e.target.value)}
              maxLength={20}
              autoComplete="off"
              autoCapitalize="characters"
            />
            {clienteConocido && <span className="field-hint">Cliente guardado</span>}
          </div>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="ff-tipo-cliente">
            Tipo de cliente
          </label>
          <select
            id="ff-tipo-cliente"
            className="input"
            value={tipoCliente}
            onChange={(e) => aplicarTipo(e.target.value as TipoCliente, true)}
          >
            {tiposCliente(perfil).map((t) => (
              <option key={t.id} value={t.id}>
                {t.titulo}
              </option>
            ))}
          </select>
          <span className="field-hint">
            {imp} {textoPct(fiscalidad.impuesto)} y retención del {textoPct(fiscalidad.retencion)}.
            {fiscalidad.mencion && <> Tu factura debe decir: «{fiscalidad.mencion}»</>}
          </span>
        </div>

        <fieldset className="invoice-lines">
          <legend className="field-label">Conceptos</legend>
          {lineas.map((l, i) => (
            <div className="invoice-line" key={l.clave}>
              <input
                className="input invoice-line-concept"
                value={l.concepto}
                onChange={(e) => cambiarLinea(l.clave, { concepto: e.target.value })}
                placeholder={i === 0 ? 'p. ej. Diseño de la web' : 'Otro concepto'}
                aria-label={`Concepto ${i + 1}`}
                maxLength={120}
              />
              <div className="invoice-line-base">
                <AmountInput
                  texto={l.base}
                  onChange={(t) => cambiarLinea(l.clave, { base: t })}
                  id={`ff-base-${l.clave}`}
                />
              </div>
              <select
                className="select invoice-line-iva"
                value={l.tipoIVA}
                onChange={(e) => cambiarLinea(l.clave, { tipoIVA: Number(e.target.value) })}
                aria-label={`${imp} del concepto ${i + 1}`}
              >
                {tiposLinea(l.tipoIVA).map((t) => (
                  <option key={t} value={t}>
                    {t === 0 ? `Sin ${imp}` : `${imp} ${textoPct(t)}`}
                  </option>
                ))}
              </select>
              {lineas.length > 1 && (
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() => setLineas((ls) => ls.filter((x) => x.clave !== l.clave))}
                  aria-label={`Quitar el concepto ${i + 1}`}
                >
                  <Icon name="cerrar" size={18} />
                </button>
              )}
            </div>
          ))}
          <span className="field-hint">
            Importes sin {imp} (base imponible). «Sin {imp}» para exentas o no sujetas.
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm invoice-add-line"
            onClick={() => setLineas((ls) => [...ls, nuevaLinea(undefined, fiscalidad.impuesto)])}
          >
            <Icon name="mas" size={16} />
            Añadir concepto
          </button>
        </fieldset>

        <div className="field">
          <span className="field-label">Retención{perfil.pais && perfil.pais !== 'ES' ? '' : ' de IRPF'}</span>
          <Segmented
            opciones={retenciones}
            valor={String(retencionFinal)}
            onChange={(v) => setRetencion(Number(v))}
            block
            etiqueta="Retención"
          />
          {retencion === null && tipoCliente !== 'nacional-empresa' && (
            <span className="field-hint">A este tipo de cliente no se le aplica retención.</span>
          )}
          {retencion === null && tipoCliente === 'nacional-empresa' && (
            <span className="field-hint">
              {perfil.actividad === 'empresarial'
                ? 'Actividad empresarial: normalmente sin retención.'
                : perfil.nuevoAutonomo && retencionFinal === config.autonomo.irpf.retencionNuevoAutonomo
                  ? 'Retención reducida de nuevo autónomo.'
                  : 'La habitual para profesionales. Si facturas a un particular, no lleva retención.'}
            </span>
          )}
        </div>

        <dl className="invoice-totals" aria-live="polite">
          <div>
            <dt>Base imponible</dt>
            <dd>{formatMoney(totales.base)}</dd>
          </div>
          {totales.porTipo
            .filter((t) => t.tipo > 0)
            .map((t) => (
              <div key={t.tipo}>
                <dt>
                  {imp} {textoPct(t.tipo)}
                </dt>
                <dd>{formatMoney(t.cuota)}</dd>
              </div>
            ))}
          {totales.retencion > 0 && (
            <div>
              <dt>Retención {retencionFinal} %</dt>
              <dd>{formatMoney(-totales.retencion)}</dd>
            </div>
          )}
          <div className="invoice-totals-total">
            <dt>Te pagan</dt>
            <dd>{formatMoney(totales.total)}</dd>
          </div>
        </dl>

        <details className="invoice-more" open={Boolean(factura?.nota) || vencTocado || undefined}>
          <summary>Vencimiento y nota</summary>
          <div className="field-row">
            <div className="field">
              <label className="field-label" htmlFor="ff-venc">
                Vence el
              </label>
              <input
                id="ff-venc"
                type="date"
                className="input"
                value={vencimiento}
                min={fecha}
                onChange={(e) => {
                  if (!e.target.value) return;
                  setVencimiento(e.target.value);
                  setVencTocado(true);
                  setError(null);
                }}
              />
              {!vencTocado && (
                <span className="field-hint">
                  A {config.autonomo.diasVencimientoFactura} días de la fecha de la factura.
                </span>
              )}
            </div>
            <div className="field">
              <label className="field-label" htmlFor="ff-nota">
                Nota <span className="faint">(opcional)</span>
              </label>
              <input
                id="ff-nota"
                className="input"
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                maxLength={200}
              />
            </div>
          </div>
        </details>

        {!oferta && (
          <label>
            <input type="checkbox" checked={mensual} onChange={(e) => repetir(e.target.checked)} /> Repetir cada mes con
            confirmación
          </label>
        )}
        {factura && (
          <>
            <small>PDF y correo utilizan los datos guardados.</small>
            <Envio f={factura} cliente={clientes.find((c) => c.id === factura.clienteId)} />
          </>
        )}
        <details className="biz-note" onToggle={(e) => mostrar(e.currentTarget.open)}>
          <summary>Vista previa en directo y PDF</summary>
          {previa && (
            <VistaDocumento
              oferta={oferta}
              emisor={ajustes?.emisor}
              cliente={clienteConocido}
              datos={{
                id: '',
                estado: 'Pendiente',
                fecha,
                vencimiento,
                clienteNombre: cliente,
                clienteNif: nif,
                numero: numeroFinal,
                nota,
                retencion: retencionFinal,
                lineas: lineasValidas,
              }}
            />
          )}
        </details>
        {factura && (
          <details className="biz-note">
            <summary>Crear abono total</summary>
            <div className="biz-stack">
              <p>Se rectifica el total de la factura guardada y se conserva la original.</p>
              <label className="field">
                Motivo
                <input className="input" maxLength={170} value={motivo} onChange={(e) => explicar(e.target.value)} />
              </label>
              {!!recibido && (
                <label className="field">
                  Devolución de {formatMoney(recibido)}
                  <select className="select" value={cuenta} onChange={(e) => devolver(e.target.value)}>
                    <option value="">Sin movimiento bancario</option>
                    {cuentas.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <button
                type="button"
                disabled={!motivo.trim()}
                className="btn btn-secondary"
                onClick={async () => {
                  if (
                    !(await confirmar({
                      titulo: 'Confirmar abono total',
                      mensaje: 'Se cerrará la factura ' + factura.numero + '. No se puede deshacer.',
                      confirmar: 'Registrar abono',
                    }))
                  )
                    return;
                  try {
                    const n = await abonar(factura.id, motivo, cuenta || null);
                    avisar('Rectificativa ' + n + ' registrada');
                    onClose();
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              >
                Registrar abono
              </button>
            </div>
          </details>
        )}
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <div className="modal-footer">
          {factura && (
            <button type="button" className="btn btn-ghost left" onClick={() => void eliminar()}>
              Borrar
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary">
            {oferta ? 'Guardar presupuesto' : factura ? 'Guardar' : 'Registrar factura'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
