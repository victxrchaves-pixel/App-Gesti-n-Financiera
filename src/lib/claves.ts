/**
 * Cifrado de extremo a extremo de la cuenta.
 *
 * Cada usuario tiene una clave de datos aleatoria (AES-GCM de 256 bits) que nunca sale del dispositivo sin cifrar.
 * En el servidor se guarda envuelta:
 * - Cuentas con email: con su contraseña y con su código de recuperación. Solo el usuario la abre.
 * - Cuentas con Google: con una clave que el servidor guarda aparte (Vault) y solo entrega al propio usuario.
 */

const texto = new TextEncoder();
const lector = new TextDecoder();

function base64(b: Uint8Array) {
  const partes: string[] = [];
  for (let i = 0; i < b.length; i += 24576) partes.push(String.fromCharCode(...b.subarray(i, i + 24576)));
  return btoa(partes.join(''));
}
const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const aleatorio = (n: number) => crypto.getRandomValues(new Uint8Array(n));

/** Base32 de Crockford: sin I, L, O ni U para que el código se lea y se copie sin errores. */
const ALFABETO = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** Código de recuperación: 24 caracteres (120 bits) en grupos de 4, p. ej. «7KQ2-…». */
export function generarCodigoRecuperacion(): string {
  const b = aleatorio(15);
  let bits = 0,
    valor = 0,
    salida = '';
  for (const x of b) {
    valor = (valor << 8) | x;
    bits += 8;
    while (bits >= 5) {
      salida += ALFABETO[(valor >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return salida.match(/.{4}/g)!.join('-');
}

/** Quita espacios y guiones y corrige letras que se confunden (O→0, I/L→1). */
export function normalizarCodigo(codigo: string): string {
  return codigo.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
}

export function codigoValido(codigo: string): boolean {
  const n = normalizarCodigo(codigo);
  return n.length === 24 && [...n].every((c) => ALFABETO.includes(c));
}

/** Nueva clave de datos. Es exportable solo para poder envolverla. */
export function generarClaveDatos(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}

async function derivar(secreto: string, sal: string, iteraciones: number) {
  const base = await crypto.subtle.importKey('raw', texto.encode(secreto), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: iteraciones, salt: bytes(sal) },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['wrapKey', 'unwrapKey'],
  );
}

export interface Envuelta {
  sal: string;
  envuelta: string;
}

/** Cifra la clave de datos con una frase o un código. Devuelve la sal y «iv.cifrado» en base64. */
export async function envolverClave(clave: CryptoKey, secreto: string, iteraciones: number): Promise<Envuelta> {
  const sal = base64(aleatorio(16));
  const iv = aleatorio(12);
  const envuelta = await crypto.subtle.wrapKey('raw', clave, await derivar(secreto, sal, iteraciones), {
    name: 'AES-GCM',
    iv,
  });
  return { sal, envuelta: base64(iv) + '.' + base64(new Uint8Array(envuelta)) };
}

/** Recupera la clave de datos. Falla con «Frase incorrecta» si el secreto no es el bueno. */
export async function desenvolverClave(
  e: Envuelta,
  secreto: string,
  iteraciones: number,
  exportable = false,
): Promise<CryptoKey> {
  const [iv, cifrada] = e.envuelta.split('.');
  try {
    return await crypto.subtle.unwrapKey(
      'raw',
      bytes(cifrada),
      await derivar(secreto, e.sal, iteraciones),
      { name: 'AES-GCM', iv: bytes(iv) },
      { name: 'AES-GCM', length: 256 },
      exportable,
      ['encrypt', 'decrypt'],
    );
  } catch {
    throw new Error('Frase incorrecta');
  }
}

/** Copia no exportable de la clave, para guardarla en el dispositivo sin que se pueda leer. */
export async function claveNoExportable(clave: CryptoKey): Promise<CryptoKey> {
  if (!clave.extractable) return clave;
  const raw = await crypto.subtle.exportKey('raw', clave);
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Cifra una fila. La tabla y el id van como datos asociados: no se puede mover una fila cifrada a otra. */
export async function cifrarRegistro(clave: CryptoKey, tabla: string, id: string, datos: unknown): Promise<string> {
  const iv = aleatorio(12);
  const cifrado = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: texto.encode(tabla + '/' + id) },
    clave,
    texto.encode(JSON.stringify(datos)),
  );
  return 'v1.' + base64(iv) + '.' + base64(new Uint8Array(cifrado));
}

export async function descifrarRegistro(clave: CryptoKey, tabla: string, id: string, datos: string): Promise<unknown> {
  const [version, iv, cifrado] = datos.split('.');
  if (version !== 'v1' || !iv || !cifrado) throw new Error('Formato de registro desconocido');
  const claro = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes(iv), additionalData: texto.encode(tabla + '/' + id) },
    clave,
    bytes(cifrado),
  );
  return JSON.parse(lector.decode(claro));
}

// ── Contraseña de acceso (cuentas con email) ─────────────────────────────────

/**
 * Lo que se manda al servidor como contraseña al entrar con email. Sale de la contraseña con otra sal
 * («neto-acceso:» y el email) que la que envuelve la clave de datos, así que el servidor no puede
 * abrir los datos con lo que recibe. Son 32 bytes en base64 (44 caracteres).
 */
export async function contrasenaDeAcceso(email: string, contrasena: string, iteraciones: number): Promise<string> {
  const base = await crypto.subtle.importKey('raw', texto.encode(contrasena), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      iterations: iteraciones,
      salt: texto.encode('neto-acceso:' + email.trim().toLowerCase()),
    },
    base,
    256,
  );
  return base64(new Uint8Array(bits));
}

// ── Clave de servidor (cuentas con Google) ───────────────────────────────────

async function claveDeServidor(secreto: string) {
  return crypto.subtle.importKey('raw', bytes(secreto), { name: 'AES-GCM', length: 256 }, false, [
    'wrapKey',
    'unwrapKey',
  ]);
}

/** Envuelve la clave de datos con la clave que guarda el servidor (32 bytes en base64). Devuelve «iv.cifrado». */
export async function envolverConServidor(clave: CryptoKey, secreto: string): Promise<string> {
  const iv = aleatorio(12);
  const envuelta = await crypto.subtle.wrapKey('raw', clave, await claveDeServidor(secreto), { name: 'AES-GCM', iv });
  return base64(iv) + '.' + base64(new Uint8Array(envuelta));
}

export async function desenvolverConServidor(
  envuelta: string,
  secreto: string,
  exportable = false,
): Promise<CryptoKey> {
  const [iv, cifrada] = envuelta.split('.');
  return crypto.subtle.unwrapKey(
    'raw',
    bytes(cifrada),
    await claveDeServidor(secreto),
    { name: 'AES-GCM', iv: bytes(iv) },
    { name: 'AES-GCM', length: 256 },
    exportable,
    ['encrypt', 'decrypt'],
  );
}
