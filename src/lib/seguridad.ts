const texto = new TextEncoder();
function base64(b: Uint8Array) {
  const partes: string[] = [];
  for (let i = 0; i < b.length; i += 24576) partes.push(String.fromCharCode(...b.subarray(i, i + 24576)));
  return btoa(partes.join(''));
}
const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function derivar(pass: string, sal: string) {
  const k = await crypto.subtle.importKey('raw', texto.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt: bytes(sal) },
    k,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
export async function cifrar(datos: unknown, pass: string) {
  const sal = base64(crypto.getRandomValues(new Uint8Array(16))),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const contenido = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    await derivar(pass, sal),
    texto.encode(JSON.stringify(datos)),
  );
  return { formato: 'neto-aes-gcm-v1', sal, iv: base64(iv), contenido: base64(new Uint8Array(contenido)) };
}
export type Cifrada = Awaited<ReturnType<typeof cifrar>>;
export function esCifrada(v: unknown): v is Cifrada {
  return !!v && typeof v === 'object' && 'formato' in v && v.formato === 'neto-aes-gcm-v1';
}
export async function descifrar(v: Cifrada, pass: string): Promise<unknown> {
  const datos = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes(v.iv) },
    await derivar(pass, v.sal),
    bytes(v.contenido),
  );
  return JSON.parse(new TextDecoder().decode(datos));
}
