import { separadorDecimal, separadorMiles } from './money';

/**
 * Teclado numérico propio del alta rápida de movimientos: aplica una tecla al importe escrito.
 * La tecla «,» es la decimal: escribe la coma o el punto según la moneda.
 */
export type Tecla = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | ',' | 'borrar';

/** Hasta 9 cifras enteras (999.999.999) y 2 decimales. */
const MAX_ENTERAS = 9;

export function teclear(texto: string, tecla: Tecla, dec = separadorDecimal()): string {
  // El importe puede llegar ya formateado («1.250,00»): los separadores de miles se quitan al teclear.
  const s = soloCifras(texto, dec);
  if (tecla === 'borrar') return s.slice(0, -1);
  const [entera, decimales] = s.split(dec);
  if (tecla === ',') {
    if (decimales !== undefined) return s;
    return (entera === '' ? '0' : entera) + dec;
  }
  if (decimales !== undefined) return decimales.length >= 2 ? s : s + tecla;
  if (entera === '0') return tecla;
  if (entera.length >= MAX_ENTERAS) return s;
  return entera + tecla;
}

/** El importe tal y como se ve en grande: con los miles y el decimal de la moneda («1.250,5», «1,250.5»). */
export function importeVisible(texto: string, dec = separadorDecimal(), miles = separadorMiles()): string {
  const s = soloCifras(texto, dec);
  if (s === '') return '0';
  const [entera, decimales] = s.split(dec);
  const conMiles = (entera || '0').replace(/\B(?=(\d{3})+(?!\d))/g, miles);
  return decimales === undefined ? conMiles : `${conMiles}${dec}${decimales}`;
}

/** Deja las cifras y el separador decimal; quita los de miles. */
function soloCifras(texto: string, dec: string): string {
  return [...texto].filter((c) => /\d/.test(c) || c === dec).join('');
}

/** «Hoy», «Ayer» o la fecha corta («12 dic»), con el año si no es el actual. */
export function etiquetaFecha(iso: string, hoyISO: string): string {
  if (iso === hoyISO) return 'Hoy';
  const hoy = new Date(`${hoyISO}T12:00:00`);
  const ayer = new Date(hoy);
  ayer.setDate(hoy.getDate() - 1);
  const f = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(f.getTime())) return iso;
  if (f.toDateString() === ayer.toDateString()) return 'Ayer';
  const opciones: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' };
  if (f.getFullYear() !== hoy.getFullYear()) opciones.year = 'numeric';
  return new Intl.DateTimeFormat('es-ES', opciones).format(f).replace('.', '');
}
