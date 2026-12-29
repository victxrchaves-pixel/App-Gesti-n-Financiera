import { useEffect, useState } from 'react';
import { config } from '../config/neto.config';
import { abrirFuera, comprar, planes as traerPlanes, puedeComprar, type IdPlan, type Plan } from '../lib/compras';
import { vibrar } from '../lib/haptica';
import {
  CompraDeOtraCuenta,
  comprobarSuscripcion,
  registrarCompras,
  restaurarCompras,
  TEXTO_RESTAURAR,
} from '../lib/suscripcion';
import { Opcion } from './Opcion';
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

function PlanesApple({ onListo }: { onListo: () => void }) {
  const cuenta = useCuenta();
  const [lista, setLista] = useState<Plan[] | null>(null);
  const [errorPlanes, setErrorPlanes] = useState(false);
  const [elegido, setElegido] = useState<IdPlan | null>(null);
  const [ocupado, setOcupado] = useState<'comprar' | 'restaurar' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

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
  const conPrueba = !!plan?.elegible && !!plan.diasGratis;

  const listo = () => {
    vibrar('exito');
    onListo();
  };

  const suscribirme = async () => {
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

  return (
    <div className="planes">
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
        <div className="alta-opciones" role="radiogroup" aria-label="Planes de Neto">
          {lista.map((p) => (
            <Opcion
              key={p.id}
              icono={p.periodo === 'año' ? 'calendario' : 'recurrentes'}
              titulo={p.periodo === 'año' ? 'Anual' : 'Mensual'}
              desc={`${p.precio} al ${p.periodo}`}
              elegida={elegido === p.id}
              onClick={() => setElegido(p.id)}
            />
          ))}
        </div>
      )}
      {plan && (
        <p className="planes-letra">
          {conPrueba
            ? `${plan.diasGratis} días gratis, luego ${plan.precio} al ${plan.periodo}. `
            : `${plan.precio} al ${plan.periodo}, se renueva solo. `}
          Cancela cuando quieras desde los ajustes del iPhone.
        </p>
      )}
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
      <div className="planes-acciones">
        <button
          type="button"
          className="btn btn-primary btn-lg"
          disabled={!plan || !!ocupado}
          onClick={() => void suscribirme()}
        >
          {ocupado === 'comprar'
            ? 'Un momento…'
            : conPrueba
              ? `Empezar ${plan?.diasGratis} días gratis`
              : 'Suscribirme'}
        </button>
        <button type="button" className="btn btn-ghost" disabled={!!ocupado} onClick={() => void recuperar()}>
          {ocupado === 'restaurar' ? 'Buscando tus compras…' : 'Restaurar compras'}
        </button>
      </div>
      <Legal />
    </div>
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
      <p className="onboarding-text">
        {yaSuscrito
          ? 'La suscripción se renueva desde la app de Neto en el iPhone, mensual o anual. '
          : `La suscripción se hace desde la app de Neto en el iPhone: ${DIAS} días gratis y luego mensual o anual. `}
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
