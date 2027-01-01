// ==================== MAPAS GRANDES: MOVER CON UN DEDO Y AMPLIAR CON DOS ====================
// Se carga después de juego.js. En el tablero de 10×10 no hace nada: cabe entero.
const conZoom = () => size > 10;
const ZOOM_MAXIMO = 3;
const ARRASTRE_PX = 9; // menos que esto es un toque, no un arrastre

const vista = { e: 1, x: 0, y: 0 }; // escala y posición del tablero dentro del marco
let cerca = null;                   // última vista ampliada, para volver a ella
let movidaPorMi = false;            // si tocas el mapa en el turno del rival, no se mueve solo
const dedos = new Map();
let gesto = null;

function colocar(suave = false) {
  const lado = $("mapa").clientWidth;
  vista.e = Math.min(ZOOM_MAXIMO, Math.max(1, vista.e));
  const tope = lado - lado * vista.e;
  vista.x = Math.min(0, Math.max(tope, vista.x));
  vista.y = Math.min(0, Math.max(tope, vista.y));
  $("tablero").classList.toggle("suave", suave && !sinMovimiento);
  $("tablero").style.transform = vista.e === 1 ? "" : `translate(${vista.x}px, ${vista.y}px) scale(${vista.e})`;
  $("btnVista").innerText = vista.e > 1.05 ? "Ver todo" : "Acercar";
}

function irAVista(v, suave = true) {
  Object.assign(vista, v);
  colocar(suave);
}

// Vista ampliada con una casilla en el centro
function vistaDeCasilla(x, y, e = 1.7) {
  const lado = $("mapa").clientWidth, hueco = 11, paso = (lado - 2 * hueco) / size;
  return { e, x: lado / 2 - (hueco + (y + 0.5) * paso) * e, y: lado / 2 - (hueco + (x + 0.5) * paso) * e };
}

function miCastillo() {
  const base = S.bases?.find((b) => b.c === yo);
  return base ? [base.x, base.y] : yo === 1 ? [0, 0] : [size - 1, size - 1];
}
const verTodo = () => irAVista({ e: 1, x: 0, y: 0 });

// ¿Se ve entera esta casilla ahora mismo?
function seVeCasilla(x, y) {
  const lado = $("mapa").clientWidth, paso = ((lado - 22) / size) * vista.e;
  const a = vista.x + 11 * vista.e + y * paso, b = vista.y + 11 * vista.e + x * paso;
  return a >= -2 && b >= -2 && a + paso <= lado + 2 && b + paso <= lado + 2;
}

// Al preparar un tablero: cerca de tu castillo si acaba de empezar; si no, entero
function prepararMapa() {
  dedos.clear();
  gesto = null;
  movidaPorMi = false;
  $("mapa").classList.toggle("amplio", conZoom());
  $("mapa").classList.toggle("isla", Boolean(S.isla));
  $("btnVista").hidden = !conZoom();
  cerca = null;
  Object.assign(vista, { e: 1, x: 0, y: 0 });
  if (conZoom() && fase === "juego" && !S.fin) {
    cerca = vistaDeCasilla(...miCastillo());
    if (S.turno === yo && S.g.flat().filter((c) => c === yo).length === 1) Object.assign(vista, cerca);
  }
  colocar();
}

// En el turno del rival se ve el mapa entero, para no perderse nada; en el tuyo vuelve donde estabas
function mapaDelTurno() {
  if (!conZoom()) return;
  if (S.fin) return verTodo();
  if (S.turno !== yo) {
    if (vista.e > 1.05) cerca = { ...vista };
    movidaPorMi = false;
    verTodo();
  } else if (!movidaPorMi && cerca) {
    irAVista(cerca);
  }
}

// ---------------- DEDOS ----------------
const enMapa = (e) => {
  const r = $("mapa").getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
};

// Punto de partida del gesto con los dedos que haya puestos
function empezarGesto(celda = null) {
  const p = [...dedos.values()];
  gesto = {
    celda, arrastra: celda === null, vista: { ...vista },
    centro: { x: p.reduce((s, d) => s + d.x, 0) / p.length, y: p.reduce((s, d) => s + d.y, 0) / p.length },
    largo: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0
  };
}

$("mapa").addEventListener("pointerdown", (e) => {
  if (!conZoom() || dedos.size === 2) return;
  e.preventDefault();
  try { $("mapa").setPointerCapture(e.pointerId); } catch { /* toque simulado */ }
  dedos.set(e.pointerId, enMapa(e));
  empezarGesto(dedos.size === 1 ? e.target.closest(".celda") : null);
});

$("mapa").addEventListener("pointermove", (e) => {
  if (!dedos.has(e.pointerId)) return;
  dedos.set(e.pointerId, enMapa(e));
  const p = [...dedos.values()];
  const centro = { x: p.reduce((s, d) => s + d.x, 0) / p.length, y: p.reduce((s, d) => s + d.y, 0) / p.length };
  if (!gesto.arrastra && Math.hypot(centro.x - gesto.centro.x, centro.y - gesto.centro.y) < ARRASTRE_PX) return;
  gesto.arrastra = true;
  movidaPorMi = true;
  $("mapa").classList.add("moviendo");
  const e1 = p.length > 1 && gesto.largo > 0
    ? Math.min(ZOOM_MAXIMO, Math.max(1, gesto.vista.e * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) / gesto.largo)) : gesto.vista.e;
  // El punto que estaba bajo los dedos sigue bajo los dedos
  const k = e1 / gesto.vista.e;
  Object.assign(vista, { e: e1, x: centro.x - (gesto.centro.x - gesto.vista.x) * k, y: centro.y - (gesto.centro.y - gesto.vista.y) * k });
  colocar();
});

function soltarDedo(e) {
  if (!dedos.delete(e.pointerId)) return;
  if (dedos.size > 0) return empezarGesto(); // queda un dedo: sigue moviendo, ya no es un toque
  $("mapa").classList.remove("moviendo");
  const { arrastra, celda } = gesto;
  gesto = null;
  if (vista.e > 1.05) cerca = { ...vista };
  if (arrastra || !celda || e.type !== "pointerup") return;
  const i = celdas.indexOf(celda);
  if (i >= 0) pulsar(Math.floor(i / size), i % size);
}
["pointerup", "pointercancel"].forEach((t) => $("mapa").addEventListener(t, soltarDedo));

// Con ratón, la rueda amplía hacia donde apunta
$("mapa").addEventListener("wheel", (e) => {
  if (!conZoom()) return;
  e.preventDefault();
  const p = enMapa(e), antes = vista.e;
  const e1 = Math.min(ZOOM_MAXIMO, Math.max(1, antes * Math.exp(-e.deltaY / 400)));
  irAVista({ e: e1, x: p.x - (p.x - vista.x) * e1 / antes, y: p.y - (p.y - vista.y) * e1 / antes }, false);
  if (vista.e > 1.05) cerca = { ...vista };
  movidaPorMi = true;
}, { passive: false });

$("btnVista").addEventListener("click", () => {
  movidaPorMi = true;
  if (vista.e > 1.05) {
    cerca = { ...vista };
    verTodo();
  } else {
    irAVista(cerca || vistaDeCasilla(...miCastillo()));
  }
});
window.addEventListener("resize", () => colocar());
