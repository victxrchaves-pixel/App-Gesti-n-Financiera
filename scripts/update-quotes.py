#!/usr/bin/env python3
"""Public market data only; never reads holdings or user information."""
import concurrent.futures
import datetime as dt
import json
import math
from pathlib import Path
import time
import urllib.error
import urllib.parse
import urllib.request

TARGET = Path(__file__).resolve().parents[1] / 'public/data/quotes.json'
# (id, nombre, símbolo, tipo, proveedor, ticker de Yahoo). Los id no cambian nunca: las posiciones
# de la gente los guardan. Todo lo que cotiza en Yahoo (acciones, fondos y cripto en euros) sale de
# allí; las divisas, del BCE vía Frankfurter.
def y(id, nombre, simbolo, tipo, ticker=None):
    return (id, nombre, simbolo, tipo, 'yahoo', ticker or id)

CRIPTO = [
    y('bitcoin', 'Bitcoin', 'BTC', 'cripto', 'BTC-EUR'),
    y('ethereum', 'Ethereum', 'ETH', 'cripto', 'ETH-EUR'),
    y('solana', 'Solana', 'SOL', 'cripto', 'SOL-EUR'),
    y('ripple', 'XRP', 'XRP', 'cripto', 'XRP-EUR'),
    y('binancecoin', 'BNB', 'BNB', 'cripto', 'BNB-EUR'),
    y('cardano', 'Cardano', 'ADA', 'cripto', 'ADA-EUR'),
    y('dogecoin', 'Dogecoin', 'DOGE', 'cripto', 'DOGE-EUR'),
    y('tron', 'TRON', 'TRX', 'cripto', 'TRX-EUR'),
    y('avalanche', 'Avalanche', 'AVAX', 'cripto', 'AVAX-EUR'),
    y('polkadot', 'Polkadot', 'DOT', 'cripto', 'DOT-EUR'),
    y('chainlink', 'Chainlink', 'LINK', 'cripto', 'LINK-EUR'),
    y('litecoin', 'Litecoin', 'LTC', 'cripto', 'LTC-EUR'),
    y('bitcoin-cash', 'Bitcoin Cash', 'BCH', 'cripto', 'BCH-EUR'),
    y('stellar', 'Stellar', 'XLM', 'cripto', 'XLM-EUR'),
    y('cosmos', 'Cosmos', 'ATOM', 'cripto', 'ATOM-EUR'),
    y('monero', 'Monero', 'XMR', 'cripto', 'XMR-EUR'),
    y('ethereum-classic', 'Ethereum Classic', 'ETC', 'cripto', 'ETC-EUR'),
    y('hedera', 'Hedera', 'HBAR', 'cripto', 'HBAR-EUR'),
    y('algorand', 'Algorand', 'ALGO', 'cripto', 'ALGO-EUR'),
    y('filecoin', 'Filecoin', 'FIL', 'cripto', 'FIL-EUR'),
    y('shiba-inu', 'Shiba Inu', 'SHIB', 'cripto', 'SHIB-EUR'),
    y('tether', 'Tether', 'USDT', 'cripto', 'USDT-EUR'),
    y('usd-coin', 'USD Coin', 'USDC', 'cripto', 'USDC-EUR'),
]

ACCIONES = [
    # Estados Unidos
    y('AAPL', 'Apple', 'AAPL', 'accion'), y('MSFT', 'Microsoft', 'MSFT', 'accion'),
    y('NVDA', 'NVIDIA', 'NVDA', 'accion'), y('GOOGL', 'Alphabet', 'GOOGL', 'accion'),
    y('AMZN', 'Amazon', 'AMZN', 'accion'), y('META', 'Meta Platforms', 'META', 'accion'),
    y('TSLA', 'Tesla', 'TSLA', 'accion'), y('BRK-B', 'Berkshire Hathaway', 'BRK.B', 'accion'),
    y('JPM', 'JPMorgan Chase', 'JPM', 'accion'), y('V', 'Visa', 'V', 'accion'),
    y('MA', 'Mastercard', 'MA', 'accion'), y('UNH', 'UnitedHealth', 'UNH', 'accion'),
    y('JNJ', 'Johnson & Johnson', 'JNJ', 'accion'), y('XOM', 'ExxonMobil', 'XOM', 'accion'),
    y('PG', 'Procter & Gamble', 'PG', 'accion'), y('HD', 'Home Depot', 'HD', 'accion'),
    y('COST', 'Costco', 'COST', 'accion'), y('KO', 'Coca-Cola', 'KO', 'accion'),
    y('PEP', 'PepsiCo', 'PEP', 'accion'), y('WMT', 'Walmart', 'WMT', 'accion'),
    y('DIS', 'Disney', 'DIS', 'accion'), y('NFLX', 'Netflix', 'NFLX', 'accion'),
    y('ADBE', 'Adobe', 'ADBE', 'accion'), y('CRM', 'Salesforce', 'CRM', 'accion'),
    y('ORCL', 'Oracle', 'ORCL', 'accion'), y('INTC', 'Intel', 'INTC', 'accion'),
    y('AMD', 'AMD', 'AMD', 'accion'), y('CSCO', 'Cisco', 'CSCO', 'accion'),
    y('IBM', 'IBM', 'IBM', 'accion'), y('QCOM', 'Qualcomm', 'QCOM', 'accion'),
    y('AVGO', 'Broadcom', 'AVGO', 'accion'), y('PYPL', 'PayPal', 'PYPL', 'accion'),
    y('UBER', 'Uber', 'UBER', 'accion'), y('ABNB', 'Airbnb', 'ABNB', 'accion'),
    y('NKE', 'Nike', 'NKE', 'accion'), y('MCD', "McDonald's", 'MCD', 'accion'),
    y('SBUX', 'Starbucks', 'SBUX', 'accion'), y('BA', 'Boeing', 'BA', 'accion'),
    y('CAT', 'Caterpillar', 'CAT', 'accion'), y('GS', 'Goldman Sachs', 'GS', 'accion'),
    y('BAC', 'Bank of America', 'BAC', 'accion'), y('PFE', 'Pfizer', 'PFE', 'accion'),
    y('MRK', 'Merck & Co.', 'MRK', 'accion'), y('LLY', 'Eli Lilly', 'LLY', 'accion'),
    y('ABBV', 'AbbVie', 'ABBV', 'accion'), y('T', 'AT&T', 'T', 'accion'),
    y('VZ', 'Verizon', 'VZ', 'accion'), y('SPOT', 'Spotify', 'SPOT', 'accion'),
    y('SHOP', 'Shopify', 'SHOP', 'accion'), y('PLTR', 'Palantir', 'PLTR', 'accion'),
    y('COIN', 'Coinbase', 'COIN', 'accion'), y('TSM', 'TSMC', 'TSM', 'accion'),
    y('BABA', 'Alibaba', 'BABA', 'accion'), y('MELI', 'MercadoLibre', 'MELI', 'accion'),
    # España (IBEX 35 y otras)
    y('SAN.MC', 'Banco Santander', 'SAN', 'accion'), y('BBVA.MC', 'BBVA', 'BBVA', 'accion'),
    y('ITX.MC', 'Inditex', 'ITX', 'accion'), y('IBE.MC', 'Iberdrola', 'IBE', 'accion'),
    y('TEF.MC', 'Telefónica', 'TEF', 'accion'), y('REP.MC', 'Repsol', 'REP', 'accion'),
    y('CABK.MC', 'CaixaBank', 'CABK', 'accion'), y('AENA.MC', 'Aena', 'AENA', 'accion'),
    y('FER.MC', 'Ferrovial', 'FER', 'accion'), y('AMS.MC', 'Amadeus', 'AMS', 'accion'),
    y('ELE.MC', 'Endesa', 'ELE', 'accion'), y('NTGY.MC', 'Naturgy', 'NTGY', 'accion'),
    y('GRF.MC', 'Grifols', 'GRF', 'accion'), y('ACS.MC', 'ACS', 'ACS', 'accion'),
    y('MAP.MC', 'Mapfre', 'MAP', 'accion'), y('SAB.MC', 'Banco Sabadell', 'SAB', 'accion'),
    y('BKT.MC', 'Bankinter', 'BKT', 'accion'), y('IAG.MC', 'IAG (Iberia)', 'IAG', 'accion'),
    y('CLNX.MC', 'Cellnex', 'CLNX', 'accion'), y('RED.MC', 'Redeia', 'RED', 'accion'),
    y('ENG.MC', 'Enagás', 'ENG', 'accion'), y('MEL.MC', 'Meliá Hotels', 'MEL', 'accion'),
    y('MRL.MC', 'Merlin Properties', 'MRL', 'accion'), y('IDR.MC', 'Indra', 'IDR', 'accion'),
    y('ACX.MC', 'Acerinox', 'ACX', 'accion'), y('COL.MC', 'Inmobiliaria Colonial', 'COL', 'accion'),
    y('LOG.MC', 'Logista', 'LOG', 'accion'), y('ROVI.MC', 'Laboratorios Rovi', 'ROVI', 'accion'),
    y('SLR.MC', 'Solaria', 'SLR', 'accion'), y('PUIG.MC', 'Puig', 'PUIG', 'accion'),
    y('UNI.MC', 'Unicaja', 'UNI', 'accion'), y('ANA.MC', 'Acciona', 'ANA', 'accion'),
    y('ANE.MC', 'Acciona Energía', 'ANE', 'accion'), y('SCYR.MC', 'Sacyr', 'SCYR', 'accion'),
    y('FDR.MC', 'Fluidra', 'FDR', 'accion'),
    # Europa
    y('ASML.AS', 'ASML', 'ASML', 'accion'), y('SAP.DE', 'SAP', 'SAP', 'accion'),
    y('SIE.DE', 'Siemens', 'SIE', 'accion'), y('ALV.DE', 'Allianz', 'ALV', 'accion'),
    y('DTE.DE', 'Deutsche Telekom', 'DTE', 'accion'), y('MBG.DE', 'Mercedes-Benz', 'MBG', 'accion'),
    y('BMW.DE', 'BMW', 'BMW', 'accion'), y('VOW3.DE', 'Volkswagen', 'VOW3', 'accion'),
    y('ADS.DE', 'Adidas', 'ADS', 'accion'), y('BAS.DE', 'BASF', 'BAS', 'accion'),
    y('MC.PA', 'LVMH', 'MC', 'accion'), y('OR.PA', "L'Oréal", 'OR', 'accion'),
    y('TTE.PA', 'TotalEnergies', 'TTE', 'accion'), y('SAN.PA', 'Sanofi', 'SAN', 'accion'),
    y('AIR.PA', 'Airbus', 'AIR', 'accion'), y('RMS.PA', 'Hermès', 'RMS', 'accion'),
    y('BNP.PA', 'BNP Paribas', 'BNP', 'accion'), y('KER.PA', 'Kering', 'KER', 'accion'),
    y('NESN.SW', 'Nestlé', 'NESN', 'accion'), y('NOVN.SW', 'Novartis', 'NOVN', 'accion'),
    y('ROG.SW', 'Roche', 'ROG', 'accion'), y('NOVO-B.CO', 'Novo Nordisk', 'NOVO B', 'accion'),
    y('SHEL.L', 'Shell', 'SHEL', 'accion'), y('AZN.L', 'AstraZeneca', 'AZN', 'accion'),
    y('HSBA.L', 'HSBC', 'HSBA', 'accion'), y('ULVR.L', 'Unilever', 'ULVR', 'accion'),
    y('BP.L', 'BP', 'BP', 'accion'), y('ENEL.MI', 'Enel', 'ENEL', 'accion'),
    y('ISP.MI', 'Intesa Sanpaolo', 'ISP', 'accion'), y('RACE.MI', 'Ferrari', 'RACE', 'accion'),
    y('STLAM.MI', 'Stellantis', 'STLA', 'accion'), y('PHIA.AS', 'Philips', 'PHIA', 'accion'),
    y('INGA.AS', 'ING', 'INGA', 'accion'), y('ADYEN.AS', 'Adyen', 'ADYEN', 'accion'),
    y('PRX.AS', 'Prosus', 'PRX', 'accion'), y('AD.AS', 'Ahold Delhaize', 'AD', 'accion'),
]

FONDOS = [
    y('SPY', 'SPDR S&P 500 ETF', 'SPY', 'fondo'),
    y('VWCE.DE', 'Vanguard FTSE All-World ETF', 'VWCE', 'fondo'),
    y('QQQ', 'Invesco QQQ (Nasdaq-100)', 'QQQ', 'fondo'),
    y('VOO', 'Vanguard S&P 500 ETF', 'VOO', 'fondo'),
    y('VTI', 'Vanguard Total Stock Market ETF', 'VTI', 'fondo'),
    y('VT', 'Vanguard Total World Stock ETF', 'VT', 'fondo'),
    y('IWDA.AS', 'iShares Core MSCI World ETF', 'IWDA', 'fondo'),
    y('EUNL.DE', 'iShares Core MSCI World ETF (Xetra)', 'EUNL', 'fondo'),
    y('SXR8.DE', 'iShares Core S&P 500 ETF', 'SXR8', 'fondo'),
    y('CSPX.L', 'iShares Core S&P 500 ETF (USD)', 'CSPX', 'fondo'),
    y('VUSA.AS', 'Vanguard S&P 500 UCITS ETF', 'VUSA', 'fondo'),
    y('XDWD.DE', 'Xtrackers MSCI World ETF', 'XDWD', 'fondo'),
    y('IUSQ.DE', 'iShares MSCI ACWI ETF', 'IUSQ', 'fondo'),
    y('IS3N.DE', 'iShares Core MSCI EM IMI ETF', 'IS3N', 'fondo'),
    y('VFEM.AS', 'Vanguard FTSE Emerging Markets ETF', 'VFEM', 'fondo'),
    y('EXS1.DE', 'iShares Core DAX ETF', 'EXS1', 'fondo'),
    y('SXRV.DE', 'iShares Nasdaq 100 ETF', 'SXRV', 'fondo'),
    y('MEUD.PA', 'Amundi Stoxx Europe 600 ETF', 'MEUD', 'fondo'),
    y('GLD', 'SPDR Gold Shares (oro)', 'GLD', 'fondo'),
    y('4GLD.DE', 'Xetra-Gold (oro)', '4GLD', 'fondo'),
    y('AGGH.AS', 'iShares Core Global Aggregate Bond ETF', 'AGGH', 'fondo'),
]

# Divisas del BCE. Las monedas en las que puede ir una cuenta guardan el historial diario completo:
# con él se convierte cada movimiento al cambio de su día.
DIVISAS = [
    ('USD', 'Dólar estadounidense'), ('GBP', 'Libra esterlina'), ('CHF', 'Franco suizo'),
    ('JPY', 'Yen japonés'), ('CAD', 'Dólar canadiense'), ('AUD', 'Dólar australiano'),
    ('MXN', 'Peso mexicano'), ('BRL', 'Real brasileño'), ('CNY', 'Yuan chino'),
    ('SEK', 'Corona sueca'), ('NOK', 'Corona noruega'), ('DKK', 'Corona danesa'),
    ('PLN', 'Esloti polaco'), ('CZK', 'Corona checa'), ('HUF', 'Forinto húngaro'),
    ('RON', 'Leu rumano'), ('TRY', 'Lira turca'), ('INR', 'Rupia india'),
    ('KRW', 'Won surcoreano'), ('HKD', 'Dólar de Hong Kong'), ('SGD', 'Dólar de Singapur'),
    ('NZD', 'Dólar neozelandés'), ('ZAR', 'Rand sudafricano'), ('ILS', 'Séquel israelí'),
    ('THB', 'Baht tailandés'), ('IDR', 'Rupia indonesia'), ('MYR', 'Ringgit malayo'),
    ('PHP', 'Peso filipino'), ('ISK', 'Corona islandesa'), ('BGN', 'Leva búlgara'),
]
DIARIO_COMPLETO = {'USD', 'GBP', 'CHF', 'JPY', 'CAD', 'AUD', 'MXN', 'BRL'}

CATALOG = CRIPTO + ACCIONES + FONDOS + [(c, n, c, 'divisa', 'frankfurter', c) for c, n in DIVISAS]

def fetch(url, intentos=3):
    req = urllib.request.Request(url, headers={'User-Agent': 'Neto/0.1 (public market data)'})
    for intento in range(intentos):
        try:
            with urllib.request.urlopen(req, timeout=25) as response:
                return json.load(response)
        except urllib.error.HTTPError as exc:
            # Demasiadas peticiones o fallo pasajero del proveedor: espera y vuelve a probar.
            if exc.code not in (429, 500, 502, 503, 504) or intento == intentos - 1:
                raise
            time.sleep(2 * (intento + 1))

def iso(timestamp):
    return dt.datetime.fromtimestamp(timestamp, dt.timezone.utc).isoformat().replace('+00:00', 'Z')

def price(value):
    if not isinstance(value, (int, float)) or not math.isfinite(value) or value <= 0:
        raise ValueError('Invalid market price')
    return value

previous = {}
if TARGET.exists():
    previous = {q['id']: q for q in json.loads(TARGET.read_text())['activos']}
# Recover the latest published feed when a provider is temporarily unavailable.
try:
    live = fetch('https://victxrchaves-pixel.github.io/App-Gesti-n-Financiera/data/quotes.json')
    for q in live.get('activos', []):
        if q['id'] not in previous or q['fecha'] > previous[q['id']]['fecha']:
            previous[q['id']] = q
except Exception:
    pass

errors = []
# Historial diario de un año para los gráficos de mercado (1S, 1M, 3M, 1A).
HISTORY_DAYS = 365
start = (dt.date.today() - dt.timedelta(days=HISTORY_DAYS + 5)).isoformat()
try:
    fx_history = fetch('https://api.frankfurter.app/' + start + '..' + dt.date.today().isoformat() + '?from=EUR')['rates']
except Exception as exc:
    fx_history = {}
    errors.append('Frankfurter (historial): ' + str(exc))
try:
    fx = fetch('https://api.frankfurter.app/latest?from=EUR')
except Exception as exc:
    fx = None
    errors.append('Frankfurter: ' + str(exc))

# Para que el archivo no pese demasiado: el último mes día a día y, antes, un punto por semana.
DIAS_DIARIOS = 35

def aligerar(history, completo=False):
    if completo or not history:
        return history
    corte = (dt.date.today() - dt.timedelta(days=DIAS_DIARIOS)).isoformat()
    antiguos = [h for h in history if h['fecha'] < corte]
    recientes = [h for h in history if h['fecha'] >= corte]
    return antiguos[::-1][::5][::-1] + recientes

def a_euros(valor, moneda, rates):
    """Convierte un precio de Yahoo a euros. Londres cotiza en peniques (GBp)."""
    if moneda in ('GBp', 'GBX'):
        valor, moneda = valor / 100, 'GBP'
    if moneda == 'EUR':
        return valor
    if not rates or moneda not in rates:
        raise ValueError('Missing EUR conversion for ' + moneda)
    return valor / price(rates[moneda])

def quote(item):
    key, name, symbol, kind, provider, ticker = item
    try:
        history = []
        if provider == 'frankfurter':
            p = 1 / price(fx['rates'][key]); date = fx['date']; source = 'Frankfurter / BCE'
            history = [{'fecha': day, 'precioEUR': 1 / price(rates[key])} for day, rates in sorted(fx_history.items()) if key in rates]
        else:
            data = fetch('https://query1.finance.yahoo.com/v8/finance/chart/' + urllib.parse.quote(ticker) + '?range=1y&interval=1d')
            result = data['chart']['result'][0]
            meta = result['meta']
            currency = meta['currency']
            p = a_euros(price(meta['regularMarketPrice']), currency, fx['rates'] if fx else None)
            date = iso(meta['regularMarketTime']); source = 'Yahoo Finance'
            for timestamp, close in zip(result.get('timestamp', []), result['indicators']['quote'][0]['close']):
                if close is None:
                    continue
                day = iso(timestamp)[:10]
                available = [d for d in fx_history if d <= day]
                try:
                    history.append({'fecha': day, 'precioEUR': a_euros(price(close), currency, fx_history[max(available)] if available else None)})
                except ValueError:
                    pass
            # Un punto por día (la cripto cotiza también en fin de semana y a veces repite día).
            history = list({h['fecha']: h for h in history}.values())
        history = aligerar(history, completo=kind == 'divisa' and key in DIARIO_COMPLETO)
        # Precios con 8 cifras significativas: suficiente para cripto y divisas y el archivo pesa menos.
        history = [{'fecha': h['fecha'], 'precioEUR': float('%.8g' % h['precioEUR'])} for h in history]
        return {'id': key, 'nombre': name, 'simbolo': symbol, 'tipo': kind, 'precioEUR': float('%.10g' % price(p)), 'fecha': date, 'fuente': source, 'historial': history}
    except Exception as exc:
        errors.append(key + ': ' + str(exc))
        return previous.get(key)

with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    quotes = [q for q in pool.map(quote, CATALOG) if q]
if not quotes:
    raise SystemExit('No usable prices available; retaining the previous deployment.')
result = {'generadoEn': dt.datetime.now(dt.timezone.utc).isoformat(), 'activos': quotes}
TARGET.parent.mkdir(parents=True, exist_ok=True)
TARGET.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')) + '\n')
print(f'Prepared {len(quotes)} market quotes. Individual source timestamps are retained.')
for q in quotes:
    h = q.get('historial') or []
    print(f"  {q['id']}: {len(h)} días de historial" + (f" ({h[0]['fecha']} → {h[-1]['fecha']})" if h else ''))
for error in errors:
    print('Provider warning: ' + error)
