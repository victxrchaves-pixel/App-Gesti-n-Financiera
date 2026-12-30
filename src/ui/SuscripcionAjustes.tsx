import { useState } from 'react';
import { config } from '../config/neto.config';
import { gestionar, puedeComprar } from '../lib/compras';
import {
  comprobarSuscripcion,
  fin,
  mensajeSinAcceso,
  restaurarCompras,
  TEXTO_RESTAURAR,
  type EstadoSuscripcion,
} from '../lib/suscripcion';
import { Modal, useToast } from './Modal';
import { Legal, Planes, useOfertaAlCerrar } from './Planes';
import { useSuscripcion } from './useSuscripcion';

const plan = (producto: string | null) =>
  producto === config.suscripcion.planes.anual || producto === config.suscripcion.oferta
    ? 'anual'
    : producto === config.suscripcion.planes.mensual
      ? 'mensual'
      : null;

/** El pago único: no se renueva ni se gestiona en las suscripciones de Apple. */
const esDePorVida = (producto: string | null | undefined) => producto === config.suscripcion.planes.vida;

/** Lo que sale a la derecha de la fila «Suscripción» en Ajustes. */
export function etiquetaSuscripcion(s: EstadoSuscripcion): string | undefined {
  switch (s.situacion) {
    case 'cortesia':
      return 'Gratis';
    case 'prueba':
      return 'Prueba gratis';
    case 'activa': {
      if (esDePorVida(s.fila?.producto)) return 'De por vida';
      const p = plan(s.fila?.producto ?? null);
      return p ? p[0].toUpperCase() + p.slice(1) : 'Activa';
    }
    case 'nunca':
      return 'Sin suscripción';
    case 'caducada':
      return 'Terminada';
    default:
      return undefined;
  }
}

function fecha(t: number) {
  return new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
}

function resumen(s: EstadoSuscripcion): { titulo: string; texto: string } {
  const f = s.fila;
  const hasta = fin(f);
  const cuando = hasta === null ? '' : Number.isFinite(hasta) ? fecha(hasta) : '';
  const p = plan(f?.producto ?? null);
  switch (s.situacion) {
    case 'cortesia':
      return {
        titulo: 'Neto gratis',
        texto: f?.cortesia_hasta
          ? `Tienes Neto gratis hasta el ${fecha(Date.parse(f.cortesia_hasta))}. No pagas nada.`
          : 'Tienes Neto gratis: no pagas nada.',
      };
    case 'prueba':
      return {
        titulo: p ? `Prueba gratis del plan ${p}` : 'Prueba gratis',
        texto: f?.renovacion_cancelada
          ? `Hasta el ${cuando}. Has cancelado: no se te cobrará.`
          : `Hasta el ${cuando}. Después empieza el plan${p ? ` ${p}` : ''}.`,
      };
    case 'activa':
      if (esDePorVida(f?.producto))
        return { titulo: 'Neto de por vida', texto: 'Pago único: no se renueva ni se te vuelve a cobrar.' };
      return {
        titulo: p ? `Plan ${p}` : 'Suscripción activa',
        texto: !cuando
          ? 'Sin fecha de fin.'
          : f?.renovacion_cancelada
            ? `Termina el ${cuando}. No se renovará.`
            : `Se renueva el ${cuando}.`,
      };
    case 'caducada':
      return {
        titulo: 'Suscripción terminada',
        texto: `Terminó el ${cuando}. Tus datos siguen en tu cuenta; para cambiarlos, renueva.`,
      };
    case 'nunca':
      return { titulo: 'Sin suscripción', texto: mensajeSinAcceso('nunca') };
    default:
      return { titulo: 'Comprobando tu suscripción…', texto: '' };
  }
}

/** Ajustes → Suscripción: el plan, cuándo se renueva o termina, gestionar y restaurar. */
export function SuscripcionAjustes() {
  const s = useSuscripcion();
  const toast = useToast();
  const [planes, setPlanes] = useState(false);
  const { alCerrar, oferta } = useOfertaAlCerrar({
    onListo: () => {
      setPlanes(false);
      toast('Suscripción activa');
    },
    activo: planes,
  });
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const { titulo, texto } = resumen(s);
  const enApple = puedeComprar();
  const deApple = !!s.fila?.producto && !s.fila.cortesia;
  // «Gestionar suscripción» no tiene sentido con el pago único: no hay nada que renovar ni cancelar.
  const gestionable = deApple && !esDePorVida(s.fila?.producto);

  const accion = async (fn: () => Promise<void>) => {
    setOcupado(true);
    setAviso(null);
    try {
      await fn();
    } catch (e) {
      if ((e as Error).message !== 'cancelado') setAviso((e as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  const restaurarAqui = () =>
    accion(async () => {
      const r = await restaurarCompras();
      if (r === 'acceso') toast('Suscripción recuperada');
      else setAviso(TEXTO_RESTAURAR[r]);
    });

  const mirarOtraVez = () =>
    accion(async () => {
      if (!(await comprobarSuscripcion()))
        setAviso('Todavía no vemos tu suscripción. Si acabas de hacerla en el iPhone, espera un momento.');
    });

  return (
    <section className="card suscripcion-ajustes">
      <div className="setting-row">
        <div className="setting-text">
          <div className="setting-title">{titulo}</div>
          {texto && <div className="setting-desc">{texto}</div>}
        </div>
      </div>
      {s.fila?.problema_pago && s.acceso && (
        <p className="form-error" role="alert">
          Apple no ha podido cobrar la renovación. Revisa tu forma de pago en los ajustes del iPhone; mientras tanto,
          Neto sigue abierto.
        </p>
      )}
      {!enApple && s.situacion !== 'cortesia' && (
        <p className="muted">La suscripción se gestiona desde la app de Neto en el iPhone, en Ajustes → Suscripción.</p>
      )}
      {aviso && (
        <p className="planes-aviso" role="status">
          {aviso}
        </p>
      )}
      {s.cargada && s.situacion !== 'cortesia' && (
        <div className="account-actions">
          {!s.acceso && enApple && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setPlanes(true)}>
              {s.situacion === 'caducada' ? 'Renovar' : 'Suscribirme'}
            </button>
          )}
          {enApple && gestionable && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={ocupado}
              onClick={() => void accion(gestionar)}
            >
              Gestionar suscripción
            </button>
          )}
          {enApple && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={ocupado}
              onClick={() => void restaurarAqui()}
            >
              Restaurar compras
            </button>
          )}
          {!enApple && !s.acceso && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={ocupado}
              onClick={() => void mirarOtraVez()}
            >
              {ocupado ? 'Comprobando…' : 'Comprobar otra vez'}
            </button>
          )}
        </div>
      )}
      {enApple && deApple && <Legal />}
      {planes && (
        <Modal
          titulo={s.situacion === 'caducada' ? 'Renueva tu suscripción' : 'Suscríbete a Neto'}
          onClose={() => {
            setPlanes(false);
            alCerrar();
          }}
        >
          <Planes
            onListo={() => {
              setPlanes(false);
              toast('Suscripción activa');
            }}
          />
        </Modal>
      )}
      {oferta}
    </section>
  );
}
