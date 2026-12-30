import { useEffect, useState, type ReactNode } from 'react';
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

/** Compras o restauraciones en curso: mientras Apple pregunta, la oferta no sale por tiempo. */
let comprasEnCurso = 0;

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
    comprasEnCurso++;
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
      comprasEnCurso--;
      setOcupado(null);
    }
  };

  const recuperar = async () => {
    comprasEnCurso++;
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
      comprasEnCurso--;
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
  const cobro = conPrueba ? shortDate(addDays(todayISO(), plan.diasGratis!)) : '';
  return (
    (conPrueba
      ? `Hoy no pagas nada. Desde el ${cobro}, ${plan.precio} al ${plan.periodo}. `
      : `${plan.precio} al ${plan.periodo}, se renueva solo. `) + 'Cancela cuando quieras en los ajustes del iPhone.'
  );
}

const textoBoton = (plan: Plan | null) =>
  plan?.periodo === 'vida'
    ? `Pagar ${plan.precio}`
    : plan?.elegible && plan.diasGratis
      ? `Empezar ${plan.diasGratis} días gratis`
      : 'Suscribirme';

const TITULO: Record<Plan['periodo'], string> = { año: 'Anual', mes: 'Mensual', vida: 'De por vida' };
/**
 * La portada de los planes: una banda que enseña Neto por dentro (dos fichas de presupuesto y lo
 * disponible del mes). Los importes son de ejemplo.
 */
function Portada({ texto }: { texto: string }) {
  return (
    <div className="planes-portada">
      <h2 className="planes-portada-titulo">
        Tu dinero,
        <br />
        por fin claro.
      </h2>
      <p className="planes-portada-texto">{texto}</p>
      <div className="planes-pila" aria-hidden="true">
        <span className="planes-pila-ficha planes-pila-atras">Casa · 640 de 900 €</span>
        <span className="planes-pila-ficha planes-pila-medio">Comida · 186 de 300 €</span>
        <span className="planes-pila-delante">
          <small>Disponible este mes</small>
          <b>1.240,50 €</b>
          <span className="planes-pila-barra">
            <span />
          </span>
        </span>
      </div>
    </div>
  );
}

const textoPortada = (lista: Plan[] | null) => {
  const prueba = lista?.find((p) => p.elegible && p.diasGratis);
  if (lista && !prueba) return 'Elige tu plan y sigue con todo Neto.';
  return `Prueba Neto ${prueba?.diasGratis ?? DIAS} días gratis.`;
};

/** Lo que se paga con el plan elegido, en grande: al mes en el anual y el mensual, una vez en el de por vida. */
function Precio({ plan, mensual }: { plan: Plan; mensual: Plan | undefined }) {
  const mes = alMes(plan);
  const tachado = anioAlMes(plan, mensual);
  return (
    <div className="planes-precio" aria-live="polite">
      <span className="planes-precio-cifra">
        {plan.periodo === 'año' && mes ? mes : plan.precio}
        <small>{plan.periodo === 'vida' ? ' una vez' : plan.periodo === 'año' && !mes ? '/año' : '/mes'}</small>
      </span>
      <span className="planes-precio-detalle">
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
    </div>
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
  const anual = lista?.find((p) => p.periodo === 'año');
  const mensual = lista?.find((p) => p.periodo === 'mes');
  const vida = lista?.find((p) => p.periodo === 'vida');
  const suscripciones = [anual, mensual].filter((p): p is Plan => !!p);
  const pct = anual ? ahorro(anual, mensual) : null;

  return (
    <div className="planes">
      <Portada texto={textoPortada(lista)} />
      {errorPlanes ? (
        <div className="planes-sin">
          <p className="onboarding-text">Ahora mismo no podemos traer los planes del App Store.</p>
          <button type="button" className="btn btn-secondary" onClick={cargar}>
            Reintentar
          </button>
        </div>
      ) : !lista ? (
        <div className="planes-cargando" role="status">
          <span className="carga-linea planes-hueco-switch" aria-hidden="true" />
          <span className="carga-linea planes-hueco-precio" aria-hidden="true" />
          <span className="carga-linea planes-hueco-boton" aria-hidden="true" />
          <p className="muted">Trayendo los precios del App Store…</p>
        </div>
      ) : (
        <>
          {suscripciones.length > 1 && (
            <div
              className="planes-switch"
              role="radiogroup"
              aria-label="Cada cuánto pagar"
              data-lado={plan?.periodo === 'mes' ? 'derecha' : plan?.periodo === 'año' ? 'izquierda' : 'ninguno'}
            >
              {suscripciones.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={elegido === p.id}
                  onClick={() => setElegido(p.id)}
                >
                  {TITULO[p.periodo]}
                  {p.periodo === 'año' && pct && <span className="plan-cinta">−{pct} %</span>}
                </button>
              ))}
            </div>
          )}
          {plan && <Precio plan={plan} mensual={mensual} />}
        </>
      )}
      {avisos}
      <div className="planes-acciones">
        <button
          type="button"
          className="btn btn-primary btn-lg planes-boton"
          disabled={!plan || !!ocupado}
          onClick={() => void suscribirme(plan)}
        >
          {ocupado === 'comprar' ? 'Un momento…' : textoBoton(plan)}
        </button>
        {plan && <p className="planes-letra">{letra(plan)}</p>}
      </div>
      {vida && (
        <button
          type="button"
          className="planes-vida"
          role="radio"
          aria-checked={elegido === vida.id}
          onClick={() => setElegido(elegido === vida.id ? (suscripciones[0]?.id ?? vida.id) : vida.id)}
        >
          {elegido === vida.id ? (
            <>
              Volver a la <b>suscripción</b>
            </>
          ) : (
            <>
              ¿Prefieres pagar una vez? <b>De por vida · {vida.precio}</b>
            </>
          )}
        </button>
      )}
      <div className="planes-pie">
        <button type="button" className="btn btn-ghost" disabled={!!ocupado} onClick={() => void recuperar()}>
          {ocupado === 'restaurar' ? 'Buscando tus compras…' : 'Restaurar compras'}
        </button>
        <Legal />
      </div>
    </div>
  );
}

/** La oferta sale una sola vez por sesión: al cerrar los planes o tras un rato en ellos. */
let ofertaVista = false;

/** Si cerrar los planes ahora debe abrir la oferta (solo en la app del iPhone, donde se compra). */
export const hayOfertaAlCerrar = () => puedeComprar() && !ofertaVista;

const ESPERA_OFERTA = config.suscripcion.ofertaTrasSegundos * 1000;

/**
 * La oferta de los planes. `alCerrar` la abre la primera vez que se cierran los planes y, si no,
 * cierra (`cerrar`). Con `activo` (los planes están a la vista), sale sola tras
 * `ofertaTrasSegundos`; decir que no entonces vuelve a los planes. Quien acepta queda suscrito
 * (`onListo`). `oferta` es la hoja, que hay que pintar donde se use.
 */
export function useOfertaAlCerrar({
  cerrar,
  onListo,
  activo = false,
}: {
  cerrar?: () => void;
  onListo: () => void;
  activo?: boolean;
}) {
  const [abierta, setAbierta] = useState<MotivoOferta | null>(null);
  const alCerrar = () => {
    if (hayOfertaAlCerrar()) {
      ofertaVista = true;
      setAbierta('cerrar');
    } else cerrar?.();
  };
  useEffect(() => {
    if (!activo || !hayOfertaAlCerrar()) return;
    let t: ReturnType<typeof setTimeout>;
    const mirar = () => {
      if (!hayOfertaAlCerrar()) return;
      // Con Apple preguntando por una compra, se espera a que acabe.
      if (comprasEnCurso > 0) {
        t = setTimeout(mirar, 5000);
        return;
      }
      ofertaVista = true;
      setAbierta('tiempo');
    };
    t = setTimeout(mirar, ESPERA_OFERTA);
    return () => clearTimeout(t);
  }, [activo]);
  const oferta: ReactNode = abierta ? (
    <OfertaSalida
      motivo={abierta}
      onListo={() => {
        setAbierta(null);
        onListo();
      }}
      onNo={() => {
        setAbierta(null);
        if (abierta === 'cerrar') cerrar?.();
      }}
    />
  ) : null;
  return { alCerrar, oferta };
}

type MotivoOferta = 'cerrar' | 'tiempo';

/** La hoja de la oferta: el anual rebajado, con su precio y su descuento frente al mensual. */
function OfertaSalida({ motivo, onListo, onNo }: { motivo: MotivoOferta; onListo: () => void; onNo: () => void }) {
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
  // Si Apple no la tiene (o no responde), no hay nada que ofrecer: se sigue como sin oferta.
  useEffect(() => {
    if (datos === null) onNo();
  }, [datos, onNo]);
  if (!datos) return null;
  const { oferta: plan, mensual } = datos;
  const pct = ahorro(plan, mensual);
  const mes = alMes(plan);
  const tachado = anioAlMes(plan, mensual);
  return (
    <Modal titulo={motivo === 'cerrar' ? 'Un regalo antes de irte' : 'Una oferta para ti'} pequeno onClose={onNo}>
      <div className="planes oferta">
        <p className="oferta-entradilla">Neto anual a un precio que no verás en los planes.</p>
        <div className="oferta-billete">
          <div className="oferta-billete-arriba">
            <span className="oferta-billete-eti">Neto anual</span>
            {pct ? (
              <span className="oferta-billete-pct">−{pct} %</span>
            ) : (
              <span className="oferta-billete-pct oferta-billete-pct-texto">Precio especial</span>
            )}
          </div>
          <div className="oferta-billete-abajo">
            <div>
              <span className="oferta-cifra">
                {mes ?? plan.precio}
                <small>{mes ? '/mes' : '/año'}</small>
              </span>
              <span className="oferta-detalle">
                {tachado && <s>{tachado}</s>} {plan.precio} al año
              </span>
            </div>
            <span className="oferta-billete-una">Solo una vez</span>
          </div>
        </div>
        {avisos}
        <div className="planes-acciones">
          <button
            type="button"
            className="btn btn-primary btn-lg planes-boton"
            disabled={!!ocupado}
            onClick={() => void suscribirme(plan)}
          >
            {ocupado ? 'Un momento…' : textoBoton(plan)}
          </button>
          <p className="planes-letra">{letra(plan)}</p>
        </div>
        <button type="button" className="planes-vida" disabled={!!ocupado} onClick={onNo}>
          {motivo === 'cerrar' ? 'No, gracias' : 'Ahora no, ver los planes'}
        </button>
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
      <Portada texto={yaSuscrito ? 'Renueva y sigue con todo Neto.' : `Prueba Neto ${DIAS} días gratis.`} />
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
