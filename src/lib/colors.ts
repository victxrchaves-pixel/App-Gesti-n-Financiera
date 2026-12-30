import type { Ajustes } from '../db/types';
// Saturados pero legibles como texto sobre blanco (contraste 4,5:1 o más).
export const COLORES_UX = { ingreso: '#00873E', gasto: '#DC2626', inversion: '#2563EB', aviso: '#B45309' } as const;
// Paleta por defecto: tonos claros y limpios, todos con el mismo brillo, que llevan texto oscuro encima. El verde
// es solo para ingresos y ningún color de gasto se acerca al rojo (pasarse del límite). Sin morado. Para texto o
// trazos sobre blanco se usa su versión oscurecida con `tinta`.
export const COLORES_CATEGORIAS: Record<string, string> = {
  Casa: '#F5F0E0',
  Comida: '#F8DA64',
  Transporte: '#82CEFF',
  Ocio: '#FEB98B',
  Salud: '#78EECB',
  Ropa: '#FFB2C2',
  Suscripciones: '#ADC8E0',
  Otros: '#CCCAC6',
  Nómina: '#87E496',
  'Otros ingresos': '#BEE081',
};
/** Los colores que se pueden elegir a mano para categorías, cuentas, metas y presupuestos. */
export const PALETA: readonly { color: string; nombre: string }[] = [
  { color: COLORES_CATEGORIAS['Casa'], nombre: 'Marfil' },
  { color: COLORES_CATEGORIAS['Comida'], nombre: 'Maíz' },
  { color: COLORES_CATEGORIAS['Transporte'], nombre: 'Cielo' },
  { color: COLORES_CATEGORIAS['Ocio'], nombre: 'Albaricoque' },
  { color: COLORES_CATEGORIAS['Salud'], nombre: 'Menta' },
  { color: COLORES_CATEGORIAS['Ropa'], nombre: 'Rosa' },
  { color: COLORES_CATEGORIAS['Suscripciones'], nombre: 'Pizarra' },
  { color: COLORES_CATEGORIAS['Nómina'], nombre: 'Verde' },
  { color: COLORES_CATEGORIAS['Otros ingresos'], nombre: 'Lima' },
  { color: COLORES_CATEGORIAS['Otros'], nombre: 'Piedra' },
];
export const COLORES_INVERSION: Record<string, string> = {
  cripto: COLORES_CATEGORIAS['Ocio'],
  divisa: COLORES_CATEGORIAS['Salud'],
  accion: COLORES_CATEGORIAS['Transporte'],
  fondo: COLORES_CATEGORIAS['Comida'],
  otra: COLORES_CATEGORIAS['Otros'],
};
/** Los colores por defecto de las paletas anteriores, por categoría inicial: la «digital» y la «Atardecer». */
const ATARDECER: Record<string, string> = {
  Casa: '#D2B9A0',
  Comida: '#EAD793',
  Transporte: '#8FC9EF',
  Ocio: '#FAB689',
  Salud: '#9DE2CB',
  Ropa: '#F3B3C1',
  Suscripciones: '#B2C3D3',
  Otros: '#C9C7C3',
  Nómina: '#9FD8A6',
  'Otros ingresos': '#C1D89D',
};
const DIGITALES: Record<string, string> = {
  Casa: '#9F7AFF',
  Comida: '#3DDC84',
  Transporte: '#3D9BFF',
  Ocio: '#FF8A3D',
  Salud: '#1FD1C1',
  Ropa: '#FF5FA8',
  Suscripciones: '#7A7CFF',
  Otros: '#94A3B8',
  Nómina: '#3DDC84',
  'Otros ingresos': '#1FD1C1',
};
/** Paletas anteriores, ya guardadas en categorías y cuentas: se ven con su color digital equivalente. */
const ANTERIORES: Record<string, string> = {
  // Primera paleta, apagada.
  '#16803C': '#3DDC84',
  '#2563B8': '#3D9BFF',
  '#8B5FBF': '#9F7AFF',
  '#C07816': '#FF8A3D',
  '#0F817D': '#1FD1C1',
  '#BA4E83': '#FF5FA8',
  '#5D62C2': '#7A7CFF',
  '#64748B': '#94A3B8',
  '#2762A8': '#3D9BFF',
  '#08776C': '#1FD1C1',
  '#874BB2': '#9F7AFF',
  '#B44C42': '#FF5A5F',
  '#AF6B18': '#FF8A3D',
  '#414756': '#52525B',
  // Segunda paleta, viva pero oscura.
  '#16A34A': '#3DDC84',
  '#2563EB': '#3D9BFF',
  '#7C3AED': '#9F7AFF',
  '#EA580C': '#FF8A3D',
  '#0D9488': '#1FD1C1',
  '#DB2777': '#FF5FA8',
  '#4F46E5': '#7A7CFF',
  '#DC2626': '#FF5A5F',
  '#3F3F46': '#52525B',
};
const VIVOS = new Set([...Object.values(ANTERIORES), ...Object.values(COLORES_CATEGORIAS)]);
/** Casa fue madera unos días antes de pasar a marfil. */
const MADERA: Record<string, string> = { Casa: '#E1B891' };
const PALETAS_ANTERIORES = [DIGITALES, ATARDECER, MADERA];
/**
 * Una categoría inicial que aún lleva un color por defecto de antes (de cualquier paleta anterior) se ve con el de
 * la paleta actual. Los colores que la persona eligió a mano se respetan.
 */
export function colorDePaleta(c: { nombre: string; color: string }): string {
  const actual = COLORES_CATEGORIAS[c.nombre];
  const color = colorSemanticoInicial(c);
  if (!actual || !esColor(color)) return color;
  const mayus = color.toUpperCase();
  const visto = ANTERIORES[mayus] ?? mayus;
  return PALETAS_ANTERIORES.some((p) => p[c.nombre] === visto) ? actual : color;
}
/**
 * El color con el que se ve una categoría, cuenta o meta: los de la paleta, tal cual; los de paletas anteriores,
 * con su equivalente digital; y uno elegido a mano, más saturado y algo más claro (los grises se quedan grises).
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
  const s2 = Math.min(0.95, s * 1.3 + 0.1);
  const l2 = Math.min(0.68, Math.max(0.55, l + 0.1));
  const k = (n: number) => (n + h * 2) % 12;
  const a = s2 * Math.min(l2, 1 - l2);
  const f = (n: number) => l2 - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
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
