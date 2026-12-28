import { Modal } from '../ui/Modal';
import { pendienteFactura } from '../lib/facturas';
import { useMemo, useState } from 'react';
import { useAjustes, useCuentas, useFacturas, useGastosNegocio, useMapaCategorias, useMovimientos } from '../db/hooks';
import { GastoNegocioForm } from '../ui/GastoNegocioForm';
import type { Factura, TipoMovimiento } from '../db/types';
import { patrimonio, esRepartoInterno } from '../lib/balances';
import { longDate, shortDate, todayISO } from '../lib/dates';
import { estadoFactura, nombreTrimestre, perfilNegocio, totalesFactura } from '../lib/facturas';
import { formatMoney } from '../lib/money';
import { diasHasta, siguientePlazo } from '../lib/plazos';
import { beneficioReal } from '../lib/beneficio';
import { exentoDel130, modelo130, modelo303 } from '../lib/impuestos';
import { contar } from '../lib/plural';
import { ordenarMovimientos } from '../lib/stats';
import { CobroForm } from '../ui/CobroForm';
import { CuentaForm } from '../ui/CuentaForm';
import { FacturaForm } from '../ui/FacturaForm';
import { Icon } from '../ui/Icon';
import { Cifra, ImporteGrande } from '../ui/Panel';
import { useEsMovil } from '../ui/hoja';
import type { IconName } from '../ui/Icon';
import { MovimientoForm } from '../ui/MovimientoForm';
import { MovimientoRow } from '../ui/MovimientoRow';

const MAX_POR_COBRAR = 4;
const MAX_MOVIMIENTOS = 5;

/** Inicio del espacio Negocio: solo dinero, facturas y plazos del negocio. */
export function InicioNegocio() {
  const ajustes = useAjustes();
  const todasCuentas = useCuentas();
  const movimientos = useMovimientos();
  const facturas = useFacturas();
  const categorias = useMapaCategorias();
  const hoy = todayISO();
  const perfil = perfilNegocio(ajustes?.negocio);
  const [form, setForm] = useState<{
    tipo: TipoMovimiento;
    destino?: string;
    importe?: number;
    nota?: string;
  } | null>(null);
  const [factura, setFactura] = useState(false);
  const [verCalculo, setVerCalculo] = useState(false);
  const [elegir, verCobros] = useState(false);
  const [cobro, setCobro] = useState<Factura | null>(null);
  const [nuevaCuenta, setNuevaCuenta] = useState(false);
  const [gasto, setGasto] = useState(false);
  const gastos = useGastosNegocio();
  const esMovil = useEsMovil();

  const mapaCuentas = useMemo(() => new Map(todasCuentas.map((c) => [c.id, c])), [todasCuentas]);
  const cuentas = todasCuentas.filter(
    (c) => c.ambito === 'negocio' && !c.eliminada && !c.archivada && !c.cuentaPadreId,
  );
  const personales = todasCuentas.filter(
    (c) => c.ambito === 'personal' && !c.eliminada && !c.archivada && !c.cuentaPadreId && !c.ahorroGeneral,
  );
  const ventas = facturas
    .filter((f) => f.fecha.startsWith(hoy.slice(0, 7)))
    .reduce((n, f) => n + totalesFactura(f.lineas, f.retencion).base, 0);
  const costes = gastos.filter((g) => g.fecha.startsWith(hoy.slice(0, 7))).reduce((n, g) => n + g.base, 0);
  const total = patrimonio(todasCuentas, movimientos, 'negocio');

  const pendientes = [...facturas.filter((f) => pendienteFactura(f) > 0)].sort((a, b) =>
    a.vencimiento.localeCompare(b.vencimiento),
  );
  const vencidas = pendientes.filter((f) => estadoFactura(f, hoy) === 'vencida').length;

  const real = beneficioReal(
    { facturas, gastos, cuentas: todasCuentas, movimientos, dineroNegocio: total },
    perfil,
    hoy,
  );
  const plazo = siguientePlazo(hoy);
  const qPlazo = { anio: plazo.anio, t: plazo.trimestre };
  const aPagar =
    Math.max(0, modelo303(facturas, gastos, qPlazo, perfil).resultado) +
    (exentoDel130(facturas, plazo.anio) ? 0 : modelo130(facturas, gastos, qPlazo, perfil).resultado);
  const faltan = diasHasta(hoy, plazo.fin);

  const recientes = ordenarMovimientos(
    movimientos.filter(
      (m) =>
        m.fecha <= hoy &&
        [m.cuentaId, m.cuentaDestinoId].some((id) => id && mapaCuentas.get(id)?.ambito === 'negocio') &&
        !esRepartoInterno(m, mapaCuentas),
    ),
  ).slice(0, MAX_MOVIMIENTOS);

  const calculo = (
    <dl className="tax-steps">
      <div className="tax-row">
        <dt>
          <span>
            Lo que has facturado
            <small>Sin IVA: el IVA no es tuyo</small>
          </span>
        </dt>
        <dd>{formatMoney(real.ingresos)}</dd>
      </div>
      <div className="tax-row">
        <dt>
          <span className="tax-sign">−</span>
          <span>Gastos del negocio</span>
        </dt>
        <dd>{formatMoney(real.gastos)}</dd>
      </div>
      <div className="tax-row">
        <dt>
          <span className="tax-sign">−</span>
          <span>
            Cuota de autónomos
            {perfil.cuotaMensual === 0 && <small>Indícala en Ajustes › Tu negocio</small>}
          </span>
        </dt>
        <dd>{formatMoney(real.cuota)}</dd>
      </div>
      <div className="tax-row is-subtotal">
        <dt>
          <span>Beneficio real</span>
        </dt>
        <dd className={real.beneficio < 0 ? 'expense-text' : undefined}>{formatMoney(real.beneficio)}</dd>
      </div>
      <div className="tax-row">
        <dt>
          <span className="tax-sign">−</span>
          <span>
            Para el IRPF
            <small>
              El {perfil.reservaIRPF.toLocaleString('es-ES')} % del beneficio, menos lo que ya te retuvieron tus
              clientes
            </small>
          </span>
        </dt>
        <dd>{formatMoney(real.irpfReservar)}</dd>
      </div>
      <div className="tax-row">
        <dt>
          <span className="tax-sign">−</span>
          <span>Ya te has pasado este año</span>
        </dt>
        <dd>{formatMoney(real.yaTePagaste)}</dd>
      </div>
    </dl>
  );
  const modales = (
    <>
      {form && (
        <MovimientoForm
          tipoInicial={form.tipo}
          destinoPreferido={form.destino}
          importeInicial={form.importe}
          notaInicial={form.nota}
          cuentaPreferida={cuentas.some((c) => c.id === form.destino) ? undefined : cuentas[0]?.id}
          onClose={() => setForm(null)}
        />
      )}
      {factura && <FacturaForm onClose={() => setFactura(false)} />}
      {gasto && <GastoNegocioForm onClose={() => setGasto(false)} />}
      {elegir && (
        <Modal titulo="Facturas por cobrar" onClose={() => verCobros(false)}>
          <div className="modal-body">
            {pendientes.map((f) => (
              <button
                type="button"
                className="btn btn-secondary biz-line"
                key={f.id}
                onClick={() => {
                  verCobros(false);
                  setCobro(f);
                }}
              >
                <span>
                  {f.numero} · {f.clienteNombre}
                </span>
                <b>{formatMoney(pendienteFactura(f))}</b>
              </button>
            ))}
          </div>
        </Modal>
      )}
      {cobro && <CobroForm factura={cobro} onClose={() => setCobro(null)} />}
      {nuevaCuenta && <CuentaForm ambitoInicial="negocio" onClose={() => setNuevaCuenta(false)} />}
    </>
  );
  const pagarme = () =>
    setForm({
      tipo: 'transferencia',
      destino: personales[0]?.id,
      importe: real.puedesPasarte || undefined,
      nota: 'Me pago a mí',
    });

  const fichas: { id: string; icono: IconName; texto: string; cents: number; href: string; aviso?: string }[] = [
    { id: 'facturado', icono: 'facturas', texto: 'Facturado este mes', cents: ventas, href: '#/facturas' },
    { id: 'gastos', icono: 'gastos', texto: 'Gastos del mes', cents: costes, href: '#/gastos' },
    {
      id: 'beneficio',
      icono: 'informes',
      texto: 'Beneficio del mes',
      cents: ventas - costes,
      href: '#/negocio-informes',
    },
    {
      id: 'impuestos',
      icono: 'impuestos',
      texto: faltan === 0 ? 'Impuestos · hoy' : `Impuestos · ${faltan} días`,
      cents: aPagar,
      href: '#/impuestos',
    },
  ];
  const acciones: { icono: IconName; texto: string; onClick: () => void; disabled?: boolean }[] = [
    {
      icono: 'transferencia',
      texto: 'Pagarme',
      onClick: pagarme,
      disabled: real.puedesPasarte <= 0 || !cuentas.length || !personales.length,
    },
    { icono: 'facturas', texto: 'Factura', onClick: () => setFactura(true) },
    { icono: 'gasto', texto: 'Gasto', onClick: () => setGasto(true) },
    { icono: 'ingreso', texto: 'Cobrar', onClick: () => verCobros(true), disabled: !pendientes.length },
  ];
  const cima = (
    <>
      <section className="inicio-cima" aria-label="Me pago a mí">
        <div className="inicio-cima-fila">
          <span className="inicio-cima-label">Puedes pasarte</span>
          <a className="inicio-pastilla" href="#/negocio-cuentas" aria-label={`En el negocio: ${formatMoney(total)}`}>
            {cuentas.length === 0 ? 'Sin cuentas' : formatMoney(total)}
            <Icon name="derecha" size={14} stroke={2.2} />
          </a>
        </div>
        <div className="neto-balance inicio-saldo">
          <ImporteGrande cents={Math.max(0, real.puedesPasarte)} ocultable />
        </div>
        <p className="neg-nota">
          {real.beneficio <= 0
            ? 'El negocio aún no da beneficio este año: mejor no sacar dinero.'
            : real.puedesPasarte <= 0
              ? 'Ahora no conviene sacar más: lo que hay está apartado para impuestos.'
              : real.limita === 'caja'
                ? 'Lo limita lo que hay en la cuenta, con los impuestos ya apartados.'
                : `Con ${formatMoney(real.ivaPendiente + real.irpfReservar)} ya apartados para impuestos.`}
        </p>
        <div className="inicio-fichas" role="list" aria-label="Resumen del negocio">
          {fichas.map((f) => (
            <a key={f.id} role="listitem" className="inicio-ficha" href={f.href}>
              <span className="inicio-ficha-cabeza">
                <span className="inicio-ficha-icono" aria-hidden="true">
                  <Icon name={f.icono} size={16} stroke={2} />
                </span>
                {f.texto}
              </span>
              <Cifra className={`inicio-ficha-cifra${f.cents < 0 ? ' expense-text' : ''}`} cents={f.cents} />
            </a>
          ))}
        </div>
      </section>
    </>
  );
  const banda = (
    <>
      <div className="inicio-banda" role="group" aria-label="Acciones rápidas">
        {acciones.map((a) => (
          <button key={a.texto} type="button" className="inicio-accion" onClick={a.onClick} disabled={a.disabled}>
            <span className="inicio-accion-icono" aria-hidden="true">
              <Icon name={a.icono} size={18} stroke={2} />
            </span>
            {a.texto}
          </button>
        ))}
      </div>
    </>
  );
  const sinCuenta = (
    <>
      {cuentas.length === 0 && (
        <button type="button" className="metas-asignar neg-sin-cuenta" onClick={() => setNuevaCuenta(true)}>
          <Icon name="negocio" size={18} />
          <span>Añade la cuenta del negocio</span>
          <Icon name="mas" size={16} />
        </button>
      )}
    </>
  );
  const porCobrarSeccion = (
    <>
      <section className="neg-seccion" aria-labelledby="neg-cobrar">
        <div className="inicio-hoja-cabeza">
          <h2 id="neg-cobrar">
            Por cobrar
            {vencidas > 0 && <span className="neg-vencidas">{contar(vencidas, 'vencida', 'vencidas')}</span>}
          </h2>
          <a className="inicio-pastilla" href="#/facturas">
            Facturas
            <Icon name="derecha" size={14} stroke={2.2} />
          </a>
        </div>
        {pendientes.length === 0 ? (
          <p className="inicio-vacio">Nada pendiente: cuando registres una factura, aquí verás si te la han pagado.</p>
        ) : (
          <div className="neg-facturas">
            {pendientes.slice(0, MAX_POR_COBRAR).map((f) => {
              const estado = estadoFactura(f, hoy);
              return (
                <div key={f.id} className="neg-factura" data-estado={estado}>
                  <a className="neg-factura-texto" href="#/facturas">
                    <b>{f.clienteNombre}</b>
                    <small>
                      {f.numero} ·{' '}
                      <span className="neg-factura-vence">
                        {estado === 'vencida'
                          ? `Vencida ${shortDate(f.vencimiento, hoy)}`
                          : `Vence ${shortDate(f.vencimiento, hoy)}`}
                      </span>
                    </small>
                  </a>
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
        )}
      </section>
    </>
  );
  const plazoSeccion = (
    <>
      <section className="neg-seccion" aria-labelledby="neg-plazo">
        <a className="neg-plazo" href="#/impuestos">
          <span className="neg-plazo-cabeza">
            <span id="neg-plazo">Próximo plazo de impuestos</span>
            <span className={`neg-plazo-dias${faltan <= 7 ? ' is-soon' : ''}`}>
              {faltan === 0 ? 'Termina hoy' : faltan === 1 ? 'Queda 1 día' : `Quedan ${faltan} días`}
            </span>
          </span>
          <b className="neg-plazo-fecha">{longDate(plazo.fin, true).replace(/^./, (c) => c.toUpperCase())}</b>
          <span className="neg-plazo-pie">
            <span>IVA y IRPF del {nombreTrimestre({ anio: plazo.anio, t: plazo.trimestre })}</span>
            <Cifra className="neg-plazo-cifra" cents={aPagar} />
          </span>
        </a>
      </section>
    </>
  );
  const calculoSeccion = (
    <>
      <section className="neg-seccion neg-calculo" data-calculo={verCalculo} aria-labelledby="neg-real">
        <button
          type="button"
          className="neg-calculo-boton"
          aria-expanded={verCalculo}
          onClick={() => setVerCalculo((v) => !v)}
        >
          <span>
            <b id="neg-real">Tu beneficio real en {hoy.slice(0, 4)}</b>
            <small>Por qué puedes pasarte esa cifra</small>
          </span>
          <Cifra className={`neg-calculo-cifra${real.beneficio < 0 ? ' expense-text' : ''}`} cents={real.beneficio} />
          <Icon name={verCalculo ? 'abajo' : 'derecha'} size={16} />
        </button>
        {verCalculo && (
          <div className="neg-calculo-cuerpo">
            {calculo}
            <small className="muted">Cálculo orientativo, confírmalo con tu gestor.</small>
          </div>
        )}
      </section>
    </>
  );
  const movimientosSeccion = (
    <>
      <section className="inicio-movimientos neg-seccion" aria-labelledby="neg-mov">
        <div className="inicio-hoja-cabeza">
          <h2 id="neg-mov">Movimientos</h2>
          <a className="inicio-pastilla" href="#/negocio-movimientos">
            Ver todos
            <Icon name="derecha" size={14} stroke={2.2} />
          </a>
        </div>
        {recientes.length === 0 ? (
          <p className="inicio-vacio">Los cobros de facturas y los gastos del negocio aparecerán aquí.</p>
        ) : (
          <div className="list">
            {recientes.map((m) => (
              <MovimientoRow key={m.id} m={m} categorias={categorias} cuentas={mapaCuentas} />
            ))}
          </div>
        )}
      </section>
    </>
  );

  if (esMovil)
    return (
      <>
        <h1 className="sr-only">Tu negocio</h1>
        {cima}
        {banda}
        <div className="inicio-hoja">
          <span className="inicio-asa" aria-hidden="true" />
          {sinCuenta}
          {porCobrarSeccion}
          {plazoSeccion}
          {calculoSeccion}
          {movimientosSeccion}
        </div>
        {modales}
      </>
    );

  // En el ordenador, la escena del Inicio personal: lo que puedes pasarte arriba, la banda con las
  // acciones y la hoja en dos columnas (lo que te deben y los movimientos; el plazo y el beneficio real).
  return (
    <>
      <h1 className="sr-only">Tu negocio</h1>
      <div className="inicio-escena neg-escena">
        {cima}
        {banda}
        <div className="inicio-hoja">
          <div className="neg-hoja-principal">
            {sinCuenta}
            {porCobrarSeccion}
            {movimientosSeccion}
          </div>
          <div className="inicio-hoja-lado">
            {plazoSeccion}
            {calculoSeccion}
          </div>
        </div>
      </div>
      {modales}
    </>
  );
}
