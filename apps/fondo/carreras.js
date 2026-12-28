// Fondo: catálogo de carreras y objetivos. Sin IA y sin red: solo datos y reglas.
// Para añadir o corregir una carrera, edita LISTA y cambia REVISADO. Los `id` no se tocan: los planes guardados los usan.
(function (root) {
'use strict';
const REVISADO = '2026-12-28';
const M = 42195, H = 21097.5, K10 = 10000, K5 = 5000;
/* [id, nombre, ciudad, zona, fecha, distancias, inscripción de la primera distancia, fecha de cierre o apertura, web, 1 si la fecha es estimada]
   zona: cat Cataluña, esp resto de España, eur Europa, uk Reino Unido
   inscripción: si abierta, no agotada, espera lista de espera, sorteo cerrado, pronto abre pronto, '' sin comprobar */
const LISTA = [
  ['nassos-2026', 'Cursa dels Nassos', 'Barcelona', 'cat', '2026-12-31', [K10], '', '', 'https://cursadenassos.barcelona/'],
  ['sitges-2027', 'Mitja Marató de Sitges', 'Sitges (Barcelona)', 'cat', '2027-01-10', [H, K10], '', '', 'https://www.zonavipevents.com/mitja-sitges/'],
  ['valencia-10k-2027', '10K Valencia', 'Valencia', 'esp', '2027-01-10', [K10], 'no', '', 'https://10kvalencia.com/'],
  ['mollet-2027', 'Cursa Popular de Mollet', 'Mollet del Vallès (Barcelona)', 'cat', '2027-01-17', [K10, K5], '', '', 'https://camollet.cat/reglament'],
  ['santa-pola-10k-2027', '10K de Santa Pola', 'Santa Pola (Alicante)', 'esp', '2027-01-23', [K10], '', '', 'https://mitjasantapola.com/'],
  ['santa-pola-2027', 'Mitja Marató de Santa Pola', 'Santa Pola (Alicante)', 'esp', '2027-01-24', [H], 'si', '2027-01-18', 'https://mitjasantapola.com/'],
  ['granollers-2027', 'La Mitja de Granollers', 'Granollers (Barcelona)', 'cat', '2027-01-24', [H, K10], 'si', '2027-01-17', 'https://www.lamitja.cat/'],
  ['getafe-2027', 'Media Maratón de Getafe', 'Getafe (Madrid)', 'esp', '2027-01-31', [H], '', '', 'https://www.mediadegetafe.com'],
  ['sant-antoni-2027', 'Cursa Moritz Sant Antoni', 'Barcelona', 'cat', '2027-01-31', [K10, K5], '', '', 'https://cursasantantoni.cat/10k/'],
  ['torremolinos-2027', 'Media Maratón de Torremolinos', 'Torremolinos (Málaga)', 'esp', '2027-02-07', [H], 'si', '2027-01-23', 'https://running.life/es/carrera/media-maraton-internacional-de-torremolinos'],
  ['mitja-bcn-2027', 'Mitja Marató de Barcelona', 'Barcelona', 'cat', '2027-02-14', [H], 'no', '', 'https://mitjamarato.barcelona/'],
  ['castello-2027', 'Marató de Castelló', 'Castelló de la Plana', 'esp', '2027-02-14', [M, K10], '', '', 'https://www.maratonbpcastellon.com/'],
  ['sevilla-2027', 'Maratón de Sevilla', 'Sevilla', 'esp', '2027-02-21', [M], 'espera', '', 'https://www.zurichmaratonsevilla.es/'],
  ['alicante-2027', 'Media Maratón de Alicante', 'Alicante', 'esp', '2027-02-21', [H, K10], '', '', 'https://mediamaratondealicante.com/'],
  ['girona-2027', 'Mitja Marató de Girona', 'Girona', 'cat', '2027-02-28', [H], 'espera', '', 'https://mitjamaratogirona.cat/es/e/mitja-girona-2027/info'],
  ['terrassa-2027', 'Mitja Marató de Terrassa', 'Terrassa (Barcelona)', 'cat', '2027-02-28', [H, K5], '', '', 'https://www.mitjaterrassa.org/'],
  ['cambrils-2027', 'Mitja Marató de Cambrils', 'Cambrils (Tarragona)', 'cat', '2027-02-28', [H, K10], 'no', '', 'https://www.mitjadecambrils.com/'],
  ['coruna21-2027', 'Medio Maratón Coruña21', 'A Coruña', 'esp', '2027-02-28', [H], 'no', '', 'https://www.carreirasgalegas.com/events/xix-medio-maratn-corua-21-5k/Kj6xaBmR'],
  ['romaostia-2027', 'RomaOstia Half Marathon', 'Roma', 'eur', '2027-02-28', [H], 'si', '2027-02-15', 'https://romaostia.it/'],
  ['bilbao-10k-2027', '10K Bilbao', 'Bilbao', 'esp', '2027-03-06', [K10], '', '', 'https://www.10kbilbao.com/'],
  ['malaga-media-2027', 'Media Maratón de Málaga', 'Málaga', 'esp', '2027-03-07', [H], 'espera', '', 'https://www.mediamaratonmalaga.com'],
  ['lisboa-media-2027', 'Media Maratón de Lisboa', 'Lisboa', 'eur', '2027-03-07', [H], 'espera', '', 'https://maratonaclubedeportugal.com/corrida-marco/edp-meia-maratona-de-lisboa/'],
  ['paris-media-2027', 'Media Maratón de París', 'París', 'eur', '2027-03-07', [H], 'sorteo', '', 'https://www.finishers.com/en/event/semi-marathon-de-paris'],
  ['marato-bcn-2027', 'Marató de Barcelona', 'Barcelona', 'cat', '2027-03-14', [M], 'espera', '', 'https://zurichmaratobarcelona.es/en/waiting-list/'],
  ['rams-2027', 'La Mitja de Rams', 'Vic (Barcelona)', 'cat', '2027-03-14', [H, K5], '', '', 'https://www.lamitjaderams.cat/'],
  ['zaragoza-media-2027', 'Media Maratón de Zaragoza', 'Zaragoza', 'esp', '2027-03-14', [H], 'si', '2027-03-11', 'https://www.mediamaratonzaragoza.com/eventos/xxix-rodi-media-maraton-ibercaja-ciudad-de-zaragoza/inscripciones'],
  ['roma-2027', 'Maratón de Roma', 'Roma', 'eur', '2027-03-14', [M], 'espera', '', 'https://www.runromethemarathon.com'],
  ['bath-2027', 'Bath Half', 'Bath', 'uk', '2027-03-14', [H], 'si', '', 'https://www.letsdothis.com/gb/e/2027-getpro-bath-half-244218'],
  ['palma-media-2027', 'Mitja Marató Ciutat de Palma', 'Palma (Mallorca)', 'esp', '2027-03-21', [H, K10], 'si', '2027-03-17', 'https://www.elitechip.net/es/competiciones/34a-1-2-marato-ciutat-de-palma-10k-port-de-palma-2027'],
  ['praga-media-2027', 'Media Maratón de Praga', 'Praga', 'eur', '2027-04-03', [H], 'sorteo', '', 'https://www.runczech.com/en'],
  ['madrid-media-2027', 'Medio Maratón de Madrid', 'Madrid', 'esp', '2027-04-04', [H], 'si', '2027-03-21', 'https://www.mediomaratonmadrid.es/'],
  ['donosti-abril-2027', 'Media Maratón de San Sebastián (abril)', 'Donostia', 'esp', '2027-04-04', [H, K10], 'si', '2027-03-14', 'https://www.mediadonosti.com/'],
  ['leon-2027', 'Media Maratón de León', 'León', 'esp', '2027-04-04', [H], 'si', '2027-03-30', 'https://www.lamedialeon.com'],
  ['paris-2027', 'Maratón de París', 'París', 'eur', '2027-04-04', [M], 'sorteo', '', 'https://www.asicsmarathondeparis.com/'],
  ['milan-2027', 'Maratón de Milán', 'Milán', 'eur', '2027-04-04', [M], 'si', '', 'https://www.milanomarathon.it/'],
  ['berlin-media-2027', 'Media Maratón de Berlín', 'Berlín', 'eur', '2027-04-04', [H], 'sorteo', '', 'https://www.generali-berliner-halbmarathon.de/en/registration/'],
  ['brighton-2027', 'Maratón de Brighton', 'Brighton', 'uk', '2027-04-04', [M], 'no', '', 'https://www.londonmarathonevents.co.uk/brighton-marathon-weekend'],
  ['landmarks-2027', 'London Landmarks Half', 'Londres', 'uk', '2027-04-04', [H], 'sorteo', '', 'https://llhm.co.uk'],
  ['laredo-2027', '10 km Villa de Laredo', 'Laredo (Cantabria)', 'esp', '2027-04-10', [K10], '', '', 'https://www.10kmlaredo.es/'],
  ['costa-brava-2027', 'Mitja Costa Brava', 'Costa Brava (Girona)', 'cat', '2027-04-10', [H, K10], '', '', 'https://viabrava.cat/'],
  ['vig-bay-2027', 'Vig-Bay', 'Vigo a Baiona', 'esp', '2027-04-11', [H], '', '', 'https://vig-bay.com/'],
  ['elche-2027', 'Media Maratón de Elche', 'Elche (Alicante)', 'esp', '2027-04-11', [H], 'si', '', 'https://www.finishers.com/es/evento/media-maraton-elche'],
  ['roterdam-2027', 'Maratón de Róterdam', 'Róterdam', 'eur', '2027-04-11', [M], '', '', 'https://www.nnmarathonrotterdam.nl/'],
  ['royal-copenhague-2027', 'The Royal Copenhagen City Half', 'Copenhague', 'eur', '2027-04-11', [H], 'si', '2027-04-10', 'https://worldsmarathons.com/marathon/the-royal-copenhagen-city-half'],
  ['zaragoza-2027', 'Maratón de Zaragoza', 'Zaragoza', 'esp', '2027-04-18', [M, K10], '', '', 'https://www.zaragozamaraton.com/'],
  ['viena-2027', 'Maratón de Viena', 'Viena', 'eur', '2027-04-18', [M], 'no', '', 'https://www.vienna-marathon.com/'],
  ['viena-media-2027', 'Media Maratón de Viena', 'Viena', 'eur', '2027-04-18', [H], 'no', '', 'https://www.vienna-marathon.com/'],
  ['manchester-2027', 'Maratón de Mánchester', 'Mánchester', 'uk', '2027-04-18', [M], 'no', '', 'https://www.manchestermarathon.co.uk'],
  ['londres-2027', 'Maratón de Londres (24 y 25 de abril)', 'Londres', 'uk', '2027-04-24', [M], 'sorteo', '', 'https://www.londonmarathonevents.co.uk/london-marathon/ballot'],
  ['granada-2027', 'Media Maratón de Granada', 'Granada', 'esp', '2027-04-24', [H], '', '', 'https://mediamaraton.granada.org', 1],
  ['madrid-2027', 'Maratón de Madrid', 'Madrid', 'esp', '2027-04-25', [M], 'si', '2027-04-11', 'https://rocknrollmadridrun.com/'],
  ['madrid-rnr-media-2027', 'Media Maratón Rock ’n’ Roll Madrid', 'Madrid', 'esp', '2027-04-25', [H], 'si', '2027-04-11', 'https://rocknrollmadridrun.com/'],
  ['mediterrani-2027', 'Marató del Mediterrani', 'Castelldefels (Barcelona)', 'cat', '2027-04-25', [H, K10, K5], '', '', 'https://www.zonavipevents.com/marato-del-mediterrani/'],
  ['vias-verdes-2027', 'Maratón Vías Verdes Girona', 'Girona', 'cat', '2027-04-25', [M, 30000, H, K10], '', '', 'https://maratonviasverdes.com/es/inscripciones/girona'],
  ['santander-2027', 'Media Maratón de Santander', 'Santander', 'esp', '2027-05-02', [H, K10, K5], '', '', 'https://mediamaratonsantander.com/'],
  ['praga-2027', 'Maratón de Praga', 'Praga', 'eur', '2027-05-02', [M], 'no', '', 'https://www.runczech.com/en/events/vodafone-prague-marathon-2027'],
  ['copenhague-2027', 'Maratón de Copenhague', 'Copenhague', 'eur', '2027-05-09', [M], '', '', 'https://copenhagenmarathon.dk/en/'],
  ['vitoria-2027', 'Maratón Martín Fiz', 'Vitoria-Gasteiz', 'esp', '2027-05-16', [M, H, K10, K5], '', '', 'https://www.maratonmartinfiz.com/'],
  ['hackney-2027', 'Hackney Half', 'Londres', 'uk', '2027-05-16', [H], 'no', '', 'https://www.hackneymoves.com/2027'],
  ['goteborg-2027', 'Göteborgsvarvet', 'Gotemburgo', 'eur', '2027-05-22', [H], 'espera', '', 'https://www.goteborgsvarvet.se/en/waiting-list'],
  ['manchester-media-2027', 'Great Manchester Run Half', 'Mánchester', 'uk', '2027-05-23', [H], 'si', '', 'https://www.letsdothis.com/gb/e/aj-bell-great-manchester-run-2027-248323'],
  ['edimburgo-2027', 'Maratón de Edimburgo', 'Edimburgo', 'uk', '2027-05-30', [M], 'si', '2027-01-31', 'https://findarace.com/events/edinburgh-marathon-festival-marathon'],
  ['big-half-2027', 'The Big Half', 'Londres', 'uk', '2027-09-05', [H], 'si', '', 'https://www.letsdothis.com/gb/e/2027-big-half-229483'],
  ['great-north-2027', 'Great North Run', 'Newcastle', 'uk', '2027-09-12', [H], 'pronto', '2027-01-04', 'https://greatrun.org'],
  ['copenhague-media-2027', 'Media Maratón de Copenhague', 'Copenhague', 'eur', '2027-09-19', [H], 'sorteo', '', 'https://cphhalf.dk/en/'],
  ['berlin-2027', 'Maratón de Berlín', 'Berlín', 'eur', '2027-09-26', [M], 'sorteo', '', 'https://www.generali-berlin-marathon.com/en/'],
  ['donosti-octubre-2027', 'Media Maratón de San Sebastián (octubre)', 'Donostia', 'esp', '2027-10-03', [H], 'si', '2027-09-07', 'https://www.rockthesport.com/es/evento/-medio-maraton-san-sebastian-rural-kutxa-2027'],
  ['cardiff-2027', 'Cardiff Half Marathon', 'Cardiff', 'uk', '2027-10-03', [H], 'sorteo', '', 'https://www.letsdothis.com/gb/e/2027-cardiff-half-marathon-254830'],
  ['lisboa-2027', 'Maratón de Lisboa', 'Lisboa', 'eur', '2027-10-09', [M], '', '', 'https://maratonaclubedeportugal.com/en'],
  ['royal-parks-2027', 'Royal Parks Half', 'Londres', 'uk', '2027-10-10', [H], 'pronto', '', 'https://royalparkshalf.com'],
  ['bilbao-night-2027', 'Bilbao Night Running Fest', 'Bilbao', 'esp', '2027-10-16', [H], 'si', '2027-09-15', 'https://www.finishers.com/es/evento/bilbao-night-running-fest'],
  ['palma-2027', 'Palma Marathon', 'Palma (Mallorca)', 'esp', '2027-10-17', [M, H, K10], 'si', '2027-10-03', 'https://www.palmademallorcamarathon.com/'],
  ['valencia-media-2027', 'Medio Maratón de Valencia', 'Valencia', 'esp', '2027-10-24', [H], 'espera', '', 'https://www.valenciaciudaddelrunning.com/medio/medio-maraton/'],
  ['venecia-2027', 'Maratón de Venecia', 'Venecia', 'eur', '2027-10-24', [M], '', '', 'https://www.venicemarathon.it/'],
  ['amsterdam-2027', 'Maratón de Ámsterdam', 'Ámsterdam', 'eur', '2027-10-31', [M], 'si', '', 'https://tcsamsterdammarathon.eu/'],
  ['francfort-2027', 'Maratón de Fráncfort', 'Fráncfort', 'eur', '2027-10-31', [M], '', '', 'https://www.frankfurt-marathon.com/en/'],
  ['oporto-2027', 'Maratón de Oporto', 'Oporto', 'eur', '2027-11-07', [M], '', '', 'https://www.maratonadoporto.com/'],
  ['malaga-2027', 'Maratón de Málaga', 'Málaga', 'esp', '2027-11-07', [M], '', '', 'https://www.generalimaratonmalaga.com', 1],
  ['behobia-2027', 'Behobia-San Sebastián', 'Irun a Donostia', 'esp', '2027-11-14', [20000], 'pronto', '', 'https://www.behobia-sansebastian.com'],
  ['florencia-2027', 'Maratón de Florencia', 'Florencia', 'eur', '2027-11-28', [M], '', '', 'https://www.firenzemarathon.it/'],
  ['donosti-2027', 'Maratón de San Sebastián', 'Donostia', 'esp', '2027-11-28', [M], '', '', 'https://www.finishers.com/en/event/marathon-de-san-sebastian', 1],
  ['sevilla-media-2027', 'Medio Maratón de Sevilla', 'Sevilla', 'esp', '2027-11-28', [H], '', '', 'https://www.mediomaratondesevilla.es/'],
  ['valencia-2027', 'Maratón de Valencia', 'Valencia', 'esp', '2027-12-05', [M], 'sorteo', '', 'https://www.valenciaciudaddelrunning.com/maraton/maraton/']
].map(([id, name, city, zona, date, d, ins, lim, url, est]) => ({ id, name, city, zona, date, d, ins, lim, url, est: !!est }));

const SINFECHA = ['Cursa de Bombers', 'Cursa de la Mercè', 'Jean Bouin', 'Cursa El Corte Inglés'];
const ZONAS = [['', 'Todas'], ['cat', 'Cataluña'], ['esp', 'Resto de España'], ['eur', 'Europa'], ['uk', 'Reino Unido']];
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const tag = m => m === K10 ? '10k' : m === K5 ? '5k' : m === H ? '21k' : m === M ? '42k' : Math.round(m / 1000) + 'k';
// La primera distancia usa el id de la carrera; las demás lo llevan detrás
const clave = (r, m) => m === r.d[0] ? r.id : r.id + '-' + tag(m);
function ficha(k) { for (const r of LISTA) for (const m of r.d) if (clave(r, m) === k) return { id: k, name: r.name, date: r.date, m, base: r }; return null; }
const clase = m => m > 25000 ? 'M' : m > 15000 ? 'H' : m > 7000 ? '10' : '5';

function inscripcion(r, hoy) {
  const paso = r.lim && r.lim < hoy;
  if (r.ins === 'si') return paso ? { t: 'cerrada', ok: false } : { t: 'abierta', lim: r.lim, ok: true };
  if (r.ins === 'pronto') return paso ? { t: 'mira', ok: false } : { t: 'pronto', lim: r.lim, ok: false };
  return { t: { no: 'agotada', espera: 'espera', sorteo: 'sorteo' }[r.ins] || 'mira', ok: false };
}
/* f: { q, dist: '5'|'10'|'H'|'M'|'', zona, mes: 'AAAA-MM'|'', abierta } */
function buscar(f, hoy) {
  const q = norm(f.q).split(/\s+/).filter(Boolean);
  return LISTA.filter(r => r.date >= hoy).map(r => ({ r, d: f.dist ? r.d.filter(m => clase(m) === f.dist) : r.d }))
    .filter(({ r, d }) => d.length && (!f.zona || r.zona === f.zona) && (!f.mes || r.date.slice(0, 7) === f.mes) && (!f.abierta || inscripcion(r, hoy).ok) && q.every(w => norm(r.name + ' ' + r.city).includes(w)))
    .sort((a, b) => a.r.date < b.r.date ? -1 : a.r.date > b.r.date ? 1 : 0);
}

/* ---------- ¿llego? ---------- */
const FONDO = { M: [28, 22], H: [15, 12], 10: [7, 5], 5: [4, 3] };
/* largo: tirada más larga antes de la carrera; pico: km de la semana más cargada */
function nivel(m, largo, pico) {
  const c = clase(m), [ok, min] = FONDO[c];
  if (largo < min || (c === 'M' && pico < 30)) return 0;                                  // no da tiempo a prepararla
  return largo < ok || (c === 'M' && pico < 45) ? 1 : 2;                                  // justo, con margen
}
/* ---------- tiempos posibles ----------
   Parte de lo que la persona correría hoy. En un ciclo se cuenta con mejorar como mucho un 3 %.
   En media y maratón se añade tiempo si falta fondo: las fórmulas salen optimistas (Vickers y Vertosick, 2016). */
function metas(o) {
  const c = clase(o.m), g = o.semanas < 2 ? 0 : Math.min(0.03, o.semanas * 0.004), falta = 1 - Math.min(1, o.largo / FONDO[c][0]);
  const pen = c === 'M' ? 0.02 + 0.1 * falta + (o.pico < 45 ? 0.03 : o.pico < 65 ? 0.015 : 0) : c === 'H' ? 0.08 * falta : 0;
  const paso = c === 'M' ? 30 : c === 'H' ? 10 : 5, r = s => Math.round(s / paso) * paso, base = o.hoy * (1 + pen);
  const l = [{ k: 'seguro', s: r(base * 1.02) }, { k: 'realista', s: r(base * (1 - g / 2)) }];
  if (g && nivel(o.m, o.largo, o.pico)) l.push({ k: 'ambicioso', s: r(base * (1 - g)) });
  return l.filter((x, i) => !i || x.s < l[i - 1].s);
}
const api = { REVISADO, LISTA, ZONAS, SINFECHA, clave, ficha, clase, inscripcion, buscar, nivel, metas, FONDO };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Carreras = api;
})(typeof self !== 'undefined' ? self : this);
