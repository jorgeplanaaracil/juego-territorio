// Página de prueba: tú (azul) contra la máquina (rojo)
const $ = (id) => document.getElementById(id);
const espera = (ms) => new Promise((f) => setTimeout(f, ms));
const num = (n) => String(n).replace(".", ",");
const sinMovimiento = matchMedia("(prefers-reduced-motion: reduce)").matches;

let S = null;
let herramienta = null;  // null, "torreon", "grua", "zapadores", "caballo" o "niebla"
let apuntando = null;    // { x, y, tipo, destinos }
let ocupado = false;
let partida = 0;
let pintado = null;
let pintadoVelo = null;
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
capa.innerHTML = svgCastillos(size, size, `<defs>${DEFINICIONES}</defs><g id="agua"></g><g id="escena"></g><g id="obra"></g><g id="nieblaMia"></g><g id="nieblaRival"></g><g id="soplo"></g>`);
$("tablero").appendChild(capa);

function pintar(opciones = {}) {
  const V = vistaDe(S, 1); // nunca enseña lo que esconde la máquina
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

    // Al irse la niebla aparecen casillas que ya estaban: eso no es una captura
    if (pintado && c !== 0 && c !== MURO && pintado[i] !== c && !pintadoVelo[i]) {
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
  pintadoVelo = V.velo.flat();
  $("escena").innerHTML = dibujarCastillos(V, { bases: true, ...opciones });
  const cubiertas = casillasConNiebla(V, 1);
  pintarNiebla("nieblaMia", cubiertas.mia, false);
  pintarNiebla("nieblaRival", cubiertas.rival, true);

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
  boton("bNiebla", COSTE.niebla, mio && !S.niebla[1], herramienta === "niebla");
  boton("bCaballo", COSTE.caballo, mio && !S.caballos[1] && jugadas(V).some((a) => a.t === "caballo"), herramienta === "caballo");
  boton("bColono", COSTE.colono, mio && !S.colonoUsado, false);
  if (mio && caminosColono(V, 1).length === 0) $("bColono").disabled = true; // no puede llegar a ningún sitio
  $("bPasar").disabled = !mio;
}

function boton(id, coste, activo, elegido) {
  $(id).querySelector("small").innerText = num(coste);
  $(id).disabled = !activo || S.mov < coste;
  $(id).setAttribute("aria-pressed", elegido);
}

const plural = (n) => `${n} ${n === 1 ? "casilla" : "casillas"}`;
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
  if (herramienta === "caballo") {
    if (!de("caballo")) return decir("Elige una casilla tuya normal: ni torreón, ni esquina, ni el caldero.");
    herramienta = null;
    return mover(de("caballo"));
  }
  if (herramienta === "niebla") {
    if (!de("niebla")) return decir("Tiene que ser una casilla libre junto a tu castillo.");
    herramienta = null;
    return mover(de("niebla"));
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
  expandir: "", conquistar: "Has abierto brecha.", niebla: `Durante ${TURNOS_NIEBLA} turnos el rival solo verá nubes alrededor del caldero.`,
  zapadores: "Zapadores en marcha. Avanzarán al empezar cada turno tuyo.", torreon: "Torreón: esta casilla no se puede conquistar.",
  grua: "Constructor listo. Usa otra vez su botón para tender un puente.", puente: "¡Puente tendido!", colono: "Tu colono ha fundado una aldea.",
  caballo: "Caballo escondido. Si el rival conquista esa casilla, saldrán tus soldados."
};

async function mover(a) {
  const r = await ejecutar(a);
  if (r.anulada) return;
  decir(r.descubierta ? "¡Había castillo rival en la niebla! Pierdes el movimiento, pero ya ves esa casilla."
    : r.fallida ? "No cae: la defiende algo escondido en la niebla. Pierdes 1 movimiento." : HECHO[a.t]);
  if (!S.fin && S.turno === 1 && S.mov < 1) terminarTurno();
}

// El colono camina casilla a casilla y al llegar construye la aldea
async function viajeColono(j, camino, llega) {
  const esta = partida;
  const puntos = camino.map(([x, y]) => centro(x, y));
  const tramos = puntos.length - 1;
  const animar = async (ms, dibujo) => {
    const inicio = performance.now();
    let k = 0;
    while (k < 1 && esta === partida) {
      k = Math.min(1, (performance.now() - inicio) / ms);
      $("obra").innerHTML = dibujo(k);
      await espera(16);
    }
  };

  let izquierda = false;
  await animar(Math.min(260 * tramos, 1700), (k) => {
    const n = Math.min(tramos - 1, Math.floor(k * tramos)), f = k * tramos - n;
    const [x1, y1] = puntos[n], [x2, y2] = puntos[n + 1];
    if (x1 !== x2) izquierda = x2 < x1;
    return `<g transform="translate(${x1 + (x2 - x1) * f} ${y1 + (y2 - y1) * f})">${
      colono(j, Math.sin(k * tramos * Math.PI * 2), izquierda)}</g>`;
  });
  if (llega) {
    const [x, y] = puntos[tramos];
    await animar(850, (k) => `<g transform="translate(${x + 7} ${y + 2}) scale(0.85)">${aldea(j, k)}</g>
      <g transform="translate(${x - 12} ${y + 3}) scale(0.8)">${colono(j, 0, false, -25 + 40 * Math.sin(k * Math.PI * 8))}</g>`);
  }
  $("obra").innerHTML = "";
}

// Solo se redibuja si cambia, para que las nubes no salten. Al apagarse, se desvanece
function pintarNiebla(id, casillas, opaca) {
  const grupo = $(id), nuevas = JSON.stringify(casillas);
  if ((grupo.dataset.casillas ?? "[]") === nuevas) return;
  if (casillas.length === 0 && !sinMovimiento) {
    const resto = document.createElementNS("http://www.w3.org/2000/svg", "g");
    resto.setAttribute("class", "desvanece");
    resto.innerHTML = grupo.innerHTML;
    $("soplo").appendChild(resto);
    setTimeout(() => resto.remove(), 1300);
  }
  grupo.dataset.casillas = nuevas;
  grupo.innerHTML = dibujarNubes(casillas, opaca);
}

// Se levanta la niebla de una casilla descubierta
function levantarNiebla([x, y]) {
  if (sinMovimiento) return;
  const [cx, cy] = centro(x, y);
  const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
  g.setAttribute("transform", `translate(${cx} ${cy})`);
  g.innerHTML = [[-24, -16], [24, -16], [0, -28], [-22, 12], [22, 12]].map(([a, b]) =>
    `<g class="disipada" style="--x: ${a}px; --y: ${b}px">${NUBE}</g>`).join("");
  $("soplo").appendChild(g);
  setTimeout(() => g.remove(), 1000);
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

// El caballo aparece, tiembla, se abre la trampilla y saltan los soldados
async function abrirCaballo(j) {
  const esta = partida;
  const { x, y } = S.caballos[j];
  const [cx, cy] = centro(x, y);
  // Qué casillas va a recuperar, sin tocar la partida todavía
  const destinos = soltarCaballo(copiar(S), j).casillas.map(([a, b]) => centro(a, b));
  if (destinos.length === 0) destinos.push([cx, cy]);
  pintar({ ocultarCaballo: j });
  const MS = 2700;
  const inicio = performance.now();
  let t = 0;
  while (t < MS && esta === partida) {
    t = Math.min(MS, performance.now() - inicio);
    const sube = Math.min(1, t / 400);
    const escala = sube < 1 ? sube * (2.2 - 0.9 * sube) : 1.3;
    const tiembla = t > 500 && t < 1300 ? 6 * Math.sin(t / 28) : 0;
    const salto = Math.max(0, Math.min(1, (t - 1650) / 650));
    const tropa = salto === 0 ? "" : destinos.map(([a, b]) =>
      `<g transform="translate(${cx + (a - cx) * salto} ${cy + (b - cy) * salto - 22 * Math.sin(salto * Math.PI)}) scale(${0.35 + 0.5 * salto})">${soldado(j)}</g>`).join("");
    $("obra").innerHTML = `<g transform="translate(${cx} ${cy}) scale(${escala}) rotate(${tiembla})">${caballoTroya(j, t > 1300)}</g>${tropa}`;
    await espera(16);
  }
  $("obra").innerHTML = "";
}

// Pasa el turno; si a quien empieza le avanzan los zapadores, antes se les ve cavar.
// Devuelve null si mientras tanto se ha empezado otra partida.
async function cambiarDeTurno() {
  const esta = partida;
  const j = 3 - S.turno;
  ocupado = true;
  let caballo = null;
  if (haPicado(S, j)) {
    if (!sinMovimiento) await abrirCaballo(j);
    if (esta !== partida) return null;
    caballo = soltarCaballo(S, j);
    pintar();
    if (!sinMovimiento) await espera(500);
    if (esta !== partida) return null;
  }
  const d = S.diag[j];
  if (d && !sinMovimiento) {
    const previsto = pasarTurno(copiar(S));
    const llega = previsto.crecida || previsto.descubierta;
    if (llega) {
      await avanzarZapadores(j, d, ...llega);
      if (esta !== partida) return null;
    }
  }
  const r = pasarTurno(S);
  if (r.descubierta) levantarNiebla(r.descubierta);
  return { ...r, caballo };
}

async function ejecutar(a) {
  const estaPartida = partida;
  const quien = S.turno;
  const r = hacer(S, a);
  if (r.camino && !sinMovimiento) {
    ocupado = true;
    await viajeColono(quien, r.camino, !r.descubierta);
    if (estaPartida !== partida) return { ...r, anulada: true };
    ocupado = S.turno === 2;
  }
  if (a.t === "puente" && !r.descubierta && !r.fallida && !sinMovimiento) {
    // El levadizo baja y se queda puesto
    ocupado = true;
    pintar({ puenteNuevo: S.puentes[S.puentes.length - 1] });
    await espera(650);
    if (estaPartida !== partida) return { ...r, anulada: true };
    ocupado = S.turno === 2;
  }
  pintar();
  if (r.descubierta) levantarNiebla(r.descubierta);
  return r;
}

async function terminarTurno() {
  herramienta = apuntando = null;
  const r = await cambiarDeTurno();
  if (!r) return;
  pintar();
  if (r.caballo) decir(`¡Era un caballo de Troya! Pierdes ${plural(r.caballo.casillas.length + 1)}.`);
  else if (r.apagada) decir("La niebla de la máquina se ha disipado.");
  else if (r.descubierta) decir("Los zapadores de la máquina han chocado con tu castillo en la niebla.");
  if (!S.fin) await turnoMaquina();
}

// ---------------- TURNO DE LA MÁQUINA ----------------
const CUENTA = {
  expandir: "", conquistar: "La máquina abre brecha en tu castillo.", niebla: "La máquina levanta una niebla. No verás lo que haga dentro.",
  zapadores: "La máquina envía zapadores.", torreon: "La máquina levanta un torreón.",
  grua: "La máquina prepara un constructor.", puente: "¡La máquina tiende un puente!", colono: "La máquina funda una aldea.",
  caballo: "La máquina ha hecho algo a escondidas…"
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
    const vale = a.t === "colono" || jugadas(vistaDe(S, 2)).some((b) => b.t === a.t && b.x === a.x && b.y === a.y &&
      b.dx === a.dx && b.dy === a.dy && String(b.desde) === String(a.desde));
    if (!vale) {
      plan = [];
      continue;
    }
    const r = await ejecutar(a);
    if (esta !== partida) return;
    const [px, py] = r.camino ? r.camino[r.camino.length - 1] : [a.x, a.y];
    const oculta = a.t !== "niebla" && vistaDe(S, 1).velo[px][py];
    decir(r.descubierta ? "La máquina ha chocado con tu castillo en la niebla y ha descubierto esa casilla."
      : r.fallida ? "La máquina ataca, pero tu castillo aguanta."
      : oculta ? "La máquina ha hecho algo dentro de la niebla…" : CUENTA[a.t]);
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
  if (r.caballo) decir(`¡Salen tus soldados del caballo! Ganas ${plural(r.caballo.casillas.length + 1)}.`);
  else if (r.apagada) decir("Tu niebla se ha disipado.");
  else if (r.descubierta) decir("Tus zapadores han chocado con castillo rival en la niebla.");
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
    niebla: { 1: null, 2: null }, diag: { 1: null, 2: null }, puentes: [], rastro: []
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
  celdas.forEach((c) => c.classList.remove("impacto"));
  decir("Eres azul. Pulsa junto a tu castillo para ampliarlo o elige una mecánica.");
  pintar();
}

$("bTorreon").addEventListener("click", () => elegir("torreon", "Elige qué casilla tuya quieres reforzar."));
$("bConstructor").addEventListener("click", () => elegir("grua", "Elige un torreón para poner el constructor, o un constructor para tender un puente."));
$("bCaballo").addEventListener("click", () => elegir("caballo", "Elige una casilla tuya que quieras usar de cebo."));
$("bNiebla").addEventListener("click", () => elegir("niebla", "Elige dónde poner el caldero: una casilla libre junto a tu castillo."));
$("bZapadores").addEventListener("click", () => elegir("zapadores", "Elige de dónde salen los zapadores."));
$("bColono").addEventListener("click", () => {
  if (ocupado || S.turno !== 1) return;
  relojEnMarcha = true;
  herramienta = apuntando = null;
  mover({ t: "colono", c: COSTE.colono });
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
// a azul, r rojo, # agua, N caldero con su niebla, ? tapada por niebla rival, T torreón, C constructor, Z zapadores, H caballo escondido,
// h caballo ya conquistado por el rival, A aldea, c colono andando
const pasoHecho = (x, y, a, b) => ({ x, y, a, b, c: 1 });
function minijuego(filas, extra = {}) {
  const celda = (f) => filas.map((fila) => [...fila].map(f));
  const V = {
    g: celda((c) => ("aNTCZAH".includes(c) ? 1 : "rh".includes(c) ? 2 : c === "#" ? MURO : 0)),
    h: celda((c) => (c === "T" ? 2 : c === "C" ? 3 : 1)),
    velo: celda((c) => (c === "?" ? 1 : 0)),
    niebla: { 1: null, 2: null },
    diag: { 1: null, 2: null }, puentes: [], rastro: [], aldeas: [], caballos: { 1: null, 2: null }, ...extra
  };
  filas.forEach((f, x) => { if (f.includes("N")) V.niebla[1] = { x, y: f.indexOf("N"), quedan: TURNOS_NIEBLA, vistas: [] }; });
  filas.forEach((f, x) => { if (/h/i.test(f)) V.caballos[1] = { x, y: f.search(/h/i) }; });
  filas.forEach((f, x) => { if (f.includes("A")) V.aldeas.push({ x, y: f.indexOf("A"), c: 1 }); });
  filas.forEach((f, x) => { if (f.includes("Z")) V.diag[1] = { x, y: f.indexOf("Z"), dx: -1, dy: 1 }; });
  let dibujo = dibujarAgua(V.g) + dibujarCastillos(V);
  const { mia, rival } = casillasConNiebla(V, 1);
  dibujo += dibujarNubes(mia, false) + dibujarNubes(rival, true);
  filas.forEach((f, x) => {
    if (f.includes("c")) dibujo += `<g transform="translate(${f.indexOf("c") * Z + 20} ${x * Z + 20})"><g class="andando">${colono(1, -0.7)}</g></g>`;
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
  { nombre: "Niebla", coste: `${num(COSTE.niebla)} mov.`, gesto: "Botón Niebla y dónde va el caldero", icono: null, dibujo: () => CALDERO,
    dato: `Llega a ${RADIO_NIEBLA} casillas del caldero y dura ${TURNOS_NIEBLA} turnos. El rival solo ve nubes y sus propias casillas. Se apaga antes si conquista el caldero. Una activa por jugador.`,
    pasos: [["Pones el caldero junto a tu castillo", ["a...r", "aN..r", "a...r"]], ["El rival solo ve nubes", ["???.r", "????r", "???.r"]], ["Si choca con tu castillo, pierde el movimiento", ["???.r", "??arr", "???.r"]], ["Al apagarse, se ve todo", ["a...r", "aaarr", "a...r"]]] },
  { nombre: "Caballo de Troya", coste: `${num(COSTE.caballo)} mov.`, gesto: "Botón Caballo y una casilla tuya", icono: ["H"],
    dato: "Solo lo ves tú. Al empezar tu turno recuperas la casilla y las rivales de al lado que no estén protegidas. Uno escondido por jugador.",
    pasos: [["Escóndelo en una casilla que quieras perder", ["..r..", "aaHrr", "....."]], ["El rival la conquista sin sospechar", ["..r..", "aahrr", "....."]], ["En tu turno salen los soldados", ["..a..", "aaaar", "....."]]] },
  { nombre: "Colono", coste: `${num(COSTE.colono)} mov.`, gesto: "Botón Colono: sale solo", icono: null,
    dato: "Funda una aldea en una casilla libre al azar a la que pueda llegar andando. El agua y el castillo rival le cortan el paso. Uno por turno.",
    pasos: [["Sale de tu castillo", ["ac...", "a.#..", "a.#.."]], ["Camina por casillas libres", ["a..c.", "a.#..", "a.#.."]], ["Se para donde quiere y funda una aldea", ["a....", "a.#.A", "a.#.."]]] }
];

const CALDERO = `<svg viewBox="-20 -20 40 40" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${caldero(1)}<g transform="translate(1 -11) scale(0.95)">${NUBE}</g></svg>`;
const COLONO = `<svg viewBox="0 0 40 40" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g transform="translate(20 21) scale(1.12)">${colono(1, -0.7)}</g></svg>`;

$("bNiebla").querySelector(".dibujo").innerHTML = CALDERO;
$("bCaballo").querySelector(".dibujo").innerHTML =
  `<svg viewBox="-20 -20 40 40" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${caballoTroya(1)}</svg>`;
[["bTorreon", ["T"]], ["bConstructor", ["C"]], ["bZapadores", ["Z"]]].forEach(([id, filas]) => {
  $(id).querySelector(".dibujo").innerHTML = minijuego(filas);
});
$("bColono").querySelector(".dibujo").innerHTML = COLONO;

GUIA.forEach((m) => {
  const t = document.createElement("article");
  t.className = "tarjeta";
  t.innerHTML = `<header><div class="icono">${m.icono ? minijuego(m.icono) : m.dibujo ? m.dibujo() : COLONO}</div>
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
