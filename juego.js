// ==================== EL JUEGO: SALA, PARTIDA Y ANIMACIONES ====================
// Usa reglas.js, castillos.js y maquina.js. online.js envía y recibe las partidas.
const $ = (id) => document.getElementById(id);
const espera = (ms) => new Promise((f) => setTimeout(f, ms));
const num = (n) => String(n).replace(".", ",");
const plural = (n) => `${n} ${n === 1 ? "casilla" : "casillas"}`;
const decir = (t) => { $("mensaje").innerText = t; };
const sinMovimiento = matchMedia("(prefers-reduced-motion: reduce)").matches;

// online.js la cambia por la hora del servidor cuando carga Firebase
window.ahora = window.ahora || Date.now;

let modo = null;         // null, "online" o "maquina"
let fase = "sala";       // "sala" o "juego"
let yo = 1;              // 1 = Jugador A (Xelvanos, rojo), 2 = B (Tuejanos, azul), 4 = C (Calles, verde), 5 = D (Titaguas, amarillo)
const BANDO = { 1: "Xelvanos", 2: "Tuejanos", 4: "de Calles", 5: "de Titaguas" };
const PUEBLO = { 1: "Xelva", 2: "Tuéjar", 4: "Calles", 5: "Titaguas" };
const COLOR = { 1: "rojo", 2: "azul", 4: "verde", 5: "amarillo" };
const ASIENTOS = { 1: "A", 2: "B", 4: "C", 5: "D" };
const TRAMO = { 1: "xelva", 2: "tuejar", 4: "calles", 5: "titaguas" }; // su nombre en la página
const somosVarios = () => bandos(S).length > 2;
const delPueblo = (j) => `de ${PUEBLO[j]}`;
let S = null;            // partida (ver nuevaPartida en reglas.js)
let nivel = "normal";    // dificultad de la máquina
let jugadores = {};      // online: { A: { id, online }, B: ... }
const conectadoEn = (j) => Boolean(jugadores[ASIENTOS[j]]?.id && jugadores[ASIENTOS[j]].online);

let herramienta = null;  // null, "torreon", "puente", "zapadores", "caballo" o "niebla"
let apuntando = null;    // { x, y, tipo, destinos }
let ocupado = false;     // hay una animación o juega la máquina
let partida = 0;         // cambia en cada partida: corta lo que quede de la anterior
let pintado = null;
let pintadoVelo = null;
let finalAvisado = false;

// Tiempo por turno. Contra la máquina se descuenta "restante", y así se puede parar.
// Online manda turnStart, con la hora del servidor, igual para los dos.
const segundosTurno = () => (S.segundos === 0 ? Infinity : S.segundos || 30); // 0: sin límite de tiempo
let restante = 0;
let relojEnMarcha = false; // contra la máquina, el primer turno no cuenta hasta que tocas algo
let turnStart = 0;
const MARGEN_RIVAL_MS = 3000; // si quien juega se ha desconectado, el rival pasa su turno

const esMiMomento = () => modo !== null && fase === "juego" && S.turno === yo && !S.fin && !ocupado && cola.length === 0;

// ---------------- PINTAR ----------------
const celdas = [];
const capa = document.createElement("div");
capa.id = "castillos";
$("tablero").addEventListener("animationend", (e) => e.target.classList.remove("impacto"));

// Prepara las casillas para un tablero de este lado
function usarTablero(lado) {
  size = lado;
  if (celdas.length === lado * lado) return;
  celdas.length = 0;
  $("tablero").innerHTML = "";
  $("tablero").style.setProperty("--lado", lado);
  for (let i = 0; i < lado * lado; i++) {
    const c = document.createElement("div");
    c.className = "celda";
    c.addEventListener("pointerdown", (e) => {
      if (conZoom()) return; // en los mapas grandes se juega al levantar el dedo: ver mapa.js
      e.preventDefault();
      pulsar(Math.floor(i / size), i % size);
    });
    $("tablero").appendChild(c);
    celdas.push(c);
  }
  capa.innerHTML = svgCastillos(lado, lado, `<defs>${DEFINICIONES}</defs><g id="agua"></g><g id="escena"></g><g id="obra"></g><g id="nieblaMia"></g><g id="nieblaRival"></g><g id="soplo"></g>`);
  $("tablero").appendChild(capa);
}

function pintar(opciones = {}) {
  if (!S) return;
  const V = vistaDe(S, yo); // nunca enseña lo que esconde el rival
  const cambiadas = [];
  let robo = false;
  const cuenta = [0, 0, 0, 0, 0, 0];
  const marcadas = apuntando ? apuntando.destinos
    : herramienta === "puente" && esMiMomento() ? destinosPuente(V).map((a) => [a.x, a.y]) : [];

  celdas.forEach((el, i) => {
    const x = Math.floor(i / size), y = i % size, c = V.g[x][y];
    cuenta[c]++;
    const impacto = el.classList.contains("impacto");
    el.className = "celda" + (impacto ? " impacto" : "") +
      (apuntando && apuntando.x === x && apuntando.y === y ? " elegida" : "") +
      (marcadas.some((d) => d[0] === x && d[1] === y) ? " objetivo" : "");

    // Al irse la niebla aparecen casillas que ya estaban: eso no es una captura
    if (pintado && c !== 0 && c !== MURO && pintado[i] !== c && !pintadoVelo[i]) {
      cambiadas.push(el);
      if (pintado[i] !== 0) robo = true;
    }
  });
  if (!opciones.sinMarcar && (robo || cambiadas.length > 1)) {
    cambiadas.forEach((c) => c.classList.remove("impacto"));
    void $("tablero").offsetWidth;
    cambiadas.forEach((c) => c.classList.add("impacto"));
  }
  pintado = V.g.flat();
  pintadoVelo = V.velo.flat();
  $("escena").innerHTML = dibujarCastillos(V, { bases: true, ...opciones });
  const cubiertas = casillasConNiebla(V, yo);
  pintarNiebla("nieblaMia", cubiertas.mia, false);
  pintarNiebla("nieblaRival", cubiertas.rival, true);

  [[0, "neutrasTexto", "Libres"], ...Object.keys(TRAMO).map((k) => [+k, `${TRAMO[k]}Texto`, somosVarios() ? PUEBLO[k] : BANDO[k]])].forEach(([k, id, n]) => {
    $(id).hidden = k !== 0 && !bandos(S).includes(k);
    $(id).innerText = cuenta[k];
    $(id).style.flexGrow = cuenta[k];
    $(id).classList.toggle("vacio", cuenta[k] === 0);
    $(id).setAttribute("aria-label", `${n}: ${cuenta[k]}`);
  });
  $("barra").classList.toggle("varios", somosVarios());
  const jugando = fase === "juego";
  $("turnoTexto").innerText = S.fin ? "Fin" : S.turno === yo ? "Tu turno" : somosVarios() ? `Turno ${delPueblo(S.turno)}` : modo === "maquina" ? "Turno de la máquina" : "Turno del rival";
  $("movimientosTexto").innerText = S.fin ? "" : `${num(S.mov)} mov.`;
  pintarReloj();
  if (jugando && S.fin && !finalAvisado) {
    finalAvisado = true;
    const esta = partida;
    setTimeout(() => { if (esta === partida) mostrarFinal(cuenta); }, 900); // deja ver la última jugada
  }
  document.body.className = !jugando ? "inicio" : S.fin ? "" : "turno-" + S.turno;

  pintarSala();
  if (!S.mecanicas) return;
  const mio = esMiMomento();
  const alturas = V.g.flatMap((f, x) => f.map((c, y) => (c === yo ? V.h[x][y] : 0)));
  boton("bTorreon", COSTE.torreon, mio && alturas.includes(1), herramienta === "torreon");
  boton("bPuente", costePuente(V, yo), mio && destinosPuente(V).length > 0, herramienta === "puente");
  boton("bZapadores", COSTE.zapadores, mio && !S.diag[yo], herramienta === "zapadores");
  boton("bNiebla", COSTE.niebla, mio && !S.niebla[yo], herramienta === "niebla");
  boton("bCaballo", COSTE.caballo, mio && !S.caballos[yo] && jugadas(V).some((a) => a.t === "caballo"), herramienta === "caballo");
  boton("bColono", COSTE.colono, mio && !S.colonoUsado, false);
  if (mio && !$("bColono").classList.contains("cerrada") && caminosColono(V, yo).length === 0) $("bColono").disabled = true; // no puede llegar a ningún sitio
  $("bPasar").disabled = !mio;
}

function boton(id, coste, activo, elegido) {
  $(id).querySelector("small").innerText = num(coste);
  $(id).disabled = !activo || S.mov < coste;
  $(id).setAttribute("aria-pressed", elegido);
  // Aún sin desbloquear: se puede tocar para saber cuándo llega
  const cerrada = Boolean(S.permitidas) && !S.permitidas.includes(id.slice(1).toLowerCase());
  $(id).classList.toggle("cerrada", cerrada);
  if (cerrada) $(id).disabled = false;
}

// ---------------- TU TURNO ----------------
// Por qué no se puede conquistar una casilla rival pegada a la tuya
function porQueNoCae(V, x, y) {
  if (esFija(V, x, y)) return V.bases ? "Es el castillo donde empezó: no se puede conquistar." : "Las esquinas no se pueden conquistar.";
  if (V.h[x][y] >= 2) return "Es un torreón: aguanta los ataques. Solo lo desgastan las capturas en línea.";
  if (!protegida(V, x, y)) return `Conquistar cuesta ${num(costeConquista(V, yo, x, y))} movimientos y te queda${V.mov === 1 ? "" : "n"} ${num(V.mov)}.`;
  const c = V.g[x][y], es = (a, b) => dentro(a, b) && V.g[a][b] === c;
  return (es(x - 1, y) && es(x + 1, y)) || (es(x, y - 1) && es(x, y + 1)) ? "Está protegida: tiene castillo suyo a los dos lados."
    : "Está protegida: en el borde o junto al agua le bastan dos casillas suyas al lado.";
}

function pulsar(x, y) {
  if (!esMiMomento() || tiempoRestante() <= 0) return;
  relojEnMarcha = true;
  const V = vistaDe(S, yo);
  const lista = jugadas(V).filter((a) => a.x === x && a.y === y);
  const de = (t) => lista.find((a) => a.t === t);

  if (apuntando) {
    const { destinos } = apuntando;
    const desde = [apuntando.x, apuntando.y];
    const ok = destinos.some((d) => d[0] === x && d[1] === y);
    apuntando = null;
    if (!ok) {
      decir("Cancelado.");
      return pintar();
    }
    herramienta = null;
    return mover({ t: "zapadores", x: desde[0], y: desde[1], dx: x - desde[0], dy: y - desde[1], c: COSTE.zapadores });
  }

  if (herramienta === "torreon") {
    if (!de("torreon")) return decir("Elige una casilla tuya sin torreón.");
    herramienta = null;
    return mover(de("torreon"));
  }
  if (herramienta === "puente") {
    const posibles = destinosPuente(V).filter((a) => a.x === x && a.y === y);
    if (posibles.length === 0) return decir("Elige una de las casillas marcadas.");
    herramienta = null;
    // Si se llega desde varios sitios, mejor por encima del rival que por encima del agua
    const sobreRival = (a) => esRival(V.g[(a.x + a.desde[0]) / 2][(a.y + a.desde[1]) / 2], yo);
    return mover(posibles.find(sobreRival) || posibles[0]);
  }
  if (herramienta === "caballo") {
    if (!de("caballo")) {
      const protegidaMia = V.g[x][y] === yo && protegida(V, x, y);
      return decir(protegidaMia ? "Ahí el rival no puede entrar: el cebo no serviría. Elige una casilla tuya sin proteger."
        : "Elige una casilla tuya sin proteger que no sea la del caldero.");
    }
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

  const c = V.g[x][y];
  const a = de("expandir") || de("conquistar") || de("cima");
  if (a) return mover(a);
  if (esCima(V, x, y) && c !== yo) {
    return decir(cimaCerrada(V, x, y) ? "La cima ya ha cambiado de manos demasiadas veces: es de su dueño hasta el final."
      : puedeSubir(V.g, x, y, yo) ? `Subir a la cima cuesta ${costeCima(V, x, y)} movimientos: no te llegan.` : "Para subir a la cima necesitas una casilla de su ladera.");
  }
  if (c === MURO) return decir(S.mecanicas ? "Es agua: solo se cruza con un puente." : "Es agua: no se puede ocupar.");
  if (esRival(c, yo) && toca(V.g, x, y, yo)) return decir(porQueNoCae(V, x, y));
  decir(c === yo ? (S.mecanicas ? "Ya es tuya. Para mejorarla, elige antes una mecánica." : "Ya es tuya.") : "No toca tu castillo.");
}

// Todos los puentes que se pueden tender ahora
const destinosPuente = (V) => jugadas(V).filter((a) => a.t === "puente");

// Al ganar o perder un bosque entero cambia lo que cuestan tus puentes
let teniaMadera = false;
function avisoMadera() {
  const tengo = tieneMadera(S, yo);
  const aviso = tengo === teniaMadera ? "" : tengo
    ? `¡El bosque es tuyo! Con su madera, tus puentes cuestan ${costePuente(S, yo)}.`
    : `Has perdido el bosque: tus puentes vuelven a costar ${costePuente(S, yo)}.`;
  teniaMadera = tengo;
  return aviso;
}

// Lo que costará la próxima vez una cima que acaba de cambiar de manos
const loQueCuesta = (a, verbo, cerrada) => (cimaCerrada(S, a.x, a.y) ? cerrada : `${verbo} cuesta ${costeCima(S, a.x, a.y)} movimientos.`);

// Lo que se dice tras una jugada tuya
const HECHO = {
  expandir: "", conquistar: "Has abierto brecha.", cima: "¡La cima es tuya!", niebla: `Durante ${TURNOS_NIEBLA} turnos el rival solo verá nubes alrededor del caldero.`,
  zapadores: "Zapadores en marcha. Avanzarán al empezar cada turno tuyo.", torreon: "Torreón: esta casilla no se puede conquistar.",
  puente: "¡Puente tendido!", colono: "Tu colono ha fundado una aldea.",
  caballo: "Caballo escondido. Si el rival conquista esa casilla, saldrán tus soldados."
};

async function mover(a) {
  const r = await ejecutar(a);
  if (r.anulada) return;
  decir(r.descubierta ? "¡Había castillo rival escondido! Pierdes el movimiento, pero ya ves esa casilla."
    : r.fallida ? "No cae: la defiende algo escondido. Pierdes 1 movimiento." : avisoMadera() || (a.t === "conquistar" && a.c < COSTE.conquistar ? "¡Emboscada! Has abierto brecha por 1 movimiento." : a.t === "cima" ? `${HECHO.cima} ${loQueCuesta(a, "Quitártela", "Ya nadie te la puede quitar.")}` : HECHO[a.t]));
  if (S.fin || S.turno !== yo) return;
  if (S.mov < 1) terminarTurno();
}

// ---------------- ANIMACIONES ----------------
// El colono camina casilla a casilla y al llegar construye la aldea
// Las nubes tapan lo que pasa debajo, pero los árboles no: lo que hace el rival en el bosque no se anima
function tapadoPorArboles(j) {
  if (j === yo) return () => false;
  const { velo } = vistaDe(S, yo);
  return ([x, y]) => velo[x][y] === 2;
}

async function viajeColono(j, camino, llega) {
  const esta = partida;
  const tapado = tapadoPorArboles(j);
  const puntos = camino.map(([x, y]) => centro(x, y, S));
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
    if (tapado(camino[f < 0.5 ? n : n + 1])) return "";
    return `<g transform="translate(${x1 + (x2 - x1) * f} ${y1 + (y2 - y1) * f})">${
      colono(j, Math.sin(k * tramos * Math.PI * 2), izquierda)}</g>`;
  });
  if (llega && !tapado(camino[tramos])) {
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
  if (hayBosque(S, x, y)) return destello([x, y]);
  if (sinMovimiento) return;
  const [cx, cy] = centro(x, y, S);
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
  const [x1, y1] = centro(d.x, d.y, S), [x2, y2] = centro(x, y, S);
  const tapado = tapadoPorArboles(j);
  pintar({ ocultarZapador: j });
  const inicio = performance.now();
  let k = 0;
  while (k < 1 && esta === partida) {
    k = Math.min(1, (performance.now() - inicio) / MS_AVANCE);
    const cx = x1 + (x2 - x1) * k, cy = y1 + (y2 - y1) * k;
    const pico = -14 + 26 * Math.sin(k * Math.PI * 8); // cuatro golpes
    $("obra").innerHTML = tapado([d.x, d.y]) || (k > 0.5 && tapado([x, y])) ? "" : camino(x1, y1, cx, cy) +
      `<g transform="translate(${cx - 20} ${cy - 20})">${zapador(j, d.dx, d.dy, pico)}</g>`;
    await espera(16);
  }
  $("obra").innerHTML = "";
}

// El caballo aparece, tiembla, se abre la trampilla y saltan los soldados
async function abrirCaballo(j) {
  const esta = partida;
  const { x, y } = S.caballos[j];
  const [cx, cy] = centro(x, y, S);
  // Qué casillas va a recuperar, sin tocar la partida todavía
  const destinos = soltarCaballo(copiar(S), j).casillas.map(([a, b]) => centro(a, b, S));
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

// Cuánto duran, para que online no le quiten tiempo a quien juega
const msViaje = (camino) => Math.min(260 * (camino.length - 1), 1700);
const msJugada = (a, r) => (r.cima ? 420 + 85 * (r.cima.length - 1) : r.camino ? msViaje(r.camino) + 850 : a.t === "puente" && !r.descubierta && !r.fallida ? 650 : 0);
const msCambio = (r) => (r.caballo ? 3200 : 0) + (r.crecida || r.descubierta ? MS_AVANCE : 0);

// Primero cambia el bloque de arriba y el color baja por la ladera, casilla a casilla
async function animarCima(cambios) {
  const esta = partida;
  const final = S;
  const [[x, y], ...resto] = cambios;
  S = copiar(final);
  S.fin = false;
  resto.forEach(([a, b, c, h]) => { S.g[a][b] = c; S.h[a][b] = h; });
  pintar({ sinMarcar: true });
  destello([x, y]);
  await espera(420);
  // En redondo, empezando por arriba
  const giro = ([a, b]) => (Math.atan2(b - y, x - a) + 2 * Math.PI) % (2 * Math.PI);
  for (const [a, b] of resto.sort((p, q) => giro(p) - giro(q))) {
    if (esta !== partida) return;
    S.g[a][b] = final.g[a][b];
    S.h[a][b] = final.h[a][b];
    pintar({ sinMarcar: true });
    destello([a, b]);
    await espera(85);
  }
  if (esta === partida) S = final;
}

function destello([x, y]) {
  const c = celdas[clave(x, y)];
  c.classList.remove("impacto");
  void c.offsetWidth;
  c.classList.add("impacto");
}

// Si un rival choca con algo escondido de otro, los demás siguen sin saber qué hay ahí
const meIncumbe = (quien, r) => !somosVarios() || quien === yo || r.contra === yo;

// Anima una jugada ya hecha en S. Devuelve false si mientras tanto se corta la partida
async function animarJugada(quien, a, r) {
  const esta = partida;
  const ultimo = sinMovimiento ? null : S.fin && S.ultimoCaballo;
  if (ultimo || (!sinMovimiento && msJugada(a, r) > 0)) {
    const antes = ocupado;
    const final = S;
    ocupado = true;
    if (ultimo) S = antesDelCaballo(final);
    if (r.cima) {
      await animarCima(r.cima);
    } else if (r.camino) {
      await viajeColono(quien, r.camino, !r.descubierta);
    } else if (a.t === "puente" && !r.descubierta && !r.fallida) {
      pintar({ puenteNuevo: S.puentes[S.puentes.length - 1] }); // baja poco a poco
      await espera(650);
    }
    if (esta !== partida) return false;
    if (ultimo) {
      pintar();
      await espera(300);
      if (esta === partida) await abrirCaballo(ultimo.jugador);
      if (esta !== partida) return false;
      S = final;
    }
    ocupado = antes;
  }
  pintar();
  if (r.descubierta && meIncumbe(quien, r)) levantarNiebla(r.descubierta);
  return true;
}

// Cómo estaba el tablero cuando acabó la partida, justo antes de que salieran los soldados
function antesDelCaballo(final) {
  const { jugador, x, y, antes } = final.ultimoCaballo;
  const T = copiar({ ...final, g: antes.g, h: antes.h, fin: false });
  T.caballos[jugador] = { x, y };
  return T;
}

// Anima el paso de S a "nueva": sale el caballo, avanzan los zapadores
async function animarCambio(nueva, r) {
  const esta = partida;
  const j = nueva.turno;
  const antes = ocupado;
  ocupado = true;
  if (r.caballo && !sinMovimiento) {
    await abrirCaballo(j);
    if (esta !== partida) return false;
    S = copiar(S);
    soltarCaballo(S, j);
    pintar();
    await espera(500);
    if (esta !== partida) return false;
  }
  const llega = r.crecida || r.descubierta;
  if (llega && S.diag[j] && !sinMovimiento) {
    await avanzarZapadores(j, S.diag[j], ...llega);
    if (esta !== partida) return false;
  }
  if (nueva.fin && nueva.ultimoCaballo && !r.caballo && !sinMovimiento) {
    S = antesDelCaballo(nueva);
    await abrirCaballo(nueva.ultimoCaballo.jugador);
    if (esta !== partida) return false;
  }
  S = nueva;
  ocupado = antes;
  return true;
}

// ---------------- JUGAR ----------------
async function ejecutar(a) {
  const quien = S.turno;
  const r = hacer(S, a);
  window.pueblo?.guardar(S);
  turnStart += msJugada(a, r);
  enviar({ t: "jugada", quien, a, r });
  // Tu colono puede acabar lejos de lo que estás mirando: se ve el mapa entero mientras camina
  const volver = quien === yo && r.camino && conZoom() && vista.e > 1.05 ? { ...vista } : null;
  if (volver) verTodo();
  const sigue = await animarJugada(quien, a, r);
  if (S.fin) mapaDelTurno();
  else if (volver && sigue) irAVista(volver);
  return sigue ? r : { ...r, anulada: true };
}

// Pasa el turno de quien esté jugando. Online también lo hace el rival si se ha ido
async function terminarTurno(aviso = "") {
  herramienta = apuntando = null;
  const nueva = copiar(S);
  const r = pasarTurno(nueva);
  window.pueblo?.guardar(nueva);
  turnStart = window.ahora() + msCambio(r);
  enviar({ t: "turno", r }, nueva);
  if (!await animarCambio(nueva, r)) return;
  empiezaTurno(r, aviso);
  if (modo === "maquina" && S.turno !== yo && !S.fin) await turnoMaquina();
}

// Aviso en la última ronda antes de cerrar la partida porque nadie ocupa tierra libre
function quietud() {
  const quedan = RONDAS_QUIETAS * bandos(S).length - (S.quietos || 0);
  return quedan > bandos(S).length ? "" : `Nadie ocupa tierra libre: si sigue así, la partida acaba en ${quedan} ${quedan === 1 ? "turno" : "turnos"}.`;
}

function empiezaTurno(r, aviso = "") {
  restante = segundosTurno() * 1000;
  if (modo === "maquina") ocupado = S.turno !== yo && !S.fin;
  pintar();
  if (r.descubierta && meIncumbe(S.turno, r)) levantarNiebla(r.descubierta);
  mapaDelTurno();
  if (S.fin) return;
  const casillas = r.caballo ? plural(r.caballo.total ?? r.caballo.casillas.length + 1) : "";
  if (S.turno === yo) {
    decir(r.caballo ? `¡Salen tus soldados del caballo! Ganas ${casillas}.`
      : r.apagada ? "Tu niebla se ha disipado."
      : r.descubierta ? "Tus zapadores han chocado con castillo rival escondido."
      : quietud() || (r.cercadas?.length ? `Ocupas ${plural(r.llenas)} más: solo las tocaba tu castillo.`
      : r.crecida ? "Tus zapadores avanzan." : aviso));
  } else if (somosVarios()) {
    const el = PUEBLO[S.turno];
    decir(r.caballo ? (r.caballo.contra === yo ? `¡Era un caballo de Troya ${delPueblo(S.turno)}! Pierdes ${casillas}.` : `¡Caballo de Troya! ${el} le quita ${casillas} a ${PUEBLO[r.caballo.contra]}.`)
      : r.apagada ? `La niebla ${delPueblo(S.turno)} se ha disipado.`
      : r.descubierta && r.contra === yo ? `Los zapadores ${delPueblo(S.turno)} han chocado con tu castillo escondido.`
      : quietud() || (r.cercadas?.length ? `${el} ocupa tierra que solo tocaba su castillo.` : aviso));
  } else {
    decir(r.caballo ? `¡Era un caballo de Troya! Pierdes ${casillas}.`
      : r.apagada ? "La niebla del rival se ha disipado."
      : r.descubierta ? "Los zapadores del rival han chocado con tu castillo escondido."
      : quietud() || (r.cercadas?.length ? "El rival ocupa tierra que solo tocaba su castillo." : aviso));
  }
}

// Lo que se cuenta de una jugada del rival, sin revelar lo que no se ve
function contarJugada(j, a, r) {
  const ajeno = somosVarios() && r.contra && r.contra !== yo; // entre otros dos
  const castillo = ajeno ? `el castillo ${delPueblo(r.contra)}` : "tu castillo";
  const quien = somosVarios() ? PUEBLO[j] : modo === "maquina" ? "La máquina" : "El rival";
  const [x, y] = r.camino ? r.camino[r.camino.length - 1] : [a.x, a.y];
  if (r.descubierta && ajeno) return `${quien} ha perdido un movimiento.`;
  if (r.descubierta) return `${quien} ha chocado con tu castillo escondido y ha descubierto esa casilla.`;
  if (r.fallida) return `${quien} ataca, pero ${castillo} aguanta.`;
  if (a.t === "niebla") return `${quien} levanta una niebla. No verás lo que haga dentro.`;
  const velo = vistaDe(S, yo).velo[x][y];
  if (velo) return velo === 1 ? `${quien} ha hecho algo dentro de la niebla…` : `${quien} ha hecho algo a escondidas…`;
  if (a.t === "conquistar" && a.c < COSTE.conquistar) return `¡Emboscada! ${quien} sale del bosque y abre brecha.`;
  return {
    expandir: "", conquistar: `${quien} abre brecha en ${castillo}.`, cima: `¡${quien} ha tomado la cima! ${loQueCuesta(a, "Recuperarla", "Ya no se puede recuperar.")}`, zapadores: `${quien} envía zapadores.`,
    torreon: `${quien} levanta un torreón.`, puente: `¡${quien} tiende un puente!`,
    colono: `${quien} funda una aldea.`, caballo: `${quien} ha hecho algo a escondidas…`
  }[a.t];
}

// ---------------- CONTRA LA MÁQUINA ----------------
async function turnoMaquina() {
  const esta = partida;
  const sigue = async (ms) => {
    await espera(ms);
    while (document.hidden && esta === partida) await espera(300);
    return esta === partida;
  };
  let plan = [];
  while (!S.fin && S.mov >= 1) {
    if (!await sigue(somosVarios() ? 450 : 700)) return;
    if (plan.length === 0) plan = pensar(S, S.clasif?.nivel || nivel);
    const a = plan.shift();
    if (!a) break;
    // Lo que descubre o rellena una jugada puede cambiar el resto del plan
    const vale = jugadas(vistaDe(S, S.turno)).some((b) => b.t === a.t && b.x === a.x && b.y === a.y &&
      b.dx === a.dx && b.dy === a.dy && String(b.desde) === String(a.desde));
    if (!vale) {
      plan = [];
      continue;
    }
    const quien = S.turno;
    const r = await ejecutar(a);
    if (r.anulada) return;
    decir(avisoMadera() || contarJugada(quien, a, r));
    if (r.descubierta || r.fallida) plan = [];
  }
  if (S.fin) {
    ocupado = false;
    return pintar();
  }
  if (await sigue(500)) terminarTurno();
}

// ---------------- ONLINE ----------------
let n = -1;            // número del último cambio aplicado
let ultimaSala = null; // lo último que ha llegado del servidor
const cola = [];       // cambios del rival por aplicar
let aplicando = false;

const paquete = (estado, faseNueva, evento, inicio) =>
  ({ estado: JSON.stringify(estado), fase: faseNueva, evento: JSON.stringify(evento), turnStart: inicio });

// Envía el cambio que acabo de hacer. Si no se acepta, vuelve a lo que hay en el servidor
function enviar(evento, estado = S) {
  if (modo !== "online") return;
  const base = n;
  const esta = partida;
  n++;
  window.online.publicar(paquete(estado, "juego", evento, turnStart), base).catch((error) => {
    console.error(error);
    return false;
  }).then((guardado) => {
    if (!guardado && esta === partida && modo === "online" && ultimaSala) cargar(ultimaSala);
  });
}

// Pone una sala tal como está, sin animar nada
function cargar(sala) {
  partida++;
  cola.length = 0;
  ocupado = false;
  n = sala.n;
  const nueva = JSON.parse(sala.estado);
  const otroTablero = !S || JSON.stringify(nueva.cimas?.map((m) => [m.x, m.y])) !== JSON.stringify(S.cimas?.map((m) => [m.x, m.y])) || JSON.stringify(nueva.g.map((f) => f.map((c) => c === MURO))) !== JSON.stringify(S.g.map((f) => f.map((c) => c === MURO)));
  S = nueva;
  fase = sala.fase;
  turnStart = sala.turnStart;
  prepararPantalla(otroTablero);
}

async function aplicar(sala) {
  const evento = JSON.parse(sala.evento);
  const nueva = JSON.parse(sala.estado);
  // Si se ha saltado algo, va con retraso o es una partida nueva, se pone directamente
  if (sala.n !== n + 1 || cola.length > 2 || fase !== "juego" || !["jugada", "turno"].includes(evento.t)) {
    const empieza = evento.t === "inicio" && sala.n === n + 1;
    cargar(sala);
    if (empieza) saludar();
    return;
  }
  n = sala.n;
  turnStart = sala.turnStart;
  if (evento.t === "turno") {
    if (await animarCambio(nueva, evento.r)) empiezaTurno(evento.r);
    return;
  }
  S = nueva;
  if (await animarJugada(evento.quien, evento.a, evento.r) && evento.quien !== yo && !S.fin) decir(avisoMadera() || contarJugada(evento.quien, evento.a, evento.r));
}

async function vaciarCola() {
  if (aplicando) return;
  aplicando = true;
  try {
    while (cola.length > 0) {
      while (ocupado) await espera(40); // termina antes mi animación
      if (cola.length === 0) break;
      const sala = cola[0];
      const esta = partida;
      if (sala.n > n) await aplicar(sala);
      if (esta === partida) cola.shift(); // al cargar ya se ha vaciado
    }
  } finally {
    aplicando = false;
    if (S) pintar();
  }
}

// Conecta las salas de online.js con el juego
window.juego = {
  // Contenido inicial de una sala
  salaNueva: () => ({ n: 1, ...paquete(partidaElegida(), "sala", { t: "sala" }, window.ahora()) }),

  entrar(letra) {
    modo = "online";
    yo = +Object.keys(ASIENTOS).find((j) => ASIENTOS[j] === letra);
    n = -1;
    S = ultimaSala = null;
    cola.length = 0;
    dibujarBotones();
  },

  recibir(sala) {
    if (modo !== "online" || !sala.estado) return;
    ultimaSala = sala;
    jugadores = sala.jugadores || {};
    if (n === -1) {
      cargar(sala);
      if (yo === 1) recordarOpciones(S.modelo === "muros", S.mecanicas, S.cimas?.length > 0, somosVarios() ? undefined : S.g.length > 10, S.bosques?.length > 0, bandos(S).length, S.segundos);
      return;
    }
    if (sala.n > n && !cola.some((c) => c.n === sala.n)) {
      cola.push(sala);
      vaciarCola();
    } else {
      pintarSala(); // solo ha cambiado quién está conectado
    }
  },

  perderAsiento() {
    pantalla = "portada";
    salir();
    avisar("Otra persona ha ocupado tu sitio en la sala.");
  },

  salir
};

// Deja la página como antes de entrar en una partida
function salir() {
  partida++;
  modo = null;
  fase = "sala";
  yo = 1;
  jugadores = {};
  cola.length = 0;
  ocupado = false;
  S = nuevaPartida("clasico", false);
  dibujarBotones();
  prepararPantalla(true);
}

// ---------------- EMPEZAR ----------------
// Deja la pantalla lista para lo que haya en S y en fase
function prepararPantalla(otroTablero) {
  const cambiaLado = celdas.length !== S.g.length ** 2;
  usarTablero(S.g.length);
  herramienta = apuntando = pintado = null;
  if (!S.fin) {
    finalAvisado = false;
    if ($("final").open) $("final").close();
  }
  restante = segundosTurno() * 1000;
  relojEnMarcha = false;
  teniaMadera = tieneMadera(S, yo);
  $("obra").innerHTML = "";
  if (otroTablero || cambiaLado) $("agua").innerHTML = dibujarAgua(S.g, S.isla);
  // En las casillas en alto, el sitio donde se toca sube con el dibujo
  celdas.forEach((c, i) => { c.style.marginTop = `${-altoDe(S, Math.floor(i / size), i % size) * 100 / Z}%`; });
  celdas.forEach((c) => c.classList.remove("impacto"));
  decir("");
  pintar();
  prepararMapa();
}

function saludar() {
  decir(`Llevas a los ${BANDO[yo]}, en ${COLOR[yo]}. Pulsa junto a tu castillo para ampliarlo${S.mecanicas && S.permitidas?.length !== 0 ? " o elige una mecánica" : ""}.`);
}

// Partida o sala nueva. Online solo la prepara el Jugador A y les llega a los dos
function poner(estado, faseNueva) {
  if (modo === "online") {
    const evento = { t: faseNueva === "juego" ? "inicio" : "sala" };
    window.online.publicar(paquete(estado, faseNueva, evento, window.ahora()), null).catch(console.error);
    return;
  }
  partida++;
  ocupado = false;
  S = estado;
  fase = faseNueva;
  prepararPantalla(true);
  if (fase === "juego") saludar();
}

const puedoPreparar = () => modo !== null && yo === 1;

// ---------------- RELOJ ----------------
const tiempoRestante = () => (modo === "online" ? turnStart + segundosTurno() * 1000 - window.ahora() : restante);

function pintarReloj() {
  const seVe = fase === "juego" && !S.fin && (modo === "online" || S.turno === yo);
  const sinLimite = segundosTurno() === Infinity;
  const seg = Math.min(segundosTurno(), Math.max(0, Math.ceil(tiempoRestante() / 1000)));
  const enPausa = modo === "maquina" && $("guia").open && relojEnMarcha;
  $("tiempoTexto").innerText = !seVe || sinLimite ? "" : enPausa ? "⏸" : `${seg} s`;
  $("tiempoTexto").classList.toggle("prisa", seVe && S.turno === yo && seg <= 5);
}

// Con varios jugadores no se espera todo el turno de quien se ha desconectado. Sin límite de tiempo se le da
// un minuto, por si solo ha bloqueado el móvil
const msAusente = () => (segundosTurno() === Infinity ? 60000 : 5000);
const seHaIdo = (j) => somosVarios() && !conectadoEn(j);

let ultimoTic = performance.now();
setInterval(() => {
  const ahora = performance.now();
  const paso = Math.min(ahora - ultimoTic, 1000);
  ultimoTic = ahora;
  if (!S || modo === null || fase !== "juego" || S.fin) return;

  if (modo === "maquina") {
    // Se para con la guía abierta, durante las animaciones o si sales de la página
    if (relojEnMarcha && esMiMomento() && !document.hidden && !$("guia").open) restante = Math.max(0, restante - paso);
    if (restante === 0 && esMiMomento()) {
      terminarTurno("Se acabó el tiempo.");
    }
  } else if (!ocupado && cola.length === 0 && (tiempoRestante() <= (S.turno === yo ? 0 : -MARGEN_RIVAL_MS) ||
    (S.turno !== yo && seHaIdo(S.turno) && window.ahora() - turnStart >= msAusente()))) {
    terminarTurno(S.turno === yo ? "Se acabó el tiempo." : "");
  }
  pintarReloj();
}, 200);

// ---------------- FINAL ----------------
// Castillo del ganador con su corona; en empate, los dos juntos
function castilloFinal(primeros) {
  const ganador = primeros.length === 1 ? primeros[0] : 0;
  const fila = ganador ? [ganador, ganador, ganador] : primeros.flatMap((c) => [c, c]);
  const V = {
    g: [fila, fila], h: [fila.map((_, y) => (ganador && y === 1 ? 2 : 1)), fila.map(() => 1)],
    niebla: {}, diag: {}, puentes: [], rastro: []
  };
  const coronar = (x, y, c, e) => `<g class="puesta"><g transform="translate(${x} ${y}) scale(${e})"><g class="reluce">${corona(c)}</g></g></g>`;
  return svgCastillos(2, fila.length, dibujarCastillos(V) +
    (ganador ? coronar(60, 17, ganador, 1.5) : primeros.map((c, i) => coronar(40 + 80 * i, 38, c, 1.25)).join("")));
}

// Levanta el castillo pieza a pieza, dando la vuelta a la muralla, y al final
// pone la corona. Devuelve cuánto tarda en milisegundos.
function construirCastillo() {
  const dibujo = $("finalDibujo").querySelector("svg");
  if (sinMovimiento) return 0;
  const piezas = [...dibujo.children];
  const primera = piezas.findIndex((p) => p.tagName === "use"); // antes solo hay suelo
  const muralla = piezas.slice(primera).filter((p) => p.tagName !== "g");
  const torres = piezas.slice(primera).filter((p) => p.tagName === "g" && !p.classList.contains("puesta"));
  const coronas = piezas.filter((p) => p.classList.contains("puesta"));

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
  coronas.forEach((p) => animar(p, "coronando", ms));
  return ms + 500;
}

function mostrarFinal(cuenta) {
  const orden = bandos(S), varios = somosVarios();
  const puestos = orden.map((j) => cuenta[j]).sort((a, b) => b - a);
  const primeros = orden.filter((j) => cuenta[j] === puestos[0]);
  const ganador = primeros.length === 1 ? primeros[0] : 0;
  const dif = puestos[0] - puestos[1];
  const gano = ganador === yo;
  const rival = varios ? PUEBLO[ganador] : modo === "maquina" ? "la máquina" : "el rival";
  $("final").className = ganador ? TRAMO[ganador] : "empate";
  $("finalDibujo").innerHTML = castilloFinal(primeros);
  const titulo = !ganador ? "¡Empate!" : gano ? "¡Has ganado!" : `Gana ${rival}`;
  $("finalTitulo").innerText = titulo;
  const resumen = !ganador ? (varios ? `${primeros.map((j) => PUEBLO[j]).join(" y ")} han acabado igual de grandes.` : "Los dos castillos han acabado igual de grandes.")
    : varios ? `Los ${BANDO[ganador]} tienen ${plural(dif)} más que ${PUEBLO[orden.find((j) => j !== ganador && cuenta[j] === puestos[1])]}.`
    : `Los ${BANDO[ganador]} tienen ${plural(dif)} más.`;
  $("finalTexto").innerText = (cuenta[0] > 0 ? "Nadie ocupaba ya tierra libre. " : "") + resumen;
  // Online, la siguiente partida la empieza el Jugador A
  $("otraVez").hidden = yo !== 1;
  $("finalEspera").hidden = yo === 1;
  Object.keys(TRAMO).forEach((j) => {
    const tramo = $(`final${TRAMO[j][0].toUpperCase()}${TRAMO[j].slice(1)}`);
    tramo.hidden = !orden.includes(+j);
    tramo.innerText = cuenta[j];
    tramo.style.flexGrow = cuenta[j];
  });
  decir(`${titulo} ${puestos.slice(0, -1).join(", ")} a ${puestos[puestos.length - 1]}.`);
  $("confeti").innerHTML = "";
  window.pueblo?.pintarFinal();
  $("final").showModal();
  const tarda = construirCastillo();
  const esta = partida;
  setTimeout(() => {
    if (esta === partida) lanzarConfeti(gano);
  }, tarda);
}

function lanzarConfeti(hay) {
  $("confeti").innerHTML = !hay ? "" : Array(26).fill().map((_, i) =>
    `<i style="left:${(i * 37) % 100}%;background:${["#ffd866", "#6c9df2", "#f28585", "#8fdbe0"][i % 4]};animation-delay:${(i * 83) % 900}ms;animation-duration:${1500 + (i * 131) % 900}ms"></i>`).join("");
}

$("otraVez").addEventListener("click", () => { if (S.clasif) return window.pueblo.empezar(); if (puedoPreparar()) poner({ ...nuevaPartida(S.modelo, S.mecanicas, S.cimas?.length > 0, S.g.length, S.bosques?.length > 0, bandos(S).length), segundos: S.segundos }, "juego"); });
$("verTablero").addEventListener("click", () => $("final").close());

// ---------------- BOTONES ----------------
function elegir(h, texto) {
  if (!esMiMomento()) return;
  relojEnMarcha = true;
  herramienta = herramienta === h ? null : h;
  apuntando = null;
  decir(herramienta ? texto : "");
  pintar();
}

$("bTorreon").addEventListener("click", () => elegir("torreon", "Elige qué casilla tuya quieres reforzar."));
$("bPuente").addEventListener("click", () => elegir("puente", "Elige dónde acaba el puente: son las casillas marcadas."));
$("bPuente").addEventListener("click", () => {
  // Si alguna casilla marcada queda fuera de la vista, se enseña todo
  if (conZoom() && herramienta === "puente" && destinosPuente(vistaDe(S, yo)).some((a) => !seVeCasilla(a.x, a.y))) verTodo();
});
$("bCaballo").addEventListener("click", () => elegir("caballo", "Elige de cebo una casilla tuya que el rival pueda conquistar."));
$("bNiebla").addEventListener("click", () => elegir("niebla", "Elige dónde poner el caldero: una casilla libre junto a tu castillo."));
$("bZapadores").addEventListener("click", () => elegir("zapadores", "Elige de dónde salen los zapadores."));
$("bColono").addEventListener("click", () => {
  if (!esMiMomento()) return;
  relojEnMarcha = true;
  herramienta = apuntando = null;
  mover({ t: "colono", c: COSTE.colono });
});
$("bPasar").addEventListener("click", () => {
  if (!esMiMomento()) return;
  relojEnMarcha = true;
  terminarTurno();
});

S = nuevaPartida("clasico", false);
