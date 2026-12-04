import { W, H, WALL } from './constants.js';
import { clamp, dist2 } from './math.js';

// ══ CHARACTERS (39 total) ══
export const CHARS = [
  {id:'vex',   name:'Vex',       color:'#4af',icon:'◉',coop:false,
   desc:'L\'avventuriero classico. Statistiche bilanciate, nessun punto debole.',
   guide:'Ottimo per imparare il gioco. Usa gli item per specializzarti. Il dash ti salva nei momenti difficili.',
   stats:{hp:100,spd:185,dmg:12,fr:0.18},passive:'Nessuno',pdesc:'Nessun bonus speciale.',shoot:'std'},
  {id:'bryn',  name:'Bryn',      color:'#f8a',icon:'♡',coop:false,
   desc:'Robusta e tenace. Tanti HP, lenta, cura bonus dai cuori.',
   guide:'Avanza lentamente ma incassa tutto. Priorità agli item curativi e +MaxHP. Il dash compensa la bassa velocità.',
   stats:{hp:160,spd:145,dmg:9,fr:0.23},passive:'Golosa',pdesc:'Cuori danno +15HP extra.',shoot:'std'},
  {id:'kael',  name:'Kael',      color:'#f84',icon:'◆',coop:false,
   desc:'Pistolero letale. Pochissimi HP, danno altissimo, drop di rarità aumentata.',
   guide:'Gioca aggressivo: entra, spara, esci. Usa il dash spesso. Con Kael ogni item è più raro: sfruttalo.',
   stats:{hp:58,spd:202,dmg:22,fr:0.11},passive:'Fortuna',pdesc:'Drop rarity +1 tier.',shoot:'std'},
  {id:'zara',  name:'Zara',      color:'#88f',icon:'☆',coop:false,
   desc:'Velocissima e velenosa. Fragilissima, ma i suoi proiettili avvelenano sempre.',
   guide:'Kita e scappa. Il veleno fa il lavoro: spara e poi mantieni distanza. Item di velocità la rendono inarrestabile.',
   stats:{hp:55,spd:235,dmg:7,fr:0.14},passive:'Malefico',pdesc:'Proiettili sempre velenosi.',shoot:'std'},
  {id:'rex',   name:'Rex',       color:'#f44',icon:'⬡',coop:false,
   desc:'Tank demolente. Lentissimo, enorme, ogni proiettile esplode per default.',
   guide:'Spara nell\'area e lascia che le esplosioni facciano i danni. Item di velocità sono essenziali. Evita le stanze strette.',
   stats:{hp:210,spd:112,dmg:15,fr:0.32},passive:'Esplosivo',pdesc:'Ogni proiettile esplode.',shoot:'std'},
  {id:'mira',  name:'Mira',      color:'#4f4',icon:'◎',coop:false,
   desc:'Cecchina silenziosa. Proiettile unico penetrante, ricarica lenta, danno enorme.',
   guide:'Allinea i nemici prima di sparare: un colpo può colpire 4-5 nemici. Con +DMG items diventa devastante.',
   stats:{hp:78,spd:170,dmg:40,fr:0.60},passive:'Piercing',pdesc:'Proiettili attraversano tutto.',shoot:'pierce'},
  {id:'echo',  name:'Echo',      color:'#fa8',icon:'≋',coop:false,
   desc:'Bersagliere acustico. Spara a ventaglio, proiettili rimbalzano sulle pareti.',
   guide:'In stanze chiuse è devastante: i rimbalzi moltiplicano i danni. Posizionati agli angoli.',
   stats:{hp:88,spd:178,dmg:9,fr:0.21},passive:'Risonanza',pdesc:'Bullet rimbalzano sulle pareti.',shoot:'fan'},
  {id:'shade', name:'Shade',     color:'#aaf',icon:'◈',coop:false,
   desc:'Incorporeo e sfuggente. Il dash attraversa letteralmente i muri.',
   guide:'Usa il dash per uscire da situazioni disperate. Puoi raggiungere item o porte attraverso le pareti.',
   stats:{hp:70,spd:198,dmg:11,fr:0.17},passive:'Fase',pdesc:'Dash ignora i muri.',shoot:'std'},
  {id:'finn',  name:'Finn',      color:'#4fc',icon:'∿',coop:false,
   desc:'Bersagliere rimbalzante. Bullet rimbalzano 2 volte di default.',
   guide:'Punta alle pareti per colpire i nemici da angoli inaspettati. In stanze piccole è fortissimo.',
   stats:{hp:84,spd:182,dmg:10,fr:0.20},passive:'Rimbalzo',pdesc:'Bullet rimbalzano 2 volte.',shoot:'bounce'},
  {id:'vael',  name:'Vael',      color:'#c8f',icon:'∞',coop:false,
   desc:'Maga caotica. Proiettili cercanti che inseguono i nemici automaticamente.',
   guide:'Non devi mirare: spara e muoviti. Ottima con item di fuoco rapido. Difficile da usare male.',
   stats:{hp:74,spd:155,dmg:13,fr:0.23},passive:'Inseguimento',pdesc:'Proiettili inseguono i nemici.',shoot:'homing'},
  {id:'torr',  name:'Torr',      color:'#ff4',icon:'⚡',coop:false,
   desc:'Conduttore elettrico. Proiettili veloci, si divide in 3 all\'impatto.',
   guide:'Spara in mezzo ai gruppi: ogni bullet si divide in 3. Con fan shot o double diventa chaos totale.',
   stats:{hp:80,spd:188,dmg:8,fr:0.16},passive:'Scarica',pdesc:'Bullet si dividono in 3 all\'impatto.',shoot:'std'},
  {id:'omen',  name:'Omen',      color:'#f0f',icon:'⊛',coop:false,
   desc:'Profeta oscuro. Lento, bullet con aura danno nel tempo ai nemici vicini.',
   guide:'I bullet lasciano un\'aura di danno: usali per creare zone pericolose. Ottimo contro boss fermi.',
   stats:{hp:95,spd:158,dmg:11,fr:0.19},passive:'Presagio',pdesc:'Bullet emettono aura danno.',shoot:'std'},
  {id:'dust',  name:'Dust',      color:'#cca',icon:'≈',coop:false,
   desc:'Vagabondo del deserto. Spara polvere: bullet lenti ma avvelenano E bruciano.',
   guide:'I tuoi bullet sono lenti ma applicano due stati. Eccellente contro tank e boss.',
   stats:{hp:92,spd:172,dmg:9,fr:0.20},passive:'Tossico',pdesc:'Bullet avvelenano e bruciano.',shoot:'std'},
  {id:'nyx',   name:'Nyx',       color:'#80f',icon:'☽',coop:false,
   desc:'Furtiva notturna. Invisibile durante il dash, bullet teleportano un nemico casuale.',
   guide:'Usa il dash per sfuggire: diventi invisibile. I tuoi bullet sono deboli ma disorientano i nemici.',
   stats:{hp:68,spd:210,dmg:9,fr:0.18},passive:'Ombra',pdesc:'Dash rende invisibili per 0.5s.',shoot:'std'},
  {id:'bulk',  name:'Bulk',      color:'#a64',icon:'⊞',coop:false,
   desc:'Colosso bruto. HP massimi altissimi, spara tre proiettili lenti e pesanti.',
   guide:'Incassa colpi, spara lento ma pesante. Con item di danno diventa un carrarmato.',
   stats:{hp:250,spd:105,dmg:18,fr:0.35},passive:'Corazza',pdesc:'Danni ricevuti ridotti del 20%.',shoot:'triple'},
  {id:'spark', name:'Spark',     color:'#ff8',icon:'*',coop:false,
   desc:'Frenetico. Spara molto veloce ma con danno bassissimo. Overflow di bullet.',
   guide:'Tieni premuto e inondi la stanza. Item di danno sono priorità assoluta. Eccellente contro gruppi.',
   stats:{hp:72,spd:195,dmg:5,fr:0.07},passive:'Pioggia',pdesc:'Fire rate estremo.',shoot:'std'},
  {id:'grave', name:'Grave',     color:'#888',icon:'☠',coop:false,
   desc:'Non morto. Inizia con 1 HP ma il 30% dei danni ricevuti si converte in danno.',
   guide:'Sei quasi morto dall\'inizio. Ogni volta che incassi colpi diventi più forte. Ottieni subito un item cuore.',
   stats:{hp:1,spd:180,dmg:14,fr:0.18},passive:'Risorto',pdesc:'30% danni ricevuti → bonus DMG.',shoot:'std'},
  {id:'lyra',  name:'Lyra',      color:'#f48',icon:'♪',coop:false,
   desc:'Bardessa magica. Ogni nota genera un colpo eco ritardato che raddoppia la raffica.',
   guide:'I colpi eco seguono ogni tiro: con multishot riempi la stanza di note letali.',
   stats:{hp:85,spd:178,dmg:12,fr:0.20},passive:'Melodia',pdesc:'Eco melodico: doppio colpo sfalsato.',shoot:'orbit'},
  {id:'gale',  name:'Gale',      color:'#8f8',icon:'≈',coop:false,
   desc:'Mago del vento. Estremamente veloce, bassa salute, proiettili veloci.',
   guide:'Sfrutta la mobilità per schivare tutto. I tuoi proiettili sono molto rapidi.',
   stats:{hp:60,spd:240,dmg:10,fr:0.15},passive:'Zefiro',pdesc:'Altissima velocità base.',shoot:'std'},
  {id:'terra', name:'Terra',     color:'#864',icon:'▤',coop:false,
   desc:'Golem di pietra. Lentissimo, salute immensa, danni base ridotti.',
   guide:'Sei un carrarmato inarrestabile. Non puoi schivare molto, incassa i colpi.',
   stats:{hp:300,spd:90,dmg:8,fr:0.12},passive:'Roccia',pdesc:'Salute estrema.',shoot:'std'},
  {id:'pyro',  name:'Pyro',      color:'#f60',icon:'🔥',coop:false,
   desc:'Piromane folle. I suoi proiettili applicano sempre bruciatura.',
   guide:'Appicca il fuoco e ritirati. Ottimo contro gruppi e boss. Molto fragile.',
   stats:{hp:65,spd:180,dmg:9,fr:0.16},passive:'Incendiario',pdesc:'Proiettili infuocati.',shoot:'std'},
  {id:'frost', name:'Frost',     color:'#8ff',icon:'❄',coop:false,
   desc:'Regina del gelo. I proiettili rallentano i nemici congelandoli.',
   guide:'Congela i nemici per avere il pieno controllo della stanza.',
   stats:{hp:75,spd:160,dmg:10,fr:0.18},passive:'Permafrost',pdesc:'Proiettili congelanti.',shoot:'std'},
  {id:'luna',  name:'Luna',      color:'#eef',icon:'☽',coop:false,
   desc:'Sacerdotessa della notte. Molto debole, ma ruba vita ai nemici.',
   guide:'Sfrutta il vampirismo naturale per sopravvivere.',
   stats:{hp:55,spd:170,dmg:11,fr:0.18},passive:'Preghiera',pdesc:'Ruba HP per kill.',shoot:'std'},
  {id:'sol',   name:'Sol',       color:'#ff0',icon:'☀',coop:false,
   desc:'Paladino radioso. Resistente, inizia con un\'aura e una barriera.',
   guide:'La presenza brucia i deboli e hai uno scudo iniziale.',
   stats:{hp:120,spd:150,dmg:15,fr:0.25},passive:'Aura Luce',pdesc:'Aura danno e barriera.',shoot:'std'},
  {id:'jester',name:'Jester',    color:'#f0f',icon:'🃏',coop:false,
   desc:'Caos fatto persona. Statistiche mediocri ma parte con un item raro.',
   guide:'Spera nella fortuna. Ogni partita è unica.',
   stats:{hp:80,spd:165,dmg:10,fr:0.18},passive:'Azzardo',pdesc:'Item raro gratis all\'inizio.',shoot:'std'},
  {id:'ninja', name:'Ninja',     color:'#aaa',icon:'⚔',coop:false,
   desc:'Maestro d\'armi. Spara a ventaglio corto, ma estremamente rapido.',
   guide:'Avvicinati per colpire con tutto il ventaglio: danno colossale al secondo.',
   stats:{hp:68,spd:220,dmg:7,fr:0.08},passive:'Lame corte',pdesc:'Gittata corta, fuoco rapido.',shoot:'fan'},
  {id:'sniper',name:'Sniper',    color:'#4a4',icon:'⌖',coop:false,
   desc:'Tiratore scelto. Danno enorme, colpi penetranti ma ricarica lenta.',
   guide:'Allinea i nemici. I tuoi colpi viaggiano velocissimi e trapassano.',
   stats:{hp:70,spd:180,dmg:45,fr:0.70},passive:'Occhio di falco',pdesc:'Colpi penetranti velocissimi.',shoot:'pierce'},
  {id:'mech',  name:'Mech',      color:'#ccc',icon:'⚙',coop:false,
   desc:'Colosso meccanico. Corazzato e lancia missili esplosivi.',
   guide:'Punta sulle esplosioni ad area. Perfetto per ripulire stanze affollate.',
   stats:{hp:150,spd:120,dmg:14,fr:0.30},passive:'Missili',pdesc:'Proiettili esplosivi.',shoot:'std'},
  // ── NEW CHARACTERS ──
  {id:'wraith', name:'Wraith',    color:'#b8e',icon:'👻',coop:false,
   desc:'Spirito errante. Diventa intangibile ogni 5s per 1s, ignorando i proiettili nemici.',
   guide:'Attacca durante la fase tangibile e usa l\'intangibilità per evitare bullet hell.',
   stats:{hp:55,spd:215,dmg:11,fr:0.16},passive:'Incorporeo',pdesc:'Intangibile ogni 5s per 1s.',shoot:'std'},
  {id:'alch',  name:'Alchemist', color:'#af4',icon:'⚗',coop:false,
   desc:'Maestro delle pozioni. Tutti gli effetti curativi sono raddoppiati.',
   guide:'Priorità agli item curativi. Le pozioni valgono il doppio, le combo curative ti rendono inarrestabile.',
   stats:{hp:90,spd:165,dmg:11,fr:0.19},passive:'Alchimia',pdesc:'Cure raddoppiate.',shoot:'std'},
  {id:'berserk',name:'Berserk',  color:'#d44',icon:'💢',coop:false,
   desc:'Guerriero furioso. Più sei ferito, più colpisci forte. +50% DMG a 1HP.',
   guide:'Gioca al limite della morte. Non curarti troppo: la furia è la tua arma migliore.',
   stats:{hp:180,spd:155,dmg:8,fr:0.20},passive:'Furia',pdesc:'+DMG% con HP bassi.',shoot:'std'},
  {id:'summoner',name:'Evocatore',color:'#8a8',icon:'⊕',coop:false,
   desc:'Ogni 10 uccisioni evoca un alleato temporaneo che combatte per te.',
   guide:'Accumula kill e lascia che gli alleati facciano il lavoro sporco. Supporta con fuoco a distanza.',
   stats:{hp:100,spd:145,dmg:9,fr:0.22},passive:'Evocazione',pdesc:'Alleato ogni 10 kill.',shoot:'std'},
  {id:'chrono',name:'Chrono',    color:'#4df',icon:'⏳',coop:false,
   desc:'Manipolatore del tempo. Il dash rallenta tutti i nemici vicini per 1.5s.',
   guide:'Usa il dash tatticamente: rallenta i gruppi e poi eliminali. Il tempo è la tua arma.',
   stats:{hp:65,spd:200,dmg:12,fr:0.17},passive:'Dilatazione',pdesc:'Dash rallenta nemici.',shoot:'std'},
  {id:'plague',name:'Pestilenza',color:'#6a4',icon:'☣',coop:false,
   desc:'Portatore di piaga. Il dash lascia una nube tossica che avvelena e brucia.',
   guide:'Corri attraverso i nemici con il dash. La nube velenosa fa il resto del lavoro.',
   stats:{hp:130,spd:140,dmg:8,fr:0.22},passive:'Miasma',pdesc:'Dash = nube tossica.',shoot:'std'},
  {id:'mimic',name:'Mimic',      color:'#da8',icon:'🎭',coop:false,
   desc:'Mutaforma. Copia la passiva dell\'ultimo personaggio nel roster (random).',
   guide:'Ogni run è diversa. Adattati alla passiva che ricevi e sfruttala al massimo.',
   stats:{hp:85,spd:180,dmg:11,fr:0.18},passive:'Imitazione',pdesc:'Passiva casuale.',shoot:'std'},
  {id:'gambler',name:'Scommessa',color:'#fc4',icon:'🎲',coop:false,
   desc:'Giocatore d\'azzardo. Ogni item ha 50% chance di doppio effetto o nessuno.',
   guide:'La fortuna è tutto. A volte sei devastante, a volte sei disperato. Rischia!',
   stats:{hp:80,spd:175,dmg:12,fr:0.18},passive:'Fortuna Folle',pdesc:'Item 50/50 doppio o nullo.',shoot:'std'},
  {id:'twin',  name:'Gemello',   color:'#f8f',icon:'⇄',coop:false,
   desc:'Anima divisa. Spara simultaneamente avanti e dietro, ma con metà danno.',
   guide:'Posizionati tra gruppi di nemici. Ogni proiettile vale la metà ma colpisci ovunque.',
   stats:{hp:78,spd:185,dmg:14,fr:0.15},passive:'Dualismo',pdesc:'Spara in 2 direzioni.',shoot:'twin'},
  {id:'voidc', name:'Vuoto',     color:'#448',icon:'◯',coop:false,
   desc:'Entità del vuoto. Assorbe 1 bullet nemico ogni 3s e lo rilancia potenziato.',
   guide:'Aspetta i proiettili nemici, assorbili e rilanciali. Perfetto contro boss.',
   stats:{hp:70,spd:170,dmg:10,fr:0.20},passive:'Assorbimento',pdesc:'Assorbe e rilancia bullet.',shoot:'std'},
  {id:'duo',   name:'Eos & Nox', color:'#ff8',icon:'⊕',coop:true,
   desc:'CO-OP: due anime, un\'unica run. WASD+Shift = Eos | Frecce+Enter = Nox.',
   guide:'Coordinatevi: Eos mira col mouse, Nox insegue automaticamente. Condividete gli item strategicamente.',
   stats:{hp:80,spd:175,dmg:10,fr:0.17},passive:'Dualità',pdesc:'Due personaggi controllati separatamente.',shoot:'std'},
];

// ══ FLOORS (40 total) ══
export const FLOORS = [
  {name:'Caverna',    color:'#8a6a3a',wc:'#3a2810',fc:'#181008',gc:'#1e1610',bossId:'slime'},
  {name:'Cripta',     color:'#6a7a9a',wc:'#1a2230',fc:'#0e1018',gc:'#121620',bossId:'knight'},
  {name:'Inferno',    color:'#c04020',wc:'#3a0800',fc:'#180400',gc:'#200800',bossId:'demon'},
  {name:'Abisso',     color:'#4040c0',wc:'#080820',fc:'#040412',gc:'#08081a',bossId:'void'},
  {name:'Santuario',  color:'#c0c040',wc:'#2a2800',fc:'#181400',gc:'#201c00',bossId:'angel'},
  {name:'Caos',       color:'#e040e0',wc:'#280028',fc:'#100010',gc:'#180018',bossId:'chaos'},
  {name:'Macchina',   color:'#40c0c0',wc:'#003030',fc:'#001818',gc:'#002020',bossId:'machine'},
  {name:'Sangue',     color:'#c00020',wc:'#2a0008',fc:'#120004',gc:'#1a0008',bossId:'blood'},
  {name:'Eterno',     color:'#8080ff',wc:'#101030',fc:'#080818',gc:'#0c0c22',bossId:'eternal'},
  {name:'Oblio',      color:'#aaaaaa',wc:'#111111',fc:'#080808',gc:'#0e0e0e',bossId:'oblivion'},
  {name:'Giungla',    color:'#20c020',wc:'#083008',fc:'#041804',gc:'#082008',bossId:'golem'},
  {name:'Palude',     color:'#408040',wc:'#102010',fc:'#081008',gc:'#0c180c',bossId:'serpent'},
  {name:'Deserto',    color:'#c0c020',wc:'#303008',fc:'#181804',gc:'#202008',bossId:'dragon'},
  {name:'Ghiacciaio', color:'#80ffff',wc:'#103030',fc:'#081818',gc:'#0c2020',bossId:'titan'},
  {name:'Vulcano',    color:'#ff4000',wc:'#401000',fc:'#200800',gc:'#300c00',bossId:'dragon'},
  {name:'Rovine',     color:'#808080',wc:'#202020',fc:'#101010',gc:'#181818',bossId:'golem'},
  {name:'Cielo',      color:'#ffffff',wc:'#404040',fc:'#202020',gc:'#303030',bossId:'chimera'},
  {name:'Città',      color:'#404080',wc:'#101020',fc:'#080810',gc:'#0c0c18',bossId:'mechboss'},
  {name:'Fabbrica',   color:'#808040',wc:'#202010',fc:'#101008',gc:'#18180c',bossId:'mechboss'},
  {name:'Cimitero',   color:'#400040',wc:'#100010',fc:'#080008',gc:'#0c000c',bossId:'lich'},
  {name:'Nido',       color:'#c04080',wc:'#301020',fc:'#180810',gc:'#200c18',bossId:'spider'},
  {name:'Prigione',   color:'#606060',wc:'#181818',fc:'#0c0c0c',gc:'#121212',bossId:'warden'},
  {name:'Oasi',       color:'#40c0ff',wc:'#103040',fc:'#081820',gc:'#0c2030',bossId:'serpent'},
  {name:'Miniere',    color:'#604020',wc:'#181008',fc:'#0c0804',gc:'#120c06',bossId:'golem'},
  {name:'Torre',      color:'#a0a0ff',wc:'#282840',fc:'#141420',gc:'#1e1e30',bossId:'titan'},
  {name:'Sogno',      color:'#ff80ff',wc:'#402040',fc:'#201020',gc:'#301830',bossId:'phantom'},
  {name:'Incubo',     color:'#800000',wc:'#200000',fc:'#100000',gc:'#180000',bossId:'lich'},
  {name:'Limbo',      color:'#aaaaaa',wc:'#222222',fc:'#111111',gc:'#1a1a1a',bossId:'phantom'},
  {name:'Astrale',    color:'#4040ff',wc:'#101040',fc:'#080820',gc:'#0c0c30',bossId:'omega'},
  {name:'Nucleo',     color:'#ff0000',wc:'#400000',fc:'#200000',gc:'#300000',bossId:'omega'},
  // ── NEW FLOORS ──
  {name:'Abisso Marino',color:'#206080',wc:'#082028',fc:'#041018',gc:'#061820',bossId:'kraken'},
  {name:'Forgia',       color:'#e08020',wc:'#381808',fc:'#1c0c04',gc:'#281008',bossId:'forge'},
  {name:'Cattedrale',   color:'#e0d8c0',wc:'#383020',fc:'#1c1810',gc:'#282018',bossId:'necro'},
  {name:'Giardino',     color:'#40a060',wc:'#103018',fc:'#08180c',gc:'#0c2012',bossId:'hydra'},
  {name:'Specchio',     color:'#c0c0e0',wc:'#303040',fc:'#181820',gc:'#20202c',bossId:'phantom'},
  {name:'Tomba dei Re', color:'#c0a040',wc:'#302808',fc:'#181404',gc:'#201c08',bossId:'lich'},
  {name:'Laboratorio',  color:'#40e040',wc:'#084008',fc:'#042004',gc:'#063006',bossId:'mechboss'},
  {name:'Arena',        color:'#c04040',wc:'#301010',fc:'#180808',gc:'#200c0c',bossId:'reaper'},
  {name:'Nexus',        color:'#a060e0',wc:'#281840',fc:'#140c20',gc:'#1c1030',bossId:'omega'},
  {name:'Trono',        color:'#f0c040',wc:'#382808',fc:'#1c1404',gc:'#281c08',bossId:'reaper'},
];

export function getFloor(fi) {
  return FLOORS[Math.min(fi, FLOORS.length - 1)];
}

// ══ RARITY ══
export const RARITY = {
  common:   {label:'Comune',     color:'#aaa',glow:'#666'},
  rare:     {label:'Raro',       color:'#4af',glow:'#29f'},
  legendary:{label:'Leggendario',color:'#fa0',glow:'#f80'},
  cursed:   {label:'Maledetto',  color:'#c0f',glow:'#80a'},
};

export function rollRarity(bias = 0, rng) {
  const r = rng.next();
  if (r < 0.04 + bias * 0.08) return 'cursed';
  if (r < 0.10 + bias * 0.1) return 'legendary';
  if (r < 0.38 + bias * 0.15) return 'rare';
  return 'common';
}

// ══ ITEMS ══
export const ITEMS = [
  {id:'heart',   name:'Cuore',          icon:'♥',color:'#e44',rar:'common',   desc:'+30 HP.',               price:14,stack:true, apply:p=>{p.hp=Math.min(p.hp+30,p.maxHp);}},
  {id:'boot',    name:'Stivali',        icon:'⊞',color:'#8f8',rar:'common',   desc:'+20 velocità.',         price:14,stack:true, apply:p=>{p.spd+=20;}},
  {id:'ring',    name:'Anello',         icon:'◎',color:'#c8f',rar:'common',   desc:'Fuoco più rapido.',     price:16,stack:true, apply:p=>{p.fr=Math.max(0.07,p.fr-0.022);}},
  {id:'bomb',    name:'Bomba',          icon:'✦',color:'#f64',rar:'common',   desc:'+10 DMG, -8 HP.',       price:10,stack:false,apply:p=>{p.dmg+=10;p.hp=Math.max(1,p.hp-8);}},
  {id:'pill',    name:'Pillola',        icon:'○',color:'#faa',rar:'common',   desc:'Recupera 22 HP.',       price:12,stack:false,apply:p=>{p.hp=Math.min(p.hp+22,p.maxHp);}},
  {id:'bag',     name:'Borsa monete',   icon:'◉',color:'#fd0',rar:'common',   desc:'+12 monete.',           price:8, stack:true, apply:p=>{p.coins+=12;}},
  {id:'rope',    name:'Corda',          icon:'~',color:'#a84',rar:'common',   desc:'Dash CD -0.12.',        price:14,stack:true, apply:p=>{p.dashMaxCd=Math.max(0.35,p.dashMaxCd-0.12);}},
  {id:'nail',    name:'Chiodo',         icon:'†',color:'#888',rar:'common',   desc:'+5 DMG.',               price:10,stack:true, apply:p=>{p.dmg+=5;}},
  {id:'bandage', name:'Benda',          icon:'✚',color:'#fcc',rar:'common',   desc:'+15 MaxHP.',            price:13,stack:true, apply:p=>{p.maxHp+=15;p.hp=Math.min(p.hp+15,p.maxHp);}},
  {id:'lens',    name:'Lente',          icon:'⊙',color:'#adf',rar:'common',   desc:'+12% vel bullet.',      price:12,stack:true, apply:p=>{p.bspd=Math.min(2.5,(p.bspd||1)+0.12);}},
  {id:'gloves',  name:'Guanti',         icon:'◻',color:'#dca',rar:'common',   desc:'+6 DMG, +8 vel.',       price:13,stack:true, apply:p=>{p.dmg+=6;p.spd+=8;}},
  {id:'coal',    name:'Carbone',        icon:'■',color:'#444',rar:'common',   desc:'+6 DMG.',               price:9, stack:true, apply:p=>{p.dmg+=6;}},
  {id:'sponge',  name:'Spugna',         icon:'▪',color:'#fa8',rar:'common',   desc:'+10 MaxHP.',            price:11,stack:true, apply:p=>{p.maxHp+=10;p.hp=Math.min(p.hp+10,p.maxHp);}},
  {id:'vial',    name:'Fialetta',       icon:'!',color:'#f6f',rar:'common',   desc:'Recupera 15 HP.',       price:11,stack:false,apply:p=>{p.hp=Math.min(p.hp+15,p.maxHp);}},
  {id:'tooth',   name:'Dente',          icon:'U',color:'#eed',rar:'common',   desc:'+5 MaxHP, +3 DMG.',     price:10,stack:true, apply:p=>{p.maxHp+=5;p.dmg+=3;}},
  {id:'thorn',   name:'Spina',          icon:'*',color:'#6a4',rar:'common',   desc:'+8 DMG.',               price:11,stack:true, apply:p=>{p.dmg+=8;}},
  {id:'feather', name:'Piuma',          icon:'/',color:'#eee',rar:'common',   desc:'+15 velocità.',         price:11,stack:true, apply:p=>{p.spd+=15;}},
  {id:'key',     name:'Chiave d\'oro',  icon:'P',color:'#880',rar:'common',   desc:'+8 monete.',            price:8, stack:true, apply:p=>{p.coins+=8;}},
  {id:'dice',    name:'Dado',           icon:'⚄',color:'#f8f',rar:'common',   desc:'Effetto casuale.',      price:9, stack:false,apply:(p,rng)=>{p.dmg+=rng.int(1,8);p.spd+=rng.int(0,19);}},
  {id:'marble',  name:'Biglia',         icon:'◔',color:'#8cf',rar:'common',   desc:'+1 rimbalzo bullet.',   price:15,stack:true, apply:p=>{p.bounces=(p.bounces||0)+1;}},
  {id:'sword',   name:'Lama affilata',  icon:'⚔',color:'#8cf',rar:'rare',    desc:'+14 DMG.',              price:24,stack:true, apply:p=>{p.dmg+=14;}},
  {id:'shield',  name:'Scudo',          icon:'⬡',color:'#fb8',rar:'rare',    desc:'+40 MaxHP.',            price:30,stack:true, apply:p=>{p.maxHp+=40;p.hp=Math.min(p.hp+40,p.maxHp);}},
  {id:'heart2',  name:'Cuore d\'oro',   icon:'❤',color:'#fa0',rar:'rare',    desc:'+25 MaxHP e cura.',     price:26,stack:true, apply:p=>{p.maxHp+=25;p.hp=Math.min(p.hp+25,p.maxHp);}},
  {id:'poison',  name:'Veleno',         icon:'⚗',color:'#6f4',rar:'rare',    desc:'Bullet avvelenano.',    price:28,stack:false,apply:p=>{p.fx.poison=true;}},
  {id:'freeze',  name:'Cristallo',      icon:'❄',color:'#8ff',rar:'rare',    desc:'Bullet congelano.',     price:28,stack:false,apply:p=>{p.fx.freeze=true;}},
  {id:'dagger',  name:'Pugnale',        icon:'†',color:'#adf',rar:'rare',    desc:'+7 DMG, fuoco++.',      price:24,stack:true, apply:p=>{p.dmg+=7;p.fr=Math.max(0.07,p.fr-0.02);}},
  {id:'wings',   name:'Ali di cera',    icon:'∧',color:'#fef',rar:'rare',    desc:'+30 vel, dash++.',      price:28,stack:true, apply:p=>{p.spd+=30;p.dashMaxCd=Math.max(0.3,p.dashMaxCd-0.15);}},
  {id:'lantern', name:'Lanterna',       icon:'⊛',color:'#ff4',rar:'rare',    desc:'Bullet bruciano.',      price:26,stack:false,apply:p=>{p.fx.burn=true;}},
  {id:'charm',   name:'Amuleto',        icon:'◇',color:'#f8c',rar:'rare',    desc:'+1 barriera per stanza.',price:32,stack:false,apply:p=>{p.fx.barrierEntry=true;}},
  {id:'glyph',   name:'Glifo antico',   icon:'Ω',color:'#c8f',rar:'rare',    desc:'+15 DMG, +15 vel.',    price:28,stack:true, apply:p=>{p.dmg+=15;p.spd+=15;}},
  {id:'rune',    name:'Runa di potere', icon:'R',color:'#a8f',rar:'rare',    desc:'+10% DMG,VEL,FR.',      price:32,stack:true, apply:p=>{p.dmg=Math.round(p.dmg*1.1);p.spd=Math.round(p.spd*1.1);p.fr=Math.max(0.07,p.fr*0.9);}},
  {id:'eyeball', name:'Occhio magico',  icon:'◉',color:'#f88',rar:'rare',    desc:'Bullet inseguono.',     price:34,stack:false,apply:p=>{p.fx.homing=true;}},
  {id:'magnet',  name:'Magnete',        icon:'∪',color:'#48f',rar:'rare',    desc:'Attira gli oggetti a terra.', price:24,stack:false,apply:p=>{p.fx.magnet=true;}},
  {id:'prism',   name:'Prisma',         icon:'△',color:'#8ff',rar:'rare',    desc:'Bullet si divide in 3.',price:32,stack:false,apply:p=>{p.fx.split=true;}},
  {id:'ankh',    name:'Ankh',           icon:'☥',color:'#ff0',rar:'rare',    desc:'Respawn 1 volta.',      price:40,stack:false,apply:p=>{p.fx.ankh=(p.fx.ankh||0)+1;}},
  {id:'compass', name:'Bussola',        icon:'N',color:'#8af',rar:'rare',    desc:'Rivela mappa.',         price:22,stack:false,apply:(p,_rng,world)=>{p.fx.mapReveal=true;if(world?.map){for(const k of Object.keys(world.map))world.map[k].visited=true;}}},
  {id:'bell',    name:'Campanella',     icon:'∫',color:'#ff8',rar:'rare',    desc:'Stun 1s entrata stanza.',price:28,stack:false,apply:p=>{p.fx.stunEntry=true;}},
  {id:'fossil',  name:'Fossile',        icon:'⊃',color:'#a84',rar:'rare',    desc:'+30 MaxHP, +8 DMG.',    price:26,stack:true, apply:p=>{p.maxHp+=30;p.dmg+=8;}},
  {id:'cross',   name:'Croce sacra',    icon:'✝',color:'#ff8',rar:'rare',    desc:'+12 DMG, +20 MaxHP.',   price:28,stack:true, apply:p=>{p.dmg+=12;p.maxHp+=20;}},
  {id:'star',    name:'Stella cadente', icon:'★',color:'#ff0',rar:'legendary',desc:'+8 DMG,+18vel,+18HP.',  price:44,stack:true, apply:p=>{p.dmg+=8;p.spd+=18;p.maxHp+=18;p.hp=Math.min(p.hp+18,p.maxHp);}},
  {id:'potion',  name:'Pozione suprema',icon:'⚗',color:'#f6f',rar:'legendary',desc:'HP al massimo.',        price:42,stack:false,apply:p=>{p.hp=p.maxHp;}},
  {id:'explode', name:'Orbe esplosivo', icon:'💥',color:'#f90',rar:'legendary',desc:'Bullet esplodono.',     price:48,stack:false,apply:p=>{p.fx.explode=true;}},
  {id:'vampire', name:'Vampiro',        icon:'⛧',color:'#a00',rar:'legendary',desc:'+3 HP per kill.',       price:52,stack:false,apply:p=>{p.fx.vampire=true;}},
  {id:'double',  name:'Doppio colpo',   icon:'≋',color:'#ff8',rar:'legendary',desc:'2 proiettili per tiro.',price:56,stack:false,apply:p=>{p.fx.double=true;}},
  {id:'barrier', name:'Barriera sacra', icon:'◈',color:'#88f',rar:'legendary',desc:'Assorbe 1 colpo.',      price:50,stack:false,apply:p=>{p.barrier=(p.barrier||0)+1;}},
  {id:'sacred',  name:'Cuore sacro',    icon:'☯',color:'#fff',rar:'legendary',desc:'MaxHP *1.5, cura.',     price:60,stack:false,apply:p=>{p.maxHp=Math.round(p.maxHp*1.5);p.hp=p.maxHp;}},
  {id:'soul',    name:'Anima di potere',icon:'⊙',color:'#8ff',rar:'legendary',desc:'+15 DMG, +20 vel, +25 MaxHP, FR+.', price:65,stack:true, apply:p=>{p.dmg+=15;p.spd+=20;p.maxHp+=25;p.hp=Math.min(p.hp+25,p.maxHp);p.fr=Math.max(0.07,p.fr-0.03);}},
  {id:'tech',    name:'Tecnologia',     icon:'⊗',color:'#4cf',rar:'legendary',desc:'+40% bspd, +20% DMG.',  price:52,stack:true, apply:p=>{p.bspd=Math.min(2.5,(p.bspd||1)+0.4);p.dmg=Math.round(p.dmg*1.2);}},
  {id:'abaddon', name:'Abaddon',        icon:'✠',color:'#808',rar:'legendary',desc:'+40 DMG, MaxHP /2.',     price:50,stack:false,apply:p=>{p.dmg+=40;p.maxHp=Math.max(20,Math.round(p.maxHp*0.5));p.hp=Math.min(p.hp,p.maxHp);}},
  {id:'deal',    name:'Patto diabolico',icon:'✖',color:'#c0f',rar:'cursed',  desc:'+35 DMG, MaxHP -40%.',   price:0, stack:false,apply:p=>{p.dmg+=35;p.maxHp=Math.max(20,Math.round(p.maxHp*0.6));p.hp=Math.min(p.hp,p.maxHp);}},
  {id:'curse',   name:'Maledizione',    icon:'☠',color:'#c0f',rar:'cursed',  desc:'+50 DMG, HP -1.2/s.',    price:0, stack:false,apply:p=>{p.dmg+=50;p.fx.cursed=true;}},
  {id:'wrath',   name:'Ira',            icon:'≠',color:'#c0f',rar:'cursed',  desc:'+25 DMG, fuoco++, +35% danni subiti.', price:0, stack:false,apply:p=>{p.dmg+=25;p.fr=Math.max(0.06,p.fr-0.04);p.fx.wrath=true;}},
  {id:'sloth',   name:'Accidia',        icon:'◌',color:'#c0f',rar:'cursed',  desc:'+60 DMG, FR = 2.2s.',    price:0, stack:false,apply:p=>{p.dmg+=60;p.fr=2.2;}},
  {id:'doom',    name:'Condanna',       icon:'⊝',color:'#c0f',rar:'cursed',  desc:'+80 DMG, muori in 3min.',price:0, stack:false,apply:p=>{p.dmg+=80;p.fx.doomed=180;}},
  {id:'greed',   name:'Avidità',        icon:'$',color:'#c0f',rar:'cursed',  desc:'Monete→DMG.',            price:0, stack:false,apply:p=>{const b=Math.floor(p.coins*0.5);p.dmg+=b;p.coins=0;}},
  {id:'mirror',  name:'Specchio oscuro',icon:'▬',color:'#c0f',rar:'cursed',  desc:'Controlli invertiti.',   price:0, stack:false,apply:p=>{p.fx.inverted=true;}},
  {id:'lust',    name:'Lussuria',       icon:'♡',color:'#c0f',rar:'cursed',  desc:'Kill→+5vel (cap+100).',  price:0, stack:false,apply:p=>{p.fx.lust=true;}},
  // ── NEW ITEMS ──
  {id:'crown',   name:'Corona di Cenere',icon:'♛',color:'#f80',rar:'legendary',desc:'+25 DMG,+25 MaxHP,+15vel.',price:70,stack:false,apply:p=>{p.dmg+=25;p.maxHp+=25;p.hp=Math.min(p.hp+25,p.maxHp);p.spd+=15;}},
  {id:'darkblade',name:'Lama Oscura',    icon:'⚔',color:'#a4f',rar:'legendary',desc:'20% colpo critico.',     price:55,stack:false,apply:p=>{p.fx.crit=(p.fx.crit||0.05)+0.15;}},
  {id:'holyampoule',name:'Ampolla Sacra',icon:'✦',color:'#ff8',rar:'rare',    desc:'+40 HP recupero.',       price:28,stack:false,apply:p=>{p.hp=Math.min(p.hp+40,p.maxHp);}},
  {id:'brokenclock',name:'Orologio Rotto',icon:'⌚',color:'#8cf',rar:'rare',   desc:'-15% FR, +20 vel.',      price:26,stack:true, apply:p=>{p.fr=Math.max(0.07,p.fr*0.85);p.spd+=20;}},
  {id:'bloodring',name:'Anello Sangue',  icon:'◎',color:'#c00',rar:'cursed',  desc:'+30 DMG, -2HP/s.',       price:0, stack:false,apply:p=>{p.dmg+=30;p.fx.bloodring=true;}},
  {id:'bosseye', name:'Occhio Bestia',   icon:'◉',color:'#f48',rar:'rare',    desc:'+25% DMG ai boss.',      price:32,stack:false,apply:p=>{p.fx.bossDmg=true;}},
  {id:'cloak',   name:'Mantello',        icon:'▿',color:'#88a',rar:'common',  desc:'+12 vel, Dash CD -0.1.', price:14,stack:true, apply:p=>{p.spd+=12;p.dashMaxCd=Math.max(0.3,p.dashMaxCd-0.1);}},
  {id:'elixir',  name:'Elisir',          icon:'⚗',color:'#4f8',rar:'common',  desc:'+8 MaxHP, +4 DMG.',      price:12,stack:true, apply:p=>{p.maxHp+=8;p.hp=Math.min(p.hp+8,p.maxHp);p.dmg+=4;}},
  {id:'relic',   name:'Reliquia',        icon:'☥',color:'#ffa',rar:'legendary',desc:'Rigenera 1 HP/s.',       price:60,stack:false,apply:p=>{p.fx.regen=true;}},
  {id:'magicmirror',name:'Specchio Magico',icon:'◇',color:'#aef',rar:'rare',  desc:'Riflette 20% bullet.',   price:30,stack:false,apply:p=>{p.fx.reflect=true;}},
];

export function getItemById(id) {
  return ITEMS.find(i => i.id === id) || null;
}

// ══ BOSS HELPERS ══
function emitMsg(st, text, color) {
  st.msg = { text, color, t: 2.8 };
  if (st.events) st.events.push({ type: 'msg', text, color });
}

export function getBossTarget(st, e) {
  let best = null;
  let bestD = Infinity;
  for (let i = 0; i < st.players.length; i++) {
    const p = st.players[i];
    if (!p || p.hp <= 0 || p.disconnected) continue;
    const d = dist2(e.x, e.y, p.x, p.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best || st.players.find(p => p && !p.disconnected) || st.players[0] || null;
}

export function bSpawn(st, x, y, col, hp, spd) {
  const room = st.map[st.currentRoom];
  if (!room) return;
  const id = st.nextEntityId ? st.nextEntityId++ : 0;
  room.enemies.push({
    id, x, y, type: 'normal', elite: false, r: 10, hp, maxHp: hp, spd, color: col,
    dmgM: 0.5, coinM: 0, isBoss: false, shoot: false, keep: false, sCd: 0, sI: 0,
    pDmg: 0, pCol: '#fff', frozen: 0, poisoned: 0, burning: 0, mini: true,
  });
}

export function pushEBullet(st, bullet) {
  if (st.eBullets.length >= 300) return;
  const id = st.nextEBulletId ? st.nextEBulletId++ : 0;
  st.eBullets.push({ id, ...bullet });
}

export function bRing(st, e, n, spd, col, dmg, offset = 0) {
  for (let i = 0; i < n; i++) {
    const a = offset + (i / n) * Math.PI * 2;
    pushEBullet(st, { x: e.x, y: e.y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, r: 6, dmg, life: 2.4, color: col });
  }
}

export function bAimed(st, e, px, py, n, spread, spd, col, dmg) {
  const a = Math.atan2(py - e.y, px - e.x);
  for (let s = 0; s < n; s++) {
    const off = n === 1 ? 0 : (s - (n - 1) / 2) * spread;
    pushEBullet(st, { x: e.x, y: e.y, vx: Math.cos(a + off) * spd, vy: Math.sin(a + off) * spd, r: 5, dmg, life: 1.8, color: col });
  }
}

export function bShootAt(st, e, angle, spd, col, dmg) {
  pushEBullet(st, { x: e.x, y: e.y, vx: Math.cos(angle) * spd, vy: Math.sin(angle) * spd, r: 5, dmg, life: 2.2, color: col });
}

export function bMoveToward(e, px, py, dt) {
  const a = Math.atan2(py - e.y, px - e.x);
  e.x += Math.cos(a) * e.spd * dt;
  e.y += Math.sin(a) * e.spd * dt;
}

export function bSafeTeleport(st, e, p, minDist = 135) {
  let tx = WALL + 60 + st.rng.combat.next() * (W - WALL * 2 - 120);
  let ty = WALL + 60 + st.rng.combat.next() * (H - WALL * 2 - 120);
  for (let tries = 0; tries < 12; tries++) {
    const cx = WALL + 60 + st.rng.combat.next() * (W - WALL * 2 - 120);
    const cy = WALL + 60 + st.rng.combat.next() * (H - WALL * 2 - 120);
    if (!p || dist2(cx, cy, p.x, p.y) >= minDist * minDist) {
      tx = cx;
      ty = cy;
      break;
    }
  }
  e.x = clamp(tx, WALL + e.r, W - WALL - e.r);
  e.y = clamp(ty, WALL + e.r, H - WALL - e.r);
  if (st.events) st.events.push({ type: 'bossTelegraph', x: e.x, y: e.y });
}

// ══ BOSS DEFS ══
export const BDEFS = {
  slime:{name:'Re Melma',color:'#4c4',r:32,hpB:220,spdB:52,
    init(e){e.t=0;},
    upd(e,dt,st){
      const p=getBossTarget(st,e);if(!p)return;
      bMoveToward(e,p.x,p.y,dt);e.t+=dt;
      if(e.t>2.5){e.t=0;for(let i=0;i<3;i++)bSpawn(st,e.x+(i-1)*44,e.y,'#6e6',40,80);bRing(st,e,6,120,'#4f4',10);}
    }},
  knight:{name:'Cavaliere Oscuro',color:'#88a',r:28,hpB:260,spdB:40,
    init(e){e.chCd=2.2;e.charging=0;e.cdir={x:1,y:0};e.shT=0;},
    upd(e,dt,st){
      const p=getBossTarget(st,e);if(!p)return;
      e.chCd-=dt;e.shT+=dt;
      if(e.charging>0){e.charging-=dt;e.x+=e.cdir.x*410*dt;e.y+=e.cdir.y*410*dt;}
      else if(e.chCd<=0){const a=Math.atan2(p.y-e.y,p.x-e.x);e.cdir={x:Math.cos(a),y:Math.sin(a)};e.charging=0.36;e.chCd=2+st.rng.combat.next();}
      else{bMoveToward(e,p.x,p.y,dt);}
      if(e.shT>4){e.shT=0;bRing(st,e,8,200,'#88a',12);}
    }},
  demon:{name:'Demone Infernale',color:'#c22',r:30,hpB:300,spdB:48,
    init(e){e.t=0;e.oA=0;},
    upd(e,dt,st){
      const p=getBossTarget(st,e);if(!p)return;
      bMoveToward(e,p.x,p.y,dt);e.t+=dt;e.oA+=dt*2.2;
      if(e.t>0.85){e.t=0;bRing(st,e,8,195,'#f44',11,e.oA);bAimed(st,e,p.x,p.y,3,0.28,285,'#f80',13);}
    }},
  void:{name:'Signore del Vuoto',color:'#448',r:34,hpB:340,spdB:34,
    init(e){e.pull=0;e.ring=0;},
    upd(e,dt,st){
      const p=getBossTarget(st,e);if(!p)return;
      e.pull+=dt;e.ring+=dt;
      if(e.pull>2.4){
        e.pull=0;
        const dNow=Math.sqrt(dist2(e.x,e.y,p.x,p.y));
        const minSafe=e.r+p.r+40;
        if(dNow>minSafe){
          const pullDist=Math.min(95,dNow-minSafe);
          const a=Math.atan2(e.y-p.y,e.x-p.x);
          p.x=clamp(p.x+Math.cos(a)*pullDist,WALL+p.r,W-WALL-p.r);
          p.y=clamp(p.y+Math.sin(a)*pullDist,WALL+p.r,H-WALL-p.r);
          if(st.events)st.events.push({type:'bossTelegraph',x:e.x,y:e.y});
        }
      }
      if(e.ring>1.1){e.ring=0;bRing(st,e,12,165,'#88f',9);}
      bMoveToward(e,p.x,p.y,dt);
    }},
  angel:{name:'Angelo Corrotto',color:'#ee8',r:28,hpB:380,spdB:60,
    init(e){e.beam=0;e.clone=0;e.sA=0;e.spT=0;},
    upd(e,dt,st){
      const p=getBossTarget(st,e);if(!p)return;
      e.beam+=dt;e.clone+=dt;e.sA+=dt*3.2;e.spT=(e.spT||0)+dt;
      if(e.beam>1.1){e.beam=0;bAimed(st,e,p.x,p.y,5,0.18,315,'#ff8',10);}
      if(e.clone>4){e.clone=0;bSpawn(st,e.x+(st.rng.combat.next()-0.5)*70,e.y+(st.rng.combat.next()-0.5)*70,'#cc8',60,112);}
      if(e.spT>0.24){e.spT=0;bShootAt(st,e,e.sA,200,'#ffe',8);}
      bMoveToward(e,p.x,p.y,dt);
    }},
  chaos:{name:'Lord del Caos',color:'#c0f',r:36,hpB:420,spdB:65,
    init(e){e.t=0;e.mT=0;e.mode=0;e.sA=0;},
    upd(e,dt,st){
      const p=getBossTarget(st,e);if(!p)return;
      e.t+=dt;e.mT+=dt;e.sA+=dt*4;
      if(e.mT>3.2){e.mT=0;e.mode=(e.mode+1)%4;}
      if(e.mode===0){if(e.t>0.55){e.t=0;bAimed(st,e,p.x,p.y,3,0.38,255,'#c0f',12);}bMoveToward(e,p.x,p.y,dt);}
      else if(e.mode===1){if(e.t>0.18){e.t=0;bShootAt(st,e,e.sA,225,'#f0c',10);}}
      else if(e.mode===2){if(e.t>1.7){e.t=0;bRing(st,e,16,245,'#80f',9);}}
      else{if(e.t>2){e.t=0;bSafeTeleport(st,e,p,140);bRing(st,e,8,305,'#fff',13);}}
      e.x=clamp(e.x,WALL+e.r,W-WALL-e.r);e.y=clamp(e.y,WALL+e.r,H-WALL-e.r);
    }},
  machine:{name:'Macchina Omicida',color:'#4cc',r:34,hpB:460,spdB:30,
    init(e){e.t=0;e.lt=0;},
    upd(e,dt,st){
      const p=getBossTarget(st,e);if(!p)return;
      e.t+=dt;e.lt+=dt;
      const simMs=st.time*1000;
      if(e.t>0.65){e.t=0;bRing(st,e,4,215,((simMs/500)|0)%2?'#4cc':'#0ff',10,(simMs/1200));}
      if(e.lt>2.8){e.lt=0;bAimed(st,e,p.x,p.y,9,0.1,370,'#0ff',15);}
      e.x=clamp(e.x+Math.cos(simMs/1000)*e.spd*dt,WALL+e.r,W-WALL-e.r);
      e.y=clamp(e.y+Math.sin(simMs/1400)*e.spd*dt,WALL+e.r,H-WALL-e.r);
    }},
  blood:{name:'Mare di Sangue',color:'#c00',r:36,hpB:500,spdB:55,
    init(e){e.t=0;e._split=false;},
    upd(e,dt,st){
      const p=getBossTarget(st,e);if(!p)return;
      bMoveToward(e,p.x,p.y,dt);e.t+=dt;
      if(e.t>0.55){e.t=0;bAimed(st,e,p.x,p.y,5,0.32,225,'#c00',13);bRing(st,e,10,95,'#800',8);}
      if(e.hp<e.maxHp*0.5&&!e._split){e._split=true;bSpawn(st,e.x-55,e.y,'#e00',90,85);bSpawn(st,e.x+55,e.y,'#e00',90,85);}
      e.x=clamp(e.x,WALL+e.r,W-WALL-e.r);e.y=clamp(e.y,WALL+e.r,H-WALL-e.r);
    }},
  eternal:{name:'Essere Eterno',color:'#88f',r:32,hpB:560,spdB:50,
    init(e){e.sA=0;e.t=0;e.spT=0;},
    upd(e,dt,st){
      const p=getBossTarget(st,e);if(!p)return;
      e.sA+=dt*1.9;e.t+=dt;e.spT=(e.spT||0)+dt;
      if(e.spT>0.22){e.spT=0;bShootAt(st,e,e.sA,205,'#88f',10);bShootAt(st,e,e.sA+Math.PI,205,'#88f',10);}
      if(e.t>0.55){e.t=0;bAimed(st,e,p.x,p.y,3,0.22,260,'#aaf',11);}
      bMoveToward(e,p.x,p.y,dt);
      e.x=clamp(e.x,WALL+e.r,W-WALL-e.r);e.y=clamp(e.y,WALL+e.r,H-WALL-e.r);
    }},
  oblivion:{name:'Oblio',color:'#888',r:40,hpB:650,spdB:44,
    init(e){e.t=0;e.sA=0;},
    upd(e,dt,st){
      const p=getBossTarget(st,e);if(!p)return;
      e.t+=dt;e.sA+=dt*5;
      if(e.t>0.25){e.t=0;bRing(st,e,6,235,'#aaa',12,e.sA);bAimed(st,e,p.x,p.y,3,0.15,310,'#fff',15);for(let i=0;i<2;i++){const a=st.rng.combat.next()*Math.PI*2;pushEBullet(st,{x:e.x,y:e.y,vx:Math.cos(a)*270,vy:Math.sin(a)*270,r:5,dmg:10,life:2,color:'#666'});}}
      bMoveToward(e,p.x,p.y,dt);
      e.x=clamp(e.x,WALL+e.r,W-WALL-e.r);e.y=clamp(e.y,WALL+e.r,H-WALL-e.r);
    }},
  golem:{name:'Golem Antico',color:'#886',r:40,hpB:500,spdB:30,
    init(e){e.t=0;},
    upd(e,dt,st){
      const p=getBossTarget(st,e);if(!p)return;bMoveToward(e,p.x,p.y,dt);e.t+=dt;
      if(e.t>3){e.t=0;bRing(st,e,12,180,'#aa8',12);bSpawn(st,e.x+40,e.y,'#664',50,60);}
    }},
  dragon:{name:'Drago Infernale',color:'#f40',r:45,hpB:600,spdB:45,
    init(e){e.t=0;e.breath=0;e.bTick=0;},
    upd(e,dt,st){
      const p=getBossTarget(st,e);if(!p)return;e.t+=dt;
      if(e.t>4){e.breath+=dt;e.bTick=(e.bTick||0)+dt;if(e.breath<1.5){if(e.bTick>=0.2){e.bTick=0;bAimed(st,e,p.x,p.y,5,0.4,250,'#f80',15);}}else{e.t=0;e.breath=0;e.bTick=0;}}
      else bMoveToward(e,p.x,p.y,dt);
    }},
  lich:{name:'Lich',color:'#408',r:30,hpB:450,spdB:50,
    init(e){e.t=0;e.sA=0;},
    upd(e,dt,st){
      const p=getBossTarget(st,e);if(!p)return;e.t+=dt;e.sA+=dt*3;
      if(e.t>1.5){e.t=0;bShootAt(st,e,e.sA,200,'#84f',10);bShootAt(st,e,e.sA+Math.PI,200,'#84f',10);bAimed(st,e,p.x,p.y,1,0,300,'#f0f',12);}
      bMoveToward(e,p.x,p.y,dt*0.5);
    }},
  serpent:{name:'Serpente Gigante',color:'#2a2',r:35,hpB:550,spdB:65,
    init(e){e.t=0;e.dir=1;},
    upd(e,dt,st){
      const p=getBossTarget(st,e);if(!p)return;e.t+=dt;
      if(e.t>2){e.dir*=-1;e.t=0;bRing(st,e,8,220,'#4f4',11);}
      e.x+=Math.cos(e.t*e.dir*4)*e.spd*dt*2;e.y+=Math.sin(e.t*e.dir*4)*e.spd*dt*2;
      bMoveToward(e,p.x,p.y,dt);
    }},
  spider:{name:'Madre Ragno',color:'#626',r:38,hpB:480,spdB:55,
    init(e){e.t=0;},
    upd(e,dt,st){
      const p=getBossTarget(st,e);if(!p)return;e.t+=dt;bMoveToward(e,p.x,p.y,dt);
      if(e.t>2.5){e.t=0;bAimed(st,e,p.x,p.y,7,0.2,180,'#a4a',10);bSpawn(st,e.x-30,e.y,'#414',30,90);bSpawn(st,e.x+30,e.y,'#414',30,90);}
    }},
  phantom:{name:'Fantasma',color:'#aaa',r:32,hpB:400,spdB:70,
    init(e){e.t=0;},
    upd(e,dt,st){
      const p=getBossTarget(st,e);if(!p)return;e.t+=dt;
      if(e.t>3){e.t=0;bSafeTeleport(st,e,p,140);bRing(st,e,16,150,'#fff',14);}
      bMoveToward(e,p.x,p.y,dt*0.8);
    }},
  titan:{name:'Titano',color:'#aaf',r:48,hpB:700,spdB:25,
    init(e){e.t=0;},
    upd(e,dt,st){
      const p=getBossTarget(st,e);if(!p)return;e.t+=dt;bMoveToward(e,p.x,p.y,dt);
      if(e.t>1){e.t=0;bAimed(st,e,p.x,p.y,3,0.3,280,'#fff',18);}
    }},
  warden:{name:'Custode',color:'#444',r:36,hpB:650,spdB:35,
    init(e){e.t=0;e.sA=0;},
    upd(e,dt,st){
      const p=getBossTarget(st,e);if(!p)return;e.t+=dt;e.sA+=dt*2;bMoveToward(e,p.x,p.y,dt);
      if(e.t>0.5){e.t=0;bShootAt(st,e,e.sA,250,'#f00',12);bShootAt(st,e,e.sA+Math.PI/2,250,'#f00',12);bShootAt(st,e,e.sA+Math.PI,250,'#f00',12);bShootAt(st,e,e.sA-Math.PI/2,250,'#f00',12);}
    }},
  chimera:{name:'Chimera',color:'#da4',r:42,hpB:600,spdB:55,
    init(e){e.t=0;e.mode=0;},
    upd(e,dt,st){
      const p=getBossTarget(st,e);if(!p)return;e.t+=dt;bMoveToward(e,p.x,p.y,dt);
      if(e.t>2.5){e.t=0;e.mode=(e.mode+1)%3;
        if(e.mode===0) bAimed(st,e,p.x,p.y,5,0.2,250,'#f00',12);
        else if(e.mode===1) bRing(st,e,10,200,'#0f0',10);
        else bShootAt(st,e,Math.atan2(p.y-e.y,p.x-e.x),350,'#00f',20);
      }
    }},
  mechboss:{name:'Mega-Mech',color:'#0ff',r:45,hpB:800,spdB:30,
    init(e){e.t=0;},
    upd(e,dt,st){
      const p=getBossTarget(st,e);if(!p)return;e.t+=dt;
      const simMs=st.time*1000;
      if(e.t>0.8){e.t=0;bAimed(st,e,p.x,p.y,3,0.1,300,'#0ff',15);}
      e.x=clamp(e.x+Math.cos(simMs/800)*e.spd*dt*2,WALL+e.r,W-WALL-e.r);
      e.y=clamp(e.y+Math.sin(simMs/1200)*e.spd*dt*2,WALL+e.r,H-WALL-e.r);
    }},
  omega:{name:'Omega',color:'#fff',r:50,hpB:1000,spdB:60,
    init(e){e.t=0;e.sA=0;},
    upd(e,dt,st){
      const p=getBossTarget(st,e);if(!p)return;e.t+=dt;e.sA+=dt*4;
      bMoveToward(e,p.x,p.y,dt);
      if(e.t>0.3){e.t=0;bRing(st,e,8,250,'#f0f',12,e.sA);bAimed(st,e,p.x,p.y,3,0.2,350,'#fff',15);}
    }},
  // ── NEW BOSSES ──
  hydra:{name:'Idra',color:'#4a4',r:40,hpB:580,spdB:40,
    init(e){e.t=0;e._split1=false;e._split2=false;},
    upd(e,dt,st){
      const p=getBossTarget(st,e);if(!p)return;bMoveToward(e,p.x,p.y,dt);e.t+=dt;
      if(e.t>1.2){e.t=0;bAimed(st,e,p.x,p.y,5,0.25,220,'#6c6',12);bRing(st,e,6,160,'#4a4',9);}
      if(e.hp<e.maxHp*0.6&&!e._split1){e._split1=true;bSpawn(st,e.x-60,e.y,'#6a6',120,95);bSpawn(st,e.x+60,e.y,'#6a6',120,95);emitMsg(st,'L\'Idra genera teste!','#4a4');}
      if(e.hp<e.maxHp*0.25&&!e._split2){e._split2=true;bSpawn(st,e.x,e.y-50,'#8c8',80,110);bSpawn(st,e.x,e.y+50,'#8c8',80,110);}
      e.x=clamp(e.x,WALL+e.r,W-WALL-e.r);e.y=clamp(e.y,WALL+e.r,H-WALL-e.r);
    }},
  necro:{name:'Necromante',color:'#608',r:30,hpB:500,spdB:45,
    init(e){e.t=0;e.tp=0;e.sA=0;e.sumT=0;e.spT=0;},
    upd(e,dt,st){
      const p=getBossTarget(st,e);if(!p)return;e.t+=dt;e.tp+=dt;e.sA+=dt*2.5;e.sumT+=dt;e.spT=(e.spT||0)+dt;
      if(e.t>0.8){e.t=0;bAimed(st,e,p.x,p.y,3,0.2,260,'#a4f',12);}
      if(e.spT>0.26){e.spT=0;bShootAt(st,e,e.sA,180,'#80f',8);}
      if(e.tp>3.5){e.tp=0;bSafeTeleport(st,e,p,140);bRing(st,e,10,200,'#c0f',10);}
      if(e.sumT>5){e.sumT=0;for(let i=0;i<3;i++)bSpawn(st,e.x+(i-1)*50,e.y+40,'#a08',55,85);emitMsg(st,'Risorgete!','#a4f');}
      bMoveToward(e,p.x,p.y,dt*0.4);
      e.x=clamp(e.x,WALL+e.r,W-WALL-e.r);e.y=clamp(e.y,WALL+e.r,H-WALL-e.r);
    }},
  kraken:{name:'Kraken',color:'#226688',r:44,hpB:620,spdB:35,
    init(e){e.t=0;e.sA=0;e.ink=0;},
    upd(e,dt,st){
      const p=getBossTarget(st,e);if(!p)return;e.t+=dt;e.sA+=dt*1.8;e.ink+=dt;
      if(e.t>0.3){e.t=0;for(let i=0;i<3;i++){const a=e.sA+i*Math.PI*2/3;bShootAt(st,e,a,195,'#48a',10);}}
      if(e.ink>2.5){e.ink=0;bAimed(st,e,p.x,p.y,7,0.15,250,'#246',14);}
      bMoveToward(e,p.x,p.y,dt);
      e.x=clamp(e.x,WALL+e.r,W-WALL-e.r);e.y=clamp(e.y,WALL+e.r,H-WALL-e.r);
    }},
  forge:{name:'Forgia Vivente',color:'#e80',r:38,hpB:700,spdB:28,
    init(e){e.t=0;e.sA=0;e.turret=0;e.shieldHp=3;},
    upd(e,dt,st){
      const p=getBossTarget(st,e);if(!p)return;e.t+=dt;e.sA+=dt*3;e.turret+=dt;
      if(e.t>0.15){e.t=0;bShootAt(st,e,e.sA,280,'#f80',9);bShootAt(st,e,e.sA+Math.PI,280,'#f80',9);}
      if(e.turret>4){e.turret=0;bSpawn(st,WALL+50+st.rng.combat.next()*(W-WALL*2-100),WALL+50+st.rng.combat.next()*(H-WALL*2-100),'#c60',45,0);emitMsg(st,'Torretta piazzata!','#f80');}
      bMoveToward(e,p.x,p.y,dt);
      e.x=clamp(e.x,WALL+e.r,W-WALL-e.r);e.y=clamp(e.y,WALL+e.r,H-WALL-e.r);
    }},
  reaper:{name:'Mietitore',color:'#400',r:36,hpB:900,spdB:55,
    init(e){e.t=0;e.tp=0;e.sA=0;e.wave=0;e.phase=0;},
    upd(e,dt,st){
      const p=getBossTarget(st,e);if(!p)return;e.t+=dt;e.tp+=dt;e.sA+=dt*3.5;e.wave+=dt;
      if(e.hp<e.maxHp*0.5&&e.phase===0){e.phase=1;e.spd+=20;emitMsg(st,'Il Mietitore si scatena!','#f00');}
      if(e.tp>2.5){e.tp=0;bSafeTeleport(st,e,p,140);bRing(st,e,12,220,'#800',14);}
      if(e.wave>1.2){e.wave=0;const a=Math.atan2(p.y-e.y,p.x-e.x);for(let i=-3;i<=3;i++)bShootAt(st,e,a+i*0.12,300,'#f00',e.phase?18:14);}
      if(e.phase&&e.t>0.2){e.t=0;bShootAt(st,e,e.sA,240,'#c00',11);}
      bMoveToward(e,p.x,p.y,dt);
      e.x=clamp(e.x,WALL+e.r,W-WALL-e.r);e.y=clamp(e.y,WALL+e.r,H-WALL-e.r);
    }},
};

// ══ ENEMY TYPES ══
export const ET = {
  normal: {color:'#c84',r:14,hpM:1,   sM:1,   dM:1,  cM:1,  shoot:false,keep:false},
  fast:   {color:'#c4f',r:9, hpM:0.4, sM:2.1, dM:0.6,cM:0.6,shoot:false,keep:false},
  tank:   {color:'#48f',r:22,hpM:4.2, sM:0.4, dM:2.2,cM:2.5,shoot:false,keep:false},
  shooter:{color:'#4d4',r:13,hpM:0.8, sM:0.6, dM:0,  cM:1.2,shoot:true, keep:true, si:1.5,pd:10,pc:'#4f4'},
  bomber: {color:'#f84',r:12,hpM:0.6, sM:1.4, dM:0,  cM:1.0,shoot:true, keep:false,si:2.2,pd:16,pc:'#f84'},
  // ── NEW ENEMY TYPES ──
  healer: {color:'#4f8',r:11,hpM:0.5, sM:0.8, dM:0,  cM:1.5,shoot:false,keep:true, si:0,pd:0,pc:'#4f8',isHealer:true},
  shield: {color:'#88c',r:18,hpM:2.5, sM:0.5, dM:1.5,cM:2.0,shoot:false,keep:false,isShield:true},
};

// ══ ACHIEVEMENTS (server-evaluated, client displays notifications) ══
export const ACHIEVEMENTS = [
  {
    code: 'first_blood',
    label: 'Primo Sangue',
    desc: 'Elimina il tuo primo nemico online.',
    event: 'enemy_killed',
    target: 1,
    reward: { kind: 'item', ref: 'crown' },
  },
  {
    code: 'slayer_25',
    label: 'Cacciatore',
    desc: 'Elimina 25 nemici online.',
    event: 'enemy_killed',
    target: 25,
    reward: { kind: 'character', ref: 'wraith' },
  },
  {
    code: 'room_cleaner',
    label: 'Sterminatore',
    desc: 'Libera 10 stanze online.',
    event: 'room_cleared',
    target: 10,
    reward: { kind: 'character', ref: 'summoner' },
  },
  {
    code: 'boss_slayer',
    label: 'Uccisore di Boss',
    desc: 'Sconfiggi un Boss online.',
    event: 'boss_killed',
    target: 1,
    reward: { kind: 'character', ref: 'berserk' },
  },
  {
    code: 'boss_veteran',
    label: 'Flagello dei Boss',
    desc: 'Sconfiggi 5 Boss online.',
    event: 'boss_killed',
    target: 5,
    reward: { kind: 'character', ref: 'chrono' },
  },
  {
    code: 'floor_explorer',
    label: 'Esploratore',
    desc: 'Completa un piano intero online.',
    event: 'floor_cleared',
    target: 1,
    reward: { kind: 'character', ref: 'alch' },
  },
  {
    code: 'deep_delver',
    label: 'Negli Abissi',
    desc: 'Completa 5 piani online.',
    event: 'floor_cleared',
    target: 5,
    reward: { kind: 'character', ref: 'voidc' },
  },
  {
    code: 'untouchable',
    label: 'Intoccabile',
    desc: 'Completa un piano senza subire danni.',
    event: 'no_damage_floor',
    target: 1,
    reward: { kind: 'character', ref: 'plague' },
  },
];
