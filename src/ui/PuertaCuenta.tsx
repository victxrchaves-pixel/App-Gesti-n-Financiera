import { useState, type ReactNode } from 'react';
import { useAjustes } from '../db/hooks';
import { mensajeSinAcceso } from '../lib/suscripcion';
import { PantallaCarga } from './Carga';
import { Modal } from './Modal';
import { Planes, useOfertaAlCerrar } from './Planes';
import { useSuscripcion } from './useSuscripcion';
import { cerrarSesion, nubeDisponible } from '../lib/nube';
import { elegirDatos, sincronizarAhora, type EtapaSync } from '../lib/sincronizacion';
import { CuentaFlujo, useFlujoAbierto } from './CuentaFlujo';
import { useCuenta } from './useCuenta';
import { useSync } from './useSync';

/**
 * Los datos de Neto solo están en la cuenta: hasta tenerlos en memoria no se enseña la app.
 * - Con sesión pero sin la clave abierta (al volver a abrir Neto): pantalla de la cuenta.
 * - Abierta: se traen los datos; sin conexión, se espera y se reintenta.
 * - Si este dispositivo guardaba datos de una versión anterior y la cuenta también tiene: se pregunta.
 */
export function PuertaCuenta({ children }: { children: ReactNode }) {
  const cuenta = useCuenta();
  const sync = useSync();
  const flujoAbierto = useFlujoAbierto();
  if (!nubeDisponible) return children;
  if (!cuenta.listo) return <Espera />;
  if (cuenta.userId && !cuenta.desbloqueada)
    return flujoAbierto ? children : <CuentaFlujo enLaPuerta onClose={() => void cerrarSesion()} />;
  if (cuenta.userId && !sync.lista) {
    if (sync.fase === 'elegir') return <ElegirDatos error={sync.error} />;
    if (sync.sinConexion)
      return <Espera titulo="Sin conexión" texto="Lo intentamos otra vez en cuanto vuelva" reintentar />;
    if (sync.fase === 'error')
      return <Espera titulo="No hemos podido traer tus datos" texto={sync.error ?? undefined} reintentar />;
    const { titulo, texto } = textoDeCarga(sync.etapa, sync.cuantos);
    return <Espera titulo={titulo} texto={texto} />;
  }
  return children;
}

const numero = new Intl.NumberFormat('es-ES');

/** Lo que se cuenta debajo del logotipo según lo que esté haciendo la sincronización. */
export function textoDeCarga(etapa: EtapaSync | null, cuantos: number | null): { titulo: string; texto?: string } {
  const datos = cuantos ? `${numero.format(cuantos)} ${cuantos === 1 ? 'dato' : 'datos'}` : null;
  switch (etapa) {
    case 'cuenta':
      return { titulo: 'Comprobando tu cuenta' };
    case 'anteriores':
      return { titulo: 'Revisando este dispositivo', texto: 'Por si guardaba datos de una versión anterior' };
    case 'descifrando':
      return {
        titulo: 'Descifrando tus datos',
        texto: datos ? `${datos}, solo en este dispositivo` : 'Solo en este dispositivo',
      };
    case 'guardando':
      return { titulo: 'Preparando tu resumen', texto: datos ?? undefined };
    case 'subiendo':
      return { titulo: 'Guardando tus cambios' };
    default:
      return { titulo: 'Trayendo tus datos', texto: 'Cifrados de punta a punta' };
  }
}

function Espera({ titulo, texto, reintentar = false }: { titulo?: string; texto?: string; reintentar?: boolean }) {
  return (
    <PantallaCarga titulo={titulo} texto={texto} quieto={reintentar}>
      {reintentar && (
        <div className="carga-acciones">
          <button type="button" className="btn btn-primary btn-sm" onClick={() => void sincronizarAhora()}>
            Reintentar
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void cerrarSesion()}>
            Cerrar sesión
          </button>
        </div>
      )}
    </PantallaCarga>
  );
}

function ElegirDatos({ error }: { error: string | null }) {
  const [ocupado, setOcupado] = useState<'cuenta' | 'dispositivo' | null>(null);
  const [seguro, setSeguro] = useState(false);
  const usar = async (cuales: 'cuenta' | 'dispositivo') => {
    setOcupado(cuales);
    await elegirDatos(cuales);
    setOcupado(null);
  };
  return (
    <div className="onboarding">
      <div className="card onboarding-card onboarding-cargando">
        <h1 className="onboarding-title">¿Qué datos quieres usar?</h1>
        <p className="onboarding-text">
          Tu cuenta ya tiene datos y este dispositivo guardaba otros de una versión anterior de Neto. Desde ahora tus
          datos solo se guardan en tu cuenta: elige con cuáles seguir. Los otros se borran.
        </p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="puerta-acciones">
          <button type="button" className="btn btn-primary" disabled={!!ocupado} onClick={() => void usar('cuenta')}>
            {ocupado === 'cuenta' ? 'Un momento…' : 'Usar los de mi cuenta'}
          </button>
          {seguro ? (
            <button
              type="button"
              className="btn btn-danger"
              disabled={!!ocupado}
              onClick={() => void usar('dispositivo')}
            >
              {ocupado === 'dispositivo' ? 'Subiendo…' : 'Sí, sustituir los de mi cuenta'}
            </button>
          ) : (
            <button type="button" className="btn btn-secondary" disabled={!!ocupado} onClick={() => setSeguro(true)}>
              Usar los de este dispositivo
            </button>
          )}
        </div>
        {seguro && (
          <p className="onboarding-text">
            Lo que hay ahora en tu cuenta se sustituye por los datos de este dispositivo, también en tus otros
            dispositivos.
          </p>
        )}
      </div>
    </div>
  );
}

/** Sin conexión con la app abierta: los datos se ven, pero no se pueden cambiar hasta que vuelva. */
export function AvisoConexion() {
  const cuenta = useCuenta();
  const sync = useSync();
  if (!nubeDisponible || !cuenta.userId || !sync.lista || !sync.sinConexion) return null;
  return (
    <div className="aviso-conexion" role="status">
      Sin conexión · Solo lectura hasta que vuelva
    </div>
  );
}

/**
 * Sin suscripción (terminada, o nunca empezada) los datos se ven pero no se cambian: el servidor no
 * deja guardar. Un aviso fijo lo dice y abre los planes.
 */
export function AvisoSuscripcion() {
  const cuenta = useCuenta();
  const sync = useSync();
  const suscripcion = useSuscripcion();
  const ajustes = useAjustes();
  const [abierto, setAbierto] = useState(false);
  const { alCerrar, oferta } = useOfertaAlCerrar({ onListo: () => setAbierto(false), activo: abierto });
  // En el alta los planes ya salen como último paso.
  if (!nubeDisponible || !cuenta.userId || !sync.lista || sync.sinConexion || !ajustes?.inicioCompletado) return null;
  if (suscripcion.acceso || !suscripcion.cargada) return null;
  const caducada = suscripcion.situacion === 'caducada';
  return (
    <>
      <button type="button" className="aviso-conexion aviso-suscripcion" onClick={() => setAbierto(true)}>
        Solo lectura · {caducada ? 'Renovar' : 'Suscribirme'}
      </button>
      {abierto && (
        <Modal
          titulo={caducada ? 'Renueva tu suscripción' : 'Suscríbete a Neto'}
          onClose={() => {
            setAbierto(false);
            alCerrar();
          }}
        >
          <p className="muted">{mensajeSinAcceso(suscripcion.situacion)}</p>
          <Planes onListo={() => setAbierto(false)} />
        </Modal>
      )}
      {oferta}
    </>
  );
}
