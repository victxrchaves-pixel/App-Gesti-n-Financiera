import { biometriaDisponible, identificar } from './biometria';
import { esAppIOS, esEscritorio, esMac } from './platform';

/**
 * La clave de datos en el llavero del sistema, para abrir Neto con Face ID o Touch ID en lugar de la
 * contraseña (plugin «llavero», ver src-tauri/plugins/tauri-plugin-llavero).
 * - iPhone: el propio Keychain pide Face ID (o el código del iPhone) antes de entregarla.
 * - Mac: se pide Touch ID antes de leerla, si el Mac lo tiene.
 * - Navegador, Windows y Linux: no hay llavero; la clave vive solo en memoria y Neto pide la
 *   contraseña cada vez que se abre (con Google entra solo).
 */
export const hayLlavero = (): boolean => esEscritorio() && (esAppIOS() || esMac());

interface Guardado {
  userId: string;
  /** La clave de datos en bruto (32 bytes), en base64. */
  clave: string;
}

async function invocar<T>(orden: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(`plugin:llavero|${orden}`, args);
}

const base64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)));
const bytes = (t: string) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));

/** Guarda la clave (exportable) de esta cuenta. Si no se puede, Neto pedirá la contraseña al abrir. */
export async function guardarEnLlavero(userId: string, clave: CryptoKey): Promise<void> {
  if (!hayLlavero() || !clave.extractable) return;
  try {
    const raw = await crypto.subtle.exportKey('raw', clave);
    const valor: Guardado = { userId, clave: base64(raw) };
    await invocar('guardar', { valor: JSON.stringify(valor) });
  } catch {
    // Sin código en el iPhone, o el llavero no responde: se seguirá pidiendo la contraseña.
  }
}

/**
 * La clave guardada de esta cuenta, tras Face ID o Touch ID. null si no hay, es de otra cuenta, o la
 * persona cancela (entonces escribe su contraseña).
 */
export async function leerDelLlavero(userId: string): Promise<CryptoKey | null> {
  if (!hayLlavero()) return null;
  const motivo = 'Abrir tus datos de Neto';
  try {
    // En el iPhone lo pide el Keychain; en el Mac, aquí.
    if (!esAppIOS() && (await biometriaDisponible()) && !(await identificar(motivo))) return null;
    const { valor } = await invocar<{ valor: string | null }>('leer', { motivo });
    if (!valor) return null;
    const g = JSON.parse(valor) as Partial<Guardado>;
    if (g.userId !== userId || typeof g.clave !== 'string') return null;
    return await crypto.subtle.importKey('raw', bytes(g.clave), { name: 'AES-GCM', length: 256 }, false, [
      'encrypt',
      'decrypt',
    ]);
  } catch {
    return null;
  }
}

export async function borrarDelLlavero(): Promise<void> {
  if (!hayLlavero()) return;
  await invocar('borrar').catch(() => undefined);
}
