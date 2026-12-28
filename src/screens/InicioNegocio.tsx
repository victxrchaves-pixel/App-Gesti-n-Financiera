import { Modal } from '../ui/Modal';
import { pendienteTotal, pendienteFactura } from '../lib/facturas';
import { facturasDelTrimestre } from '../lib/impuestos';
import { useMemo, useState } from 'react';
import { useAjustes, useCuentas, useFacturas, useGastosNegocio, useMapaCategorias, useMovimientos } from '../db/hooks';
import { gastoIRPFPeriodo, resumirGastos } from '../lib/gastosNegocio';
import { GastoNegocioForm } from '../ui/GastoNegocioForm';
import type { Factura, TipoMovimiento } from '../db/types';
import { patrimonio, esRepartoInterno } from '../lib/balances';
import { longDate, shortDate, todayISO } from '../lib/dates';
import {
  enTrimestre,
  estadoFactura,
  nombreTrimestre,
  perfilNegocio,
  resumirFacturas,
  totalesFactura,
  trimestreDe,
} from '../lib/facturas';
import { formatMoney } from '../lib/money';
import { diasHasta, siguientePlazo } from '../lib/plazos';
import { beneficioReal } from '../lib/beneficio';
import { exentoDel130, finTrimestre, inicioTrimestre, modelo130, modelo303 } from '../lib/impuestos';
import { contar } from '../lib/plural';
import { ordenarMovimientos } from '../lib/stats';
import { CobroForm } from '../ui/CobroForm';
import { CuentaForm } from '../ui/CuentaForm';
import { FacturaForm } from '../ui/FacturaForm';
import { Icon } from '../ui/Icon';
import { AccionesRedondas, Cifra, ImporteGrande } from '../ui/Panel';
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

  const trimestre = trimestreDe(hoy);
  const delTrimestre = facturas.filter((f) => enTrimestre(f.fecha, trimestre));
  const resumen = resumirFacturas(delTrimestre);
  const ivaTrimestre =
    perfil.regimenIVA === 'caja' ? resumirFacturas(facturasDelTrimestre(facturas, trimestre, perfil)).iva : resumen.iva;
  const gastosTrimestre = {
    ...resumirGastos(gastos.filter((g) => enTrimestre(g.fecha, trimestre))),
    // El equipo caro cuenta repartido: lo que toca a este trimestre.
    gastoIRPF: gastoIRPFPeriodo(gastos, inicioTrimestre(trimestre), finTrimestre(trimestre)),
  };
  const pendientes = [...facturas.filter((f) => pendienteFactura(f) > 0)].sort((a, b) =>
    a.vencimiento.localeCompare(b.vencimiento),
  );
  const porCobrar = resumirFacturas(pendientes);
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
  const abierto = hoy >= plazo.inicio;

  const recientes = ordenarMovimientos(
    movimientos.filter(
      (m) =>
        m.fecha <= hoy &&
        [m.cuentaId, m.cuentaDestinoId].some((id) => id && mapaCuentas.get(id)?.ambito === 'negocio') &&
        !esRepartoInterno(m, mapaCuentas),
    ),
  ).slice(0, MAX_MOVIMIENTOS);

  const fechaTexto = longDate(hoy);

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

  if (esMovil) {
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
    return (
      <>
        <h1 className="sr-only">Tu negocio</h1>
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

        <div className="inicio-hoja">
          <span className="inicio-asa" aria-hidden="true" />
          {cuentas.length === 0 && (
            <button type="button" className="metas-asignar neg-sin-cuenta" onClick={() => setNuevaCuenta(true)}>
              <Icon name="negocio" size={18} />
              <span>Añade la cuenta del negocio</span>
              <Icon name="mas" size={16} />
            </button>
          )}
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
              <p className="inicio-vacio">
                Nada pendiente: cuando registres una factura, aquí verás si te la han pagado.
              </p>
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
              <Cifra
                className={`neg-calculo-cifra${real.beneficio < 0 ? ' expense-text' : ''}`}
                cents={real.beneficio}
              />
              <Icon name={verCalculo ? 'abajo' : 'derecha'} size={16} />
            </button>
            {verCalculo && (
              <div className="neg-calculo-cuerpo">
                {calculo}
                <small className="muted">Cálculo orientativo, confírmalo con tu gestor.</small>
              </div>
            )}
          </section>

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
        </div>
        {modales}
      </>
    );
  }

  return (
    <>
      <h1 className="sr-only">Tu negocio</h1>

      {cuentas.length === 0 && (
        <div className="card business-start">
          <span className="business-start-icon" aria-hidden="true">
            <Icon name="negocio" size={22} />
          </span>
          <div>
            <h2 className="card-title">Añade la cuenta del negocio</h2>
            <p className="muted">
              Es donde cobras tus facturas y pagas los gastos del negocio. Así su dinero no se mezcla con el tuyo.
            </p>
          </div>
          <button className="btn btn-primary" onClick={() => setNuevaCuenta(true)}>
            Añadir cuenta
          </button>
        </div>
      )}

      {/* Lo primero, lo que más importa a un autónomo: cuánto puede pasarse sin quedarse corto. */}
      <section className="card home-hero business-hero" aria-label="Me pago a mí">
        <div className="neto-balance">
          <span className="home-hero-label">
            {fechaTexto.charAt(0).toUpperCase() + fechaTexto.slice(1)} · Puedes pasarte
          </span>
          <ImporteGrande cents={Math.max(0, real.puedesPasarte)} ocultable />
          <p className="business-hero-nota">
            {real.beneficio <= 0
              ? 'El negocio aún no da beneficio este año: mejor no sacar dinero.'
              : real.puedesPasarte <= 0
                ? 'Ahora no conviene sacar más: lo que hay está apartado para impuestos.'
                : real.limita === 'caja'
                  ? 'Lo limita lo que hay en la cuenta, con los impuestos ya apartados.'
                  : `Con ${formatMoney(real.ivaPendiente + real.irpfReservar)} ya apartados para impuestos.`}
          </p>
        </div>
        <a className="pill-link" href="#/negocio-cuentas">
          {cuentas.length === 0 ? 'Sin cuentas del negocio' : `En el negocio · ${formatMoney(total)}`}
          <Icon name="derecha" size={16} />
        </a>
        <AccionesRedondas
          acciones={[
            {
              icono: 'transferencia',
              texto: 'Pagarme',
              disabled: real.puedesPasarte <= 0 || !cuentas.length || !personales.length,
              onClick: () =>
                setForm({
                  tipo: 'transferencia',
                  destino: personales[0]?.id,
                  importe: real.puedesPasarte || undefined,
                  nota: 'Me pago a mí',
                }),
            },
            { icono: 'facturas', texto: 'Factura', onClick: () => setFactura(true) },
            { icono: 'gasto', texto: 'Gasto', onClick: () => setGasto(true) },
            { icono: 'ingreso', texto: 'Cobrar', disabled: !pendientes.length, onClick: () => verCobros(true) },
          ]}
        />
      </section>

      <div className="stack">
        <div className="widget-grid neto-kpis">
          {(
            [
              ['Facturado este mes', ventas, 'facturas', ''],
              ['Gastos del mes', costes, 'gastos', ''],
              ['Beneficio del mes', ventas - costes, 'negocio-informes', ''],
              [
                'Pendiente de cobro',
                pendienteTotal(pendientes),
                'facturas',
                vencidas
                  ? contar(vencidas, 'vencida', 'vencidas')
                  : porCobrar.facturas
                    ? contar(porCobrar.facturas, 'factura', 'facturas')
                    : '',
              ],
            ] as const
          ).map(([label, v, r, nota]) => (
            <a key={label} href={'#/' + r} className="widget">
              <span className="widget-label">{label}</span>
              <strong>{formatMoney(v)}</strong>
              {nota && <small className={vencidas ? 'widget-nota expense-text' : 'widget-nota'}>{nota}</small>}
            </a>
          ))}
        </div>
        <small className="muted">
          Facturación y gastos sin IVA. Beneficio antes de cuota e IRPF. <a href="#/negocio-informes">Ver informes</a>
        </small>
        <section className="card business-deadline" aria-labelledby="proximo-plazo">
          <div className="hero-heading">
            <span className="eyebrow" id="proximo-plazo">
              Próximo plazo de impuestos
            </span>
            <span className="glass-icon">
              <Icon name="impuestos" size={21} />
            </span>
          </div>
          <div className="business-deadline-date">
            <strong>{longDate(plazo.fin, true).replace(/^./, (c) => c.toUpperCase())}</strong>
            <span className={`business-deadline-left${faltan <= 7 ? ' is-soon' : ''}`}>
              {faltan === 0 ? 'Termina hoy' : faltan === 1 ? 'Queda 1 día' : `Quedan ${faltan} días`}
            </span>
          </div>
          <div className="business-deadline-amount">
            <span>Estimado a pagar</span>
            <strong>{formatMoney(aPagar)}</strong>
          </div>
          <p className="muted">
            IVA (modelo 303) y pago de IRPF (modelo 130) del {nombreTrimestre({ anio: plazo.anio, t: plazo.trimestre })}
            . {abierto ? 'El plazo ya está abierto.' : `Se puede presentar desde el ${longDate(plazo.inicio)}.`}
            {plazo.movido ? ' El último día caía en fin de semana y pasa al lunes.' : ''}
          </p>
          <a className="business-deadline-link" href="#/impuestos">
            Ver impuestos <Icon name="flecha" size={18} />
          </a>
        </section>

        <section className="card pay-yourself" aria-labelledby="me-pago" data-calculo={verCalculo}>
          <div className="pay-yourself-steps">
            <h2 className="card-title" id="me-pago">
              Tu beneficio real en {hoy.slice(0, 4)}
            </h2>
            <p className="muted">Lo que de verdad te queda del negocio, del 1 de enero a hoy.</p>
            {calculo}
          </div>
          <div className="pay-yourself-result">
            <span className="eyebrow">Por qué esta cifra</span>
            <p>
              {real.beneficio <= 0
                ? 'Este año el negocio todavía no da beneficio: mejor no sacar dinero.'
                : real.puedesPasarte === 0
                  ? 'Ahora mismo no conviene sacar más: lo que hay ya está apartado para impuestos o ya te lo pasaste.'
                  : real.limita === 'caja'
                    ? `Por beneficio podrías pasarte ${formatMoney(real.porBeneficio)}, pero en la cuenta hay ${formatMoney(real.dineroNegocio)} y hay que apartar ${formatMoney(real.ivaPendiente + real.irpfReservar)} para impuestos.`
                    : `Puedes pasártelo sin quedarte corto: en la cuenta quedan ${formatMoney(real.ivaPendiente + real.irpfReservar)} apartados para impuestos.`}
            </p>
            {!personales.length && (
              <small className="muted">Para pasártelo, crea una cuenta en el espacio Personal.</small>
            )}
            <small className="muted">Cálculo orientativo: aparta de más antes que de menos.</small>
            {/* En el móvil el desglose va plegado: primero lo que puedes pasarte. */}
            <button
              type="button"
              className="pay-yourself-toggle"
              aria-expanded={verCalculo}
              onClick={() => setVerCalculo((v) => !v)}
            >
              {verCalculo ? 'Ocultar el cálculo' : 'Ver el cálculo paso a paso'}
              <Icon name="derecha" size={16} />
            </button>
          </div>
        </section>

        <section className="recurring-summary invoice-summary" aria-label={`Resumen del ${nombreTrimestre(trimestre)}`}>
          <div>
            <span className="summary-icon">
              <Icon name="facturas" size={20} />
            </span>
            <span>Facturado este trimestre</span>
            <strong>{formatMoney(resumen.base)}</strong>
            <small>
              {contar(resumen.facturas, 'factura', 'facturas')} · sin IVA
              {resumen.retencion > 0 ? ` · ${formatMoney(resumen.retencion)} retenidos` : ''}
            </small>
          </div>
          <div>
            <span className="summary-icon">
              <Icon name="gastos" size={20} />
            </span>
            <span>Gastos deducibles</span>
            <strong>{formatMoney(gastosTrimestre.gastoIRPF)}</strong>
            <small>
              <a className="text-link" href="#/gastos">
                {contar(gastosTrimestre.gastos, 'gasto', 'gastos')} este trimestre
              </a>
            </small>
          </div>
          <div>
            <span className="summary-icon">
              <Icon name="impuestos" size={20} />
            </span>
            <span>IVA del trimestre</span>
            <strong>{formatMoney(ivaTrimestre - gastosTrimestre.ivaDeducible)}</strong>
            <small>
              {formatMoney(ivaTrimestre)} cobrado − {formatMoney(gastosTrimestre.ivaDeducible)} de tus gastos.{' '}
              {ivaTrimestre - gastosTrimestre.ivaDeducible < 0
                ? 'A tu favor: se compensa más adelante.'
                : 'No es tuyo: es para Hacienda.'}
            </small>
          </div>
        </section>

        <div className="grid grid-2 business-lists">
          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Por cobrar</h2>
              <a className="text-link" href="#/facturas">
                Ver facturas
              </a>
            </div>
            {pendientes.length === 0 ? (
              <div className="empty">
                <div className="empty-title">Nada pendiente</div>
                <div>Cuando registres una factura, aquí verás si te la han pagado.</div>
              </div>
            ) : (
              <ul className="invoice-list">
                {pendientes.slice(0, MAX_POR_COBRAR).map((f) => {
                  const estado = estadoFactura(f, hoy);
                  return (
                    <li key={f.id} className={`invoice-row is-${estado}`}>
                      <a className="invoice-row-main" href="#/facturas">
                        <span className="invoice-row-text">
                          <span className="invoice-row-title">
                            <strong>{f.clienteNombre}</strong>
                            <span className="faint">{f.numero}</span>
                          </span>
                          <span className={`invoice-status is-${estado}`}>
                            {estado === 'vencida'
                              ? `Vencida ${shortDate(f.vencimiento, hoy)}`
                              : `Vence ${shortDate(f.vencimiento, hoy)}`}
                          </span>
                        </span>
                        <span className="invoice-row-amount">
                          <strong>{formatMoney(pendienteFactura(f))}</strong>
                        </span>
                      </a>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm invoice-row-collect"
                        onClick={() => setCobro(f)}
                      >
                        <Icon name="check" size={16} />
                        Cobrar
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Últimos movimientos</h2>
              <a className="text-link" href="#/negocio-movimientos">
                Ver todos
              </a>
            </div>
            {recientes.length === 0 ? (
              <div className="empty">
                <div className="empty-title">Sin movimientos todavía</div>
                <div>Los cobros de facturas y los gastos del negocio aparecerán aquí.</div>
              </div>
            ) : (
              <div className="list">
                {recientes.map((m) => (
                  <MovimientoRow key={m.id} m={m} categorias={categorias} cuentas={mapaCuentas} />
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {modales}
    </>
  );
}
