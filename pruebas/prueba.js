// Página de prueba: tú (azul) contra la máquina (rojo)
const $ = (id) => document.getElementById(id);
const espera = (ms) => new Promise((f) => setTimeout(f, ms));
const num = (n) => String(n).replace(".", ",");
const sinMovimiento = matchMedia("(prefers-reduced-motion: reduce)").matches;

let S = null;
let herramienta = null;  // null, "invisible" o "diagonal"
let apuntando = null;    // { x, y, tipo, destinos }
let ocupado = false;
let partida = 0;
let pintado = null;

const SEGUNDOS_TURNO = 15;
let restante = SEGUNDOS_TURNO * 1000;
let relojEnMarcha = false; // el primer turno no cuenta hasta que tocas algo

// ---------------- DIBUJOS ----------------
const TRAZO = { 1: "#0a1f47", 2: "#4a0c0c" };
const CLARO = { 1: "#6c9df2", 2: "#f28585" };
const OSCURO = { 1: "#4576cf", 2: "#cf5e5e" };
const PALIDO = { 1: "#dbe7fd", 2: "#fde0e0" };
const PIEDRA = "#6b7080";
const svg = (dentroSvg) => `<svg viewBox="0 0 40 40" aria-hidden="true">${dentroSvg}</svg>`;

// Muralla: torre vista desde arriba, con las almenas alrededor
function torre(j) {
  const almenas = [[1, -3], [15.5, -3], [30, -3], [1, 12], [30, 12], [1, 27], [15.5, 27], [30, 27]];
  return `<g stroke="${TRAZO[j]}" stroke-width="1.5">
    <rect x="1" y="-3" width="38" height="39" rx="3" fill="${OSCURO[j]}" stroke-width="2"/>
    ${almenas.map(([x, y]) => `<rect x="${x}" y="${y}" width="9" height="9" rx="1.5" fill="${CLARO[j]}"/>`).join("")}
    <rect x="8" y="4" width="24" height="25" rx="2" fill="${PALIDO[j]}"/></g>`;
}

// Catapulta de cuchara vista desde arriba. giro: 0 arriba, 90 derecha...
function catapulta(j, giro) {
  return `<g transform="rotate(${giro} 20 17)" stroke="${TRAZO[j]}" stroke-linecap="round">
    <path d="M20 33V10" stroke-width="8.4"/>
    <path d="M20 33V10" stroke="${CLARO[j]}" stroke-width="5.4"/>
    <rect x="12" y="24" width="16" height="5.5" rx="2.5" fill="${OSCURO[j]}" stroke-width="1.6"/>
    <circle cx="20" cy="4" r="10.5" fill="${CLARO[j]}" stroke-width="2.2"/>
    <circle cx="20" cy="4" r="6.4" fill="${OSCURO[j]}" stroke-width="1.6"/>
    <circle cx="20" cy="4" r="3.9" fill="${PIEDRA}" stroke-width="1.3"/></g>`;
}

// Ballesta con remates: apunta hacia arriba y se gira hacia la diagonal
function ballesta(j, dx, dy) {
  const giro = dx < 0 ? (dy > 0 ? 45 : -45) : (dy > 0 ? 135 : -135);
  const brazo = (d, ancho) =>
    `<path d="${d}" stroke-width="${ancho + 3}"/><path d="${d}" stroke="${CLARO[j]}" stroke-width="${ancho}"/>`;
  return `<g transform="rotate(${giro} 20 20) translate(20 20) scale(1.28) translate(-20 -20)" fill="none"
      stroke="${TRAZO[j]}" stroke-linecap="round" stroke-linejoin="round">
    <path d="M5 20L20 29L35 20" stroke-width="1.8"/>
    ${brazo("M20 36V8", 5.4)}
    ${brazo("M5 19L20 9L35 19", 4.6)}
    <circle cx="5" cy="20" r="4.2" fill="${OSCURO[j]}" stroke-width="1.6"/>
    <circle cx="35" cy="20" r="4.2" fill="${OSCURO[j]}" stroke-width="1.6"/>
    <path d="M20 9V2" stroke-width="2.4"/>
    <circle cx="20" cy="11" r="5" fill="${OSCURO[j]}" stroke-width="1.6"/>
    <circle cx="20" cy="11" r="2.4" fill="${PIEDRA}" stroke-width="1.2"/>
    <path d="M20 -7L26.5 4H13.5Z" fill="${PIEDRA}" stroke-width="1.6"/></g>`;
}

const giros = {}; // hacia dónde mira cada catapulta tras disparar

// ---------------- PINTAR ----------------
const celdas = [];
for (let i = 0; i < size * size; i++) {
  const c = document.createElement("div");
  c.className = "celda";
  c.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    pulsar(Math.floor(i / size), i % size);
  });
  $("tablero").appendChild(c);
  celdas.push(c);
}
$("tablero").addEventListener("animationend", (e) => e.target.classList.remove("impacto"));

function pintar() {
  const V = vistaDe(S, 1); // nunca enseña las invisibles de la máquina
  const cambiadas = [];
  let robo = false;
  const cuenta = [0, 0, 0, 0];

  celdas.forEach((el, i) => {
    const x = Math.floor(i / size), y = i % size, c = V.g[x][y], h = V.h[x][y];
    cuenta[c]++;
    const impacto = el.classList.contains("impacto");
    el.className = "celda" + (c === 1 ? " jugador1" : c === 2 ? " jugador2" : c === MURO ? " muro" : "") +
      (V.inv[x][y] ? " fantasma" : "") + (impacto ? " impacto" : "") +
      (apuntando && apuntando.x === x && apuntando.y === y ? " elegida" : "") +
      (apuntando?.destinos.some((d) => d[0] === x && d[1] === y) ? " objetivo" : "");

    const d = V.diag[c];
    let dibujo = "";
    if (c === 1 || c === 2) {
      if (h >= 2) dibujo += torre(c);
      if (h === 3) dibujo += catapulta(c, giros[i] ?? 45);
      if (d && d.x === x && d.y === y) dibujo += ballesta(c, d.dx, d.dy);
    }
    const nuevo = dibujo ? svg(dibujo) : "";
    if (el.dataset.dibujo !== nuevo) {
      el.dataset.dibujo = nuevo;
      el.innerHTML = nuevo;
    }

    if (pintado && c !== 0 && c !== MURO && pintado[i] !== c) {
      cambiadas.push(el);
      if (pintado[i] !== 0) robo = true;
    }
  });
  if (robo || cambiadas.length > 1) {
    cambiadas.forEach((c) => c.classList.remove("impacto"));
    void $("tablero").offsetWidth;
    cambiadas.forEach((c) => c.classList.add("impacto"));
  }
  pintado = V.g.flat();

  [["azulTexto", "Azul", 1], ["neutrasTexto", "Libres", 0], ["rojoTexto", "Rojo", 2]].forEach(([id, n, k]) => {
    $(id).innerText = cuenta[k];
    $(id).style.flexGrow = cuenta[k];
    $(id).classList.toggle("vacio", cuenta[k] === 0);
    $(id).setAttribute("aria-label", `${n}: ${cuenta[k]}`);
  });
  $("turnoTexto").innerText = S.fin ? "Fin" : S.turno === 1 ? "Tu turno" : "Turno de la máquina";
  pintarReloj();
  $("movimientosTexto").innerText = S.fin ? "" : S.turno === 1 ? `${num(S.mov)} mov.` : "";
  $("ganadorTexto").innerText = !S.fin ? "" : cuenta[1] > cuenta[2] ? "🎉 ¡Has ganado!" : cuenta[2] > cuenta[1] ? "🤖 Gana la máquina" : "🤝 ¡Empate!";
  document.body.className = S.fin ? "" : "turno-" + S.turno;

  const mio = S.turno === 1 && !S.fin && !ocupado;
  boton("bInvisible", "Invisible", COSTE.invisible, mio && S.invisibles < MAX_INVISIBLES, herramienta === "invisible");
  boton("bBallesta", "Ballesta", COSTE.diagonal, mio && !S.diag[1], herramienta === "diagonal");
  boton("bDado", "Dado", COSTE.azar, mio && !S.azarUsado, false);
  $("bPasar").disabled = !mio;
}

function boton(id, nombre, coste, activo, elegido) {
  $(id).innerHTML = `${nombre}<small>${num(coste)}</small>`;
  $(id).disabled = !activo || S.mov < coste;
  $(id).setAttribute("aria-pressed", elegido);
}

const decir = (t) => { $("mensaje").innerText = t; };

// ---------------- TU TURNO ----------------
function pulsar(x, y) {
  if (ocupado || S.fin || S.turno !== 1) return;
  relojEnMarcha = true;
  const V = vistaDe(S, 1);
  const lista = jugadas(V).filter((a) => a.x === x && a.y === y);
  const de = (t) => lista.find((a) => a.t === t);

  if (apuntando) {
    const { tipo, destinos } = apuntando;
    const desde = [apuntando.x, apuntando.y];
    const ok = destinos.some((d) => d[0] === x && d[1] === y);
    apuntando = null;
    if (!ok) {
      decir("Cancelado.");
      return pintar();
    }
    if (tipo === "tiro") return mover({ t: "tiro", x, y, desde, c: COSTE.tiro });
    herramienta = null;
    return mover({ t: "diagonal", x: desde[0], y: desde[1], dx: x - desde[0], dy: y - desde[1], c: COSTE.diagonal });
  }

  if (herramienta === "invisible") {
    if (!de("invisible")) return decir("Tiene que ser una casilla libre junto a las tuyas.");
    herramienta = null;
    return mover(de("invisible"));
  }
  if (herramienta === "diagonal") {
    const destinos = lista.filter((a) => a.t === "diagonal").map((a) => [x + a.dx, y + a.dy]);
    if (destinos.length === 0) return decir("Desde ahí no puede avanzar en diagonal. Prueba otra casilla libre junto a las tuyas.");
    apuntando = { x, y, tipo: "diagonal", destinos };
    decir("Elige hacia dónde apunta la ballesta.");
    return pintar();
  }

  const c = V.g[x][y], h = V.h[x][y];
  if (c === 1 && h === 3) {
    if (S.disparado) return decir("Solo un disparo por turno.");
    if (S.mov < COSTE.tiro) return decir("No te quedan movimientos para disparar.");
    const destinos = objetivosTiro(V, x, y);
    if (destinos.length === 0) return decir("Desde aquí no hay objetivos a dos casillas.");
    apuntando = { x, y, tipo: "tiro", destinos };
    decir("Elige el objetivo.");
    return pintar();
  }
  const a = de("expandir") || de("conquistar") || de("muralla") || de("catapulta");
  if (a) return mover(a);
  if (c === MURO) return;
  if (c === 2 && toca(V.g, x, y, 1)) return decir(protegida(V, x, y) ? "Está protegida." : "Conquistar cuesta 2 movimientos.");
  decir(c === 1 ? "No te quedan movimientos para eso." : "No toca ninguna casilla tuya.");
}

const HECHO = {
  expandir: "", conquistar: "Conquistada.", invisible: "Invisible colocada: solo la ves tú.",
  diagonal: "Ballesta colocada. Avanzará al empezar cada turno tuyo.", muralla: "Muralla: no se puede conquistar.",
  catapulta: "Catapulta lista. Púlsala para apuntar.", tiro: "¡Impacto!", azar: "El dado te da esta casilla."
};

async function mover(a) {
  const r = await ejecutar(a);
  if (r.anulada) return;
  decir(r.descubierta ? "¡Ahí había una invisible del rival! Movimiento perdido, pero la has descubierto." : HECHO[a.t]);
  if (!S.fin && S.turno === 1 && S.mov < 1) terminarTurno();
}

// Hace volar algo de una casilla a otra. alto: cuánto crece a mitad de camino
async function volar(origen, destino, clase, contenido, giro, alto, ms) {
  const lado = origen.offsetWidth * (clase === "piedra" ? 0.5 : 1);
  const margen = (origen.offsetWidth - lado) / 2;
  const el = document.createElement("div");
  el.className = `volando ${clase}`;
  el.innerHTML = contenido;
  el.style.width = el.style.height = `${lado}px`;
  el.style.left = `${origen.offsetLeft + margen}px`;
  el.style.top = `${origen.offsetTop + margen}px`;
  $("tablero").appendChild(el);
  const vx = destino.offsetLeft - origen.offsetLeft, vy = destino.offsetTop - origen.offsetTop;
  const paso = (k, escala) => ({ transform: `translate(${vx * k}px, ${vy * k}px) rotate(${giro}deg) scale(${escala})` });
  el.animate([paso(0, 0.8), paso(0.5, alto), paso(1, 0.8)], { duration: ms, fill: "forwards" });
  await espera(ms);
  el.remove();
}

// La catapulta gira hacia el objetivo y la piedra vuela hasta él
async function lanzarPiedra(a) {
  const [ox, oy] = a.desde;
  giros[ox * size + oy] = a.x < ox ? 0 : a.y > oy ? 90 : a.x > ox ? 180 : 270;
  ocupado = true;
  pintar();
  if (sinMovimiento) return;
  await espera(180);
  await volar(celdas[ox * size + oy], celdas[a.x * size + a.y], "piedra", "", 0, 1.7, 420);
}

const virote = (j) => svg(`<path d="M20 34V10M14 36L20 30L26 36" stroke="${TRAZO[j]}" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M20 0L28 14H12Z" fill="${PIEDRA}" stroke="${TRAZO[j]}" stroke-width="2" stroke-linejoin="round"/>`);

// Pasa el turno; si a quien empieza le avanza la ballesta, antes se ve salir el virote.
// Devuelve null si mientras tanto se ha empezado otra partida.
async function cambiarDeTurno() {
  const esta = partida;
  const j = 3 - S.turno;
  const d = S.diag[j];
  ocupado = true;
  if (d && !sinMovimiento) {
    const previsto = pasarTurno(copiar(S));
    const llega = previsto.crecida || previsto.descubierta;
    if (llega) {
      const giro = d.dx < 0 ? (d.dy > 0 ? 45 : -45) : (d.dy > 0 ? 135 : -135);
      await volar(celdas[d.x * size + d.y], celdas[llega[0] * size + llega[1]], "virote", virote(j), giro, 1.15, 380);
      if (esta !== partida) return null;
    }
  }
  return pasarTurno(S);
}

async function ejecutar(a) {
  if (a.t === "tiro") {
    const antesDeTirar = partida;
    await lanzarPiedra(a);
    if (antesDeTirar !== partida) return { descubierta: null, anulada: true };
    ocupado = S.turno === 2;
  }
  const antes = a.t === "azar" ? vistaDe(S, 1) : null;
  const estaPartida = partida;
  const r = hacer(S, a);
  if (antes && r.caida && !sinMovimiento) {
    ocupado = true;
    const libres = celdas.filter((_, i) => antes.g[Math.floor(i / size)][i % size] === 0);
    for (let k = 0; k < 9; k++) {
      const c = libres[azar(libres.length)];
      c.classList.add("ruleta");
      await espera(70 + k * 14);
      c.classList.remove("ruleta");
      if (estaPartida !== partida) return r;
    }
    ocupado = S.turno === 2;
  }
  pintar();
  return r;
}

async function terminarTurno() {
  herramienta = apuntando = null;
  const r = await cambiarDeTurno();
  if (!r) return;
  pintar();
  if (r.descubierta) decir("La ballesta de la máquina ha chocado con tu invisible.");
  if (!S.fin) await turnoMaquina();
}

// ---------------- TURNO DE LA MÁQUINA ----------------
const CUENTA = {
  expandir: "", conquistar: "La máquina conquista una casilla.", invisible: "La máquina ha puesto algo que no ves…",
  diagonal: "La máquina coloca una ballesta.", muralla: "La máquina levanta una muralla.",
  catapulta: "La máquina prepara una catapulta.", tiro: "¡La máquina dispara!", azar: "La máquina tira el dado."
};

async function turnoMaquina() {
  const esta = partida;
  let plan = [];
  while (!S.fin && S.mov >= 1) {
    await espera(700);
    if (esta !== partida) return;
    if (plan.length === 0) plan = pensarM(S);
    const a = plan.shift();
    if (!a) break;
    // Lo que descubre o rellena una jugada puede cambiar el resto del plan
    const vale = a.t === "azar" || jugadas(vistaDe(S, 2)).some((b) => b.t === a.t && b.x === a.x && b.y === a.y &&
      b.dx === a.dx && b.dy === a.dy && String(b.desde) === String(a.desde));
    if (!vale) {
      plan = [];
      continue;
    }
    const r = await ejecutar(a);
    if (esta !== partida) return;
    decir(r.descubierta ? "La máquina ha chocado con tu invisible y la ha descubierto." : CUENTA[a.t]);
    if (r.descubierta) plan = [];
  }
  if (S.fin) {
    ocupado = false;
    return pintar();
  }
  await espera(500);
  if (esta !== partida) return;
  const r = await cambiarDeTurno();
  if (!r) return;
  ocupado = false;
  restante = SEGUNDOS_TURNO * 1000;
  pintar();
  if (r.descubierta) decir("Tu ballesta ha chocado con una invisible del rival y la ha descubierto.");
  else if (r.crecida) decir("Tu ballesta avanza.");
}

// ---------------- RELOJ ----------------
// Se para con la guía abierta, durante las animaciones o si sales de la página
const esMiMomento = () => S.turno === 1 && !S.fin && !ocupado;

function pintarReloj() {
  const mio = S.turno === 1 && !S.fin;
  const seg = Math.ceil(restante / 1000);
  $("tiempoTexto").innerText = !mio ? "" : $("guia").open && relojEnMarcha ? "⏸" : `${seg} s`;
  $("tiempoTexto").classList.toggle("prisa", mio && seg <= 5);
}

let ultimoTic = performance.now();
setInterval(() => {
  const ahora = performance.now();
  const paso = Math.min(ahora - ultimoTic, 1000);
  ultimoTic = ahora;
  if (relojEnMarcha && esMiMomento() && !document.hidden && !$("guia").open) {
    restante = Math.max(0, restante - paso);
    if (restante === 0) {
      decir("Se acabó el tiempo.");
      terminarTurno();
    }
  }
  pintarReloj();
}, 200);

// ---------------- BOTONES ----------------
function elegir(h, texto) {
  relojEnMarcha = true;
  herramienta = herramienta === h ? null : h;
  apuntando = null;
  decir(herramienta ? texto : "");
  pintar();
}

function empezar(modelo) {
  partida++;
  S = nuevaPartida(modelo);
  herramienta = apuntando = pintado = null;
  Object.keys(giros).forEach((k) => delete giros[k]);
  restante = SEGUNDOS_TURNO * 1000;
  relojEnMarcha = false;
  document.querySelectorAll(".volando").forEach((p) => p.remove());
  ocupado = false;
  celdas.forEach((c) => c.classList.remove("ruleta", "impacto"));
  decir("Eres azul. Pulsa una casilla tuya para levantar una muralla o elige una mecánica.");
  pintar();
}

$("bInvisible").addEventListener("click", () => elegir("invisible", "Elige una casilla libre junto a las tuyas."));
$("bBallesta").addEventListener("click", () => elegir("diagonal", "Elige dónde colocar la ballesta."));
$("bDado").addEventListener("click", () => {
  if (ocupado || S.turno !== 1) return;
  relojEnMarcha = true;
  herramienta = apuntando = null;
  mover({ t: "azar", c: COSTE.azar });
});
$("bPasar").addEventListener("click", () => {
  if (ocupado || S.turno !== 1 || S.fin) return;
  relojEnMarcha = true;
  terminarTurno();
});
$("nClasico").addEventListener("click", () => empezar("clasico"));
$("nMuros").addEventListener("click", () => empezar("muros"));
empezar("clasico");

// ---------------- GUÍA ANIMADA ----------------
// Cada fotograma: 3 filas de 5 casillas y su explicación.
// a azul, r rojo, # muro, g invisible, T muralla, C catapulta, B ballesta, y ruleta,
// o piedra volando, x casilla recién ganada
const GUIA = [
  { nombre: "Muralla", coste: `${num(COSTE.muralla)} mov.`, gesto: "Pulsa una casilla tuya", icono: () => torre(1),
    dato: "Nadie puede conquistarla. Una captura en línea le quita un nivel por turno.",
    pasos: [["Una casilla cualquiera se puede perder", ".....", "aaarr", "....."], ["Púlsala y sube a muralla", ".....", "aaTrr", "....."], ["El rival ya no puede con ella", "...rr", "aaTrr", "...rr"]] },
  { nombre: "Catapulta", coste: `+${num(COSTE.catapulta)} y ${num(COSTE.tiro)} por tiro`, gesto: "Pulsa una muralla tuya", icono: () => torre(1) + catapulta(1, 45),
    dato: "Dispara a dos casillas en línea recta, una vez por turno. No rompe casillas protegidas.",
    pasos: [["Pulsa una muralla para montarla", "a....", "aT#..", "a...."], ["Púlsala otra vez y elige objetivo", "a....", "aC#..", "a...."], ["La piedra salta el muro", "a....", "aCo..", "a...."], ["¡Casilla ganada al otro lado!", "a....", "aC#x.", "a...."]] },
  { nombre: "Invisible", coste: `${num(COSTE.invisible)} mov.`, gesto: "Botón Invisible y una casilla libre", icono: () => "", fantasma: true,
    dato: `Solo la ves tú. Máximo ${MAX_INVISIBLES} por turno. Se descubre si chocan con ella, si captura o si la subes a muralla.`,
    pasos: [["Colócala junto a las tuyas", "a....", "aa.rr", "a...r"], ["Tú la ves así; el rival, libre", "a....", "aagrr", "a...r"], ["Si intenta ocuparla, pierde el movimiento", "a....", "aaxrr", "a...r"]] },
  { nombre: "Ballesta", coste: `${num(COSTE.diagonal)} mov.`, gesto: "Botón Ballesta, casilla y dirección", icono: () => ballesta(1, -1, 1),
    dato: "Avanza gratis al empezar cada turno tuyo, hasta que choque o te conquisten la punta. Una activa por jugador.",
    pasos: [["Colócala y elige hacia dónde apunta", ".....", ".....", "aB..."], ["Siguiente turno: avanza una", ".....", "..B..", "aa..."], ["Y otra más, sin gastar nada", "...B.", "..a..", "aa..."]] },
  { nombre: "Dado", coste: `${num(COSTE.azar)} mov.`, gesto: "Botón Dado",
    icono: () => `<rect x="5" y="2" width="30" height="30" rx="6" fill="#fff" stroke="#33384a" stroke-width="2"/>` +
      [[12, 9], [28, 9], [20, 17], [12, 25], [28, 25]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.8" fill="#33384a"/>`).join(""),
    dato: "Te da una casilla libre al azar, esté donde esté. Una vez por turno.",
    pasos: [["La ruleta empieza a saltar…", "a..y.", "a...r", "a..rr"], ["…de casilla en casilla…", "a....", "ay..r", "a..rr"], ["…y se para donde quiere", "a..x.", "a...r", "a..rr"]] }
];

GUIA.forEach((m) => {
  const t = document.createElement("article");
  t.className = "tarjeta";
  t.innerHTML = `<header><div class="celda jugador1${m.fantasma ? " fantasma" : ""} icono">${svg(m.icono())}</div>
      <div><h3>${m.nombre}</h3><p class="gesto">${m.gesto}</p></div><span class="coste">${m.coste}</span></header>
    <div class="mini" aria-hidden="true">${`<div class="celda"></div>`.repeat(15)}</div>
    <p class="paso"></p><div class="puntos" aria-hidden="true">${"<i></i>".repeat(m.pasos.length)}</div><p class="dato">${m.dato}</p>`;
  $("tarjetas").appendChild(t);
  m.tarjeta = t;
});

function pintarPaso(m, n) {
  const [texto, ...filas] = m.pasos[n];
  m.tarjeta.querySelector(".paso").innerText = texto;
  m.tarjeta.querySelectorAll(".puntos i").forEach((p, i) => p.classList.toggle("activo", i === n));
  [...filas.join("")].forEach((c, i) => {
    const el = m.tarjeta.querySelectorAll(".mini .celda")[i];
    el.className = "celda" + ("agTCBx".includes(c) ? " jugador1" : c === "r" ? " jugador2" : "#o".includes(c) ? " muro" : "") +
      (c === "g" ? " fantasma" : c === "y" ? " ruleta" : c === "x" ? " impacto" : "");
    const dibujo = c === "T" ? torre(1) : c === "C" ? torre(1) + catapulta(1, 90) : c === "B" ? ballesta(1, -1, 1)
      : c === "o" ? `<circle cx="20" cy="14" r="13" fill="${PIEDRA}" stroke="#33384a" stroke-width="2.5"/>` : "";
    el.innerHTML = dibujo ? svg(dibujo) : "";
  });
}

let pasoGuia = 0;
let relojGuia = null;
function moverGuia() {
  GUIA.forEach((m) => pintarPaso(m, sinMovimiento ? m.pasos.length - 1 : pasoGuia % m.pasos.length));
  pasoGuia++;
}
$("guia").addEventListener("toggle", () => {
  clearInterval(relojGuia);
  pintarReloj();
  if (!$("guia").open) return;
  pasoGuia = 0;
  moverGuia();
  if (!sinMovimiento) relojGuia = setInterval(moverGuia, 1700);
  $("guia").scrollIntoView({ behavior: sinMovimiento ? "auto" : "smooth", block: "start" });
});
$("cerrarGuia").addEventListener("click", () => {
  $("guia").open = false;
  window.scrollTo({ top: 0, behavior: sinMovimiento ? "auto" : "smooth" });
});
