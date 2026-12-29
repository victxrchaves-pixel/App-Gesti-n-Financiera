import { DATOS_MARCAS } from './marcas-datos';

/** Una marca reconocible en el concepto de un movimiento, un pago fijo o una suscripción. */
export interface Marca {
  id: string;
  nombre: string;
  /** Color de la marca (#RRGGBB). */
  color: string;
  /** Archivo del logotipo en public/icons/marcas, sin extensión; vacío si no lo hay (se usa la sigla). */
  logo: string;
  /** Letras que se ven cuando no hay logotipo. */
  sigla: string;
  /** El logotipo va con sus propios colores (tiene varios); si no, se pinta con el de la marca. */
  aColor: boolean;
  /** El logotipo es alargado (solo texto, como Mercadona o Samsung): ocupa más ancho del círculo. */
  ancho: boolean;
}

export const MARCAS: Marca[] = DATOS_MARCAS.map(([id, nombre, color, logo, , , sigla, tipo]) => ({
  id,
  nombre,
  color,
  logo,
  sigla,
  aColor: tipo.includes('c'),
  ancho: tipo.includes('w'),
}));
const POR_ID = new Map(MARCAS.map((m) => [m.id, m]));

/** Minúsculas, sin tildes y con un espacio entre palabras: «Disney+ (anual)» → «disney anual». */
export function normalizarConcepto(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Las claves más largas primero: «uber eats» antes que «uber», «apple music» antes que «apple».
const CLAVES: [string, Marca][] = DATOS_MARCAS.flatMap(([id, , , , claves]) =>
  claves ? claves.split('|').map((c) => [c, POR_ID.get(id)!] as [string, Marca]) : [],
).sort((a, b) => b[0].length - a[0].length);
const SOLO = new Map<string, Marca>(
  DATOS_MARCAS.flatMap(([id, , , , , solo]) => (solo ? solo.split('|').map((s) => [s, POR_ID.get(id)!]) : [])),
);

/** Palabras que acompañan a una marca sin cambiar cuál es: «Max suscripción», «cuota Dia». */
const RELLENO = new Set(
  'suscripcion suscripciones subscripcion cuota pago pagos mensual mensualidad anual plan premium factura recibo compra pedido cargo de del la el en a mes'.split(
    ' ',
  ),
);

/** La marca que nombra un concepto («Netflix», «APPLE.COM/BILL», «Bizum a Ana»), o null. */
export function reconocerMarca(texto: string | null | undefined): Marca | null {
  if (!texto) return null;
  const t = normalizarConcepto(texto);
  if (!t) return null;
  const conEspacios = ` ${t} `;
  for (const [clave, marca] of CLAVES) if (conEspacios.includes(` ${clave} `)) return marca;
  const nucleo = t
    .split(' ')
    .filter((p) => !RELLENO.has(p) && !/^\d+$/.test(p))
    .join(' ');
  return SOLO.get(nucleo) ?? null;
}

export const marcaPorId = (id: string | null | undefined): Marca | null => (id ? (POR_ID.get(id) ?? null) : null);

// Activos del catálogo de cotizaciones cuyo nombre no basta para reconocer la marca («Alphabet» es Google).
const MARCA_DE_ACTIVO: Record<string, string> = {
  AAPL: 'apple',
  MSFT: 'microsoft',
  NVDA: 'nvidia',
  GOOGL: 'google',
  GOOG: 'google',
  AMZN: 'amazon',
  META: 'meta',
  TSLA: 'tesla',
  NFLX: 'netflix',
  SPY: 'spdr',
  'VWCE.DE': 'vanguard',
};

/** La marca de una inversión: por su activo cotizado o, si es manual, por su nombre («Bitcoin», «Fondo Vanguard»). */
export function marcaDeInversion(i: { activoId: string | null; nombre: string }): Marca | null {
  if (i.activoId) {
    const id = MARCA_DE_ACTIVO[i.activoId] ?? i.activoId;
    const marca = marcaPorId(id);
    if (marca) return marca;
  }
  return reconocerMarca(i.nombre);
}

const SIMBOLO_DIVISA: Record<string, string> = { USD: '$', GBP: '£', JPY: '¥', CHF: 'Fr', CNY: '¥', EUR: '€' };

/** El símbolo de una divisa del catálogo («$» para USD), o null si no lo tiene. */
export function simboloDivisa(activoId: string | null): string | null {
  return (activoId && SIMBOLO_DIVISA[activoId]) || null;
}
