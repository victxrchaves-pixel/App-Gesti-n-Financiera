import { useEffect, useState } from 'react';
import {
  borrarCuenta,
  cerrarSesion,
  conEmail,
  conGoogle,
  nubeDisponible,
  olvidarAvisoDelEnlace,
  puedeEntrar,
} from '../lib/nube';
import { CuentaFlujo } from './CuentaFlujo';
import { useConfirm, useToast } from './Modal';
import { useCuenta } from './useCuenta';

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
  const confirmar = useConfirm();
  const toast = useToast();
  const [abierto, setAbierto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Al volver de Google o del enlace del email, sigue el alta donde se quedó.
  useEffect(() => {
    if (cuenta.vieneDelEnlace && cuenta.userId && !cuenta.desbloqueada) setAbierto(true);
  }, [cuenta.vieneDelEnlace, cuenta.userId, cuenta.desbloqueada]);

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
        'Tus datos se quedan en este dispositivo. Para volver a entrar tendrás que identificarte otra vez y escribir tu contraseña.',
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
        'Se borran tu cuenta y todo lo guardado en el servidor. No se puede deshacer. Los datos de este dispositivo se quedan.',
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
                : conGoogle
                  ? 'Entra con Google o con tu email, sin contraseñas.'
                  : 'Entra con tu email, sin contraseñas.'}{' '}
              Tus datos se cifran en este dispositivo con una contraseña que solo tú conoces.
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
                ? 'Cifrado activado en este dispositivo.'
                : 'Falta tu contraseña para terminar de entrar en este dispositivo.'}
            </div>
          </div>
          <div className="account-actions">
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
      {(error || cuenta.errorEnlace) && (
        <p className="form-error" role="alert">
          {error ?? cuenta.errorEnlace}
        </p>
      )}
      {abierto && <CuentaFlujo onClose={cerrarFlujo} />}
    </section>
  );
}
