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
