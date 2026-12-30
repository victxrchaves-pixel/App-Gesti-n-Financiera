import { afterEach, describe, expect, it } from 'vitest';
import {
  centsToInput,
  establecerMoneda,
  formatEuros,
  formatImporteEn,
  formatMoney,
  formatPrecio,
  monedaDeRegion,
  monedaDelante,
  paisDeRegion,
  parseMoney,
  porcentaje,
  sumCents,
} from './money';

const E = ' €';

describe('formatMoney', () => {
  it('formatea en español con miles y decimales', () => {
    expect(formatMoney(123456)).toBe(`1.234,56${E}`);
    expect(formatMoney(0)).toBe(`0,00${E}`);
    expect(formatMoney(5)).toBe(`0,05${E}`);
    expect(formatMoney(100000000)).toBe(`1.000.000,00${E}`);
  });
  it('agrupa también los números de cuatro cifras', () => {
    // Intl.NumberFormat('es-ES') daría "1234,56 €"; queremos "1.234,56 €".
    expect(formatMoney(123400)).toBe(`1.234,00${E}`);
  });
  it('gestiona el signo', () => {
    expect(formatMoney(-2550)).toBe(`−25,50${E}`);
    expect(formatMoney(2550, { signo: 'siempre' })).toBe(`+25,50${E}`);
    expect(formatMoney(-2550, { signo: 'nunca' })).toBe(`25,50${E}`);
  });
  it('puede omitir símbolo y céntimos a cero', () => {
    expect(formatMoney(150000, { simbolo: false, sinCentimosSiCero: true })).toBe('1.500');
    expect(formatMoney(150050, { sinCentimosSiCero: true })).toBe(`1.500,50${E}`);
  });
  it('rechaza importes que no son céntimos enteros', () => {
    expect(() => formatMoney(12.5)).toThrow();
  });
});

describe('parseMoney', () => {
  it.each([
    ['1.234,56', 123456],
    ['1234,56', 123456],
    ['1234.56', 123456],
    ['12,5', 1250],
    ['12.5', 1250],
    ['12', 1200],
    ['0,99', 99],
    [',5', 50],
    ['12.500', 1250000],
    ['1.234.567,89', 123456789],
    ['1,234.56', 123456],
    ['  45,00 € ', 4500],
    ['-12,50', -1250],
    ['−12,50', -1250],
    ['12,50-', -1250],
    ['+3', 300],
    ['1,005', 101],
    ['1,004', 100],
  ])('"%s" → %i céntimos', (texto, esperado) => {
    expect(parseMoney(texto)).toBe(esperado);
  });

  it.each(['', 'abc', '12,34,56', '1.23.4', '€', '12a', '1.2345,00'])('"%s" no es un importe', (texto) => {
    expect(parseMoney(texto)).toBeNull();
  });

  it('ida y vuelta con centsToInput', () => {
    for (const c of [0, 1, 99, 100, 123456, -98765]) expect(parseMoney(centsToInput(c))).toBe(c);
  });
});

describe('sumas y porcentajes', () => {
  it('suma céntimos sin errores de coma flotante', () => {
    // 0,10 + 0,20 en euros con decimales daría 0,30000000000000004
    expect(sumCents([10, 20])).toBe(30);
  });
  it('calcula porcentajes redondeados', () => {
    expect(porcentaje(8000, 10000)).toBe(80);
    expect(porcentaje(1, 3)).toBe(33);
    expect(porcentaje(5, 0)).toBe(0);
  });
});

describe('formatEuros (precios con decimales)', () => {
  it('agrupa los miles también con cuatro cifras', () => {
    expect(formatEuros(3574.2)).toBe(`3.574,20${E}`);
    expect(formatEuros(71484)).toBe(`71.484,00${E}`);
  });
  it('muestra hasta los decimales pedidos sin ceros sobrantes, con dos como mínimo', () => {
    expect(formatEuros(0.000012345, 6)).toBe(`0,000012${E}`);
    expect(formatEuros(0.92, 6)).toBe(`0,92${E}`);
    expect(formatEuros(1234.5, 6)).toBe(`1.234,50${E}`);
  });
});

describe('formatPrecio', () => {
  it('usa menos decimales cuanto mayor es el precio', () => {
    expect(formatPrecio(56298.95787)).toBe(`56.298,96${E}`);
    expect(formatPrecio(1.23456789)).toBe(`1,2346${E}`);
    expect(formatPrecio(0.887548)).toBe(`0,887548${E}`);
  });
});

describe('símbolo delante o detrás según la moneda', () => {
  const esp = formatMoney(100).slice(-2, -1); // el espacio que no parte la línea
  afterEach(() => establecerMoneda('EUR'));

  it('el euro va detrás y el dólar o la libra, delante y pegados', () => {
    expect(formatMoney(123456)).toBe(`1.234,56${esp}€`);
    establecerMoneda('USD');
    expect(formatMoney(123456)).toBe('$1,234.56');
    expect(formatMoney(-1200)).toBe('−$12.00');
    expect(formatMoney(500, { signo: 'siempre' })).toBe('+$5.00');
    expect(formatMoney(500, { simbolo: false })).toBe('5.00');
    establecerMoneda('GBP');
    expect(formatMoney(2000)).toBe('£20.00');
  });

  it('los símbolos con letras van delante con un espacio', () => {
    establecerMoneda('CHF');
    expect(formatMoney(123456)).toMatch(new RegExp(`^CHF${esp}1[’']234\\.56$`));
    establecerMoneda('BRL');
    expect(formatMoney(500)).toBe(`R$${esp}5,00`);
    expect(monedaDelante()).toBe(true);
  });

  it('los precios del App Store siguen la misma regla', () => {
    expect(formatImporteEn(83.88, 'EUR')).toBe(`83,88${esp}€`);
    expect(formatImporteEn(83.88, 'USD')).toBe('$83.88');
    expect(formatImporteEn(1200, 'JPY')).toBe('¥1,200');
    expect(formatImporteEn(1, 'NOPE')).toBeNull();
  });
});

describe('moneda de la región del dispositivo', () => {
  it('manda la zona horaria, aunque el iPhone esté en inglés de Estados Unidos', () => {
    expect(paisDeRegion('Europe/Madrid', ['en-US'])).toBe('ES');
    expect(monedaDeRegion('America/Bogota', [])).toBe('COP');
    expect(monedaDeRegion('Atlantic/Canary', [])).toBe('EUR');
  });

  it('sin zona conocida, vale la región del idioma; «es» a secas no dice nada', () => {
    expect(paisDeRegion('', ['es-MX'])).toBe('MX');
    expect(monedaDeRegion('Asia/Tokyo', ['es-AR'])).toBe('ARS');
    expect(paisDeRegion('', ['es', 'en'])).toBeNull();
    expect(monedaDeRegion('Asia/Tokyo', ['ja-JP'])).toBeNull();
  });
});

describe('separadores según la moneda', () => {
  afterEach(() => establecerMoneda('EUR'));

  it('dólares y pesos mexicanos con coma de miles y punto decimal; pesos argentinos como el euro', () => {
    establecerMoneda('USD');
    expect(formatMoney(123456)).toBe('$1,234.56');
    expect(centsToInput(123456)).toBe('1234.56');
    establecerMoneda('MXN');
    expect(formatMoney(-500000)).toBe('−$5,000.00');
    establecerMoneda('ARS');
    expect(formatMoney(123456)).toBe('$1.234,56');
    establecerMoneda('CHF');
    expect(formatMoney(123456)).toMatch(/^CHF.1[’']234\.56$/);
  });

  it('en dólares se lee el punto como decimal y la coma como miles', () => {
    establecerMoneda('USD');
    expect(parseMoney('1,234.56')).toBe(123456);
    expect(parseMoney('12.50')).toBe(1250);
    expect(parseMoney('12.5')).toBe(1250);
    expect(parseMoney('1,234')).toBe(123400);
    expect(parseMoney('$1,234.56')).toBe(123456);
    // Lo escrito a la española también se entiende cuando no hay duda.
    expect(parseMoney('1.234,56')).toBe(123456);
    expect(parseMoney('12,50')).toBe(1250);
  });

  it('en euros sigue todo igual', () => {
    expect(parseMoney('1.234,56 €')).toBe(123456);
    expect(parseMoney('12.500')).toBe(1250000);
    expect(parseMoney('12.5')).toBe(1250);
  });
});
