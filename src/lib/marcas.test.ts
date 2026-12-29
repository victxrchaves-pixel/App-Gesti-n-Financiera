import { describe, expect, it } from 'vitest';
import { MARCAS, marcaDeInversion, marcaPorId, reconocerMarca, simboloDivisa } from './marcas';
import { SERVICIOS } from './services';

const id = (texto: string | null) => reconocerMarca(texto)?.id ?? null;

describe('marcas', () => {
  it('reconoce la marca en conceptos escritos de cualquier forma', () => {
    expect(id('Netflix')).toBe('netflix');
    expect(id('NETFLIX.COM')).toBe('netflix');
    expect(id('Suscripción Disney+')).toBe('disney');
    expect(id('Crunchyroll anual')).toBe('crunchyroll');
    expect(id('Spoti… no: Spotify Premium')).toBe('spotify');
    expect(id('ChatGPT Plus')).toBe('chatgpt');
    expect(id('Claude Pro')).toBe('claude');
    expect(id('Compra en Mercadona')).toBe('mercadona');
    expect(id('El Corte Inglés')).toBe('elcorteingles');
    expect(id('Bizum a Ana')).toBe('bizum');
    expect(id('Gasolina Repsol')).toBe('repsol');
  });
  it('la más concreta gana: Uber Eats no es Uber, Apple Music no es Apple', () => {
    expect(id('Uber Eats')).toBe('ubereats');
    expect(id('Uber')).toBe('uber');
    expect(id('Apple Music')).toBe('applemusic');
    expect(id('APPLE.COM/BILL')).toBe('appstore');
    expect(id('YouTube Music')).toBe('youtubemusic');
    expect(id('Amazon Prime')).toBe('primevideo');
    expect(id('Pedido Amazon')).toBe('amazon');
  });
  it('las palabras corrientes solo cuentan si son todo el concepto', () => {
    expect(id('Max')).toBe('hbomax');
    expect(id('Suscripción Max')).toBe('hbomax');
    expect(id('Max y Ana cena')).toBeNull();
    expect(id('Dia')).toBe('dia');
    expect(id('Mango')).toBe('mango');
    expect(id('Batido de mango')).toBeNull();
    expect(id('Cena el día de Reyes')).toBeNull();
  });
  it('reconoce criptomonedas, exchanges y brókers sin confundir palabras corrientes', () => {
    expect(id('Compra BTC')).toBe('bitcoin');
    expect(id('Bitcoin')).toBe('bitcoin');
    expect(id('ETH')).toBe('ethereum');
    expect(id('Solana')).toBe('solana');
    expect(id('Ingreso en Binance')).toBe('binance');
    expect(id('Crypto.com')).toBe('cryptocom');
    expect(id('Trade Republic')).toBe('traderepublic');
    expect(id('Interactive Brokers')).toBe('interactivebrokers');
    expect(id('Día de sol en la playa')).toBeNull();
    expect(id('Bizum a Pepe')).toBe('bizum');
    expect(id('Pepe')).toBeNull();
  });
  it('pone marca a las inversiones por su activo o por su nombre', () => {
    expect(marcaDeInversion({ activoId: 'bitcoin', nombre: 'Mis BTC' })?.id).toBe('bitcoin');
    expect(marcaDeInversion({ activoId: 'GOOGL', nombre: 'Alphabet' })?.id).toBe('google');
    expect(marcaDeInversion({ activoId: 'VWCE.DE', nombre: 'Vanguard FTSE All-World ETF' })?.id).toBe('vanguard');
    expect(marcaDeInversion({ activoId: null, nombre: 'Ethereum en Ledger' })?.id).toBe('ethereum');
    expect(marcaDeInversion({ activoId: 'USD', nombre: 'Dólar estadounidense' })).toBeNull();
    expect(marcaDeInversion({ activoId: null, nombre: 'Piso de alquiler' })).toBeNull();
    expect(simboloDivisa('USD')).toBe('$');
    expect(simboloDivisa('GBP')).toBe('£');
    expect(simboloDivisa(null)).toBeNull();
  });
  it('no inventa marcas', () => {
    expect(id('Gimnasio')).toBeNull();
    expect(id('Alquiler')).toBeNull();
    expect(id('')).toBeNull();
    expect(id(null)).toBeNull();
  });
  it('cada logotipo existe y cada servicio de la lista tiene su marca', () => {
    const archivos = Object.keys(import.meta.glob('/public/icons/marcas/*.svg'));
    for (const m of MARCAS) if (m.logo) expect(archivos, m.logo).toContain(`/public/icons/marcas/${m.logo}.svg`);
    for (const s of SERVICIOS) expect(marcaPorId(s.id === 'microsoft365' ? 'microsoft' : s.id), s.id).not.toBeNull();
  });
});
