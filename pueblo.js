// ==================== TU PUEBLO: VECINOS, RANGOS Y PARTIDAS CLASIFICATORIAS ====================
// Ganar una clasificatoria trae vecinos y perderla los quita, con las cuentas del ajedrez: contra un
// rival con más vecinos se gana más y se pierde menos. De momento el rival es siempre la máquina y
// todo se guarda en este navegador.
const RANGOS = [
  { nombre: "Aldea", vecinos: 0, trae: "Conquistar y agua", muralla: ["a"] },
  { nombre: "Torre", vecinos: 50, trae: "Torreón y puente", mecanicas: ["torreon", "puente"], muralla: ["Taa"] },
  { nombre: "Villa", vecinos: 150, trae: "Cimas y colono", mecanicas: ["colono"], cimas: true, muralla: ["Taa", "aaa"] },
  { nombre: "Fortaleza", vecinos: 300, trae: "Partidas de 3 y 4 y mapa 15×15", mapas: true, muralla: ["TaaT", "aaaa", "aaaa"] },
  { nombre: "Castillo", vecinos: 500, trae: "Bosques y niebla", mecanicas: ["niebla"], bosques: true, muralla: ["TaaaaT", "aaaaaa", "aaaaaa"] },
  { nombre: "Ciudadela", vecinos: 750, trae: "Zapadores", mecanicas: ["zapadores"], muralla: ["TaaaaT", "aaaaaa", "aaaaaa", "TaaaaT"] },
  { nombre: "Reino", vecinos: 1000, trae: "Caballo de Troya", mecanicas: ["caballo"], muralla: ["TaaaaaT", "aaaaaaa", "aaaaaaa", "TaaaaaT"] }
];
const VECINOS_POR_CASA = 50;

// Lo que se gana y se pierde contra alguien con los mismos vecinos. Al principio se gana más de lo que se pierde
const EN_JUEGO = [[150, 25, 0], [500, 24, 8], [1000, 20, 12], [Infinity, 16, 16]];
// La máquina que te toca, según tus vecinos, y los que se le suponen a ella
const MAQUINAS = [[200, "facil", 100], [500, "normal", 300], [Infinity, "dificil", 700]];

const rangoDe = (vecinos) => RANGOS.findLastIndex((r) => vecinos >= r.vecinos);

let pueblo = { vecinos: 0, rango: 0, jugadas: 0, ganadas: 0, cuantos: 2, grande: false };
try { pueblo = { ...pueblo, ...JSON.parse(localStorage.getItem("territorio-pueblo")) }; } catch { /* sin guardar */ }
let guardada = null; // clasificatoria a medias
try { guardada = JSON.parse(localStorage.getItem("territorio-clasificatoria")); } catch { /* sin guardar */ }
let resultado = null; // de la última clasificatoria: { antes, rangoAntes }

const anotar = (clave, valor) => {
  try { valor === null ? localStorage.removeItem(clave) : localStorage.setItem(clave, JSON.stringify(valor)); } catch { /* sin guardar */ }
};

// Para probar los rangos sin jugar: ?vecinos=480
const vecinosPedidos = new URLSearchParams(location.search).get("vecinos");
if (/^\d{1,5}$/.test(vecinosPedidos || "")) {
  pueblo = { ...pueblo, vecinos: +vecinosPedidos, rango: rangoDe(+vecinosPedidos) };
  guardada = null;
  anotar("territorio-pueblo", pueblo);
  anotar("territorio-clasificatoria", null);
  history.replaceState(null, "", location.pathname);
}

// ---------------- CUENTAS ----------------
// Vecinos que cambian contra un rival; logro: 1 ganar, 0,5 empatar, 0 perder
function cambio(vecinos, rival, logro) {
  const [, gana, pierde] = EN_JUEGO.find(([hasta]) => vecinos < hasta);
  const esperado = 1 / (1 + 10 ** ((rival - vecinos) / 400));
  return 2 * (logro >= esperado ? gana : pierde) * (logro - esperado);
}

// Con varios rivales es un duelo contra cada uno, y se hace la media. Nunca se baja del rango alcanzado
function vecinosTras(logros, rivales) {
  const media = logros.reduce((s, l, i) => s + cambio(pueblo.vecinos, rivales[i], l), 0) / logros.length;
  const justo = logros.every((l) => l === 1) ? Math.max(1, Math.round(media)) : Math.round(media);
  return Math.max(RANGOS[pueblo.rango].vecinos, pueblo.vecinos + justo);
}

function terminarClasificatoria(logros, rivales) {
  resultado = { antes: pueblo.vecinos, rangoAntes: pueblo.rango };
  pueblo.vecinos = vecinosTras(logros, rivales);
  pueblo.rango = Math.max(pueblo.rango, rangoDe(pueblo.vecinos));
  pueblo.jugadas++;
  if (logros.every((l) => l === 1)) pueblo.ganadas++;
  guardada = null;
  anotar("territorio-pueblo", pueblo);
  anotar("territorio-clasificatoria", null);
}

// ---------------- PARTIDA ----------------
const maquinaDe = (vecinos) => MAQUINAS.find(([hasta]) => vecinos < hasta);
const conMapas = () => RANGOS.slice(0, pueblo.rango + 1).some((r) => r.mapas);
const cuantosJuegan = () => (conMapas() ? pueblo.cuantos : 2);

function nuevaClasificatoria() {
  const tengo = RANGOS.slice(0, pueblo.rango + 1);
  const cuantos = cuantosJuegan();
  const [, nivelMaquina, suyos] = maquinaDe(pueblo.vecinos);
  const nueva = nuevaPartida("muros", true, tengo.some((r) => r.cimas), conMapas() && pueblo.grande ? LADO_GRANDE : 10, tengo.some((r) => r.bosques), cuantos);
  const orden = bandos(nueva);
  return {
    ...nueva, segundos: 30, permitidas: tengo.flatMap((r) => r.mecanicas || []),
    turno: orden[azar(orden.length)], // empezar da ventaja: se sortea
    clasif: { nivel: nivelMaquina, rivales: orden.slice(1).map(() => suyos) }
  };
}

function abrirClasificatoria(estado, sigue) {
  $("guia").open = false;
  modo = "maquina";
  poner(estado, "juego");
  window.pueblo.guardar(S);
  window.scrollTo(0, 0);
  if (S.turno === yo) return sigue && decir("Seguís donde lo dejasteis. Te toca.");
  if (!sigue) decir("Por sorteo, empieza la máquina.");
  ocupado = true;
  pintar();
  turnoMaquina();
}

window.pueblo = {
  // Tras cada jugada: así se puede cerrar la página y seguir luego, pero no repetir una jugada mala
  guardar(estado) {
    if (!estado.clasif) return;
    if (!estado.fin) {
      guardada = copiar(estado);
      return anotar("territorio-clasificatoria", guardada);
    }
    if (!guardada) return; // ya se ha contado
    const suma = (j) => estado.g.flat().filter((c) => c === j).length;
    const logros = bandos(estado).slice(1).map((j) => (Math.sign(suma(1) - suma(j)) + 1) / 2);
    terminarClasificatoria(logros, estado.clasif.rivales);
  },

  empezar() { abrirClasificatoria(nuevaClasificatoria(), false); },

  pintar() {
    pintarTarjeta($("miPueblo"));
    pintarCamino();
    pintarPrevia();
    $("btnClasif").querySelector("span").innerText = guardada ? "Seguir la partida" : "Clasificatoria";
  },

  // En la ventana del final: los vecinos que llegan o se van, y lo que se desbloquea
  pintarFinal() {
    const caja = $("finalVecinos");
    caja.hidden = !S.clasif || !resultado;
    $("otraVez").innerText = S.clasif ? "Otra clasificatoria" : "Jugar otra vez";
    if (caja.hidden) return;
    const dif = pueblo.vecinos - resultado.antes;
    const casas = casasDe(pueblo.vecinos) - casasDe(resultado.antes);
    const sube = pueblo.rango > resultado.rangoAntes;
    const rango = RANGOS[pueblo.rango];
    const texto = dif > 0 ? `${dif === 1 ? "¡Llega 1 vecino!" : `¡Llegan ${dif} vecinos!`}` : dif < 0 ? `Se ${dif === -1 ? "va 1 vecino" : `van ${-dif} vecinos`}` : "No se va ningún vecino";
    caja.innerHTML = `<b class="${dif > 0 ? "llegan" : dif < 0 ? "van" : ""}">${texto}</b>${progreso()}
      ${sube ? `<div class="premio"><i>${castilloDe(pueblo.rango, pueblo.vecinos)}</i><p><b>¡Subes a ${rango.nombre}!</b>Desbloqueas: ${rango.trae}</p></div>`
        : casas > 0 ? `<div class="premio"><i>${castilloDe(pueblo.rango, pueblo.vecinos)}</i><p><b>¡Casa nueva!</b>Ya tienes ${casasDe(pueblo.vecinos)}</p></div>` : ""}`;
  }
};

// ---------------- DIBUJOS ----------------
const casasDe = (vecinos) => Math.floor(vecinos / VECINOS_POR_CASA);

function castilloDe(rango, vecinos) {
  const filas = RANGOS[rango].muralla;
  const sitios = filas.flatMap((f, x) => [...f].flatMap((c, y) => (c === "a" ? [{ x, y, c: 1 }] : [])));
  const V = {
    g: filas.map((f) => [...f].map(() => 1)), h: filas.map((f) => [...f].map((c) => (c === "T" ? 2 : 1))),
    cimas: [], bosques: [], niebla: {}, diag: {}, caballos: {}, puentes: [], rastro: [], aldeas: sitios.slice(0, casasDe(vecinos))
  };
  const alto = filas.length * Z, ancho = filas[0].length * Z;
  return `<svg viewBox="-6 -8 ${ancho + 12} ${alto + 16}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><defs>${DEFINICIONES}</defs>${dibujarCastillos(V)}${
    rango === RANGOS.length - 1 ? `<g transform="translate(20 20) scale(0.95)">${corona(1)}</g>` : ""}</svg>`;
}

const enVecinos = (n) => `${n} ${n === 1 ? "vecino" : "vecinos"}`;
function progreso() {
  const { vecinos, rango } = pueblo;
  const siguiente = RANGOS[rango + 1];
  const parte = siguiente ? (vecinos - RANGOS[rango].vecinos) / (siguiente.vecinos - RANGOS[rango].vecinos) : 1;
  return `<div class="progreso"><i style="width:${Math.round(100 * parte)}%"></i></div><small>${
    siguiente ? `${enVecinos(vecinos)}. Faltan ${siguiente.vecinos - vecinos} para ${siguiente.nombre}` : enVecinos(vecinos)}</small>`;
}

function pintarTarjeta(t) {
  const { vecinos, rango } = pueblo;
  const siguiente = RANGOS[rango + 1];
  t.innerHTML = `<span class="castillo">${castilloDe(rango, vecinos)}</span>
    <span class="datos"><span><b>${RANGOS[rango].nombre}</b><small>${siguiente ? `Faltan ${siguiente.vecinos - vecinos} para ${siguiente.nombre}` : "Has llegado a lo más alto"}</small></span>
    <span class="cifra"><b>${vecinos}</b><small>${vecinos === 1 ? "vecino" : "vecinos"}</small></span></span>
    <span class="progreso"><i style="width:${Math.round(100 * (siguiente ? (vecinos - RANGOS[rango].vecinos) / (siguiente.vecinos - RANGOS[rango].vecinos) : 1))}%"></i></span>`;
}

function pintarCamino() {
  $("rangos").innerHTML = RANGOS.map((r, i) => `<li class="${i === pueblo.rango ? "actual" : i > pueblo.rango ? "cerrado" : ""}">
    <i>${castilloDe(i, i === pueblo.rango ? pueblo.vecinos : r.vecinos)}</i><div><b>${r.nombre}</b><span>${r.trae}</span></div><em>${r.vecinos}</em></li>`).reverse().join("");
  $("caminoNota").innerText = `${pueblo.jugadas === 1 ? "1 clasificatoria" : `${pueblo.jugadas} clasificatorias`}, ${pueblo.ganadas === 1 ? "1 ganada" : `${pueblo.ganadas} ganadas`}. Del rango al que llegas ya no bajas.`;
}

// Antes de empezar: contra quién, qué te juegas y qué mapa
function pintarPrevia() {
  const rivales = guardada ? guardada.clasif.rivales : Array(cuantosJuegan() - 1).fill(maquinaDe(pueblo.vecinos)[2]);
  const si = vecinosTras(rivales.map(() => 1), rivales) - pueblo.vecinos;
  const no = pueblo.vecinos - vecinosTras(rivales.map(() => 0), rivales);
  $("clasifTitulo").innerText = guardada ? "Partida a medias" : "Clasificatoria";
  $("clasifRival").innerHTML = `<b>${rivales.length === 1 ? "La máquina" : `${rivales.length} máquinas`}</b><span>${enVecinos(rivales[0])}${rivales.length > 1 ? " cada una" : ""}</span>`;
  $("apuesta").innerHTML = `<span>Si ganas<b class="llegan">+${si}</b></span><span>Si pierdes<b class="van">${no > 0 ? `−${no}` : "0"}</b></span>`;
  $("clasifOpciones").hidden = Boolean(guardada);
  $("clasifJugadores").querySelector("span").innerText = `${cuantosJuegan()} jugadores`;
  $("clasifMapa").querySelector("span").innerText = cuantosJuegan() === 3 ? "Mapa isla" : cuantosJuegan() === 4 ? "Mapa 13×13" : `Mapa ${conMapas() && pueblo.grande ? "15×15" : "10×10"}`;
  $("clasifJugadores").disabled = !conMapas();
  $("clasifMapa").disabled = !conMapas() || cuantosJuegan() > 2;
  $("clasifNota").innerText = guardada ? "Puedes seguir donde la dejaste. Abandonarla cuenta como perderla."
    : conMapas() ? "Juegas con todo lo que has desbloqueado" : "Más jugadores y el mapa grande, al llegar a Fortaleza";
  $("btnJugarClasif").innerText = guardada ? "Seguir la partida" : "Empezar partida";
  $("btnAbandonar").hidden = !guardada;
  $("btnAbandonar").innerText = no > 0 ? `Abandonar y perder ${enVecinos(no)}` : "Abandonar la partida";
}

// ---------------- BOTONES ----------------
$("btnClasif").addEventListener("click", () => irA("clasif"));
$("btnLibre").addEventListener("click", () => irA("libre"));
$("miPueblo").addEventListener("click", () => irA("camino"));
$("btnJugarClasif").addEventListener("click", () => (guardada ? abrirClasificatoria(copiar(guardada), true) : window.pueblo.empezar()));
$("btnAbandonar").addEventListener("click", () => {
  const { rivales } = guardada.clasif;
  terminarClasificatoria(rivales.map(() => 0), rivales);
  pintarSala();
});
$("clasifJugadores").addEventListener("click", () => {
  pueblo.cuantos = { 2: 3, 3: 4, 4: 2 }[pueblo.cuantos];
  anotar("territorio-pueblo", pueblo);
  pintarSala();
});
$("clasifMapa").addEventListener("click", () => {
  pueblo.grande = !pueblo.grande;
  anotar("territorio-pueblo", pueblo);
  pintarSala();
});
// Una mecánica sin desbloquear dice cuándo llega
$("mecanicas").addEventListener("click", (e) => {
  const b = e.target.closest(".cerrada");
  if (!b) return;
  e.stopPropagation();
  const r = RANGOS.find((x) => x.mecanicas?.includes(b.id.slice(1).toLowerCase()));
  decir(`Se desbloquea al llegar a ${r.nombre}, con ${r.vecinos} vecinos.`);
}, true);

pintarSala();
