# Genera src/lib/marcas-datos.ts y public/icons/marcas/*.svg desde Simple Icons (CC0) y, para las marcas que
# Simple Icons no tiene, desde scripts/marcas-extra/<id>.svg (fuentes en scripts/marcas-extra/FUENTES.md).
# Uso: npm pack simple-icons && tar xzf simple-icons-*.tgz && python3 scripts/marcas.py package .
# Formato de cada línea: id | Nombre | slug de Simple Icons (o vacío) | color (vacío = el de Simple Icons) | claves | solo | sigla
# claves: palabras que, sueltas en el concepto, identifican la marca. solo: palabras que solo cuentan si son
# todo el concepto (por ser palabras corrientes: «dia», «mango», «max»).
import json, os, re, sys, shutil

SI = sys.argv[1]
REPO = sys.argv[2]

ENTRADAS = """
netflix|Netflix|netflix||netflix||
hbomax|HBO Max|hbomax||hbo max,hbomax,hbo|max|
disney|Disney+||#113CCF|disney plus,disneyplus,disney||D+
primevideo|Prime Video||#1A98FF|prime video,primevideo,amazon prime|prime|prime
crunchyroll|Crunchyroll|crunchyroll||crunchyroll||
filmin|Filmin||#111111|filmin||F
movistarplus|Movistar Plus+|movistar||movistar plus,movistarplus||
dazn|DAZN|dazn||dazn||
appletv|Apple TV+|appletv||apple tv,appletv||
applearcade|Apple Arcade|applearcade||apple arcade||
skyshowtime|SkyShowtime||#1C1C1C|skyshowtime,sky showtime||Sky
atresplayer|Atresplayer||#FF6A13|atresplayer,atres player||A3
rakuten|Rakuten TV||#BF0000|rakuten tv,rakuten||R
mitele|Mitele Plus||#00A0E9|mitele||M
mubi|MUBI|mubi||mubi||
paramount|Paramount+|paramountplus||paramount plus,paramount||
plex|Plex|plex||plex||
twitch|Twitch|twitch||twitch||
kick|Kick|kick||kick com||
youtube|YouTube Premium|youtube||youtube premium,youtube,yt premium||
youtubemusic|YouTube Music|youtubemusic||youtube music||
spotify|Spotify|spotify||spotify||
applemusic|Apple Music|applemusic||apple music||
tidal|Tidal|tidal||tidal||
deezer|Deezer|deezer||deezer||
soundcloud|SoundCloud|soundcloud||soundcloud||
amazonmusic|Amazon Music||#25D1DA|amazon music||♪
audible|Audible|audible||audible||
storytel|Storytel||#FF5C28|storytel||S
kindle|Kindle Unlimited||#232F3E|kindle unlimited,kindle||K
podimo|Podimo||#1D1D1B|podimo||P
ivoox|iVoox||#F45B00|ivoox||iV
wattpad|Wattpad|wattpad||wattpad||
shazam|Shazam|shazam||shazam||
chatgpt|ChatGPT||#000000|chatgpt,chat gpt,openai,open ai||GPT
claude|Claude|claude||claude,anthropic||
gemini|Gemini|googlegemini||gemini,google gemini,gemini advanced,google ai pro,google ai ultra||
perplexity|Perplexity|perplexity||perplexity||
midjourney|Midjourney||#000000|midjourney||MJ
mistral|Mistral|mistralai||mistral,le chat||
grok|Grok||#000000|grok,supergrok,xai||Grok
deepseek|DeepSeek|deepseek||deepseek||
copilot|Copilot||#0078D4|copilot,microsoft copilot||Co
githubcopilot|GitHub Copilot|githubcopilot||github copilot||
cursor|Cursor|cursor||cursor||
windsurf|Windsurf|windsurf||windsurf,codeium||
v0|v0|v0||v0 dev|v0|
lovable|Lovable||#FF4F64|lovable||L
replit|Replit|replit||replit||
runway|Runway||#000000|runwayml,runway ml||R
suno|Suno|suno||suno||
elevenlabs|ElevenLabs|elevenlabs||elevenlabs,eleven labs||
huggingface|Hugging Face|huggingface||hugging face,huggingface||
poe|Poe|poe||poe com|poe|
deepl|DeepL|deepl||deepl||
grammarly|Grammarly|grammarly||grammarly||
icloud|iCloud+|icloud||icloud||
googleone|Google One|googledrive|#4285F4|google one,google drive,google storage||
googlephotos|Google Fotos|googlephotos||google photos,google fotos||
google|Google|google||google,google workspace,g suite,gsuite||
googlecloud|Google Cloud|googlecloud||google cloud,gcp||
googleplay|Google Play|googleplay||google play||
appstore|App Store|appstore||app store,itunes,apple com bill,apple bill||
apple|Apple|apple||apple store,apple com,apple one,apple care,applecare|apple|
dropbox|Dropbox|dropbox||dropbox||
onedrive|OneDrive||#0078D4|onedrive,one drive||OD
microsoft|Microsoft 365||#D83B01|microsoft 365,office 365,microsoft,msft||M365
xbox|Xbox||#107C10|xbox,game pass,gamepass||X
mega|MEGA|mega||mega nz,mega io|mega|
proton|Proton|proton||proton,protonmail,proton mail,proton vpn,proton pass,proton drive||
adobe|Adobe||#FA0F00|adobe,creative cloud,photoshop,lightroom,illustrator,acrobat,premiere pro||Ai
figma|Figma|figma||figma||
notion|Notion|notion||notion||
canva|Canva||#00C4CC|canva||C
github|GitHub|github||github||
gitlab|GitLab|gitlab||gitlab||
onepassword|1Password|1password||1password,1 password||
bitwarden|Bitwarden|bitwarden||bitwarden||
lastpass|LastPass|lastpass||lastpass||
dashlane|Dashlane|dashlane||dashlane||
nordvpn|NordVPN|nordvpn||nordvpn,nord vpn,nordpass,nord security||
expressvpn|ExpressVPN|expressvpn||expressvpn,express vpn||
surfshark|Surfshark|surfshark||surfshark||
duolingo|Duolingo|duolingo||duolingo||
babbel|Babbel||#FF7A00|babbel||B
headspace|Headspace|headspace||headspace||
calm|Calm||#3E7BFA|calm app,calm com|calm|C
strava|Strava|strava||strava||
garmin|Garmin|garmin||garmin||
fitbit|Fitbit|fitbit||fitbit||
peloton|Peloton|peloton||peloton interactive|peloton|
tinder|Tinder|tinder||tinder||
bumble|Bumble||#FFC629|bumble||B
hinge|Hinge||#000000|hinge||H
badoo|Badoo|badoo||badoo||
linkedin|LinkedIn||#0A66C2|linkedin||in
discord|Discord|discord||discord,discord nitro||
patreon|Patreon|patreon||patreon||
kofi|Ko-fi|kofi||ko fi,kofi||
substack|Substack|substack||substack||
medium|Medium|medium||medium com|medium|
onlyfans|OnlyFans|onlyfans||onlyfans||
xpremium|X Premium|x||x premium,twitter,x corp|x|
telegram|Telegram|telegram||telegram||
whatsapp|WhatsApp|whatsapp||whatsapp||
instagram|Instagram|instagram||instagram||
facebook|Facebook|facebook||facebook,fb ads||
meta|Meta|meta||meta platforms,meta quest,oculus|meta|
snapchat|Snapchat|snapchat||snapchat||
tiktok|TikTok|tiktok||tiktok,tik tok||
reddit|Reddit|reddit||reddit||
pinterest|Pinterest|pinterest||pinterest||
threads|Threads|threads||threads net||
zoom|Zoom|zoom||zoom,zoom us||
slack|Slack||#4A154B|slack||S
trello|Trello|trello||trello||
asana|Asana|asana||asana com|asana|
clickup|ClickUp|clickup||clickup,click up||
todoist|Todoist|todoist||todoist||
ticktick|TickTick|ticktick||ticktick||
evernote|Evernote|evernote||evernote||
obsidian|Obsidian|obsidian||obsidian||
miro|Miro|miro||miro com|miro|
calendly|Calendly|calendly||calendly||
mailchimp|Mailchimp|mailchimp||mailchimp||
airtable|Airtable|airtable||airtable||
jetbrains|JetBrains|jetbrains||jetbrains||
raycast|Raycast|raycast||raycast||
setapp|Setapp|setapp||setapp||
backblaze|Backblaze|backblaze||backblaze||
squarespace|Squarespace|squarespace||squarespace||
wix|Wix|wix||wix,wix com||
shopify|Shopify|shopify||shopify||
wordpress|WordPress|wordpress||wordpress||
webflow|Webflow|webflow||webflow||
framer|Framer|framer||framer||
godaddy|GoDaddy|godaddy||godaddy,go daddy||
namecheap|Namecheap|namecheap||namecheap||
hostinger|Hostinger|hostinger||hostinger||
ionos|IONOS|ionos||ionos,1and1,1 1 ionos||
cloudflare|Cloudflare|cloudflare||cloudflare||
vercel|Vercel|vercel||vercel||
netlify|Netlify|netlify||netlify||
digitalocean|DigitalOcean|digitalocean||digitalocean,digital ocean||
hetzner|Hetzner|hetzner||hetzner||
ovh|OVHcloud|ovh||ovh,ovhcloud||
aws|AWS||#FF9900|aws,amazon web services||aws
supabase|Supabase|supabase||supabase||
firebase|Firebase|firebase||firebase||
coursera|Coursera|coursera||coursera||
udemy|Udemy|udemy||udemy||
domestika|Domestika||#000000|domestika||D
platzi|Platzi|platzi||platzi||
skillshare|Skillshare|skillshare||skillshare||
codecademy|Codecademy|codecademy||codecademy||
datacamp|DataCamp|datacamp||datacamp||
masterclass|MasterClass||#000000|masterclass||MC
blinkist|Blinkist||#2CE080|blinkist||B
playstation|PlayStation|playstation||playstation,ps plus,psn,playstation network,sony interactive||
nintendo|Nintendo||#E60012|nintendo,eshop,switch online||N
steam|Steam|steam||steam,steampowered,valve||
ea|EA|ea||ea play,electronic arts,ea games|ea|
ubisoft|Ubisoft|ubisoft||ubisoft||
epicgames|Epic Games|epicgames||epic games,epicgames||
roblox|Roblox|roblox||roblox||
fortnite|Fortnite|fortnite||fortnite||
riot|Riot Games|valorant||riot games,valorant,league of legends||
blizzard|Battle.net|battledotnet||blizzard,battle net,battlenet||
chesscom|Chess.com|chessdotcom||chess com,chesscom||
amazon|Amazon||#FF9900|amazon,amzn,amazon es,amazon com,amazon marketplace||a
aliexpress|AliExpress|aliexpress||aliexpress,ali express||
shein|Shein||#000000|shein||S
temu|Temu||#FB7701|temu||T
zara|Zara|zara||zara,zara home||
pullbear|Pull&Bear||#000000|pull and bear,pull bear,pullandbear||P&B
bershka|Bershka||#000000|bershka||B
stradivarius|Stradivarius||#000000|stradivarius||S
massimodutti|Massimo Dutti||#000000|massimo dutti||MD
oysho|Oysho||#000000|oysho||O
lefties|Lefties||#E30613|lefties||L
mango|Mango||#000000|mango outlet,mango man,mango kids,mango com|mango|M
primark|Primark||#0091C2|primark||P
hm|H&M|handm||h m,h&m,hennes||
uniqlo|Uniqlo|uniqlo||uniqlo||
nike|Nike|nike||nike||
adidas|Adidas|adidas||adidas||
decathlon|Decathlon||#0082C3|decathlon||D
zalando|Zalando|zalando||zalando||
asos|ASOS||#000000|asos||asos
vinted|Vinted|vinted||vinted||
wallapop|Wallapop||#13C1AC|wallapop||W
ebay|eBay|ebay||ebay||
etsy|Etsy|etsy||etsy||
ikea|IKEA|ikea||ikea||
leroymerlin|Leroy Merlin|leroymerlin||leroy merlin||
mediamarkt|MediaMarkt|mediamarkt||mediamarkt,media markt||
pccomponentes|PcComponentes||#FF6000|pccomponentes,pc componentes||Pc
fnac|Fnac|fnac||fnac||
worten|Worten||#E30613|worten||W
sephora|Sephora||#000000|sephora||S
druni|Druni||#E4007C|druni||D
primor|Primor||#E5007D|primor||P
elcorteingles|El Corte Inglés||#007A3E|el corte ingles,corte ingles,elcorteingles|eci|ECI
hipercor|Hipercor||#007A3E|hipercor||H
mercadona|Mercadona||#00843D|mercadona||M
carrefour|Carrefour|carrefour||carrefour||
lidl|Lidl|lidl||lidl||
aldi|Aldi||#00005F|aldi||A
dia|Dia||#E30613|supermercados dia,supermercado dia,dia market,dia supermercado|dia|Dia
alcampo|Alcampo||#E2001A|alcampo,auchan||A
eroski|Eroski||#E2001A|eroski||E
consum|Consum||#F28C00|consum||C
ahorramas|Ahorramás||#E30613|ahorramas,ahorra mas||A
bonarea|bonÀrea||#00953A|bonarea,bon area||bA
gadis|Gadis||#E30613|gadis||G
caprabo|Caprabo||#E30613|caprabo||C
condis|Condis||#E30613|condis||C
bonpreu|Bonpreu||#E4002B|bonpreu,bon preu||B
froiz|Froiz||#E30613|froiz||F
costco|Costco||#005DAA|costco||C
makro|Makro||#003D7C|makro||M
glovo|Glovo|glovo||glovo||
ubereats|Uber Eats|ubereats||uber eats,ubereats||
justeat|Just Eat|justeat||just eat,justeat||
deliveroo|Deliveroo|deliveroo||deliveroo||
wolt|Wolt||#00C2E8|wolt||W
toogoodtogo|Too Good To Go||#00615F|too good to go,toogoodtogo||TG
hellofresh|HelloFresh|hellofresh||hellofresh,hello fresh||
mcdonalds|McDonald's|mcdonalds||mcdonalds,mcdonald s,mc donalds,mcdonald,mcdonald's||
burgerking|Burger King|burgerking||burger king,burgerking||
kfc|KFC|kfc||kfc,kentucky fried||
starbucks|Starbucks|starbucks||starbucks||
telepizza|Telepizza||#E30613|telepizza||T
dominos|Domino's||#006491|dominos,domino s,domino s pizza,dominos pizza||D
pizzahut|Pizza Hut||#EE3124|pizza hut,pizzahut||PH
papajohns|Papa John's||#00833D|papa johns,papa john s||PJ
subway|Subway||#008938|subway||S
popeyes|Popeyes||#F26722|popeyes||P
fiveguys|Five Guys||#CE1126|five guys||5G
tacobell|Taco Bell|tacobell||taco bell,tacobell||
montaditos|100 Montaditos||#B71C1C|100 montaditos,cien montaditos||100
goiko|Goiko||#000000|goiko||G
fosters|Foster's Hollywood||#C8102E|fosters hollywood,foster s hollywood||FH
vips|VIPS||#E4002B|vips||V
rodilla|Rodilla||#E30613|rodilla||R
dunkin|Dunkin'||#FF671F|dunkin,dunkin donuts||D
timhortons|Tim Hortons||#C8102E|tim hortons||TH
uber|Uber|uber||uber,uber trip,uber bv||
cabify|Cabify||#7350FF|cabify||C
bolt|Bolt||#34D186|bolt eu,bolt|bolt|B
freenow|FREE NOW||#E00048|free now,freenow,mytaxi||FN
blablacar|BlaBlaCar||#00AFF5|blablacar,bla bla car||Bla
lime|Lime||#00DE00|lime,limebike||L
renfe|Renfe||#7B2481|renfe,cercanias,rodalies||R
iryo|Iryo||#E4002B|iryo||i
ouigo|Ouigo||#E5006D|ouigo||O
alsa|Alsa||#E30613|alsa||A
ryanair|Ryanair|ryanair||ryanair||
vueling|Vueling||#504F4E|vueling||V
iberia|Iberia|iberia||iberia,iberia express||
aireuropa|Air Europa||#0E2B5C|air europa||AE
easyjet|easyJet|easyjet||easyjet,easy jet||
volotea|Volotea||#4C1A55|volotea||V
binter|Binter||#00A6D6|binter||B
airfrance|Air France|airfrance||air france||
klm|KLM|klm||klm||
lufthansa|Lufthansa|lufthansa||lufthansa||
emirates|Emirates|emirates||emirates||
qatar|Qatar Airways|qatarairways||qatar airways||
turkish|Turkish Airlines|turkishairlines||turkish airlines||
norwegian|Norwegian|norwegian||norwegian air,norwegian||
wizzair|Wizz Air|wizzair||wizz air,wizzair||
tap|TAP Air Portugal||#00A651|tap air portugal,tap portugal,flytap||TAP
airbnb|Airbnb|airbnb||airbnb||
booking|Booking.com|bookingdotcom||booking com,booking||
expedia|Expedia|expedia||expedia||
trivago|trivago|trivago||trivago||
skyscanner|Skyscanner||#0770E3|skyscanner||S
kayak|Kayak||#FF690F|kayak com|kayak|K
edreams|eDreams||#003A70|edreams,e dreams||eD
hostelworld|Hostelworld||#F25621|hostelworld||H
logitravel|Logitravel||#0081C6|logitravel||L
movistar|Movistar|movistar||movistar,telefonica||
vodafone|Vodafone|vodafone||vodafone||
orange|Orange|orange||orange,orange espagne||
yoigo|Yoigo||#E4007C|yoigo||Y
masmovil|MásMóvil||#FFD500|masmovil,mas movil||+M
digi|Digi||#1B4F9C|digi mobil,digi spain,digi spain telecom|digi|D
pepephone|Pepephone||#E2001A|pepephone||P
simyo|Simyo||#FF6600|simyo||S
lowi|Lowi||#FF4F79|lowi||L
jazztel|Jazztel||#FFD100|jazztel||J
o2|O2|o2||o2 espana|o2|
lebara|Lebara||#003A70|lebara||L
finetwork|Finetwork||#2E2EFF|finetwork||F
euskaltel|Euskaltel||#E2001A|euskaltel||E
iberdrola|Iberdrola||#00A443|iberdrola,curenergia||I
endesa|Endesa||#0081C7|endesa,energia xxi||E
naturgy|Naturgy||#E57200|naturgy,gas natural fenosa||N
repsol|Repsol||#FF8200|repsol,petronor,campsa||R
holaluz|Holaluz||#2DB8A6|holaluz,hola luz||H
totalenergies|TotalEnergies||#ED0000|totalenergies,total energies||T
octopus|Octopus Energy||#180048|octopus energy||O
cepsa|Moeve (Cepsa)||#DA291C|cepsa,moeve||C
bp|BP||#009900|bp oil,bp estacion,bp energy|bp|bp
shell|Shell|shell||shell||
galp|Galp||#F47920|galp||G
plenoil|Plenoil||#00A859|plenoil||P
ballenoil|Ballenoil||#004B87|ballenoil||B
esso|Esso||#ED1C24|esso||E
tesla|Tesla|tesla||tesla,supercharger||
bbva|BBVA||#004481|bbva||BBVA
santander|Santander||#EC0000|banco santander,santander||S
caixabank|CaixaBank|caixabank||caixabank,la caixa,caixa bank||
ing|ING||#FF6200|ing direct,ing bank,ing espana|ing|ING
sabadell|Sabadell||#006DFF|banco sabadell,sabadell||S
bankinter|Bankinter||#FF6600|bankinter||B
openbank|Openbank||#EC0000|openbank||O
unicaja|Unicaja||#00805A|unicaja||U
kutxabank|Kutxabank||#E4002B|kutxabank||K
abanca|Abanca||#00A3E0|abanca||A
ibercaja|Ibercaja||#00529B|ibercaja||I
n26|N26|n26||n26||
wise|Wise|wise||wise,transferwise||
paypal|PayPal|paypal||paypal||
bizum|Bizum||#05C3DD|bizum||B
klarna|Klarna|klarna||klarna||
amex|American Express|americanexpress||american express,amex||
traderepublic|Trade Republic||#000000|trade republic||TR
myinvestor|MyInvestor||#00C389|myinvestor,my investor||MI
indexa|Indexa Capital||#0055A4|indexa capital,indexa||I
bitcoin|Bitcoin|bitcoin||bitcoin,btc||
ethereum|Ethereum|ethereum||ethereum,ether,eth||
solana|Solana|solana||solana||
xrp|XRP|xrp||xrp,ripple||
bnb|BNB||#F0B90B|bnb,binance coin||
cardano|Cardano|cardano||cardano||
dogecoin|Dogecoin|dogecoin||dogecoin,doge||
tether|Tether (USDT)|tether||tether,usdt||
usdc|USD Coin||#2775CA|usdc,usd coin||
polkadot|Polkadot|polkadot||polkadot||
litecoin|Litecoin|litecoin||litecoin,ltc||
avalanche|Avalanche||#E84142|avalanche,avax||
chainlink|Chainlink|chainlink||chainlink||
polygon|Polygon|polygon||polygon,matic||
tron|TRON||#FF060A|tron,trx||
shiba|Shiba Inu||#FFA409|shiba inu,shib||
toncoin|Toncoin|ton||toncoin||
stellar|Stellar|stellar||stellar,xlm||
monero|Monero|monero||monero,xmr||
pepe|Pepe||#3D8130|pepe coin,pepecoin||
sui|Sui|sui||sui network|sui|
near|NEAR|near||near protocol||
cosmos|Cosmos||#2E3148|cosmos atom,cosmos hub||
cryptocom|Crypto.com||#002D74|crypto com,cryptocom||
bit2me|Bit2Me||#0046FF|bit2me||B2M
bitvavo|Bitvavo||#0035FF|bitvavo||B
kucoin|KuCoin|kucoin||kucoin||
okx|OKX|okx||okx||
bybit|Bybit||#F7A600|bybit||
bitget|Bitget||#00C2D1|bitget||
ledger|Ledger||#000000|ledger live,ledger nano,ledger com|ledger|
trezor|Trezor|trezor||trezor||
metamask|MetaMask||#F6851B|metamask||
uphold|Uphold|uphold||uphold||
robinhood|Robinhood|robinhood||robinhood||
interactivebrokers|Interactive Brokers||#D81222|interactive brokers,ibkr||IB
xtb|XTB||#E30613|xtb||XTB
scalable|Scalable Capital||#1A1A1A|scalable capital||SC
freedom24|Freedom24||#00A651|freedom24,freedom 24||F24
lightyear|Lightyear||#000000|lightyear||L
trading212|Trading 212||#0FA4E5|trading 212,trading212||212
plus500|Plus500||#0E3E8A|plus500||+500
ig|IG||#E62228|ig markets,ig com||IG
saxo|Saxo Bank||#003A70|saxo bank,saxo||S
finizens|Finizens||#00B39F|finizens||F
inbestme|inbestMe||#1E1E5A|inbestme||iM
renta4|Renta 4||#E30613|renta 4,renta4||R4
selfbank|Self Bank||#FF6600|self bank,selfbank||SB
vanguard|Vanguard||#96151D|vanguard,vwce||V
blackrock|BlackRock||#000000|blackrock,ishares||
fidelity|Fidelity||#368727|fidelity||F
amundi|Amundi||#00205B|amundi||A
mintos|Mintos||#00B3A4|mintos||M
urbanitae|Urbanitae||#FF5A36|urbanitae||U
housers|Housers||#00B2A9|housers||H
bondora|Bondora||#00A6DE|bondora||B
nvidia|NVIDIA|nvidia||nvidia,nvda||
spdr|SPDR||#0057A8|spdr,state street||SPDR
etoro|eToro||#13C636|etoro||e
degiro|DEGIRO||#00A2E1|degiro||D
coinbase|Coinbase|coinbase||coinbase||
binance|Binance|binance||binance||
bitpanda|Bitpanda||#27D17F|bitpanda||B
kraken|Kraken||#5741D9|kraken||K
mapfre|Mapfre||#D81E05|mapfre||M
mutua|Mutua Madrileña||#00539F|mutua madrilena,mutua||M
sanitas|Sanitas||#00A3E0|sanitas||S
adeslas|Adeslas||#00A0DF|adeslas,segurcaixa||A
dkv|DKV||#00953B|dkv||DKV
asisa|Asisa||#0072CE|asisa||A
lineadirecta|Línea Directa||#E30613|linea directa||LD
axa|AXA||#00008F|axa||AXA
allianz|Allianz||#003781|allianz||A
verti|Verti||#33A33A|verti||V
generali|Generali||#C21B17|generali||G
caser|Caser||#00A19A|caser seguros|caser|C
pelayo|Pelayo||#E30613|pelayo||P
reale|Reale||#003E7E|reale seguros|reale|R
basicfit|Basic-Fit||#FF7900|basic fit,basicfit||BF
mcfit|McFit||#E30613|mcfit,mc fit||Mc
gofit|GO fit||#000000|go fit,gofit||GO
anytime|Anytime Fitness||#5E2D91|anytime fitness||AF
vivagym|VivaGym||#000000|vivagym,viva gym||V
altafit|Altafit||#E30613|altafit||A
synergym|Synergym||#00B0F0|synergym||S
fitnesspark|Fitness Park||#E30613|fitness park||FP
dreamfit|Dreamfit||#00A5E3|dreamfit||D
holmesplace|Holmes Place||#000000|holmes place||HP
correos|Correos||#FFCD00|correos||C
seur|SEUR||#E2001A|seur||S
dhl|DHL|dhl||dhl||
ups|UPS|ups||ups com,united parcel|ups|
fedex|FedEx|fedex||fedex||
mrw|MRW||#E30613|mrw||MRW
gls|GLS||#061AB1|gls||GLS
samsung|Samsung|samsung||samsung||
xiaomi|Xiaomi|xiaomi||xiaomi,mi store||
idealista|Idealista||#E1F56F|idealista||i
fotocasa|Fotocasa||#2A0B6B|fotocasa||F
"""

def norm(s):
    s = s.lower()
    for a, b in zip('áàäâéèëêíìïîóòöôúùüûñç', 'aaaaeeeeiiiioooouuuunc'):
        s = s.replace(a, b)
    return re.sub(r'\s+', ' ', re.sub(r'[^a-z0-9]+', ' ', s)).strip()

# Logotipos de varios colores con el texto en azul marino: tal cual no se leen sobre el gris del modo
# oscuro, así que se pintan como silueta en el color de la marca, que cada tema ajusta para que se lea.
SILUETA = {'blablacar', 'volotea', 'plus500', 'mrw', 'gls', 'sabadell', 'unicaja', 'dkv', 'euskaltel', 'adeslas', 'vueling', 'mitele', 'lowi', 'myinvestor', 'bondora', 'freenow', 'logitravel', 'endesa'}


def monocromo(svg):
    """Un solo color (se pinta con el de la marca); con degradados o varios colores va tal cual."""
    if re.search(r'Gradient|<image', svg):
        return False
    colores = set()
    for c in re.findall(r'(?:fill|stroke|stop-color)\s*[:=]\s*"?\s*(#[0-9a-fA-F]{3,8}|rgb\([^)]*\)|[a-z]+)', svg):
        c = c.lower()
        if c in ('none', 'transparent', 'currentcolor', 'inherit'):
            continue
        if re.fullmatch(r'#[0-9a-f]{3}', c):
            c = '#' + ''.join(x * 2 for x in c[1:])
        colores.add(c)
    return len(colores) <= 1


def proporcion(ruta):
    """Ancho entre alto de lo dibujado (no del lienzo): los logotipos de solo texto son muy alargados."""
    from svgelements import SVG  # pip install svgelements

    svg = SVG.parse(ruta, reify=False)
    caja = svg.bbox()
    if not caja:
        return 1
    x0, y0, x1, y1 = caja
    if svg.viewbox is not None:  # lo que queda fuera del lienzo no se ve (Santander, recortado a la llama)
        v = svg.viewbox
        x0, y0 = max(x0, v.x), max(y0, v.y)
        x1, y1 = min(x1, v.x + v.width), min(y1, v.y + v.height)
    return (x1 - x0) / max(y1 - y0, 1e-6)


datos = {x['slug']: x for x in json.load(open(os.path.join(SI, 'data/simple-icons.json')))}
destino = os.path.join(REPO, 'public/icons/marcas')
shutil.rmtree(destino, ignore_errors=True)
os.makedirs(destino)
filas, ids, usados = [], set(), set()
for linea in ENTRADAS.strip().splitlines():
    partes = linea.split('|')
    assert len(partes) == 7, linea
    id_, nombre, slug, color, claves, solo, sigla = partes
    assert id_ not in ids, id_
    ids.add(id_)
    if slug:
        assert slug in datos, slug
        color = color or '#' + datos[slug]['hex']
        if slug not in usados:
            svg = open(os.path.join(SI, 'icons', slug + '.svg')).read()
            svg = re.sub(r'<title>.*?</title>', '', svg).replace(' role="img"', '')
            open(os.path.join(destino, slug + '.svg'), 'w').write(svg)
            usados.add(slug)
    tipo = ''
    extra = os.path.join(REPO, 'scripts/marcas-extra', id_ + '.svg')
    if not slug and os.path.exists(extra):
        svg = open(extra).read()
        slug = 'x-' + id_
        tipo = '' if monocromo(svg) or id_ in SILUETA else 'c'
        open(os.path.join(destino, slug + '.svg'), 'w').write(svg)
        usados.add(slug)
    if slug and proporcion(os.path.join(destino, slug + '.svg')) >= 1.8:
        tipo += 'w'
    assert re.fullmatch(r'#[0-9A-Fa-f]{6}', color), linea
    claves = '|'.join(sorted({norm(c) for c in claves.split(',') if norm(c)}))
    solo = '|'.join(sorted({norm(c) for c in solo.split(',') if norm(c)}))
    if not sigla:
        sigla = re.sub(r'[^A-Za-z0-9]', '', nombre)[:1].upper()
    filas.append([id_, nombre, color.upper(), slug, claves, solo, sigla, tipo])

with open(os.path.join(REPO, 'src/lib/marcas-datos.ts'), 'w') as f:
    f.write('// Generado: catálogo de marcas para reconocer movimientos y suscripciones.\n')
    f.write('// Los logotipos están en public/icons/marcas: de Simple Icons (CC0) o de scripts/marcas-extra.\n')
    f.write('// Cada fila: id, nombre, color, logotipo (vacío si no hay), claves, solo, sigla, tipo.\n')
    f.write('// tipo: «c» si el logotipo va con sus colores (si no, se pinta con el de la marca); «w» si es alargado.\n')
    f.write('// claves: palabras que, sueltas en el concepto, identifican la marca. solo: palabras corrientes\n')
    f.write('// («dia», «mango», «max») que solo cuentan si son todo el concepto.\n')
    f.write('export const DATOS_MARCAS: [string, string, string, string, string, string, string, string][] = [\n')
    for fila in filas:
        f.write('  ' + json.dumps(fila, ensure_ascii=False) + ',\n')
    f.write('];\n')
# Licencias: la de Simple Icons y la lista de las demás fuentes.
shutil.copy(os.path.join(SI, 'LICENSE.md'), os.path.join(destino, 'LICENSE.md'))
shutil.copy(os.path.join(REPO, 'scripts/marcas-extra/FUENTES.md'), os.path.join(destino, 'FUENTES.md'))
print(len(filas), 'marcas,', len(usados), 'logotipos')
