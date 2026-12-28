import { esEscritorio } from './platform';

/**
 * Face ID o Touch ID para desbloquear Neto, solo dentro de la app (iPhone, iPad o Mac). En el
 * navegador, Windows y Linux no hay: Neto sigue pidiendo el PIN.
 */
export type Biometria = 'Face ID' | 'Touch ID';

/** Qué tiene el dispositivo y si está configurado; null si no hay o no se puede usar. */
export async function biometriaDisponible(): Promise<Biometria | null> {
  if (!esEscritorio()) return null;
  try {
    const { checkStatus, BiometryType } = await import('@tauri-apps/plugin-biometric');
    const estado = await checkStatus();
    if (!estado.isAvailable) return null;
    if (estado.biometryType === BiometryType.FaceID) return 'Face ID';
    if (estado.biometryType === BiometryType.TouchID) return 'Touch ID';
    return null;
  } catch {
    return null;
  }
}

/**
 * Pide Face ID o Touch ID. Devuelve true si la persona se ha identificado; false si cancela, falla
 * o elige escribir el PIN.
 */
export async function identificar(motivo: string): Promise<boolean> {
  if (!esEscritorio()) return false;
  try {
    const { authenticate } = await import('@tauri-apps/plugin-biometric');
    // Sin el código del iPhone como alternativa: si Face ID falla, se escribe el PIN de Neto.
    await authenticate(motivo, { allowDeviceCredential: false, cancelTitle: 'Cancelar', fallbackTitle: 'Usar el PIN' });
    return true;
  } catch {
    return false;
  }
}
