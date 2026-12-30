import { useState } from 'react';
import {
  borrarCuenta,
  cerrarSesion,
  conEmail,
  conApple,
  conGoogle,
  nubeDisponible,
  olvidarAvisoDelEnlace,
  puedeEntrar,
} from '../lib/nube';
import { CuentaFlujo } from './CuentaFlujo';
import { useConfirm, useToast } from './Modal';
import { useCuenta } from './useCuenta';
import { useSync } from './useSync';
import { sincronizarAhora, type EstadoSincronizacion } from '../lib/sincronizacion';

function iniciales(email: string) {
  const nombre = email
    .split('@')[0]
    .replace(/[^a-zA-ZÀ-ÿ]+/g, ' ')
    .trim();
  const partes = nombre.split(' ').filter(Boolean);
  return ((partes[0]?.[0] ?? '') + (partes[1]?.[0] ?? partes[0]?.[1] ?? '')).toUpperCase() || '·';
}

/** Tarjeta «Tu cuenta» de Ajustes: crear cuenta o entrar, desbloquear, cerrar sesión y borrar la cuenta. */
export function CuentaAjustes() {
  const cuenta = useCuenta();
  const sync = useSync();
  const confirmar = useConfirm();
  const toast = useToast();
  const [abierto, setAbierto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sin forma de entrar aquí (p. ej., en el escritorio solo con Google) no se ofrece la cuenta.
  if (!nubeDisponible || (!puedeEntrar && !cuenta.userId)) return null;

  const cerrarFlujo = () => {
    setAbierto(false);
    olvidarAvisoDelEnlace();
  };

  const salir = async () => {
    const ok = await confirmar({
      titulo: 'Cerrar sesión',
      mensaje:
        'Tus datos siguen en tu cuenta y desaparecen de este dispositivo. Para volver a verlos tendrás que entrar otra vez.',
      confirmar: 'Cerrar sesión',
    });
    if (!ok) return;
    setOcupado(true);
    try {
      await cerrarSesion();
      toast('Sesión cerrada');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  const borrar = async () => {
    const ok = await confirmar({
      titulo: 'Borrar la cuenta',
      mensaje:
        'Se borran tu cuenta y todos tus datos, en todos tus dispositivos. No se puede deshacer. Si quieres conservarlos, guarda antes una copia desde Ajustes.',
      confirmar: 'Borrar la cuenta',
      peligro: true,
    });
    if (!ok) return;
    setOcupado(true);
    try {
      await borrarCuenta();
      toast('Cuenta borrada');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  return (
    <section className="card account-settings">
      <div className="card-header">
        <h2 className="card-title">Tu cuenta</h2>
      </div>
      {!cuenta.listo ? (
        <p className="muted">Comprobando tu cuenta…</p>
      ) : !cuenta.userId ? (
        <div className="setting-row">
          <div className="setting-text">
            <div className="setting-title">Usa Neto en varios dispositivos</div>
            <div className="setting-desc">
              {conGoogle && !conEmail
                ? 'Entra con tu cuenta de Google.'
                : conGoogle || conApple
                  ? `Entra con ${conApple && conGoogle ? 'Apple o Google' : conApple ? 'Apple' : 'Google'}, sin contraseña, o con tu email y tu contraseña.`
                  : 'Entra con tu email y tu contraseña.'}{' '}
              Tus datos se cifran antes de subirlos.
            </div>
          </div>
          <button className="btn btn-primary" onClick={() => setAbierto(true)}>
            Crear cuenta o entrar
          </button>
        </div>
      ) : (
        <div className="account-row">
          <span className="account-avatar" aria-hidden="true">
            {iniciales(cuenta.email ?? '')}
          </span>
          <div className="setting-text">
            <div className="setting-title">{cuenta.email}</div>
            <div className="setting-desc">
              {cuenta.desbloqueada
                ? textoSync(sync)
                : 'Falta tu contraseña para terminar de entrar en este dispositivo.'}
            </div>
          </div>
          <div className="account-actions">
            {cuenta.desbloqueada && (sync.fase === 'al-dia' || sync.fase === 'error') && (
              <button className="btn btn-secondary btn-sm" onClick={() => void sincronizarAhora()}>
                Sincronizar ahora
              </button>
            )}
            {!cuenta.desbloqueada && (
              <button className="btn btn-primary btn-sm" onClick={() => setAbierto(true)}>
                {cuenta.vieneDelEnlace ? 'Continuar' : 'Escribir contraseña'}
              </button>
            )}
            <button className="btn btn-secondary btn-sm" onClick={() => void salir()} disabled={ocupado}>
              Cerrar sesión
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => void borrar()} disabled={ocupado}>
              Borrar cuenta
            </button>
          </div>
        </div>
      )}
      {cuenta.desbloqueada && sync.avisos.length > 0 && <p className="muted sync-avisos">{sync.avisos.join(' ')}</p>}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {abierto && <CuentaFlujo onClose={cerrarFlujo} />}
    </section>
  );
}

const hora = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' });

/** Una línea con el estado de la sincronización. */
function textoSync(s: EstadoSincronizacion): string {
  if (s.sinConexion) return 'Sin conexión · Solo lectura hasta que vuelva.';
  if (s.pendientes > 0 || s.fase === 'sincronizando') return 'Cifrado activado · Guardando en tu cuenta…';
  if (s.fase === 'error') return s.error ?? 'No se ha podido guardar en tu cuenta.';
  if (s.fase === 'al-dia' && s.ultima)
    return `Cifrado activado · Guardado en tu cuenta (${hora.format(new Date(s.ultima))})`;
  return 'Cifrado activado · Tus datos están en tu cuenta.';
}
