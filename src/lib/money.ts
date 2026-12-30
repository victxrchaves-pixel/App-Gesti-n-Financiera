import { config } from '../config/neto.config';

/**
 * Todos los importes de Neto son céntimos enteros (1234,56 € → 123456).
 * Aquí está lo único que convierte entre céntimos y texto.
 */

const MENOS = '−'; // signo menos tipográfico
const ESPACIO_FINO = ' '; // espacio que no parte la línea antes de "€"

/** Moneda en la que se muestran los importes (Ajustes › Moneda). Por defecto, euros. */
interface Moneda {
  codigo: string;
  simbolo: string;
  delante: boolean;
  /** Separadores de miles y decimales donde se usa: «1.234,56» en euros, «1,234.56» en dólares. */
  miles: string;
  decimal: string;
}
let monedaActual: Moneda = {
  codigo: config.moneda.codigo,
  simbolo: config.moneda.simbolo,
  delante: false,
  miles: config.moneda.separadorMiles,
  decimal: config.moneda.separadorDecimales,
};

/** Dónde se usa cada moneda, para saber si su símbolo va delante o detrás de la cifra. */
const PAIS_DE_MONEDA: Record<string, string> = {
  USD: 'en-US',
  GBP: 'en-GB',
  CHF: 'de-CH',
  CAD: 'en-CA',
  AUD: 'en-AU',
  MXN: 'es-MX',
  ARS: 'es-AR',
  COP: 'es-CO',
  CLP: 'es-CL',
  PEN: 'es-PE',
  UYU: 'es-UY',
  DOP: 'es-DO',
  BRL: 'pt-BR',
};

/** Símbolo corto de una moneda ISO 4217 («$», «£», «CHF»…), o el propio código si no se conoce. */
export function simboloDe(codigo: string): string {
  if (codigo === 'EUR') return '€';
  try {
    const partes = new Intl.NumberFormat('es-ES', {
      style: 'currency',
      currency: codigo,
      currencyDisplay: 'narrowSymbol',
    }).formatToParts(1);
    return partes.find((p) => p.type === 'currency')?.value ?? codigo;
  } catch {
    return codigo;
  }
}

/**
 * Si el símbolo de una moneda va delante de la cifra donde se usa: «$1.234,56», «£20,00», «R$ 5,00».
 * El euro va detrás, como en España: «1.234,56 €».
 */
export function simboloDelante(codigo: string): boolean {
  if (codigo === 'EUR') return false;
  try {
    const partes = new Intl.NumberFormat(PAIS_DE_MONEDA[codigo] ?? 'en', {
      style: 'currency',
      currency: codigo,
    }).formatToParts(1);
    const simbolo = partes.findIndex((p) => p.type === 'currency');
    return simbolo >= 0 && simbolo < partes.findIndex((p) => p.type === 'integer');
  } catch {
    return false;
  }
}

/**
 * Los separadores de miles y decimales de una moneda donde se usa: «.» y «,» en euros, pesos
 * argentinos o reales; «,» y «.» en dólares, libras o pesos mexicanos; «’» y «.» en francos suizos.
 */
export function separadoresDe(codigo: string): { miles: string; decimal: string } {
  const espanol = { miles: config.moneda.separadorMiles, decimal: config.moneda.separadorDecimales };
  if (codigo === 'EUR') return espanol;
  try {
    const partes = new Intl.NumberFormat(PAIS_DE_MONEDA[codigo] ?? 'en', { useGrouping: true }).formatToParts(
      1234567.5,
    );
    const decimal = partes.find((p) => p.type === 'decimal')?.value;
    const miles = partes.find((p) => p.type === 'group')?.value;
    if (decimal !== ',' && decimal !== '.') return espanol;
    // Un espacio como separador de miles no se distingue bien en una cifra: se usa el punto o la coma.
    return { decimal, miles: miles && !/\s/.test(miles) ? miles : decimal === ',' ? '.' : ',' };
  } catch {
    return espanol;
  }
}

/** Pone el símbolo en su sitio. Delante va pegado («$12»), salvo si lleva letras («CHF 12», «R$ 12»). */
function conSimbolo(numero: string, simbolo: string, delante: boolean): string {
  if (!delante) return numero + ESPACIO_FINO + simbolo;
  return /\p{L}/u.test(simbolo) ? simbolo + ESPACIO_FINO + numero : simbolo + numero;
}

const otrasMonedas = new Map<string, Moneda>();
/**
 * Los datos de una moneda para mostrarla (símbolo, posición, separadores). Sin código, o con el de
 * la moneda principal, los de la app. Sirve para las cuentas en otra moneda.
 */
export function datosDeMoneda(codigo?: string): Moneda {
  if (!codigo || codigo === monedaActual.codigo || !/^[A-Z]{3}$/.test(codigo)) return monedaActual;
  let m = otrasMonedas.get(codigo);
  if (!m) {
    m = { codigo, simbolo: simboloDe(codigo), delante: simboloDelante(codigo), ...separadoresDe(codigo) };
    otrasMonedas.set(codigo, m);
  }
  return m;
}

/** Cambia la moneda de toda la app; se llama al cargar los ajustes. */
export function establecerMoneda(codigo?: string | null): void {
  const c = codigo && /^[A-Z]{3}$/.test(codigo) ? codigo : config.moneda.codigo;
  if (c !== monedaActual.codigo)
    monedaActual = { codigo: c, simbolo: simboloDe(c), delante: simboloDelante(c), ...separadoresDe(c) };
}
export const simboloMoneda = () => monedaActual.simbolo;
export const codigoMoneda = () => monedaActual.codigo;
/** Si el símbolo de la moneda elegida va delante de la cifra (también en los campos de importe). */
export const monedaDelante = () => monedaActual.delante;
/** La coma o el punto decimal de la moneda elegida, como se escribe en los campos de importe. */
export const separadorDecimal = () => monedaActual.decimal;
/** El separador de miles de la moneda elegida. */
export const separadorMiles = () => monedaActual.miles;

/**
 * Zonas horarias de los países que Neto conoce. La zona dice dónde vive alguien mejor que el idioma:
 * mucha gente en España tiene el iPhone en inglés de Estados Unidos.
 */
const PAIS_DE_ZONA: [RegExp, string][] = [
  [/^(Europe\/Madrid|Atlantic\/Canary|Africa\/Ceuta)$/, 'ES'],
  [/^(Europe\/Lisbon|Atlantic\/(Madeira|Azores))$/, 'PT'],
  [/^Europe\/Paris$/, 'FR'],
  [/^Europe\/(Berlin|Busingen)$/, 'DE'],
  [/^Europe\/Rome$/, 'IT'],
  [/^Europe\/Amsterdam$/, 'NL'],
  [/^Europe\/Brussels$/, 'BE'],
  [/^Europe\/Dublin$/, 'IE'],
  [/^Europe\/Andorra$/, 'AD'],
  [/^Europe\/London$/, 'GB'],
  [/^Europe\/Zurich$/, 'CH'],
  [
    /^America\/(Mexico_City|Cancun|Merida|Monterrey|Matamoros|Chihuahua|Ciudad_Juarez|Ojinaga|Mazatlan|Bahia_Banderas|Hermosillo|Tijuana)$/,
    'MX',
  ],
  [/^America\/(Argentina\/.+|Buenos_Aires|Cordoba|Mendoza)$/, 'AR'],
  [/^America\/Bogota$/, 'CO'],
  [/^(America\/(Santiago|Punta_Arenas)|Pacific\/Easter)$/, 'CL'],
  [/^America\/Lima$/, 'PE'],
  [/^America\/Montevideo$/, 'UY'],
  [/^(America\/Guayaquil|Pacific\/Galapagos)$/, 'EC'],
  [/^America\/Santo_Domingo$/, 'DO'],
  [
    /^America\/(Sao_Paulo|Bahia|Fortaleza|Recife|Belem|Maceio|Araguaina|Santarem|Manaus|Cuiaba|Campo_Grande|Porto_Velho|Boa_Vista|Rio_Branco|Eirunepe|Noronha)$/,
    'BR',
  ],
  [
    /^America\/(Toronto|Vancouver|Edmonton|Winnipeg|Halifax|St_Johns|Regina|Moncton|Glace_Bay|Goose_Bay|Whitehorse|Dawson_Creek|Iqaluit)$/,
    'CA',
  ],
  [
    /^(America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit|Boise|Indiana\/.+|Kentucky\/.+|North_Dakota\/.+|Juneau|Sitka|Nome|Adak|Menominee)|Pacific\/Honolulu)$/,
    'US',
  ],
  [/^Australia\//, 'AU'],
];

function paisConocido(codigo: string | undefined): string | null {
  return codigo && codigo !== 'XX' && config.fiscal.paises.some((p) => p.codigo === codigo) ? codigo : null;
}

/**
 * El país del dispositivo, si Neto lo conoce: primero por la zona horaria («Europe/Madrid» → «ES») y,
 * si no, por la región del idioma («es-MX» → «MX»). «es» a secas no dice dónde vive nadie.
 */
export function paisDeRegion(
  zona: string | undefined = zonaDelDispositivo(),
  idiomas: readonly string[] = idiomasDelDispositivo(),
): string | null {
  const porZona = zona ? PAIS_DE_ZONA.find(([patron]) => patron.test(zona))?.[1] : undefined;
  if (paisConocido(porZona)) return porZona!;
  for (const idioma of idiomas) {
    try {
      const pais = paisConocido(new Intl.Locale(idioma).region);
      if (pais) return pais;
    } catch {
      /* etiqueta de idioma no válida */
    }
  }
  return null;
}

/** La moneda de la región del dispositivo (p. ej. «es-MX» → «MXN»), o null si no se sabe. */
export function monedaDeRegion(zona?: string, idiomas?: readonly string[]): string | null {
  const pais = paisDeRegion(zona, idiomas);
  return pais ? (config.fiscal.paises.find((p) => p.codigo === pais)?.moneda ?? null) : null;
}

function zonaDelDispositivo(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

function idiomasDelDispositivo(): string[] {
  const lista: string[] = [];
  if (typeof navigator !== 'undefined') lista.push(...(navigator.languages ?? []), navigator.language);
  try {
    lista.push(Intl.DateTimeFormat().resolvedOptions().locale);
  } catch {
    /* sin Intl */
  }
  return lista.filter(Boolean);
}

function assertCents(cents: number): void {
  if (!Number.isSafeInteger(cents)) {
    throw new Error(`Importe no válido: ${cents}. Los importes deben ser céntimos enteros.`);
  }
}

function agruparMiles(digitos: string, sep = monedaActual.miles): string {
  let out = '';
  for (let i = 0; i < digitos.length; i++) {
    if (i > 0 && (digitos.length - i) % 3 === 0) out += sep;
    out += digitos[i];
  }
  return out;
}

export interface FormatOptions {
  /** 'auto': solo el menos; 'siempre': también + en positivos; 'nunca': valor absoluto. */
  signo?: 'auto' | 'siempre' | 'nunca';
  /** Añadir el símbolo de la moneda, delante o detrás según la moneda. Por defecto, sí. */
  simbolo?: boolean;
  /** Ocultar los céntimos cuando son ,00 (útil en ejes de gráficos). */
  sinCentimosSiCero?: boolean;
  /** Moneda del importe si no es la principal (una cuenta en dólares, por ejemplo). */
  moneda?: string;
}

/** 123456 → «1.234,56 €», o «$1.234,56» en las monedas que llevan el símbolo delante. */
export function formatMoney(cents: number, opts: FormatOptions = {}): string {
  assertCents(cents);
  const { signo = 'auto', simbolo = true, sinCentimosSiCero = false } = opts;
  const m = datosDeMoneda(opts.moneda);
  const abs = Math.abs(cents);
  const euros = agruparMiles(String(Math.floor(abs / 100)), m.miles);
  const cent = String(abs % 100).padStart(2, '0');
  const numero = sinCentimosSiCero && cent === '00' ? euros : `${euros}${m.decimal}${cent}`;
  let prefijo = '';
  if (signo !== 'nunca') {
    if (cents < 0) prefijo = MENOS;
    else if (signo === 'siempre' && cents > 0) prefijo = '+';
  }
  return prefijo + (simbolo ? conSimbolo(numero, m.simbolo, m.delante) : numero);
}

/** Un tipo de cambio en una moneda, con hasta 4 decimales: «0,9234 €», «$1.0832». */
export function formatCambio(valor: number, codigo?: string): string {
  const m = datosDeMoneda(codigo);
  const [entera, decimales] = valor.toFixed(valor >= 100 ? 2 : 4).split('.');
  return conSimbolo(agruparMiles(entera, m.miles) + m.decimal + decimales, m.simbolo, m.delante);
}

/** Texto para un campo de formulario: 123456 → «1234,56», o «1234.56» en dólares (sin miles ni símbolo). */
export function centsToInput(cents: number, moneda?: string): string {
  assertCents(cents);
  const abs = Math.abs(cents);
  const s = `${Math.floor(abs / 100)}${datosDeMoneda(moneda).decimal}${String(abs % 100).padStart(2, '0')}`;
  return cents < 0 ? `-${s}` : s;
}

function agrupacionValida(parte: string, sep: string): boolean {
  const grupos = parte.split(sep);
  if (grupos.length === 1) return true;
  return /^\d{1,3}$/.test(grupos[0]) && grupos.slice(1).every((g) => /^\d{3}$/.test(g));
}

/**
 * Convierte lo que escribe una persona (o lo que trae un CSV del banco) a céntimos.
 * Acepta "1.234,56", "1234,56", "1234.56", "12,5", "-12,50 €", "12,50-"...
 * Devuelve null si el texto no es un importe.
 * Regla para el punto suelto: "12.500" son 12.500 € (miles); "12.5" son 12,50 €.
 * En las monedas con punto decimal (dólares, libras…) es al revés: "1,234" son 1.234 y "12.500", 12,50.
 */
export function parseMoney(texto: string, decimal = monedaActual.decimal): number | null {
  let s = texto
    .trim()
    .replace(/[\s\u00a0\u202f’']/g, '')
    .replace(/\p{Sc}/gu, '')
    // Códigos o restos de símbolo pegados a la cifra: «EUR», «R» de «R$», «S/» de «S/».
    .replace(/^(?:[a-z]{3}|r|s\/)(?=[\d.,+\-−])/i, '')
    .replace(/(?<=[\d.,+\-−])[a-z]{3}$/i, '');
  // Con punto decimal se cambian punto y coma, y el resto de reglas sirven igual.
  if (decimal === '.') s = s.replace(/[.,]/g, (c) => (c === '.' ? ',' : '.'));
  if (s === '') return null;
  let negativo = false;
  if (/^[-−]/.test(s)) {
    negativo = true;
    s = s.slice(1);
  } else if (s.startsWith('+')) {
    s = s.slice(1);
  }
  if (/[-−]$/.test(s)) {
    negativo = !negativo;
    s = s.slice(0, -1);
  }
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;

  let entera: string;
  let decimales = '';
  const ultimaComa = s.lastIndexOf(',');
  const ultimoPunto = s.lastIndexOf('.');

  if (ultimaComa >= 0 && ultimoPunto >= 0) {
    const dec = ultimaComa > ultimoPunto ? ',' : '.';
    const miles = dec === ',' ? '.' : ',';
    const partes = s.split(dec);
    if (partes.length !== 2 || !agrupacionValida(partes[0], miles)) return null;
    entera = partes[0].split(miles).join('');
    decimales = partes[1];
  } else if (ultimaComa >= 0) {
    const partes = s.split(',');
    if (partes.length !== 2) return null;
    [entera, decimales] = partes;
  } else if (ultimoPunto >= 0) {
    const partes = s.split('.');
    if (partes.length === 2 && partes[1].length !== 3) {
      [entera, decimales] = partes;
    } else {
      if (!agrupacionValida(s, '.')) return null;
      entera = partes.join('');
    }
  } else {
    entera = s;
  }

  if (entera === '') entera = '0';
  if (!/^\d+$/.test(entera) || !/^\d*$/.test(decimales)) return null;

  const dos = (decimales + '00').slice(0, 2);
  const redondeo = decimales.length > 2 && decimales[2] >= '5' ? 1 : 0;
  const cents = Number(entera) * 100 + Number(dos) + redondeo;
  if (!Number.isSafeInteger(cents)) return null;
  return negativo ? -cents : cents;
}

export function sumCents(valores: Iterable<number>): number {
  let total = 0;
  for (const v of valores) {
    assertCents(v);
    total += v;
  }
  return total;
}

/** Porcentaje entero (0–∞) de `parte` sobre `total`, redondeado. 0 si total es 0. */
export function porcentaje(parte: number, total: number): number {
  if (total === 0) return 0;
  return Math.round((parte / total) * 100);
}

/**
 * Precio por unidad en euros con decimales variables (cripto y divisas): «71.484,00 €»,
 * «0,000012 €». Siempre agrupa los miles, también con cuatro cifras, como formatMoney.
 */
export function formatEuros(valor: number, maxDecimales = 2): string {
  if (!Number.isFinite(valor)) return '—';
  const negativo = valor < 0;
  let texto = Math.abs(valor).toFixed(maxDecimales);
  if (maxDecimales > 2)
    texto = texto
      .replace(/0+$/, '')
      .replace(/\.(\d)$/, '.$10')
      .replace(/\.$/, '.00');
  const [entera, decimales = '00'] = texto.split('.');
  const conMiles = entera.replace(/\B(?=(\d{3})+(?!\d))/g, config.moneda.separadorMiles);
  return `${negativo ? '−' : ''}${conMiles}${config.moneda.separadorDecimales}${decimales} ${config.moneda.simbolo}`;
}

/** Precio por unidad con los decimales que tienen sentido: 2 desde 100 €, 4 desde 1 € y 6 por debajo. */
export function formatPrecio(valor: number): string {
  const abs = Math.abs(valor);
  return formatEuros(valor, abs >= 100 ? 2 : abs >= 1 ? 4 : 6);
}

/**
 * Un importe en una moneda cualquiera (p. ej. la del App Store), con sus separadores y el símbolo
 * en su sitio: «83,88 €», «$83.88». null si la moneda no se reconoce.
 */
export function formatImporteEn(importe: number, codigo: string): string | null {
  try {
    const { maximumFractionDigits = 2 } = new Intl.NumberFormat('es-ES', {
      style: 'currency',
      currency: codigo,
    }).resolvedOptions();
    const negativo = importe < 0;
    const [entera, decimales] = Math.abs(importe).toFixed(maximumFractionDigits).split('.');
    const sep = separadoresDe(codigo);
    const numero = agruparMiles(entera, sep.miles) + (decimales ? sep.decimal + decimales : '');
    return (negativo ? MENOS : '') + conSimbolo(numero, simboloDe(codigo), simboloDelante(codigo));
  } catch {
    return null;
  }
}
