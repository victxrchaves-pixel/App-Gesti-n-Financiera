/** Teclado numérico propio del alta rápida de movimientos: aplica una tecla al importe escrito. */
export type Tecla = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | ',' | 'borrar';

/** Hasta 9 cifras enteras (999.999.999) y 2 decimales, con coma decimal. */
const MAX_ENTERAS = 9;

export function teclear(texto: string, tecla: Tecla): string {
  // El importe puede llegar ya formateado («1.250,00»): los puntos de miles se quitan al teclear.
  const s = texto.replace(/\./g, '');
  if (tecla === 'borrar') return s.slice(0, -1);
  const [entera, decimales] = s.split(',');
  if (tecla === ',') {
    if (decimales !== undefined) return s;
    return (entera === '' ? '0' : entera) + ',';
  }
  if (decimales !== undefined) return decimales.length >= 2 ? s : s + tecla;
  if (entera === '0') return tecla;
  if (entera.length >= MAX_ENTERAS) return s;
  return entera + tecla;
}

/** El importe tal y como se ve en grande: con puntos de miles y la coma decimal. */
export function importeVisible(texto: string): string {
  const s = texto.replace(/\./g, '');
  if (s === '') return '0';
  const [entera, decimales] = s.split(',');
  const miles = (entera || '0').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return decimales === undefined ? miles : `${miles},${decimales}`;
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
