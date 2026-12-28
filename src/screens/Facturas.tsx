import { pendienteTotal, pendienteFactura } from '../lib/facturas';
import { facturasDelTrimestre } from '../lib/impuestos';
import { useMemo, useState } from 'react';
import { PageHeader } from '../layout/Shell';
import { useAjustes, useClientes, useFacturas } from '../db/hooks';
import { csvFacturas } from '../lib/exportar';
import { guardarArchivo } from '../lib/platform';
import { useToast } from '../ui/Modal';
import type { Factura } from '../db/types';
import { shortDate, todayISO } from '../lib/dates';
import {
  enTrimestre,
  estadoFactura,
  moverTrimestre,
  nombreTrimestre,
  perfilNegocio,
  resumirFacturas,
  totalesFactura,
  trimestreDe,
  type Trimestre,
} from '../lib/facturas';
import { formatMoney } from '../lib/money';
import { contar } from '../lib/plural';
import { Comercial } from '../ui/Comercial';
import { CobroForm } from '../ui/CobroForm';
import { FacturaForm } from '../ui/FacturaForm';
import { Icon } from '../ui/Icon';
import { Cifra } from '../ui/Panel';
import { useEsMovil } from '../ui/hoja';

const FILTROS = [
  { valor: 'todas', texto: 'Todas' },
  { valor: 'pendientes', texto: 'Pendientes' },
  { valor: 'cobradas', texto: 'Cobradas' },
] as const;
type Filtro = (typeof FILTROS)[number]['valor'];

export function Facturas() {
  const facturas = useFacturas();
  const listaClientes = useClientes();
  const avisar = useToast();
  const ajustes = useAjustes();
  const perfil = perfilNegocio(ajustes?.negocio);
  const hoy = todayISO();
  const [trimestre, setTrimestre] = useState<Trimestre>(() => trimestreDe(hoy));
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [busqueda, setBusqueda] = useState('');
  const [form, setForm] = useState<{ factura?: Factura } | null>(null);
  const [cobro, setCobro] = useState<Factura | null>(null);
  const esMovil = useEsMovil();

  const delTrimestre = useMemo(() => facturas.filter((f) => enTrimestre(f.fecha, trimestre)), [facturas, trimestre]);
  const resumen = resumirFacturas(delTrimestre);
  const pendientes = facturas.filter((f) => pendienteFactura(f) > 0);
  const pendiente = resumirFacturas(pendientes);
  const vencidas = pendientes.filter((f) => estadoFactura(f, hoy) === 'vencida').length;
  // Con criterio de caja, el IVA del trimestre es el de lo cobrado en él.
  const ivaTrimestre =
    perfil.regimenIVA === 'caja' ? resumirFacturas(facturasDelTrimestre(facturas, trimestre, perfil)).iva : resumen.iva;

  const exportar = async () => {
    const nifs = new Map(listaClientes.map((c) => [c.id, c.nif]));
    const ok = await guardarArchivo(
      `neto-facturas-${trimestre.anio}-T${trimestre.t}.csv`,
      csvFacturas(delTrimestre, nifs),
      {
        descripcion: 'Hoja de cálculo (CSV)',
        extension: 'csv',
        tipoMime: 'text/csv;charset=utf-8',
      },
    );
    if (ok) avisar(`${contar(delTrimestre.length, 'factura exportada', 'facturas exportadas')}`);
  };

  const q = busqueda.trim().toLocaleLowerCase('es-ES');
  const buscando = q.length > 0;
  const lista = (buscando ? facturas : delTrimestre).filter((f) => {
    if (filtro === 'pendientes' && !pendienteFactura(f)) return false;
    if (filtro === 'cobradas' && (!f.cobradaEn || f.rectifica)) return false;
    if (!q) return true;
    return [f.numero, f.clienteNombre, f.nota, ...f.lineas.map((l) => l.concepto)].some((t) =>
      t.toLocaleLowerCase('es-ES').includes(q),
    );
  });

  const modales = (
    <>
      {form && <FacturaForm factura={form.factura} onClose={() => setForm(null)} />}
      {cobro && <CobroForm factura={cobro} onClose={() => setCobro(null)} />}
    </>
  );

  // Del trimestre cuentan las facturas normales: las rectificativas y las rectificadas se anulan entre sí.
  const validas = delTrimestre.filter((f) => !f.rectifica && !f.anuladaPor);
  const totalT = validas.reduce((n, f) => n + totalesFactura(f.lineas, f.retencion).total, 0);
  const cobradoT = validas.reduce((n, f) => n + totalesFactura(f.lineas, f.retencion).total - pendienteFactura(f), 0);
  const pct = totalT > 0 ? Math.round((cobradoT / totalT) * 100) : 0;
  const porCobrar = lista
    .filter((f) => pendienteFactura(f) > 0)
    .sort((a, b) => a.vencimiento.localeCompare(b.vencimiento));
  const cerradas = lista.filter((f) => pendienteFactura(f) === 0);
  const corto = `${trimestre.t}T ${trimestre.anio}`;
  const cabeza = (titulo: string, n: number, cents: number) => (
    <h2 className="recur-grupo">
      <span>
        {titulo} <small>{n}</small>
      </span>
      <Cifra className="recur-grupo-cifra" cents={cents} />
    </h2>
  );
  const cabecera = (
    <PageHeader
      titulo="Facturas"
      acciones={
        esMovil ? (
          <button type="button" className="cuentas-nueva" aria-label="Registrar factura" onClick={() => setForm({})}>
            <Icon name="mas" size={20} />
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={() => setForm({})}>
            <Icon name="mas" size={16} />
            Registrar factura
          </button>
        )
      }
    />
  );
  const cima = (
    <>
      <section className="cuentas-cima" aria-label="Por cobrar">
        <div className="cuentas-cima-fila">
          <span>Por cobrar</span>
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
          <Cifra className="cuentas-cifra" cents={pendienteTotal(pendientes)} />
        </div>
        <p className="neg-nota">
          {pendiente.facturas === 0 ? (
            'Todo cobrado.'
          ) : (
            <>
              {contar(pendiente.facturas, 'factura pendiente', 'facturas pendientes')}
              {vencidas > 0 && (
                <>
                  {' · '}
                  <span className="facturas-vencidas">{contar(vencidas, 'vencida', 'vencidas')}</span>
                </>
              )}
            </>
          )}
        </p>
        {totalT > 0 && (
          <>
            <div
              className="metas-barra recur-barra"
              role="progressbar"
              aria-label={`Parte cobrada del ${nombreTrimestre(trimestre)}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct}
            >
              <span style={{ width: `${pct}%` }} />
            </div>
            <div className="metas-barra-pie">
              <span>
                Cobrado {formatMoney(cobradoT)} de {formatMoney(totalT)}
              </span>
              <span>{pct} %</span>
            </div>
          </>
        )}
      </section>
    </>
  );
  const mesHoja = (
    <>
      <section className="cuentas-mes" aria-label={`Resumen del ${nombreTrimestre(trimestre)}`}>
        <div>
          <span>Facturado sin IVA</span>
          <Cifra className="cuentas-mes-cifra" cents={resumen.base} />
        </div>
        <div>
          <span>IVA repercutido</span>
          <Cifra className="cuentas-mes-cifra" cents={ivaTrimestre} />
        </div>
      </section>
    </>
  );
  const contenido = (
    <>
      <div className="movs-buscar">
        <input
          className="input input-search"
          placeholder="Buscar en todas las facturas"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          aria-label="Buscar en todas las facturas"
          enterKeyHint="search"
        />
      </div>
      <div className="movs-tipos facturas-tipos" role="group" aria-label="Estado">
        {FILTROS.map((o) => (
          <button
            key={o.valor}
            type="button"
            className="chip"
            aria-pressed={filtro === o.valor}
            onClick={() => setFiltro(o.valor)}
          >
            {o.texto}
          </button>
        ))}
      </div>

      {lista.length === 0 ? (
        <div className="cuentas-vacio">
          <strong>
            {buscando
              ? 'Ninguna factura coincide'
              : facturas.length === 0
                ? 'Aún no has registrado facturas'
                : filtro === 'pendientes'
                  ? `Nada pendiente en el ${corto}`
                  : filtro === 'cobradas'
                    ? `Nada cobrado en el ${corto}`
                    : `No hay facturas en el ${corto}`}
          </strong>
          {facturas.length === 0 && (
            <>
              <span>Apunta cada factura que emitas: Neto suma su IVA y su retención para tus impuestos.</span>
              <button className="btn btn-primary" onClick={() => setForm({})}>
                <Icon name="mas" size={16} />
                Registrar la primera
              </button>
            </>
          )}
        </div>
      ) : (
        <>
          {porCobrar.length > 0 && (
            <section className="recur-seccion" aria-label="Por cobrar">
              {cabeza(
                'Por cobrar',
                porCobrar.length,
                porCobrar.reduce((n, f) => n + pendienteFactura(f), 0),
              )}
              <div className="neg-facturas">
                {porCobrar.map((f) => {
                  const estado = estadoFactura(f, hoy);
                  const parcial = !!f.parciales?.length;
                  return (
                    <div key={f.id} className="neg-factura" data-estado={estado}>
                      <button type="button" className="neg-factura-texto" onClick={() => setForm({ factura: f })}>
                        <b>{f.clienteNombre}</b>
                        <small>
                          {f.numero} ·{' '}
                          <span className="neg-factura-vence">
                            {estado === 'vencida'
                              ? `Vencida ${shortDate(f.vencimiento, hoy)}`
                              : `Vence ${shortDate(f.vencimiento, hoy)}`}
                          </span>
                          {parcial ? ' · Cobro parcial' : ''}
                        </small>
                      </button>
                      <Cifra className="neg-factura-cifra" cents={pendienteFactura(f)} />
                      <button
                        type="button"
                        className="neg-cobrar"
                        aria-label={`Cobrar ${f.numero} de ${f.clienteNombre}`}
                        onClick={() => setCobro(f)}
                      >
                        <Icon name="check" size={14} />
                        Cobrar
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
          {cerradas.length > 0 && (
            <section className="recur-seccion" aria-label="Cobradas">
              {cabeza(
                'Cobradas',
                cerradas.length,
                cerradas.reduce((n, f) => n + totalesFactura(f.lineas, f.retencion).total, 0),
              )}
              <div className="recur-pagadas">
                {cerradas.map((f) => {
                  const anulada = !!f.rectifica || !!f.anuladaPor;
                  const estadoTexto = f.rectifica
                    ? 'Rectificativa'
                    : f.anuladaPor
                      ? 'Rectificada'
                      : f.cobradaEn
                        ? `Cobrada ${shortDate(f.cobradaEn, hoy)}`
                        : 'Cobrada';
                  return (
                    <button
                      key={f.id}
                      type="button"
                      className="recur-pagada"
                      data-estado={anulada ? 'anulada' : undefined}
                      aria-label={`${f.clienteNombre}, ${f.numero}, ${estadoTexto}`}
                      onClick={() => setForm({ factura: f })}
                    >
                      <span className="recur-pagada-check" aria-hidden="true">
                        <Icon name={anulada ? 'facturas' : 'check'} size={16} />
                      </span>
                      <span className="recur-pagada-texto">
                        <b>{f.clienteNombre}</b>
                        <small>
                          {f.numero} · {estadoTexto}
                        </small>
                      </span>
                      <Cifra className="recur-pagada-cifra" cents={totalesFactura(f.lineas, f.retencion).total} />
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </>
  );
  const acciones = (
    <>
      <div className="recur-acciones">
        <button
          type="button"
          className="metas-asignar"
          onClick={() => void exportar()}
          disabled={delTrimestre.length === 0}
        >
          <Icon name="descargar" size={18} />
          <span>Exportar el {corto} (CSV)</span>
          <Icon name="derecha" size={16} />
        </button>
        <a className="metas-asignar" href="#/contactos">
          <Icon name="clientes" size={18} />
          <span>Clientes</span>
          <Icon name="derecha" size={16} />
        </a>
      </div>
    </>
  );
  const comercial = (
    <>
      <div className="facturas-comercial">
        <Comercial />
      </div>
    </>
  );

  if (esMovil)
    return (
      <>
        {cabecera}
        {cima}
        {mesHoja}
        <section className="cuentas-hoja facturas-hoja" aria-label="Facturas">
          {contenido}
          {acciones}
          {comercial}
        </section>
        {modales}
      </>
    );

  // En el ordenador, lo que queda por cobrar y el trimestre a la izquierda; las facturas a la derecha.
  return (
    <>
      {cabecera}
      <div className="cuentas-escena recur-escena facturas-escena">
        <div className="cuentas-columna">
          <div className="cuentas-lado">
            {cima}
            {mesHoja}
          </div>
          <section className="recur-lado-acciones" aria-label="Más opciones">
            {acciones}
            {comercial}
          </section>
        </div>
        <div className="cuentas-cuerpo">
          <section className="cuentas-hoja facturas-hoja" aria-label="Facturas">
            {contenido}
          </section>
        </div>
      </div>
      {modales}
    </>
  );
}
