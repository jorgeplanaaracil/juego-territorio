// Página de prueba: tú (azul) contra la máquina (rojo)
const $ = (id) => document.getElementById(id);
const espera = (ms) => new Promise((f) => setTimeout(f, ms));
const num = (n) => String(n).replace(".", ",");
const sinMovimiento = matchMedia("(prefers-reduced-motion: reduce)").matches;

let S = null;
let herramienta = null;  // null, "torreon", "grua", "zapadores" o "invisible"
let apuntando = null;    // { x, y, tipo, destinos }
let ocupado = false;
let partida = 0;
let pintado = null;
let finalAvisado = false;
let modeloActual = "clasico";

const SEGUNDOS_TURNO = 15;
let restante = SEGUNDOS_TURNO * 1000;
let relojEnMarcha = false; // el primer turno no cuenta hasta que tocas algo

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

const capa = document.createElement("div");
capa.id = "castillos";
capa.innerHTML = svgCastillos(size, size, `<defs>${DEFINICIONES}</defs><g id="agua"></g><g id="escena"></g><g id="obra"></g>`);
$("tablero").appendChild(capa);

function pintar(opciones = {}) {
  const V = vistaDe(S, 1); // nunca enseña las invisibles de la máquina
  const cambiadas = [];
  let robo = false;
  const cuenta = [0, 0, 0, 0];

  celdas.forEach((el, i) => {
    const x = Math.floor(i / size), y = i % size, c = V.g[x][y];
    cuenta[c]++;
    const impacto = el.classList.contains("impacto");
    el.className = "celda" + (impacto ? " impacto" : "") +
      (apuntando && apuntando.x === x && apuntando.y === y ? " elegida" : "") +
      (apuntando?.destinos.some((d) => d[0] === x && d[1] === y) ? " objetivo" : "");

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
  $("escena").innerHTML = dibujarCastillos(V, { bases: true, ...opciones });

  [["azulTexto", "Azul", 1], ["neutrasTexto", "Libres", 0], ["rojoTexto", "Rojo", 2]].forEach(([id, n, k]) => {
    $(id).innerText = cuenta[k];
    $(id).style.flexGrow = cuenta[k];
    $(id).classList.toggle("vacio", cuenta[k] === 0);
    $(id).setAttribute("aria-label", `${n}: ${cuenta[k]}`);
  });
  $("turnoTexto").innerText = S.fin ? "Fin" : S.turno === 1 ? "Tu turno" : "Turno de la máquina";
  pintarReloj();
  $("movimientosTexto").innerText = S.fin ? "" : S.turno === 1 ? `${num(S.mov)} mov.` : "";
  if (S.fin && !finalAvisado) {
    finalAvisado = true;
    const esta = partida;
    setTimeout(() => { if (esta === partida) mostrarFinal(cuenta[1], cuenta[2]); }, 900); // deja ver la última jugada
  }
  document.body.className = S.fin ? "" : "turno-" + S.turno;

  const mio = S.turno === 1 && !S.fin && !ocupado;
  const alturas = V.g.flatMap((f, x) => f.map((c, y) => (c === 1 ? V.h[x][y] : 0)));
  const puedeGrua = alturas.includes(2) || (alturas.includes(3) && !S.puenteHecho);
  boton("bTorreon", COSTE.torreon, mio && alturas.includes(1), herramienta === "torreon");
  boton("bConstructor", COSTE.grua, mio && puedeGrua, herramienta === "grua");
  boton("bZapadores", COSTE.zapadores, mio && !S.diag[1], herramienta === "zapadores");
  boton("bInvisible", COSTE.invisible, mio && S.invisibles < MAX_INVISIBLES, herramienta === "invisible");
  boton("bDado", COSTE.azar, mio && !S.azarUsado, false);
  $("bPasar").disabled = !mio;
}

function boton(id, coste, activo, elegido) {
  $(id).querySelector("small").innerText = num(coste);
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
    if (tipo === "puente") return mover({ t: "puente", x, y, desde, c: COSTE.puente });
    herramienta = null;
    return mover({ t: "zapadores", x: desde[0], y: desde[1], dx: x - desde[0], dy: y - desde[1], c: COSTE.zapadores });
  }

  if (herramienta === "torreon") {
    if (!de("torreon")) return decir("Elige una casilla tuya sin torreón.");
    herramienta = null;
    return mover(de("torreon"));
  }
  if (herramienta === "grua" && !(V.g[x][y] === 1 && V.h[x][y] === 3)) {
    if (!de("grua")) return decir("El constructor va sobre un torreón tuyo.");
    herramienta = null;
    return mover(de("grua"));
  }
  if (herramienta === "invisible") {
    if (!de("invisible")) return decir("Tiene que ser una casilla libre junto a tu castillo.");
    herramienta = null;
    return mover(de("invisible"));
  }
  if (herramienta === "zapadores") {
    const destinos = lista.filter((a) => a.t === "zapadores").map((a) => [x + a.dx, y + a.dy]);
    if (destinos.length === 0) return decir("Desde ahí no pueden avanzar en diagonal. Prueba otra casilla libre junto a tu castillo.");
    apuntando = { x, y, tipo: "zapadores", destinos };
    decir("Elige hacia dónde cavan.");
    return pintar();
  }

  const c = V.g[x][y], h = V.h[x][y];
  if (herramienta === "grua" && c === 1 && h === 3) {
    if (S.puenteHecho) return decir("Solo un puente por turno.");
    if (S.mov < COSTE.puente) return decir("No te quedan movimientos para el puente.");
    const destinos = finalesPuente(V, x, y);
    if (destinos.length === 0) return decir("Desde aquí no hay dónde apoyar un puente.");
    herramienta = null;
    apuntando = { x, y, tipo: "puente", destinos };
    decir("Elige dónde acaba el puente.");
    return pintar();
  }
  const a = de("expandir") || de("conquistar");
  if (a) return mover(a);
  if (c === MURO) return decir("Es agua: solo se cruza con un puente.");
  if (c === 2 && toca(V.g, x, y, 1)) return decir(protegida(V, x, y) ? "Esa parte del castillo rival está protegida." : "Conquistar cuesta 2 movimientos.");
  decir(c === 1 ? "Ya es tuya. Para mejorarla, elige antes una mecánica." : "No toca tu castillo.");
}

const HECHO = {
  expandir: "", conquistar: "Has abierto brecha.", invisible: "Invisible colocada: solo la ves tú.",
  zapadores: "Zapadores en marcha. Avanzarán al empezar cada turno tuyo.", torreon: "Torreón: esta casilla no se puede conquistar.",
  grua: "Constructor listo. Usa otra vez su botón para tender un puente.", puente: "¡Puente tendido!", azar: "El dado te da esta casilla."
};

async function mover(a) {
  const r = await ejecutar(a);
  if (r.anulada) return;
  decir(r.descubierta ? "¡Ahí había una invisible del rival! Movimiento perdido, pero la has descubierto." : HECHO[a.t]);
  if (!S.fin && S.turno === 1 && S.mov < 1) terminarTurno();
}

// Los zapadores avanzan picando hasta x,y y dejan detrás la doble línea
const MS_AVANCE = 1300;
async function avanzarZapadores(j, d, x, y) {
  const esta = partida;
  const [x1, y1] = centro(d.x, d.y), [x2, y2] = centro(x, y);
  pintar({ ocultarZapador: j });
  const inicio = performance.now();
  let k = 0;
  while (k < 1 && esta === partida) {
    k = Math.min(1, (performance.now() - inicio) / MS_AVANCE);
    const cx = x1 + (x2 - x1) * k, cy = y1 + (y2 - y1) * k;
    const pico = -14 + 26 * Math.sin(k * Math.PI * 8); // cuatro golpes
    $("obra").innerHTML = camino(x1, y1, cx, cy) +
      `<g transform="translate(${cx - 20} ${cy - 20})">${zapador(j, d.dx, d.dy, pico)}</g>`;
    await espera(16);
  }
  $("obra").innerHTML = "";
}

// Pasa el turno; si a quien empieza le avanzan los zapadores, antes se les ve cavar.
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
      await avanzarZapadores(j, d, ...llega);
      if (esta !== partida) return null;
    }
  }
  return pasarTurno(S);
}

async function ejecutar(a) {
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
  if (a.t === "puente" && !r.descubierta && !sinMovimiento) {
    // El levadizo baja y se queda puesto
    ocupado = true;
    pintar({ puenteNuevo: S.puentes.length - 1 });
    await espera(650);
    if (estaPartida !== partida) return { ...r, anulada: true };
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
  if (r.descubierta) decir("Los zapadores de la máquina han chocado con tu invisible.");
  if (!S.fin) await turnoMaquina();
}

// ---------------- TURNO DE LA MÁQUINA ----------------
const CUENTA = {
  expandir: "", conquistar: "La máquina abre brecha en tu castillo.", invisible: "La máquina ha puesto algo que no ves…",
  zapadores: "La máquina envía zapadores.", torreon: "La máquina levanta un torreón.",
  grua: "La máquina prepara un constructor.", puente: "¡La máquina tiende un puente!", azar: "La máquina tira el dado."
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
  if (r.descubierta) decir("Tus zapadores han descubierto una invisible del rival.");
  else if (r.crecida) decir("Tus zapadores avanzan.");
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

// ---------------- FINAL ----------------
// Castillo del ganador con su bandera; en empate, los dos juntos
function castilloFinal(ganador) {
  const fila = ganador ? [ganador, ganador, ganador] : [1, 1, 2, 2];
  const V = {
    g: [fila, fila], h: [fila.map((_, y) => (ganador && y === 1 ? 2 : 1)), fila.map(() => 1)],
    inv: [fila.map(() => 0), fila.map(() => 0)], diag: { 1: null, 2: null }, puentes: [], rastro: []
  };
  const bandera = (x, y, c) => `<g class="izada">${linea(`M${x} ${y}V${y - 36}`, TRAZO[c], 3)}
    <g class="bandera" style="transform-origin: ${x}px ${y - 28}px">${linea(`M${x} ${y - 36}L${x + 25} ${y - 28}L${x} ${y - 20}Z`, TRAZO[c], 2, "#ffd866")}</g></g>`;
  return svgCastillos(2, fila.length, dibujarCastillos(V) +
    (ganador ? bandera(60, 22, ganador) : bandera(40, 32, 1) + bandera(120, 32, 2)));
}

// Levanta el castillo pieza a pieza, dando la vuelta a la muralla, y al final
// iza la bandera. Devuelve cuánto tarda en milisegundos.
function construirCastillo() {
  const dibujo = $("finalDibujo").querySelector("svg");
  if (sinMovimiento) return 0;
  const piezas = [...dibujo.children];
  const primera = piezas.findIndex((p) => p.tagName === "use"); // antes solo hay suelo
  const muralla = piezas.slice(primera).filter((p) => p.tagName !== "g");
  const torres = piezas.slice(primera).filter((p) => p.tagName === "g" && !p.classList.contains("izada"));
  const banderas = piezas.filter((p) => p.classList.contains("izada"));

  const marco = dibujo.getBoundingClientRect();
  const angulo = (p) => {
    const r = p.getBoundingClientRect();
    return Math.atan2(r.top + r.height / 2 - marco.top - marco.height / 2, r.left + r.width / 2 - marco.left - marco.width / 2);
  };
  const orden = muralla.map((p) => [angulo(p), p]).sort((a, b) => a[0] - b[0]).map(([, p]) => p);

  // Se envuelve cada pieza para no pisar su propia posición
  const animar = (p, clase, ms) => {
    const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
    g.setAttribute("class", clase);
    g.style.animationDelay = `${ms}ms`;
    p.replaceWith(g);
    g.appendChild(p);
  };
  let ms = 350;
  orden.forEach((p) => { animar(p, "cae", ms); ms += 75; });
  ms += 120;
  torres.forEach((p) => { animar(p, "cae", ms); ms += 260; });
  banderas.forEach((p) => animar(p, "sube", ms));
  return ms + 500;
}

function mostrarFinal(azul, rojo) {
  const ganador = azul > rojo ? 1 : rojo > azul ? 2 : 0;
  const dif = Math.abs(azul - rojo);
  const casillas = `${dif} ${dif === 1 ? "casilla" : "casillas"}`;
  $("final").className = ["empate", "victoria", "derrota"][ganador];
  $("finalDibujo").innerHTML = castilloFinal(ganador);
  $("finalTitulo").innerText = ["¡Empate!", "¡Has ganado!", "Gana la máquina"][ganador];
  $("finalTexto").innerText = [
    "Los dos castillos han acabado igual de grandes.",
    `Tu castillo tiene ${casillas} más.`,
    `Su castillo tiene ${casillas} más que el tuyo.`
  ][ganador];
  $("finalAzul").innerText = azul;
  $("finalRojo").innerText = rojo;
  $("finalAzul").style.flexGrow = azul;
  $("finalRojo").style.flexGrow = rojo;
  decir(["Empate", "Has ganado", "Gana la máquina"][ganador] + `: ${azul} a ${rojo}.`);
  $("confeti").innerHTML = "";
  $("final").showModal();
  const tarda = construirCastillo();
  const esta = partida;
  setTimeout(() => {
    if (esta === partida) lanzarConfeti(ganador === 1);
  }, tarda);
}

function lanzarConfeti(hay) {
  $("confeti").innerHTML = !hay ? "" : Array(26).fill().map((_, i) =>
    `<i style="left:${(i * 37) % 100}%;background:${["#ffd866", "#6c9df2", "#f28585", "#8fdbe0"][i % 4]};animation-delay:${(i * 83) % 900}ms;animation-duration:${1500 + (i * 131) % 900}ms"></i>`).join("");
}

$("otraVez").addEventListener("click", () => empezar(modeloActual));
$("verTablero").addEventListener("click", () => $("final").close());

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
  modeloActual = modelo;
  finalAvisado = false;
  if ($("final").open) $("final").close();
  S = nuevaPartida(modelo);
  $("agua").innerHTML = dibujarAgua(S.g);
  herramienta = apuntando = pintado = null;
  restante = SEGUNDOS_TURNO * 1000;
  relojEnMarcha = false;
  $("obra").innerHTML = "";
  ocupado = false;
  celdas.forEach((c) => c.classList.remove("ruleta", "impacto"));
  decir("Eres azul. Pulsa junto a tu castillo para ampliarlo o elige una mecánica.");
  pintar();
}

$("bTorreon").addEventListener("click", () => elegir("torreon", "Elige qué casilla tuya quieres reforzar."));
$("bConstructor").addEventListener("click", () => elegir("grua", "Elige un torreón para poner el constructor, o un constructor para tender un puente."));
$("bInvisible").addEventListener("click", () => elegir("invisible", "Elige una casilla libre junto a las tuyas."));
$("bZapadores").addEventListener("click", () => elegir("zapadores", "Elige de dónde salen los zapadores."));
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
// Cada fotograma: 3 filas de 5 casillas y su explicación, dibujado igual que el juego.
// a azul, r rojo, # agua, g invisible, T torreón, C constructor, Z zapadores, y ruleta
const pasoHecho = (x, y, a, b) => ({ x, y, a, b, c: 1 });
function minijuego(filas, extra = {}) {
  const celda = (f) => filas.map((fila) => [...fila].map(f));
  const V = {
    g: celda((c) => ("agTCZ".includes(c) ? 1 : c === "r" ? 2 : c === "#" ? MURO : 0)),
    h: celda((c) => (c === "T" ? 2 : c === "C" ? 3 : 1)),
    inv: celda((c) => (c === "g" ? 1 : 0)),
    diag: { 1: null, 2: null }, puentes: [], rastro: [], ...extra
  };
  filas.forEach((f, x) => { if (f.includes("Z")) V.diag[1] = { x, y: f.indexOf("Z"), dx: -1, dy: 1 }; });
  let dibujo = dibujarAgua(V.g) + dibujarCastillos(V);
  filas.forEach((f, x) => {
    if (f.includes("y")) dibujo += rect(f.indexOf("y") * Z + 2, x * Z + 2, 36, 36, "#ffd866", "#d9a92b", 2, 6);
  });
  return svgCastillos(filas.length, filas[0].length, dibujo);
}

const GUIA = [
  { nombre: "Torreón", coste: `${num(COSTE.torreon)} mov.`, gesto: "Botón Torreón y una casilla tuya", icono: ["T"],
    dato: "Refuerza la casilla: nadie puede conquistarla. Una captura en línea le quita un nivel por turno.",
    pasos: [["Una casilla cualquiera se puede perder", [".....", "aaarr", "....."]], ["Elígela y levanta un torreón", [".....", "aaTrr", "....."]], ["El rival ya no puede con ella", ["...rr", "aaTrr", "...rr"]]] },
  { nombre: "Constructor", coste: `+${num(COSTE.grua)} y ${num(COSTE.puente)} por puente`, gesto: "Botón Constructor y un torreón tuyo", icono: ["C"],
    dato: "Cruza una casilla en línea recta, sea libre, agua o del rival. Un puente por turno. Cae si te conquistan el otro extremo.",
    pasos: [["Solo se puede poner en un torreón", ["a....", "aT#..", "a...."]], ["Usa otra vez el botón y elige destino", ["a....", "aC#..", "a...."]], ["El levadizo baja y ganas el otro lado", ["a....", "aC#a.", "a...."], { puentes: [pasoHecho(1, 1, 1, 3)] }]] },
  { nombre: "Zapadores", coste: `${num(COSTE.zapadores)} mov.`, gesto: "Botón Zapadores, casilla y dirección", icono: ["Z"],
    dato: "Avanzan gratis al empezar cada turno tuyo, hasta que choquen o te conquisten su casilla. Un grupo activo por jugador.",
    pasos: [["Elige de dónde salen y hacia dónde", [".....", ".....", "aZ..."]], ["Siguiente turno: cavan una casilla", [".....", "..Z..", "aa..."], { rastro: [pasoHecho(2, 1, 1, 2)] }], ["Y otra más, sin gastar nada", ["...Z.", "..a..", "aa..."], { rastro: [pasoHecho(2, 1, 1, 2), pasoHecho(1, 2, 0, 3)] }]] },
  { nombre: "Invisible", coste: `${num(COSTE.invisible)} mov.`, gesto: "Botón Invisible y una casilla libre", icono: ["g"],
    dato: `Solo la ves tú. Máximo ${MAX_INVISIBLES} por turno. Se descubre si chocan con ella, si captura o si la subes a torreón.`,
    pasos: [["Colócala junto a tu castillo", ["a....", "aa.rr", "a...r"]], ["Tú la ves así", ["a....", "aagrr", "a...r"]], ["El rival ve tu castillo sin ella", ["a....", "aa.rr", "a...r"]], ["Si intenta ocuparla, pierde el movimiento", ["a....", "aaarr", "a...r"]]] },
  { nombre: "Dado", coste: `${num(COSTE.azar)} mov.`, gesto: "Botón Dado", icono: null,
    dato: "Te da una casilla libre al azar, esté donde esté. Una vez por turno.",
    pasos: [["La ruleta empieza a saltar…", ["a..y.", "a...r", "a..rr"]], ["…de casilla en casilla…", ["a....", "ay..r", "a..rr"]], ["…y se para donde quiere", ["a..a.", "a...r", "a..rr"]]] }
];

const DADO = `<svg viewBox="0 0 40 40" aria-hidden="true">${rect(3, 3, 34, 34, "#fff", "#33384a", 2, 7)}${
  [[12, 12], [28, 12], [20, 20], [12, 28], [28, 28]].map(([x, y]) => circulo(x, y, 3, "#33384a", "none", 0)).join("")}</svg>`;

[["bTorreon", ["T"]], ["bConstructor", ["C"]], ["bZapadores", ["Z"]], ["bInvisible", ["g"]]].forEach(([id, filas]) => {
  $(id).querySelector(".dibujo").innerHTML = minijuego(filas);
});
$("bDado").querySelector(".dibujo").innerHTML = DADO;

GUIA.forEach((m) => {
  const t = document.createElement("article");
  t.className = "tarjeta";
  t.innerHTML = `<header><div class="icono">${m.icono ? minijuego(m.icono) : DADO}</div>
      <div><h3>${m.nombre}</h3><p class="gesto">${m.gesto}</p></div><span class="coste">${m.coste}</span></header>
    <div class="mini"></div>
    <p class="paso"></p><div class="puntos" aria-hidden="true">${"<i></i>".repeat(m.pasos.length)}</div><p class="dato">${m.dato}</p>`;
  $("tarjetas").appendChild(t);
  m.tarjeta = t;
});

function pintarPaso(m, n) {
  const [texto, filas, extra] = m.pasos[n];
  m.tarjeta.querySelector(".paso").innerText = texto;
  m.tarjeta.querySelectorAll(".puntos i").forEach((p, i) => p.classList.toggle("activo", i === n));
  m.tarjeta.querySelector(".mini").innerHTML = minijuego(filas, extra);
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
