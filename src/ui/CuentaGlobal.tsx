import { useEffect, useState } from 'react';
import { useAjustes } from '../db/hooks';
import {
  conGoogle,
  entrarConGoogle,
  textoEsperandoGoogle,
  nubeDisponible,
  actualizarPerfil,
  olvidarAvisoDelEnlace,
  seguirTrasGoogle,
} from '../lib/nube';
import { elegirDatos } from '../lib/sincronizacion';
import { CuentaFlujo, LogoGoogle } from './CuentaFlujo';
import { Modal, useConfirm } from './Modal';
import { useCuenta } from './useCuenta';
import { useSync } from './useSync';

const AVISO_VISTO = 'neto-aviso-cuenta';
/** Desde Ajustes, vuelve a abrir la pregunta de qué datos usar. */
export const EVENTO_ELEGIR = 'neto-elegir-datos';
export function marcarAvisoCuentaVisto() {
  try {
    localStorage.setItem(AVISO_VISTO, '1');
  } catch {
    // Sin almacenamiento: se volverá a ofrecer la próxima vez.
  }
}
const avisoVisto = () => {
  try {
    return !!localStorage.getItem(AVISO_VISTO);
  } catch {
    return true;
  }
};

/**
 * Lo que la cuenta necesita en cualquier pantalla:
 * - al volver de Google, sigue con la contraseña allí mismo (sin ir a Ajustes);
 * - si la cuenta y este dispositivo tienen datos distintos, pregunta cuáles usar;
 * - a quien ya usaba Neto sin cuenta, se lo ofrece una vez.
 */
export function CuentaGlobal() {
  const cuenta = useCuenta();
  const sync = useSync();
  const ajustes = useAjustes();
  const confirmar = useConfirm();
  const [cerrado, setCerrado] = useState(false);
  const [eleccionPospuesta, setEleccionPospuesta] = useState(false);
  const [aviso, setAviso] = useState(() => !avisoVisto());
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const abrir = () => setEleccionPospuesta(false);
    window.addEventListener(EVENTO_ELEGIR, abrir);
    return () => window.removeEventListener(EVENTO_ELEGIR, abrir);
  }, []);

  // El perfil legible de la cuenta (nombre, modo autónomo, país) sigue a lo que hay en Ajustes.
  const nombre = ajustes?.nombre ?? '';
  const autonomo = ajustes?.autonomo ?? false;
  const pais = ajustes?.negocio?.pais ?? (autonomo ? 'ES' : undefined);
  const conPerfil = nubeDisponible && !!cuenta.userId && cuenta.desbloqueada && !!ajustes?.inicioCompletado;
  useEffect(() => {
    if (conPerfil) void actualizarPerfil({ nombre, autonomo, pais });
  }, [conPerfil, cuenta.userId, nombre, autonomo, pais]);

  if (!nubeDisponible) return null;

  const cerrarFlujo = () => {
    setCerrado(true);
    olvidarAvisoDelEnlace();
  };
  const flujo = !cerrado && ((cuenta.vieneDelEnlace && cuenta.userId && !cuenta.desbloqueada) || !!cuenta.errorEnlace);
  if (flujo) return <CuentaFlujo onClose={cerrarFlujo} errorInicial={cuenta.errorEnlace} />;

  if (sync.fase === 'elegir' && !eleccionPospuesta) {
    const usar = async (cuales: 'cuenta' | 'dispositivo') => {
      if (cuales === 'dispositivo') {
        const ok = await confirmar({
          titulo: 'Subir los datos de este dispositivo',
          mensaje:
            'Lo que hay ahora en tu cuenta se sustituye por los datos de este dispositivo, también en tus otros dispositivos.',
          confirmar: 'Subir y sustituir',
          peligro: true,
        });
        if (!ok) return;
      }
      setOcupado(true);
      await elegirDatos(cuales);
      setOcupado(false);
    };
    return (
      <Modal titulo="¿Qué datos quieres usar?" onClose={() => setEleccionPospuesta(true)} pequeno>
        <div className="modal-body">
          <p className="muted">
            Tu cuenta ya tiene datos de otro dispositivo y este también tiene los suyos. Elige con cuáles seguir: los
            otros se sustituyen.
          </p>
          {sync.error && (
            <p className="form-error" role="alert">
              {sync.error}
            </p>
          )}
        </div>
        <div className="modal-footer sync-eleccion">
          <button className="btn btn-secondary" disabled={ocupado} onClick={() => void usar('dispositivo')}>
            Subir los de este dispositivo
          </button>
          <button className="btn btn-primary" disabled={ocupado} onClick={() => void usar('cuenta')} data-autofocus>
            {ocupado ? 'Un momento…' : 'Usar los de mi cuenta'}
          </button>
        </div>
      </Modal>
    );
  }

  // Invitación única para quien ya usaba Neto en este dispositivo y aún no tiene cuenta.
  if (aviso && !avisoVisto() && conGoogle && cuenta.listo && !cuenta.userId && ajustes?.inicioCompletado) {
    const cerrarAviso = () => {
      marcarAvisoCuentaVisto();
      setAviso(false);
    };
    const entrar = async () => {
      setOcupado(true);
      setError(null);
      try {
        cerrarAviso();
        const r = await entrarConGoogle();
        if (r === 'dentro') seguirTrasGoogle();
        if (r !== 'fuera') setOcupado(false);
      } catch (e) {
        setError((e as Error).message);
        setOcupado(false);
      }
    };
    return (
      <Modal titulo="Neto en todos tus dispositivos" onClose={cerrarAviso} pequeno>
        <div className="modal-body">
          <p className="muted">
            Entra con Google y tus datos estarán al día en el móvil y en el ordenador. Se guardan cifrados.
          </p>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="modal-footer">
          <button className="btn btn-ghost" onClick={cerrarAviso}>
            Ahora no
          </button>
          <button className="btn btn-primary auth-google-btn" disabled={ocupado} onClick={() => void entrar()}>
            <LogoGoogle />
            {ocupado ? textoEsperandoGoogle : 'Continuar con Google'}
          </button>
        </div>
      </Modal>
    );
  }
  return null;
}
