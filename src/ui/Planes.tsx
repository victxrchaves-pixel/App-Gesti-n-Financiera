import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { config } from '../config/neto.config';
import {
  abrirFuera,
  ahorro,
  alMes,
  anioAlMes,
  comprar,
  oferta as traerOferta,
  planes as traerPlanes,
  puedeComprar,
  type IdPlan,
  type Plan,
} from '../lib/compras';
import { vibrar } from '../lib/haptica';
import {
  CompraDeOtraCuenta,
  comprobarSuscripcion,
  registrarCompras,
  restaurarCompras,
  TEXTO_RESTAURAR,
} from '../lib/suscripcion';
import { addDays, shortDate, todayISO } from '../lib/dates';
import { Icon } from './Icon';
import { Modal } from './Modal';
import { useCuenta } from './useCuenta';
import { useSuscripcion } from './useSuscripcion';

const DIAS = config.suscripcion.diasGratis;

/**
 * Los planes de Neto: elegir, empezar la prueba gratis y restaurar compras. Solo en la app del
 * iPhone; en el Mac y en el navegador se explica que la suscripción se hace desde el iPhone.
 * `onListo` se llama cuando la cuenta ya tiene acceso.
 */
export function Planes({ onListo }: { onListo: () => void }) {
  return puedeComprar() ? <PlanesApple onListo={onListo} /> : <DesdeElIPhone onListo={onListo} />;
}

/** Comprar o restaurar, con sus avisos. Lo usan los planes y la oferta de salida. */
function useCompra(onListo: () => void) {
  const cuenta = useCuenta();
  const [ocupado, setOcupado] = useState<'comprar' | 'restaurar' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const listo = () => {
    vibrar('exito');
    onListo();
  };

  const suscribirme = async (plan: Plan | null) => {
    if (!plan || !cuenta.userId) return;
    setOcupado('comprar');
    setError(null);
    setAviso(null);
    try {
      const r = await comprar(plan.id, cuenta.userId);
      if (r.estado === 'cancelada') return;
      if (r.estado === 'pendiente') {
        setAviso('Tu compra está pendiente de aprobación. Neto se abrirá en cuanto Apple la confirme.');
        return;
      }
      try {
        if (await registrarCompras([r.transaccion])) return listo();
        setError('Apple ha hecho la compra, pero aún no la vemos en tu cuenta. Prueba con «Restaurar compras».');
      } catch (e) {
        setError(
          e instanceof CompraDeOtraCuenta
            ? e.message
            : 'Tu compra está hecha, pero no hemos podido comprobarla. Vuelve a intentarlo con «Restaurar compras».',
        );
      }
    } catch (e) {
      setError((e as Error).message || 'No se ha podido completar la compra.');
    } finally {
      setOcupado(null);
    }
  };

  const recuperar = async () => {
    setOcupado('restaurar');
    setError(null);
    setAviso(null);
    try {
      const r = await restaurarCompras();
      if (r === 'acceso') return listo();
      setAviso(TEXTO_RESTAURAR[r]);
    } catch (e) {
      if ((e as Error).message !== 'cancelado') setError((e as Error).message);
    } finally {
      setOcupado(null);
    }
  };

  const avisos = (
    <>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {aviso && (
        <p className="planes-aviso" role="status">
          {aviso}
        </p>
      )}
    </>
  );
  return { ocupado, suscribirme, recuperar, avisos };
}

/** La letra pequeña de un plan: prueba gratis o no, y cómo cancelar. */
function letra(plan: Plan) {
  if (plan.periodo === 'vida')
    return `Un solo pago de ${plan.precio}. No es una suscripción: no se renueva ni se vuelve a cobrar.`;
  const conPrueba = plan.elegible && !!plan.diasGratis;
  return (
    (conPrueba
      ? `${plan.diasGratis} días gratis, luego ${plan.precio} al ${plan.periodo}. `
      : `${plan.precio} al ${plan.periodo}, se renueva solo. `) + 'Cancela cuando quieras desde los ajustes del iPhone.'
  );
}

const textoBoton = (plan: Plan | null) =>
  plan?.periodo === 'vida'
    ? `Pagar ${plan.precio}`
    : plan?.elegible && plan.diasGratis
      ? `Empezar ${plan.diasGratis} días gratis`
      : 'Suscribirme';

const TITULO: Record<Plan['periodo'], string> = { año: 'Anual', mes: 'Mensual', vida: 'De por vida' };
/** El color de cada plan, de la paleta de las fichas (sin naranja ni morado). */
const COLOR: Record<Plan['periodo'], string> = { año: '#3DDC84', mes: '#3D9BFF', vida: '#1FD1C1' };

const VENTAJAS = [
  { icono: 'presupuestos', texto: 'Presupuestos y metas', color: '#3DDC84' },
  { icono: 'facturas', texto: 'Facturas, IVA e IRPF', color: '#3D9BFF' },
  { icono: 'escudo', texto: 'Tus datos, cifrados', color: '#1FD1C1' },
  { icono: 'cloud', texto: 'En el iPhone y el Mac', color: '#FF5FA8' },
] as const;

/** Lo que trae Neto, en cuatro fichas de color. */
function Ventajas() {
  return (
    <ul className="planes-ventajas" aria-label="Lo que incluye Neto">
      {VENTAJAS.map((v, i) => (
        <li key={v.texto} style={{ '--ficha': v.color, '--i': i } as CSSProperties}>
          <span className="planes-ventaja-icono" aria-hidden="true">
            <Icon name={v.icono} size={18} />
          </span>
          {v.texto}
        </li>
      ))}
    </ul>
  );
}

/** Una tarjeta de plan: lo que sale al mes en grande y, en el anual, lo que costaría pagando mes a mes. */
function TarjetaPlan({
  plan,
  mensual,
  elegido,
  onElegir,
}: {
  plan: Plan;
  mensual: Plan | undefined;
  elegido: boolean;
  onElegir: () => void;
}) {
  const pct = ahorro(plan, mensual);
  const mes = alMes(plan);
  const tachado = anioAlMes(plan, mensual);
  return (
    <button
      type="button"
      role="radio"
      aria-checked={elegido}
      className={`plan plan-${plan.periodo === 'año' ? 'anual' : plan.periodo === 'mes' ? 'mensual' : 'vida'}`}
      style={{ '--plan': COLOR[plan.periodo] } as CSSProperties}
      onClick={onElegir}
    >
      <span className="plan-cabeza">
        <span className="plan-marca" aria-hidden="true">
          {elegido && <Icon name="check" size={12} stroke={3} />}
        </span>
        <span className="plan-nombre">{TITULO[plan.periodo]}</span>
        {pct && <span className="plan-cinta">Ahorra {pct} %</span>}
      </span>
      <span className="plan-precio">
        {plan.periodo === 'vida' ? plan.precio : (mes ?? plan.precio)}
        <small>{plan.periodo === 'vida' ? ' una vez' : mes || plan.periodo === 'mes' ? '/mes' : '/año'}</small>
      </span>
      <span className="plan-detalle">
        {plan.periodo === 'vida' ? (
          'Un solo pago, sin renovaciones'
        ) : plan.periodo === 'año' ? (
          <>
            {tachado && <s>{tachado}</s>} {plan.precio} al año
          </>
        ) : (
          'Sin permanencia'
        )}
      </span>
    </button>
  );
}

/** El camino de la prueba gratis, con sus fechas: hoy, hasta cuándo se cancela gratis y el primer cobro. */
function CaminoPrueba({ plan }: { plan: Plan }) {
  if (plan.periodo === 'vida' || !plan.elegible || !plan.diasGratis) return null;
  const hoy = todayISO();
  const cobro = addDays(hoy, plan.diasGratis);
  const pasos = [
    { cuando: 'Hoy', que: 'Neto completo, gratis', icono: 'check' },
    {
      cuando: `Hasta el ${shortDate(addDays(cobro, -1), hoy)}`,
      que: 'Cancela gratis desde los ajustes del iPhone',
      icono: 'avisos',
    },
    { cuando: shortDate(cobro, hoy), que: `Primer cobro: ${plan.precio} al ${plan.periodo}`, icono: 'calendario' },
  ];
  return (
    <ol className="planes-camino" aria-label="Cómo funciona la prueba gratis">
      {pasos.map((p) => (
        <li key={p.cuando}>
          <span className="planes-camino-punto" aria-hidden="true">
            <Icon name={p.icono} size={14} stroke={2.4} />
          </span>
          <span className="planes-camino-texto">
            <strong>{p.cuando}</strong>
            {p.que}
          </span>
        </li>
      ))}
    </ol>
  );
}

function PlanesApple({ onListo }: { onListo: () => void }) {
  const [lista, setLista] = useState<Plan[] | null>(null);
  const [errorPlanes, setErrorPlanes] = useState(false);
  const [elegido, setElegido] = useState<IdPlan | null>(null);
  const { ocupado, suscribirme, recuperar, avisos } = useCompra(onListo);

  const cargar = () => {
    setErrorPlanes(false);
    traerPlanes()
      .then((l) => {
        if (!l.length) throw new Error('sin planes');
        setLista(l);
        setElegido((e) => e ?? l[0].id);
      })
      .catch(() => setErrorPlanes(true));
  };
  useEffect(cargar, []);

  const plan = lista?.find((p) => p.id === elegido) ?? null;
  const mensual = lista?.find((p) => p.periodo === 'mes');

  return (
    <div className="planes">
      <Ventajas />
      {errorPlanes ? (
        <div className="planes-sin">
          <p className="onboarding-text">Ahora mismo no podemos traer los planes del App Store.</p>
          <button type="button" className="btn btn-secondary" onClick={cargar}>
            Reintentar
          </button>
        </div>
      ) : !lista ? (
        <p className="muted planes-cargando" aria-live="polite">
          Trayendo los precios del App Store…
        </p>
      ) : (
        <div className="planes-lista" role="radiogroup" aria-label="Planes de Neto">
          {lista.map((p) => (
            <TarjetaPlan
              key={p.id}
              plan={p}
              mensual={mensual}
              elegido={elegido === p.id}
              onElegir={() => setElegido(p.id)}
            />
          ))}
        </div>
      )}
      {plan && <CaminoPrueba plan={plan} />}
      {avisos}
      <div className="planes-acciones">
        <button
          type="button"
          className="btn btn-primary btn-lg"
          disabled={!plan || !!ocupado}
          onClick={() => void suscribirme(plan)}
        >
          {ocupado === 'comprar' ? 'Un momento…' : textoBoton(plan)}
        </button>
        {plan && <p className="planes-letra">{letra(plan)}</p>}
        <button type="button" className="btn btn-ghost" disabled={!!ocupado} onClick={() => void recuperar()}>
          {ocupado === 'restaurar' ? 'Buscando tus compras…' : 'Restaurar compras'}
        </button>
      </div>
      <Legal />
    </div>
  );
}

/** La oferta sale una sola vez por sesión, la primera vez que alguien cierra los planes. */
let ofertaVista = false;

/** Si cerrar los planes ahora debe abrir la oferta (solo en la app del iPhone, donde se compra). */
export const hayOfertaAlCerrar = () => puedeComprar() && !ofertaVista;

/**
 * Cerrar los planes con oferta: `alCerrar` abre la oferta la primera vez y, si no, cierra
 * (`cerrar`). Quien acepta la oferta queda suscrito (`onListo`); quien dice que no, `cerrar`.
 * `oferta` es la hoja, que hay que pintar donde se use.
 */
export function useOfertaAlCerrar({ cerrar, onListo }: { cerrar?: () => void; onListo: () => void }) {
  const [abierta, setAbierta] = useState(false);
  const alCerrar = () => {
    if (hayOfertaAlCerrar()) {
      ofertaVista = true;
      setAbierta(true);
    } else cerrar?.();
  };
  const oferta: ReactNode = abierta ? (
    <OfertaSalida
      onListo={() => {
        setAbierta(false);
        onListo();
      }}
      onNo={() => {
        setAbierta(false);
        cerrar?.();
      }}
    />
  ) : null;
  return { alCerrar, oferta };
}

/** La hoja de la oferta: el anual rebajado, con su precio y su descuento frente al mensual. */
function OfertaSalida({ onListo, onNo }: { onListo: () => void; onNo: () => void }) {
  const [datos, setDatos] = useState<Awaited<ReturnType<typeof traerOferta>> | undefined>(undefined);
  const { ocupado, suscribirme, avisos } = useCompra(onListo);
  useEffect(() => {
    let vivo = true;
    traerOferta()
      .then((d) => vivo && setDatos(d))
      .catch(() => vivo && setDatos(null));
    return () => {
      vivo = false;
    };
  }, []);
  // Si Apple no la tiene (o no responde), no hay nada que ofrecer: se cierra como sin oferta.
  useEffect(() => {
    if (datos === null) onNo();
  }, [datos, onNo]);
  if (!datos) return null;
  const { oferta: plan, mensual } = datos;
  const pct = ahorro(plan, mensual);
  const mes = alMes(plan);
  return (
    <Modal titulo="Una oferta para ti" pequeno onClose={onNo}>
      <div className="planes oferta">
        <p className="oferta-entradilla">Antes de irte: Neto anual a un precio que no verás en los planes.</p>
        <div className="oferta-cupon">
          <div className="oferta-cupon-arriba">
            <span className="oferta-cupon-titulo">Neto anual</span>
            {pct && <span className="oferta-cupon-pct">−{pct} %</span>}
          </div>
          <div className="oferta-cupon-abajo">
            <span className="oferta-cifra">
              {mes ?? plan.precio}
              <small>{mes ? '/mes' : '/año'}</small>
            </span>
            <span className="oferta-detalle">
              {anioAlMes(plan, mensual) && <s>{anioAlMes(plan, mensual)}</s>} {plan.precio} al año
            </span>
          </div>
        </div>
        <CaminoPrueba plan={plan} />
        {avisos}
        <div className="planes-acciones">
          <button
            type="button"
            className="btn btn-primary btn-lg"
            disabled={!!ocupado}
            onClick={() => void suscribirme(plan)}
          >
            {ocupado ? 'Un momento…' : textoBoton(plan)}
          </button>
          <p className="planes-letra">{letra(plan)}</p>
          <button type="button" className="btn btn-ghost" disabled={!!ocupado} onClick={onNo}>
            No, gracias
          </button>
        </div>
        <Legal />
      </div>
    </Modal>
  );
}

function DesdeElIPhone({ onListo }: { onListo: () => void }) {
  const [mirando, setMirando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  // La prueba gratis es para quien nunca se ha suscrito (en el iPhone lo decide Apple).
  const yaSuscrito = useSuscripcion().situacion === 'caducada';
  const mirar = async () => {
    setMirando(true);
    setAviso(null);
    const acceso = await comprobarSuscripcion();
    setMirando(false);
    if (acceso) onListo();
    else setAviso('Todavía no vemos tu suscripción. Si acabas de hacerla en el iPhone, espera un momento.');
  };
  return (
    <div className="planes">
      <Ventajas />
      <p className="onboarding-text">
        {yaSuscrito
          ? 'La suscripción se renueva desde la app de Neto en el iPhone: mensual, anual o de por vida. '
          : `La suscripción se hace desde la app de Neto en el iPhone: ${DIAS} días gratis y luego mensual o anual, o un pago único de por vida. `}
        Después se abre también aquí, con esta misma cuenta.
      </p>
      {aviso && (
        <p className="planes-aviso" role="status">
          {aviso}
        </p>
      )}
      <div className="planes-acciones">
        <button type="button" className="btn btn-primary btn-lg" disabled={mirando} onClick={() => void mirar()}>
          {mirando ? 'Comprobando…' : yaSuscrito ? 'Ya la he renovado' : 'Ya me he suscrito'}
        </button>
      </div>
    </div>
  );
}

/** Enlace que en la app del iPhone se abre en Safari. */
function Fuera({ url, children }: { url: string; children: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      onClick={(e) => {
        if (!puedeComprar()) return;
        e.preventDefault();
        void abrirFuera(url);
      }}
    >
      {children}
    </a>
  );
}

export function Legal() {
  const { condiciones: urlCondiciones, privacidad } = config.suscripcion;
  return (
    <p className="planes-legal">
      <Fuera url={urlCondiciones}>Condiciones de uso</Fuera>
      {privacidad && (
        <>
          {' · '}
          <Fuera url={privacidad}>Privacidad</Fuera>
        </>
      )}
    </p>
  );
}
