// ==================== GUÍA ANIMADA DE LAS MECÁNICAS ====================
// Cada fotograma: 3 filas de 5 casillas y su explicación, dibujado igual que el juego.
// a tuya, r rival, # agua, N caldero con su niebla, ? tapada por niebla rival, T torreón, Z zapadores, H caballo escondido,
// h caballo ya conquistado por el rival, A aldea, c colono andando
const pasoHecho = (x, y, a, b) => ({ x, y, a, b, c: 1 });
function minijuego(filas, extra = {}) {
  const celda = (f) => filas.map((fila) => [...fila].map(f));
  const V = {
    g: celda((c) => ("aNTZAH".includes(c) ? 1 : "rh".includes(c) ? 2 : c === "#" ? MURO : 0)),
    h: celda((c) => (c === "T" ? 2 : 1)),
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
  // El caballo se abre y los soldados saltan a las casillas que recuperan
  if (extra.asalto) {
    const [de, ...a] = extra.asalto.map(([x, y]) => centro(x, y));
    dibujo += `<g transform="translate(${de}) scale(1.1)">${caballoTroya(1, true)}</g>` + a.map(([x, y]) =>
      `<g transform="translate(${x} ${y}) scale(0.8)"><g class="salta" style="--x: ${(de[0] - x) / 0.8}px; --y: ${(de[1] - y) / 0.8}px">${soldado(1)}</g></g>`).join("");
  }
  return svgCastillos(filas.length, filas[0].length, dibujo);
}

const GUIA = [
  { nombre: "Conquistar", cuando: "siempre", coste: `${num(COSTE.conquistar)} mov. o gratis`, gesto: "Dos formas de quitarle casillas al rival", dibujo: () => minijuego(["ar"]),
    dato: `<b>1. Abrir brecha (${num(COSTE.conquistar)} movimientos):</b> pulsa una casilla rival pegada a la tuya. No se puede si es un torreón o si tiene castillo suyo a los dos lados, arriba y abajo o izquierda y derecha. En el borde y junto al agua le bastan dos casillas suyas al lado. Lo que conquistas es tuyo hasta que el rival vuelva a atacarlo.<br>
      <b>2. Rodearla en C (gratis):</b> si tu castillo la rodea y queda en línea recta entre dos casillas tuyas, cae sola, aunque esté protegida. Para llevarte 2 seguidas necesitas 2 tuyas a cada lado; para 3, 3. A un torreón solo le quita el refuerzo.`,
    pasos: [["1. Pulsa una casilla rival pegada a la tuya", ["...rr", ".aarr", "....."]], [`Pagas ${num(COSTE.conquistar)} y es tuya`, ["...rr", ".aaar", "....."]],
      ["Así no: el rival la sujeta por arriba y por abajo", ["...r.", ".aar.", "...r."]],
      ["2. Empieza a rodear la casilla", ["aaa..", "aarrr", "a...."]], ["Cierra la C: queda entre dos tuyas", ["aaa..", "aarrr", "aaa.."]],
      ["Y cae gratis", ["aaa..", "aaarr", "aaa.."]]] },
  { nombre: "Tierra cercada", cuando: "siempre", coste: "Gratis", gesto: "No tienes que hacer nada", dibujo: () => minijuego(["a."]),
    dato: `Si una zona libre solo toca tu castillo, al empezar tu turno se ocupan solas hasta ${CERCO} casillas. Si un rival llega a tocarla, deja de llenarse hasta que lo eches.<br>
      <b>Final:</b> la partida acaba cuando no queda tierra libre, o si pasan ${RONDAS_QUIETAS} rondas sin que nadie ocupe ninguna.`,
    pasos: [["Solo tu castillo toca esta zona", ["aaaar", "...ar", "aaaar"]], ["Al empezar tu turno se ocupan solas", ["aaaar", "aaaar", "aaaar"]]] },
  { nombre: "Bosque", cuando: "bosques", coste: "Tres ventajas", gesto: "Ocupa sus casillas, a su precio normal", dibujo: () => svgCastillos(1, 1, `<g transform="translate(20 23)">${ARBOLEDA}</g>`),
    dato: `<b>Escondite:</b> el rival no ve si una casilla del bosque es tuya ni lo que pones dentro, hasta que choca con ella. Tú tampoco ves las suyas.<br>
      <b>Emboscada:</b> una vez por turno, conquistar una casilla pegada a tu bosque cuesta ${num(COSTE.conquistar - 1)} en vez de ${num(COSTE.conquistar)}.<br>
      <b>Madera:</b> si tienes el bosque entero, tus puentes cuestan ${num(COSTE.puente - 1)} en vez de ${num(COSTE.puente)}.`,
    pasos: [["Entra en el bosque", ["a...r", "a..rr", "a...r"], { bosques: [[[0, 1], [1, 1], [1, 2]]] }],
      ["Tú ves tu castillo…", ["aa..r", "aaarr", "a...r"], { bosques: [[[0, 1], [1, 1], [1, 2]]] }],
      ["…pero el rival solo ve árboles", ["a...r", "a..rr", "a...r"], { bosques: [[[0, 1], [1, 1], [1, 2]]] }],
      [`Emboscada: conquistas desde el bosque por ${num(COSTE.conquistar - 1)}`, ["aa..r", "aaaar", "a...r"], { bosques: [[[0, 1], [1, 1], [1, 2]]] }]] },
  { nombre: "Cima", cuando: "cimas", coste: `${num(COSTE.cima)} mov.`, gesto: "Pulsa el bloque más alto", dibujo: () => svgCastillos(1, 1, `<g transform="translate(20 20)">${bloqueCima(1)}</g>`),
    dato: "Se sube desde cualquier casilla de la ladera, que se ocupa y se conquista a su precio normal. Al tomar la cima te quedas toda la ladera, también lo del rival. El agua no cambia y los torreones aguantan.<br><b>Cada vez que cambia de manos cuesta 1 más:</b> 3, 4 y 5. Después lleva un candado y es de su dueño hasta el final.",
    pasos: [["Entra en la ladera", ["a..r.", "aa.r.", "a...."], { cimas: [{ x: 1, y: 2 }] }], ["Sube a la cima y es todo tuyo", ["aaaa.", "aaaa.", "aaaa."], { cimas: [{ x: 1, y: 2 }] }], ["Si el rival sube, lo pierdes todo de golpe", ["arrr.", "arrr.", "arrr."], { cimas: [{ x: 1, y: 2 }] }]] },
  { nombre: "Torreón", coste: `${num(COSTE.torreon)} mov.`, gesto: "Botón Torreón y una casilla tuya", icono: ["T"],
    dato: "Refuerza la casilla: nadie puede conquistarla. Una captura en línea le quita un nivel por turno.",
    pasos: [["Una casilla cualquiera se puede perder", [".....", "aaarr", "....."]], ["Elígela y levanta un torreón", [".....", "aaTrr", "....."]], ["El rival ya no puede con ella", ["...rr", "aaTrr", "...rr"]]] },
  { nombre: "Puente", coste: `${num(COSTE.puente)} mov.`, gesto: "Botón Puente y dónde acaba", icono: null, dibujo: () => PUENTE,
    dato: "Cruza una casilla de agua o del rival, en línea recta. Sale de cualquier casilla tuya que no sea un torreón. Uno por turno. Cae si pierdes uno de los dos extremos.",
    pasos: [["El agua te corta el paso", ["a....", "aa#..", "a...."]], ["El puente baja y ganas el otro lado", ["a....", "aa#a.", "a...."], { puentes: [pasoHecho(1, 1, 1, 3)] }], ["Desde ahí sigues avanzando", ["a..a.", "aa#aa", "a..a."], { puentes: [pasoHecho(1, 1, 1, 3)] }]] },
  { nombre: "Zapadores", coste: `${num(COSTE.zapadores)} mov.`, gesto: "Botón Zapadores, casilla y dirección", icono: ["Z"],
    dato: "Avanzan gratis al empezar cada turno tuyo, hasta que choquen o te conquisten su casilla. Un grupo activo por jugador.",
    pasos: [["Elige de dónde salen y hacia dónde", [".....", ".....", "aZ..."]], ["Siguiente turno: cavan una casilla", [".....", "..Z..", "aa..."], { rastro: [pasoHecho(2, 1, 1, 2)] }], ["Y otra más, sin gastar nada", ["...Z.", "..a..", "aa..."], { rastro: [pasoHecho(2, 1, 1, 2), pasoHecho(1, 2, 0, 3)] }]] },
  { nombre: "Niebla", coste: `${num(COSTE.niebla)} mov.`, gesto: "Botón Niebla y dónde va el caldero", icono: null, dibujo: () => CALDERO,
    dato: `Llega a ${RADIO_NIEBLA} casillas del caldero y dura ${TURNOS_NIEBLA} turnos. El rival solo ve nubes y sus propias casillas. Se apaga antes si conquista el caldero. Una activa por jugador.`,
    pasos: [["Pones el caldero junto a tu castillo", ["a...r", "aN..r", "a...r"]], ["El rival solo ve nubes", ["???.r", "????r", "???.r"]], ["Si choca con tu castillo, pierde el movimiento", ["???.r", "??arr", "???.r"]], ["Al apagarse, se ve todo", ["a...r", "aaarr", "a...r"]]] },
  { nombre: "Caballo de Troya", coste: `${num(COSTE.caballo)} mov.`, gesto: "Botón Caballo y una casilla tuya", icono: ["H"],
    dato: "Solo lo ves tú. Tiene que ir en una casilla sin proteger, para que el rival pueda picar. Al empezar tu turno recuperas la casilla y las rivales de al lado que no estén protegidas. Uno escondido por jugador.",
    pasos: [["Escóndelo en una casilla que quieras perder", ["..r..", "aaHrr", "....."]], ["El rival la conquista sin sospechar", ["..r..", "aahrr", "....."]], ["En tu turno se abre y saltan los soldados", ["..r..", "aarrr", "....."], { asalto: [[1, 2], [0, 2], [1, 3]] }], ["Recuperas la casilla y las de al lado", ["..a..", "aaaar", "....."]]] },
  { nombre: "Colono", coste: `${num(COSTE.colono)} mov.`, gesto: "Botón Colono: sale solo", icono: null,
    dato: "Funda una aldea en una casilla libre al azar a la que pueda llegar andando. El agua y el castillo rival le cortan el paso. Uno por turno.",
    pasos: [["Sale de tu castillo", ["ac...", "a.#..", "a.#.."]], ["Camina por casillas libres", ["a..c.", "a.#..", "a.#.."]], ["Se para donde quiere y funda una aldea", ["a....", "a.#.A", "a.#.."]]] }
];

const CALDERO = `<svg viewBox="-20 -20 40 40" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${caldero(1)}<g transform="translate(1 -11) scale(0.95)">${NUBE}</g></svg>`;
const PUENTE = `<svg viewBox="0 0 40 40" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${dibujarAgua([[MURO]])}<g transform="translate(-1 20) scale(0.72)">${levadizo(1)}</g></svg>`;
const COLONO = `<svg viewBox="0 0 40 40" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g transform="translate(20 21) scale(1.12)">${colono(1, -0.7)}</g></svg>`;

// Las piezas se dibujan con el color de los Xelvanos; para los demás se cambian al suyo
const enMiColor = (dibujo) => (yo === 1 ? dibujo
  : [CLARO, OSCURO, TRAZO, PALIDO].reduce((d, color) => d.replaceAll(color[1], color[yo]), dibujo).replaceAll("#muralla1", `#muralla${yo}`));

function dibujarBotones() {
  const poner = (id, dibujo) => { $(id).querySelector(".dibujo").innerHTML = enMiColor(dibujo); };
  poner("bTorreon", minijuego(["T"]));
  poner("bPuente", PUENTE);
  poner("bZapadores", minijuego(["Z"]));
  poner("bNiebla", CALDERO);
  poner("bCaballo", `<svg viewBox="-20 -20 40 40" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${caballoTroya(1)}</svg>`);
  poner("bColono", COLONO);
}

GUIA.forEach((m) => {
  const t = document.createElement("article");
  t.className = "tarjeta";
  t.innerHTML = `<header><div class="icono">${m.icono ? minijuego(m.icono) : m.dibujo ? m.dibujo() : COLONO}</div>
      <div><h3>${m.nombre}</h3><p class="gesto">${m.gesto}</p></div><span class="coste">${m.coste}</span></header>
    <div class="pasos" tabindex="0" role="group" aria-label="Pasos de ${m.nombre}: desliza o usa las flechas"><div class="mini"></div>
    <p class="paso"></p><div class="puntos" aria-hidden="true">${"<i></i>".repeat(m.pasos.length)}</div></div><p class="dato">${m.dato}</p>`;
  $("tarjetas").appendChild(t);
  m.tarjeta = t;
  controlarPasos(m);
});

function pintarPaso(m, n) {
  m.paso = n;
  const [texto, filas, extra] = m.pasos[n];
  m.tarjeta.querySelector(".paso").innerText = texto;
  m.tarjeta.querySelectorAll(".puntos i").forEach((p, i) => p.classList.toggle("activo", i === n));
  m.tarjeta.querySelector(".mini").innerHTML = minijuego(filas, extra);
}

// Los pasos avanzan solos hasta que los mueves tú: deslizando (con el dedo puesto puedes recorrerlos todos,
// adelante y atrás) o tocando a la derecha o a la izquierda del dibujo. Mientras mantienes pulsado, se para
const DESLIZAR_PX = 45;
function controlarPasos(m) {
  const zona = m.tarjeta.querySelector(".pasos");
  const ir = (n) => {
    m.manual = true;
    pintarPaso(m, (n + m.pasos.length) % m.pasos.length);
  };
  let toque = null; // { id, x, paso, hora, movido }
  zona.addEventListener("pointerdown", (e) => {
    if (toque || e.button !== 0) return;
    toque = { id: e.pointerId, x: e.clientX, paso: m.paso, hora: performance.now(), movido: false };
    m.quieta = true;
    try { zona.setPointerCapture(e.pointerId); } catch { /* toque simulado */ }
  });
  zona.addEventListener("pointermove", (e) => {
    if (e.pointerId !== toque?.id) return;
    const pasos = Math.trunc((toque.x - e.clientX) / DESLIZAR_PX); // hacia la izquierda, adelante
    if (Math.abs(toque.x - e.clientX) > 10) toque.movido = true;
    // Con el dedo puesto se para en el primero y en el último, para no perderse
    const n = Math.min(m.pasos.length - 1, Math.max(0, toque.paso + pasos));
    if (n !== m.paso) ir(n);
  });
  const soltar = (e) => {
    if (e.pointerId !== toque?.id) return;
    const { x, paso, hora, movido } = toque;
    const dx = x - e.clientX;
    toque = null;
    m.quieta = false;
    if (e.type !== "pointerup") return;
    if (!movido && performance.now() - hora < 350) {
      const r = zona.getBoundingClientRect();
      ir(paso + (e.clientX > r.left + r.width / 2 ? 1 : -1));
    } else if (movido && m.paso === paso && Math.abs(dx) > 20 && Math.abs(dx) < DESLIZAR_PX) {
      ir(paso + Math.sign(dx)); // un gesto corto también cuenta
    }
  };
  ["pointerup", "pointercancel"].forEach((t) => zona.addEventListener(t, soltar));
  zona.addEventListener("keydown", (e) => {
    const salto = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!salto) return;
    e.preventDefault();
    ir(m.paso + salto);
  });
}

let relojGuia = null;
function moverGuia() {
  GUIA.forEach((m) => { if (!m.manual && !m.quieta) pintarPaso(m, (m.paso + 1) % m.pasos.length); });
}
$("guia").addEventListener("toggle", () => {
  clearInterval(relojGuia);
  pintarReloj();
  if (!$("guia").open) return;
  GUIA.forEach((m) => {
    m.manual = m.quieta = false;
    pintarPaso(m, 0);
  });
  if (!sinMovimiento) relojGuia = setInterval(moverGuia, 1700);
  $("guia").scrollIntoView({ behavior: sinMovimiento ? "auto" : "smooth", block: "start" });
});
$("cerrarGuia").addEventListener("click", () => {
  $("guia").open = false;
  window.scrollTo({ top: 0, behavior: sinMovimiento ? "auto" : "smooth" });
});
dibujarBotones();
prepararPantalla(true);
