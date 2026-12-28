import type { Ajustes } from '../db/types';
// Saturados pero legibles como texto sobre blanco (contraste 4,5:1 o más).
export const COLORES_UX = { ingreso: '#00873E', gasto: '#DC2626', inversion: '#2563EB', aviso: '#B45309' } as const;
// Colores vivos para iconos y gráficas (como trazo o relleno basta un contraste de 3:1).
export const COLORES_CATEGORIAS: Record<string, string> = {
  Casa: '#7C3AED',
  Comida: '#16A34A',
  Transporte: '#2563EB',
  Ocio: '#EA580C',
  Salud: '#0D9488',
  Ropa: '#DB2777',
  Suscripciones: '#4F46E5',
  Otros: '#64748B',
  Nómina: '#16A34A',
  'Otros ingresos': '#0D9488',
};
export const COLORES_INVERSION: Record<string, string> = {
  cripto: '#EA580C',
  divisa: '#0D9488',
  accion: '#2563EB',
  fondo: '#7C3AED',
  otra: '#64748B',
};
/** Los colores apagados de antes, ya guardados en categorías y cuentas, se ven con su versión viva. */
const ANTERIORES: Record<string, string> = {
  '#16803C': '#16A34A',
  '#2563B8': '#2563EB',
  '#8B5FBF': '#7C3AED',
  '#C07816': '#EA580C',
  '#0F817D': '#0D9488',
  '#BA4E83': '#DB2777',
  '#5D62C2': '#4F46E5',
  '#2762A8': '#2563EB',
  '#08776C': '#0D9488',
  '#874BB2': '#7C3AED',
  '#B44C42': '#DC2626',
  '#AF6B18': '#EA580C',
};
const VIVOS = new Set([...Object.values(ANTERIORES), ...Object.values(COLORES_CATEGORIAS)]);
/**
 * El color con el que se ve una categoría, cuenta o meta: los de la paleta, tal cual; los antiguos,
 * con su versión viva; y uno elegido a mano, algo más saturado (los grises se quedan grises).
 */
export function vivo(color: string): string {
  const c = color.toUpperCase();
  if (VIVOS.has(c)) return c;
  if (ANTERIORES[c]) return ANTERIORES[c];
  if (!esColor(color)) return color;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (s < 0.15) return c;
  const h = d === 0 ? 0 : max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const s2 = Math.min(0.92, s * 1.3 + 0.08);
  const k = (n: number) => (n + h * 2) % 12;
  const a = s2 * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return (
    '#' +
    [f(0), f(8), f(4)]
      .map((v) =>
        Math.round(v * 255)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
      .toUpperCase()
  );
}
export const COLORES_MARCAS: Record<string, string> = {
  icloud: '#3693F3',
  googleone: '#4285F4',
  dropbox: '#0061FF',
  microsoft365: '#D83B01',
  netflix: '#E50914',
  primevideo: '#0078B8',
  spotify: '#1DB954',
  youtube: '#FF0000',
  adobe: '#EB1000',
  figma: '#F24E1E',
  notion: '#191919',
  github: '#181717',
  chatgpt: '#0F817D',
  claude: '#C15F3C',
};
export function colorCategoriaSugerido(nombre: string) {
  return COLORES_CATEGORIAS[nombre] ?? '#64748B';
}
export function colorSemanticoInicial(c: { nombre: string; color: string }) {
  const anteriores: Record<string, string[]> = {
    Casa: ['#707070'],
    Comida: ['#363636'],
    Transporte: ['#707070'],
    Ocio: ['#595959'],
    Salud: ['#707070'],
    Ropa: ['#707070'],
    Suscripciones: ['#707070'],
    Otros: ['#858585'],
    Nómina: ['#707070'],
    'Otros ingresos': ['#707070'],
  };
  return anteriores[c.nombre]?.includes(c.color?.toUpperCase()) ? colorCategoriaSugerido(c.nombre) : c.color;
}
export const esColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
export function mezclar(color: string, destino: number, peso: number) {
  const rgb = [1, 3, 5].map((i) => Math.round(parseInt(color.slice(i, i + 2), 16) * (1 - peso) + destino * peso));
  return '#' + rgb.map((n) => n.toString(16).padStart(2, '0')).join('');
}
export function luminancia(color: string) {
  return [1, 3, 5]
    .map((i) => parseInt(color.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
}
/** Texto y trazos legibles sobre blanco incluso con colores muy claros. */
export function tinta(color: string) {
  let resultado = color;
  while (1.05 / (luminancia(resultado) + 0.05) < 4.5) resultado = mezclar(resultado, 0, 0.08);
  return resultado;
}
/** Destaque por defecto: blanco. Solo se usa sobre fondos negros (sección activa, acción principal). */
export const ACENTO_POR_DEFECTO = '#FFFFFF';

export function variablesTema(a?: Ajustes) {
  // Sin color elegido, la estructura es negra y el destaque, blanco: todo en blanco, gris y negro.
  // Con un color elegido en Ajustes, ese color hace de estructura y de destaque.
  const elegido = esColor(a?.colorAcento) ? a.colorAcento : null;
  const acento = elegido ?? ACENTO_POR_DEFECTO;
  return {
    '--primary': elegido ? mezclar(elegido, 255, 0.78) : '#DADAD6',
    '--primary-hover': elegido ? mezclar(elegido, 255, 0.65) : '#C8C8C3',
    '--primary-soft': elegido ? mezclar(elegido, 255, 0.93) : '#EBEBE8',
    '--primary-ink': elegido ? tinta(elegido) : '#111111',
    '--accent': acento,
    '--accent-soft': mezclar(acento, 255, 0.7),
    '--on-accent': luminancia(acento) > 0.35 ? '#111111' : '#FFFFFF',
    '--positive': COLORES_UX.ingreso,
    '--chart-income': esColor(a?.colorIngresos) ? tinta(a.colorIngresos) : COLORES_UX.ingreso,
    '--chart-expense': esColor(a?.colorGastos) ? tinta(a.colorGastos) : COLORES_UX.gasto,
    '--chart-investment': esColor(a?.colorInversiones) ? tinta(a.colorInversiones) : COLORES_UX.inversion,
  };
}
export const CAMPOS_COLOR = ['colorAcento', 'colorIngresos', 'colorGastos', 'colorInversiones'] as const;
/** Solo sustituye los colores iniciales heredados; conserva otras elecciones anteriores. */
export function neutralizarInicial(c: { nombre: string; color: string }) {
  const antiguos: Record<string, string> = {
    Casa: '#8860B0',
    Transporte: '#A080C0',
    Salud: '#745095',
    Suscripciones: '#9675B6',
    Nómina: '#8860B0',
    'Otros ingresos': '#A080C0',
  };
  return antiguos[c.nombre] === c.color?.toUpperCase() ? '#707070' : c.color;
}
