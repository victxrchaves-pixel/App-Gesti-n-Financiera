import { useState } from 'react';
import { config } from '../config/neto.config';
import { PageHeader } from '../layout/Shell';
import { csvCobros, csvFacturas, csvGastos, importeCSV } from '../lib/exportar';
import { guardarArchivo } from '../lib/platform';
import { useToast } from '../ui/Modal';
import { useClientes, useCuentas, useAjustes, useFacturas, useGastosNegocio } from '../db/hooks';
import { longDate, todayISO } from '../lib/dates';
import { moverTrimestre, nombreTrimestre, perfilNegocio, totalesFactura, type Trimestre } from '../lib/facturas';
import { esEspana, nombreImpuesto, territorioFiscal } from '../lib/fiscal';
import {
  exentoDel130,
  finTrimestre,
  inicioTrimestre,
  mesesDeCuota,
  modelo130,
  modelo303,
  porcentajeConRetencion,
} from '../lib/impuestos';
import { formatMoney } from '../lib/money';
import { diasHasta, plazoDe, siguientePlazo } from '../lib/plazos';
import { Icon } from '../ui/Icon';
import { Cifra } from '../ui/Panel';
import { Segmented } from '../ui/Segmented';
import { useEsMovil } from '../ui/hoja';

/** «20 de abril de 2026», sin día de la semana, para el calendario. */
const fechaCorta = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });

function Fila({ texto, valor, nota, signo }: { texto: string; valor: number; nota?: string; signo?: '−' | '=' }) {
  return (
    <div className={`tax-row${signo === '=' ? ' is-subtotal' : ''}`}>
      <dt>
        {signo === '−' && <span className="tax-sign">−</span>}
        <span>
          {texto}
          {nota && <small>{nota}</small>}
        </span>
      </dt>
      <dd>{formatMoney(valor)}</dd>
    </div>
  );
}

export function Impuestos() {
  const clientes = useClientes(),
    cuentas = useCuentas(),
    avisar = useToast();
  const ajustes = useAjustes();
  const facturas = useFacturas();
  const gastos = useGastosNegocio();
  const perfil = perfilNegocio(ajustes?.negocio);
  const hoy = todayISO();
  const [q, setQ] = useState<Trimestre>(() => {
    const p = siguientePlazo(hoy);
    return { anio: p.anio, t: p.trimestre };
  });

  const esMovil = useEsMovil();
  const [pestana, setPestana] = useState<'iva' | 'renta' | 'ue' | 'calendario'>('iva');
  const espana = esEspana(perfil);
  const imp = nombreImpuesto(perfil);
  const territorio = territorioFiscal(perfil.territorio);
  // Qué calcula Neto según el régimen: el 303 (o 420) y el 130 solo en los regímenes que conoce.
  const sinDeclaracionIVA = espana && (perfil.regimenIVA === 'exento' || perfil.regimenIVA === 'recargo');
  const ivaSinCalcular = espana && (perfil.regimenIVA === 'simplificado' || territorio.id === 'ceuta-melilla');
  const calculaIVA = !sinDeclaracionIVA && !ivaSinCalcular;
  const modulos = espana && perfil.regimenIRPF === 'modulos';
  const modeloIVA = !espana ? null : territorio.id === 'canarias' ? '420' : territorio.id === 'navarra' ? 'F69' : '303';
  const iva = modelo303(facturas, gastos, q, perfil);
  const irpf = modelo130(facturas, gastos, q, perfil);
  // Fuera de España: Neto aparta la reserva elegida del beneficio del año, sin pagos trimestrales.
  const reservaRenta = Math.max(0, Math.round((irpf.rendimiento * perfil.reservaIRPF) / 100));
  const ue = espana
    ? facturas.filter(
        (f) =>
          f.tipoCliente === 'ue-empresa' &&
          f.fecha >= inicioTrimestre(q) &&
          f.fecha <= finTrimestre(q) &&
          !f.anuladaPor,
      )
    : [];
  const porCliente349 = new Map<string, { nombre: string; nif: string; base: number }>();
  for (const f of ue) {
    const nif = (f.clienteNif || clientes.find((c) => c.id === f.clienteId)?.nif || '').trim();
    const k = nif || f.clienteNombre;
    const a = porCliente349.get(k) ?? { nombre: f.clienteNombre, nif, base: 0 };
    a.base += totalesFactura(f.lineas, f.retencion).base;
    porCliente349.set(k, a);
  }
  const plazo = plazoDe(q.anio, q.t);
  const abierto = hoy <= finTrimestre(q);
  const futuro = hoy < inicioTrimestre(q);
  const faltan = diasHasta(hoy, plazo.fin);
  const exento = exentoDel130(facturas, q.anio);
  const pctRetenido = porcentajeConRetencion(facturas, q.anio - 1);
  const parteIVA = calculaIVA ? Math.max(0, iva.resultado) : 0;
  const parteRenta = !espana ? reservaRenta : modulos || exento ? 0 : irpf.resultado;
  const apartar = parteIVA + parteRenta;
  const exportar = async () => {
    const desde = inicioTrimestre(q),
      hasta = finTrimestre(q),
      dentro = (s: string) => s >= desde && s <= hasta;
    const periodo = q.anio + '-T' + q.t;
    const secciones = [
      'Neto · Estimaciones · ' + periodo,
      (modeloIVA ? 'Modelo ' + modeloIVA : imp) + ';' + (calculaIVA ? importeCSV(iva.resultado) : 'No calculado'),
      espana
        ? 'Modelo 130;' + (modulos ? 'Módulos: no calculado' : exento ? 'Posible exención' : importeCSV(irpf.resultado))
        : 'Reserva renta;' + importeCSV(reservaRenta),
      ...(porCliente349.size
        ? ['Modelo 349', ...[...porCliente349.values()].map((c) => `${c.nombre};${c.nif};${importeCSV(c.base)}`)]
        : []),
      'Reserva;' + importeCSV(apartar),
      '',
      'Facturas emitidas',
      csvFacturas(
        facturas.filter((f) => dentro(f.fecha)),
        new Map(clientes.map((c) => [c.id, c.nif])),
      ).replace(/^\uFEFF/, ''),
      'Gastos',
      csvGastos(
        gastos.filter((g) => dentro(g.fecha) || (!!g.amortizacion && g.fecha <= hasta)),
        new Map(cuentas.map((c) => [c.id, c])),
        desde,
        hasta,
      ).replace(/^\uFEFF/, ''),
      'Cobros y devoluciones',
      csvCobros(facturas, desde, hasta),
    ];
    try {
      if (
        await guardarArchivo('neto-gestoria-' + periodo + '.csv', '\uFEFF' + secciones.join('\r\n'), {
          descripcion: 'Informe trimestral',
          extension: 'csv',
          tipoMime: 'text/csv;charset=utf-8',
        })
      )
        avisar('Informe exportado');
    } catch {
      avisar('No se pudo exportar el informe.');
    }
  };
  const meses = mesesDeCuota(q, perfil.fechaAlta);
  const bloqueIVA = (
    <section className="card" aria-labelledby="m303">
      <div className="card-header">
        <div>
          <h2 className="card-title" id="m303">
            {imp}
            {modeloIVA && ` · modelo ${modeloIVA}`}
          </h2>
          <p className="muted tax-lead">
            {sinDeclaracionIVA
              ? perfil.regimenIVA === 'exento'
                ? `Actividad exenta: tus facturas no llevan ${imp} y no presentas el ${modeloIVA}.`
                : `Recargo de equivalencia: el ${imp} lo pagas a tus proveedores y no presentas el ${modeloIVA}.`
              : ivaSinCalcular
                ? perfil.regimenIVA === 'simplificado'
                  ? `Régimen simplificado: el ${imp} sale de tus módulos y Neto aún no lo calcula. Confírmalo con tu gestor.`
                  : 'El IPSI depende de tu ciudad y tu actividad: Neto aún no lo calcula. Confírmalo con tu gestor.'
                : perfil.regimenIVA === 'caja'
                  ? `Criterio de caja: el ${imp} de lo que has cobrado en el trimestre.`
                  : `El ${imp} de lo que has facturado en el trimestre.`}
          </p>
        </div>
      </div>
      {calculaIVA && (
        <>
          <dl className="tax-steps">
            {iva.devengado.length === 0 ? (
              <Fila texto={`${imp} de tus facturas`} valor={0} />
            ) : (
              iva.devengado.map((d) => (
                <Fila
                  key={d.tipo}
                  texto={`${imp} de tus facturas al ${d.tipo.toLocaleString('es-ES')} %`}
                  nota={`Sobre ${formatMoney(d.base)}`}
                  valor={d.cuota}
                />
              ))
            )}
            <Fila texto={`${imp} de tus gastos que puedes deducir`} valor={iva.ivaDeducible} signo="−" />
            {iva.compensadoAnterior > 0 && (
              <Fila texto="A tu favor de trimestres anteriores" valor={iva.compensadoAnterior} signo="−" />
            )}
          </dl>
          <div className={`tax-result ${iva.resultado > 0 ? 'is-pay' : 'is-favor'}`}>
            <span>{iva.resultado > 0 ? 'A pagar' : iva.resultado < 0 ? 'A tu favor' : 'Sin nada que pagar'}</span>
            <strong>{formatMoney(Math.abs(iva.resultado))}</strong>
          </div>
          {iva.resultado < 0 && (
            <p className="muted tax-foot">
              {q.t === 4
                ? 'En el 4.º trimestre puedes pedir que te lo devuelvan o compensarlo el año siguiente.'
                : 'Se compensa en los próximos trimestres: Neto ya lo descuenta.'}
            </p>
          )}
        </>
      )}
    </section>
  );
  const bloqueRenta = !espana ? (
    <section className="card" aria-labelledby="m130">
      <div className="card-header">
        <div>
          <h2 className="card-title" id="m130">
            Impuesto sobre la renta
          </h2>
          <p className="muted tax-lead">
            Neto aparta el {perfil.reservaIRPF.toLocaleString('es-ES')} % de tu beneficio del año. Los plazos y pagos de
            tu país confírmalos con tu asesor.
          </p>
        </div>
      </div>
      <dl className="tax-steps">
        <Fila texto="Ingresos del año" nota={`Lo facturado, sin ${imp}`} valor={irpf.ingresos} />
        <Fila texto="Gastos del año" valor={irpf.gastosFacturas + irpf.cuotaAutonomos} signo="−" />
        <Fila texto="Beneficio del año" valor={irpf.rendimiento} signo="=" />
      </dl>
      <div className="tax-result is-pay">
        <span>Para apartar</span>
        <strong>{formatMoney(reservaRenta)}</strong>
      </div>
    </section>
  ) : modulos ? (
    <section className="card" aria-labelledby="m130">
      <div className="card-header">
        <div>
          <h2 className="card-title" id="m130">
            IRPF · modelo 131
          </h2>
          <p className="muted tax-lead">
            En módulos el pago trimestral sale de los módulos de tu actividad, no de tu beneficio real: Neto aún no lo
            calcula. Confírmalo con tu gestor.
          </p>
        </div>
      </div>
    </section>
  ) : (
    <section className="card" aria-labelledby="m130">
      <div className="card-header">
        <div>
          <h2 className="card-title" id="m130">
            IRPF · modelo 130
          </h2>
          <p className="muted tax-lead">
            El {config.autonomo.irpf.pagoFraccionado} % de tu beneficio desde el 1 de enero, menos lo que ya has
            adelantado.
          </p>
        </div>
      </div>
      {exento && (
        <div className="finance-notice tax-exempt">
          En {q.anio - 1}, el {pctRetenido?.toLocaleString('es-ES')} % de tus ingresos llevó retención: probablemente no
          tienes que presentar el 130. Confírmalo con tu gestor.
        </div>
      )}
      <dl className="tax-steps">
        <Fila texto="Ingresos del año" nota="Lo facturado, sin IVA" valor={irpf.ingresos} />
        <Fila texto="Gastos de tus facturas y tickets" valor={irpf.gastosFacturas} signo="−" />
        <Fila
          texto="Cuota de autónomos"
          nota={
            perfil.cuotaMensual === 0
              ? 'Indícala en Ajustes › Tu negocio'
              : `${meses} ${meses === 1 ? 'mes' : 'meses'} × ${formatMoney(perfil.cuotaMensual)}`
          }
          valor={irpf.cuotaAutonomos}
          signo="−"
        />
        {perfil.regimenIRPF === 'simplificada' && (
          <Fila
            texto="Gastos de difícil justificación"
            nota={`${config.autonomo.dificilJustificacion.porcentaje} % del beneficio, máximo ${formatMoney(config.autonomo.dificilJustificacion.maximoAnual)} al año`}
            valor={irpf.dificilJustificacion}
            signo="−"
          />
        )}
        <Fila texto="Beneficio del año" valor={irpf.rendimiento} signo="=" />
        <Fila texto={`${config.autonomo.irpf.pagoFraccionado} % del beneficio`} valor={irpf.cuotaBruta} />
        <Fila texto="Retenciones de tus clientes" valor={irpf.retenciones} signo="−" />
        {q.t > 1 && <Fila texto="Pagado en trimestres anteriores" valor={irpf.pagosAnteriores} signo="−" />}
      </dl>
      <div className={`tax-result ${irpf.resultado > 0 && !exento ? 'is-pay' : 'is-favor'}`}>
        <span>{exento ? 'Probablemente exento' : irpf.resultado > 0 ? 'A pagar' : 'Sin nada que pagar'}</span>
        <strong>{formatMoney(exento ? 0 : irpf.resultado)}</strong>
      </div>
      {!exento && irpf.resultado === 0 && irpf.cuotaBruta > 0 && (
        <p className="muted tax-foot">
          Las retenciones de tus clientes y lo que ya pagaste cubren el {config.autonomo.irpf.pagoFraccionado} %: este
          trimestre no hay que adelantar más.
        </p>
      )}
      {perfil.nuevoAutonomo && (
        <p className="muted tax-foot">
          La reducción del 20 % de nuevo autónomo no se aplica aquí: se aplica en la declaración de la renta.
        </p>
      )}
    </section>
  );
  const bloqueUE = espana && (perfil.roi || porCliente349.size > 0) && (
    <section className="card" aria-labelledby="m349">
      <div className="card-header">
        <div>
          <h2 className="card-title" id="m349">
            Operaciones en la UE · modelo 349
          </h2>
          <p className="muted tax-lead">
            Tus facturas a empresas de otros países de la UE en el trimestre, sin IVA, por cliente.
          </p>
        </div>
      </div>
      {porCliente349.size === 0 ? (
        <p className="muted">Este trimestre no hay facturas a empresas de la UE: no hace falta presentarlo.</p>
      ) : (
        <dl className="tax-steps">
          {[...porCliente349.values()].map((c) => (
            <Fila
              key={c.nif || c.nombre}
              texto={c.nombre}
              nota={c.nif ? `NIF-IVA ${c.nif}` : 'Falta su número de IVA europeo'}
              valor={c.base}
            />
          ))}
        </dl>
      )}
      {!perfil.roi && porCliente349.size > 0 && (
        <p className="muted tax-foot">
          Para facturar sin IVA a empresas de la UE tienes que estar en el ROI. Indícalo en Ajustes › Tu negocio.
        </p>
      )}
    </section>
  );
  const bloqueCalendario = espana && (
    <section className="card" aria-labelledby="calendario">
      <div className="card-header">
        <h2 className="card-title" id="calendario">
          Calendario de {q.anio}
        </h2>
      </div>
      <ul className="tax-calendar">
        {[1, 2, 3, 4].map((t) => {
          const tq = { anio: q.anio, t };
          const p = plazoDe(q.anio, t);
          const empezado = hoy >= inicioTrimestre(tq);
          const a = empezado
            ? (calculaIVA ? Math.max(0, modelo303(facturas, gastos, tq, perfil).resultado) : 0) +
              (exento || modulos ? 0 : modelo130(facturas, gastos, tq, perfil).resultado)
            : null;
          const pasado = hoy > p.fin;
          return (
            <li key={t} className={t === q.t ? 'is-current' : undefined}>
              <button type="button" onClick={() => setQ(tq)}>
                <span className="tax-calendar-q">{t}.º trimestre</span>
                <span className="tax-calendar-date">
                  {pasado ? 'Terminó el ' : 'Hasta el '}
                  {fechaCorta(p.fin)}
                </span>
                <span className="tax-calendar-amount">{a === null ? '—' : formatMoney(a)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="muted tax-foot">
        Si el último día cae en fin de semana o festivo nacional, el plazo pasa al siguiente día hábil. Los festivos de
        tu comunidad no se tienen en cuenta.
      </p>
    </section>
  );
  const hayUE = espana && (perfil.roi || porCliente349.size > 0);

  if (esMovil) {
    const corto = `${q.t}T ${q.anio}`;
    const pestanas = [
      { valor: 'iva' as const, texto: imp },
      { valor: 'renta' as const, texto: espana ? 'IRPF' : 'Renta' },
      ...(hayUE ? [{ valor: 'ue' as const, texto: 'UE' }] : []),
      ...(espana ? [{ valor: 'calendario' as const, texto: 'Calendario' }] : []),
    ];
    const vista = pestanas.some((x) => x.valor === pestana) ? pestana : 'iva';
    return (
      <>
        <PageHeader
          titulo="Impuestos"
          acciones={
            <button
              type="button"
              className="cuentas-nueva"
              aria-label="Exportar para gestoría"
              onClick={() => void exportar()}
            >
              <Icon name="descargar" size={20} />
            </button>
          }
        />
        <section className="cuentas-cima" aria-label="Para apartar">
          <div className="cuentas-cima-fila">
            <span>{futuro ? 'Todavía no ha empezado' : espana ? 'Para Hacienda' : 'Para tus impuestos'}</span>
            <div className="movs-mes" role="group" aria-label={nombreTrimestre(q)}>
              <button type="button" onClick={() => setQ(moverTrimestre(q, -1))} aria-label="Trimestre anterior">
                <Icon name="izquierda" size={16} />
              </button>
              <span>{corto}</span>
              <button type="button" onClick={() => setQ(moverTrimestre(q, 1))} aria-label="Trimestre siguiente">
                <Icon name="derecha" size={16} />
              </button>
            </div>
          </div>
          <div className="cuentas-cima-fila cuentas-cima-cifras">
            <Cifra className="cuentas-cifra" cents={apartar} />
          </div>
          <p className="neg-nota">
            {apartar === 0
              ? 'Con lo registrado, este trimestre no tienes que pagar nada.'
              : 'Apártalo para no tocarlo.'}
            {abierto && !futuro ? ` El trimestre sigue abierto hasta el ${longDate(finTrimestre(q))}.` : ''}
          </p>
          {espana && (
            <div className="impuestos-plazo">
              <span>
                <b>Hasta el {fechaCorta(plazo.fin)}</b>
                <small>Con cargo en cuenta, hasta el {fechaCorta(plazo.domiciliacion)}</small>
              </span>
              {faltan >= 0 ? (
                <span className={`neg-plazo-dias${faltan <= config.autonomo.avisoDiasAntes ? ' is-soon' : ''}`}>
                  {faltan === 0 ? 'Termina hoy' : faltan === 1 ? 'Queda 1 día' : `Quedan ${faltan} días`}
                </span>
              ) : (
                <span className="neg-plazo-dias">Terminado</span>
              )}
            </div>
          )}
          <p className="impuestos-nota" role="note">
            <Icon name="aviso" size={15} />
            <span>{config.autonomo.notaImpuestos}</span>
          </p>
        </section>

        <section className="cuentas-mes" aria-label="De dónde sale">
          <div>
            <span>{modeloIVA ? `${imp} · ${modeloIVA}` : imp}</span>
            {calculaIVA ? (
              <Cifra className="cuentas-mes-cifra" cents={parteIVA} />
            ) : (
              <b className="cuentas-mes-cifra">—</b>
            )}
          </div>
          <div>
            <span>{!espana ? 'Renta' : modulos ? 'IRPF · 131' : 'IRPF · 130'}</span>
            {modulos ? (
              <b className="cuentas-mes-cifra">—</b>
            ) : (
              <Cifra className="cuentas-mes-cifra" cents={parteRenta} />
            )}
          </div>
        </section>

        <section className="cuentas-hoja impuestos-hoja" aria-label="Paso a paso">
          <div className="informes-periodo impuestos-pestanas">
            <Segmented block etiqueta="Impuesto" opciones={pestanas} valor={vista} onChange={setPestana} />
          </div>
          {vista === 'iva' && bloqueIVA}
          {vista === 'renta' && bloqueRenta}
          {vista === 'ue' && bloqueUE}
          {vista === 'calendario' && bloqueCalendario}
        </section>
      </>
    );
  }

  return (
    <>
      <PageHeader
        acciones={
          <button className="btn btn-secondary" onClick={() => void exportar()}>
            Exportar para gestoría
          </button>
        }
        titulo="Impuestos"
        subtitulo={
          espana
            ? `El ${imp} y el pago de IRPF de cada trimestre, paso a paso.`
            : `El ${imp} de tus facturas y lo que apartas para la renta.`
        }
      />

      <div className="finance-notice tax-disclaimer" role="note">
        <Icon name="aviso" size={18} />
        <span>
          <strong>{config.autonomo.notaImpuestos}</strong> Neto calcula con lo que has registrado en Facturas y Gastos.
        </span>
      </div>

      <div className="toolbar">
        <div className="month-nav">
          <button
            className="btn btn-ghost btn-icon"
            onClick={() => setQ(moverTrimestre(q, -1))}
            aria-label="Trimestre anterior"
          >
            <Icon name="izquierda" size={18} />
          </button>
          <span className="label">{nombreTrimestre(q).replace(/^./, (c) => c.toUpperCase())}</span>
          <button
            className="btn btn-ghost btn-icon"
            onClick={() => setQ(moverTrimestre(q, 1))}
            aria-label="Trimestre siguiente"
          >
            <Icon name="derecha" size={18} />
          </button>
        </div>
      </div>

      <div className="stack">
        <section className="card tax-hero">
          <div className="tax-hero-main">
            <span className="eyebrow">
              {futuro ? 'Todavía no ha empezado' : espana ? 'Para Hacienda este trimestre' : 'Para tus impuestos'}
            </span>
            <strong className="big-number">{formatMoney(apartar)}</strong>
            <small>
              {apartar === 0
                ? 'Con lo registrado, este trimestre no tienes que pagar nada.'
                : `${[
                    parteIVA > 0 && `${formatMoney(parteIVA)} de ${imp}`,
                    parteRenta > 0 && `${formatMoney(parteRenta)} de ${espana ? 'IRPF' : 'renta'}`,
                  ]
                    .filter(Boolean)
                    .join(' y ')}. Apártalo para no tocarlo.`}
            </small>
            {abierto && !futuro && (
              <span className="tax-open">
                <Icon name="calendario" size={15} />
                El trimestre sigue abierto hasta el {longDate(finTrimestre(q))}: las cifras pueden cambiar.
              </span>
            )}
          </div>
          {espana && (
            <div className="tax-hero-deadline">
              <span className="eyebrow">Plazo</span>
              <b>Hasta el {longDate(plazo.fin, true)}</b>
              <small>
                Del {longDate(plazo.inicio)} al {longDate(plazo.fin)}
                {plazo.movido ? ' (el último día era festivo o fin de semana).' : '.'}
              </small>
              <small>Con cargo en cuenta, hasta el {longDate(plazo.domiciliacion)}.</small>
              {faltan >= 0 && faltan <= 60 && (
                <span className={`gain-chip ${faltan <= config.autonomo.avisoDiasAntes ? 'is-down' : 'is-up'}`}>
                  {faltan === 0 ? 'Termina hoy' : faltan === 1 ? 'Queda 1 día' : `Quedan ${faltan} días`}
                </span>
              )}
              {faltan < 0 && <span className="gain-chip">Plazo terminado</span>}
            </div>
          )}
        </section>

        <div className="grid grid-2 tax-models">
          {bloqueIVA}
          {bloqueRenta}
        </div>

        {bloqueUE}
        {bloqueCalendario}
      </div>
    </>
  );
}
