import { useMemo, useState } from 'react';
import { config } from '../config/neto.config';
import {
  useCuentas,
  useHistorialCartera,
  useInversiones,
  useMapaCategorias,
  useMetas,
  useMovimientos,
  useSaldos,
} from '../db/hooks';
import { carteraAlCierre, costeCartera, serieCartera, valorCartera } from '../lib/cartera';
import { useEspacio } from '../ui/Espacio';
import type { Ambito, Cuenta, Movimiento } from '../db/types';
import { patrimonio, saldoEnPrincipal } from '../lib/balances';
import { aPrincipal, cambiosActuales, enOtraMoneda, monedaDeCuenta } from '../lib/cambio';
import {
  cuentasPatrimonio,
  flujoMes,
  grupoCuenta,
  patrimonioMensual,
  serieSaldoDiaria,
  ultimoMovimiento,
} from '../lib/cuentas';
import { addDays, dayHeader, monthKey, monthLabel, monthShortLabel, shortDate, todayISO } from '../lib/dates';
import { formatMoney } from '../lib/money';
import { PageHeader } from '../layout/Shell';
import { CuentaDetalle } from '../ui/CuentaDetalle';
import { CuentaForm } from '../ui/CuentaForm';
import { Icon } from '../ui/Icon';
import { Cifra, CifraAnimada } from '../ui/Panel';
import { useEsMovil } from '../ui/hoja';
import { Segmented } from '../ui/Segmented';
import { Sparkline } from '../ui/Sparkline';
import { CapsulasValor } from '../ui/CapsulasMes';

/** Días de la mini gráfica de cada cuenta y meses de la evolución del patrimonio. */
const DIAS_MINI = 30;
const MESES_EVOLUCION = 6;

/** Lo que da vida a cada tarjeta: su saldo reciente, lo que entra y sale este mes y su último movimiento. */
interface ResumenCuenta {
  serie: { fecha: string; precioEUR: number }[];
  entradas: number;
  salidas: number;
  ultimo?: Movimiento;
}

const nombreTipo = (t: string) => config.tiposCuenta.find((x) => x.id === t)?.nombre ?? t;

export function Cuentas() {
  const espacio = useEspacio();
  const cuentas = useCuentas().filter((c) => !c.eliminada);
  const movimientos = useMovimientos();
  const saldos = useSaldos();
  const metas = useMetas();
  // Bolsillo interno de cada meta → cuenta de ahorro visible a la que pertenece.
  const bolsillos = useMemo(
    () => new Map(cuentas.filter((c) => c.cuentaPadreId && c.bolsilloMetaId).map((c) => [c.id, c.cuentaPadreId!])),
    [cuentas],
  );
  const [form, setForm] = useState<{ cuenta?: Cuenta; ambito?: Ambito } | null>(null);
  const [detalle, setDetalle] = useState<string | null>(null);
  const categorias = useMapaCategorias();
  const hoy = todayISO();
  const mes = monthKey(hoy);
  const visibles = useMemo(() => cuentas.filter((c) => !c.archivada && !c.cuentaPadreId), [cuentas]);
  const resumenes = useMemo(() => {
    const out = new Map<string, ResumenCuenta>();
    for (const c of visibles) {
      const ids = grupoCuenta(c.id, cuentas);
      const f = flujoMes(ids, movimientos, mes, hoy);
      out.set(c.id, {
        serie: serieSaldoDiaria(ids, cuentas, movimientos, addDays(hoy, -DIAS_MINI), hoy).map((p) => ({
          fecha: p.fecha,
          precioEUR: p.valor / 100,
        })),
        entradas: f.entradas,
        salidas: f.salidas,
        ultimo: ultimoMovimiento(ids, movimientos, hoy),
      });
    }
    return out;
  }, [visibles, cuentas, movimientos, mes, hoy]);
  const negocio = espacio === 'negocio';
  // Las inversiones son personales: suman al patrimonio de Personal como una parte más.
  const inversiones = useInversiones();
  const historialCartera = useHistorialCartera();
  const conCartera = !negocio && inversiones.length > 0;
  const cartera = conCartera ? valorCartera(inversiones) : 0;
  const evolucion = useMemo(() => {
    const base = patrimonioMensual(cuentas, movimientos, mes, MESES_EVOLUCION, hoy, espacio);
    if (!conCartera) return base;
    const enCartera = carteraAlCierre(
      historialCartera,
      inversiones,
      base.map((e) => e.mes),
      mes,
      cartera,
    );
    return base.map((e, i) => ({ ...e, valor: e.valor + enCartera[i] }));
  }, [cuentas, movimientos, mes, hoy, espacio, conCartera, historialCartera, inversiones, cartera]);
  const cambioMes =
    evolucion.length > 1 ? evolucion[evolucion.length - 1].valor - evolucion[evolucion.length - 2].valor : 0;
  const reparto = useMemo(() => {
    const r = { uso: 0, ahorro: 0, efectivo: 0 };
    for (const c of cuentasPatrimonio(cuentas, espacio)) {
      const saldo = saldoEnPrincipal(saldos.get(c.id) ?? 0, c) ?? 0;
      if (c.tipo === 'ahorro') r.ahorro += saldo;
      else if (c.tipo === 'efectivo') r.efectivo += saldo;
      else r.uso += saldo;
    }
    return r;
  }, [cuentas, saldos, espacio]);
  const cuentaDetalle = detalle ? cuentas.find((c) => c.id === detalle) : undefined;

  const total = useMemo(
    () => patrimonio(cuentas, movimientos, espacio) + cartera,
    [cuentas, movimientos, espacio, cartera],
  );
  const esMovil = useEsMovil();
  const [vista, setVista] = useState<'cuentas' | 'evolucion'>('cuentas');
  const modales = (
    <>
      {cuentaDetalle && (
        <CuentaDetalle
          cuenta={cuentaDetalle}
          saldo={saldos.get(cuentaDetalle.id) ?? 0}
          onEditar={() => {
            setDetalle(null);
            setForm({ cuenta: cuentaDetalle });
          }}
          onClose={() => setDetalle(null)}
        />
      )}
      {form && <CuentaForm cuenta={form.cuenta} ambitoInicial={form.ambito} onClose={() => setForm(null)} />}
    </>
  );

  const lista = cuentas.filter((c) => c.ambito === espacio && !c.archivada && !c.cuentaPadreId);
  const partes = [
    { id: 'uso', texto: 'Uso diario', cents: reparto.uso },
    { id: 'ahorro', texto: 'Ahorro', cents: reparto.ahorro },
    { id: 'efectivo', texto: 'Efectivo', cents: reparto.efectivo },
    { id: 'inversion', texto: 'Inversiones', cents: cartera },
  ].filter((p) => p.cents > 0 || (!negocio && p.id !== 'efectivo' && p.id !== 'inversion'));
  const suma = partes.reduce((s, p) => s + Math.max(0, p.cents), 0);
  // Lo de cada cuenta va en su moneda: para sumarlo, todo a la principal al cambio de hoy.
  const enPrincipal = (c: Cuenta, cents: number) => aPrincipal(cents, monedaDeCuenta(c)) ?? 0;
  const mesEntra = lista.reduce((s, c) => s + enPrincipal(c, resumenes.get(c.id)?.entradas ?? 0), 0);
  const mesSale = lista.reduce((s, c) => s + enPrincipal(c, resumenes.get(c.id)?.salidas ?? 0), 0);
  const hayOtraMoneda = lista.some((c) => enOtraMoneda(c));
  const coste = costeCartera(inversiones);
  const ganancia = cartera - coste;
  const fichaCartera = (
    <a
      className="presu-ficha cuenta-ficha cuenta-ficha-cartera"
      href="#/inversion"
      aria-label={`Inversiones: ${formatMoney(cartera)}. ${ganancia >= 0 ? 'Ganas' : 'Pierdes'} ${formatMoney(Math.abs(ganancia))} sobre lo que pagaste. Ver inversiones`}
    >
      <span className="cuenta-ficha-cima">
        <span className="presu-ficha-icono" aria-hidden="true">
          <Icon name="inversion" size={17} stroke={2} />
        </span>
        <span className="presu-ficha-etiqueta">
          Cartera · {inversiones.length} {inversiones.length === 1 ? 'posición' : 'posiciones'}
        </span>
        <span className="cuenta-ficha-mes">{coste > 0 ? formatMoney(ganancia, { signo: 'siempre' }) : 'Ver'}</span>
      </span>
      <span className="presu-ficha-fila">
        <span className="presu-ficha-nombre">Inversiones</span>
        <Cifra className="presu-ficha-cifra" cents={cartera} />
      </span>
      <span className="cuenta-ficha-pie">
        <span className="cuenta-ficha-ultimo">
          {coste > 0 ? `Pagaste ${formatMoney(coste)}` : 'A precio de mercado'}
        </span>
        <Sparkline
          puntos={serieCartera(historialCartera, addDays(hoy, -DIAS_MINI), cartera)}
          dias={DIAS_MINI}
          width={76}
          height={26}
        />
      </span>
    </a>
  );
  const inicio = evolucion[0]?.valor ?? 0;
  const cambio6 = evolucion.length > 1 ? evolucion[evolucion.length - 1].valor - inicio : 0;
  const evolucionVista = (
    <div className="cuentas-evolucion">
      <p>
        En {MESES_EVOLUCION} meses has {cambio6 >= 0 ? 'ganado' : 'perdido'}{' '}
        <Cifra className="cuentas-evolucion-cifra" cents={Math.abs(cambio6)} />
      </p>
      <CapsulasValor
        soloAlElegir={!esMovil}
        titulo={`Evolución ${negocio ? 'del dinero del negocio' : 'del patrimonio'} en los últimos ${MESES_EVOLUCION} meses`}
        datos={evolucion.map((e) => ({
          clave: e.mes,
          etiqueta: monthShortLabel(e.mes),
          nombre: monthLabel(e.mes),
          enCurso: e.mes === mes,
          valor: e.valor,
        }))}
      />
    </div>
  );
  const contenido =
    lista.length === 0 && !conCartera ? (
      <div className="cuentas-vacio">
        <strong>{negocio ? 'Aún no tienes cuentas del negocio' : 'Aún no tienes cuentas'}</strong>
        <span>
          {negocio
            ? 'Añade la cuenta donde cobras tus facturas y pagas los gastos del negocio.'
            : 'Añade tu banco, tu efectivo o tus ahorros con el saldo que tienen hoy.'}
        </span>
        <button type="button" className="btn btn-primary" onClick={() => setForm({ ambito: espacio })}>
          Añadir cuenta
        </button>
      </div>
    ) : (
      <>
        <div className="presu-pila cuentas-pila">
          {lista.map((c) => {
            const r = resumenes.get(c.id) ?? { serie: [], entradas: 0, salidas: 0 };
            const saldo = saldos.get(c.id) ?? 0;
            const neto = r.entradas - r.salidas;
            const nMetas = metas.filter((m) => m.activa && bolsillos.get(m.cuentaAhorroId ?? '') === c.id).length;
            const u = r.ultimo;
            const ultimo = u
              ? `${u.nota || (u.categoriaId ? categorias.get(u.categoriaId)?.nombre : null) || 'Transferencia'} · ${dayHeader(u.fecha, hoy)}`
              : 'Sin movimientos todavía';
            const tipo = c.ahorroGeneral ? 'Ahorro general' : nombreTipo(c.tipo);
            const moneda = enOtraMoneda(c) ? monedaDeCuenta(c) : undefined;
            return (
              <button
                key={c.id}
                type="button"
                className="presu-ficha cuenta-ficha"
                onClick={() => setDetalle(c.id)}
                aria-label={`${c.nombre}, ${tipo}: ${formatMoney(saldo, { moneda })}. ${neto === 0 ? 'Sin cambios' : `${formatMoney(neto, { signo: 'siempre', moneda })}`} este mes. Ver la cuenta`}
              >
                <span className="cuenta-ficha-cima">
                  <span className="presu-ficha-icono" aria-hidden="true">
                    <Icon name={c.ahorroGeneral ? 'ahorro' : c.tipo} size={17} stroke={2} />
                  </span>
                  <span className="presu-ficha-etiqueta">
                    {tipo}
                    {c.ahorroGeneral && nMetas > 0 && ` · ${nMetas} meta${nMetas === 1 ? '' : 's'}`}
                    {moneda && ` · ${moneda}`}
                  </span>
                  <span className="cuenta-ficha-mes">
                    {neto === 0 ? 'Sin cambios' : formatMoney(neto, { signo: 'siempre', moneda })}
                  </span>
                </span>
                <span className="presu-ficha-fila">
                  <span className="presu-ficha-nombre">{c.nombre}</span>
                  <Cifra
                    className={`presu-ficha-cifra${saldo < 0 ? ' cuenta-ficha-negativo' : ''}`}
                    cents={saldo}
                    moneda={moneda}
                  />
                </span>
                <span className="cuenta-ficha-pie">
                  <span className="cuenta-ficha-ultimo">
                    {moneda ? `≈ ${formatMoney(saldoEnPrincipal(saldo, c) ?? 0)} · ${ultimo}` : ultimo}
                  </span>
                  <Sparkline puntos={r.serie} dias={DIAS_MINI} width={76} height={26} />
                </span>
              </button>
            );
          })}
          {conCartera && fichaCartera}
        </div>
        {lista.some((c) => c.ahorroGeneral) && (
          <a className="cuentas-metas" href="#/metas">
            Ver metas
            <Icon name="derecha" size={16} />
          </a>
        )}
      </>
    );
  const cima = (
    <section className="cuentas-cima" aria-label={negocio ? 'Dinero del negocio' : 'Patrimonio'}>
      <div className="cuentas-cima-fila">
        <span>{negocio ? 'Dinero del negocio' : 'Patrimonio'}</span>
        <span>Este mes</span>
      </div>
      <div className="cuentas-cima-fila cuentas-cima-cifras">
        <CifraAnimada className="cuentas-cifra" cents={total} nombre="patrimonio" />
        <Cifra className="cuentas-cambio" cents={cambioMes} signo="siempre" />
      </div>
      {hayOtraMoneda && (
        <p className="cuentas-cambio-nota">
          Las cuentas en otra moneda, al cambio del BCE
          {cambiosActuales().fecha ? ` del ${shortDate(cambiosActuales().fecha)}` : ''}
        </p>
      )}
      {suma > 0 && (
        <>
          <div
            className="cuentas-barra"
            role="img"
            aria-label={partes.map((p) => `${p.texto} ${formatMoney(p.cents)}`).join(', ')}
          >
            {partes
              .filter((p) => p.cents > 0)
              .map((p) => (
                <span key={p.id} data-parte={p.id} style={{ flexGrow: p.cents / suma }} />
              ))}
          </div>
          <ul className="cuentas-leyenda">
            {partes.map((p) => (
              <li key={p.id} data-parte={p.id}>
                <i aria-hidden="true" />
                {p.texto}
                <Cifra className="cuentas-leyenda-cifra" cents={p.cents} />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
  const mesHoja = (
    <section className="cuentas-mes" aria-label="Este mes">
      <div>
        <span>Entra este mes</span>
        <Cifra className="cuentas-mes-cifra" cents={mesEntra} />
      </div>
      <div>
        <span>Sale este mes</span>
        <Cifra className="cuentas-mes-cifra" cents={mesSale} />
      </div>
    </section>
  );
  const cabecera = (
    <PageHeader
      titulo="Cuentas"
      acciones={
        esMovil ? (
          <button
            type="button"
            className="cuentas-nueva"
            onClick={() => setForm({ ambito: espacio })}
            aria-label="Nueva cuenta"
          >
            <Icon name="mas" size={20} stroke={2.2} />
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={() => setForm({ ambito: espacio })}>
            <Icon name="mas" size={16} stroke={2.2} />
            Nueva cuenta
          </button>
        )
      }
    />
  );
  // En el móvil la cima va suelta dentro de la página: sus estilos dependen de ello.
  if (esMovil)
    return (
      <>
        {cabecera}
        {cima}
        {mesHoja}
        <section className="cuentas-hoja">
          <Segmented
            opciones={[
              { valor: 'cuentas', texto: 'Cuentas' },
              { valor: 'evolucion', texto: 'Evolución' },
            ]}
            valor={vista}
            onChange={setVista}
            block
            etiqueta="Ver"
          />
          {vista === 'evolucion' ? evolucionVista : contenido}
        </section>
        {modales}
      </>
    );
  // En el ordenador, el patrimonio y su evolución a la izquierda; las cuentas a la derecha.
  return (
    <>
      {cabecera}
      <div className="cuentas-escena">
        <div className="cuentas-columna">
          <div className="cuentas-lado">
            {cima}
            {mesHoja}
          </div>
          <section className="cuentas-evolucion-hoja" aria-labelledby="cuentas-evolucion-titulo">
            <h2 className="card-title" id="cuentas-evolucion-titulo">
              Evolución
            </h2>
            {evolucionVista}
          </section>
        </div>
        <div className="cuentas-cuerpo">
          <section className="cuentas-hoja">{contenido}</section>
        </div>
      </div>
      {modales}
    </>
  );
}
