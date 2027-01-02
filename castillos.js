// ==================== DIBUJO DE LOS CASTILLOS ====================
// Las casillas juntas de un jugador forman un castillo rodeado por una muralla
// continua. Todo se dibuja en un solo SVG con casillas de 40 x 40.
const Z = 40;
const GROSOR = 9;
const COLORES = [1, 2, 4, 5]; // rojo, azul, verde y amarillo; el 3 es el agua
const TRAZO = { 1: "#4a0c0c", 2: "#0a1f47", 4: "#0f3a1e", 5: "#4d3300" };
const CLARO = { 1: "#f28585", 2: "#6c9df2", 4: "#74c98a", 5: "#f6c453" };
const OSCURO = { 1: "#cf5e5e", 2: "#4576cf", 4: "#469c5f", 5: "#cf9526" };
const PALIDO = { 1: "#fde0e0", 2: "#dbe7fd", 4: "#dcf4e1", 5: "#fdf0cf" };
const PIEDRA = "#6b7080";
const MADERA = "#d9a066";
const MADERA_OSCURA = "#7a4a21";
const LADOS = [[-1, 0], [0, 1], [1, 0], [0, -1]]; // arriba, derecha, abajo, izquierda

const rect = (x, y, w, h, relleno, borde = "none", grosor = 0, r = 0) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${relleno}" stroke="${borde}" stroke-width="${grosor}"/>`;
const circulo = (x, y, r, relleno, borde, grosor) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${relleno}" stroke="${borde}" stroke-width="${grosor}"/>`;
const linea = (d, borde, grosor, relleno = "none", extra = "") =>
  `<path d="${d}" stroke="${borde}" stroke-width="${grosor}" fill="${relleno}" ${extra}/>`;

// Piezas que se repiten mucho: se definen una vez y se reutilizan
const DEFINICIONES = COLORES.map((c) => `<g id="muralla${c}">${rect(0, 0, Z, GROSOR, OSCURO[c])}
    ${[2.7, 16, 29.3].map((x) => rect(x, -1.5, 8, 7, CLARO[c], TRAZO[c], 1.2, 1)).join("")}
    ${linea(`M0 ${GROSOR}H${Z}`, TRAZO[c], 1.4)}</g>`).join("");

function torreon(c) {
  const almenas = [[1, 1], [15.5, 1], [30, 1], [1, 15.5], [30, 15.5], [1, 30], [15.5, 30], [30, 30]];
  return rect(1, 1, 38, 38, OSCURO[c], TRAZO[c], 2, 3) +
    almenas.map(([x, y]) => rect(x, y, 9, 9, CLARO[c], TRAZO[c], 1.5, 1.5)).join("") +
    rect(8, 8, 24, 24, PALIDO[c], TRAZO[c], 1.4, 2);
}

// Puente levadizo: empieza en 0,0 y va hacia la derecha
function levadizo(c) {
  let s = "";
  for (let i = 0; i < 8; i++) s += rect(i * 7.25, -9, 7.25, 18, i % 2 ? MADERA : "#c98d50", MADERA_OSCURA, 1, 1);
  return s + rect(0, -9, 4, 18, PIEDRA, TRAZO[c], 1.2, 1) + rect(54, -9, 4, 18, PIEDRA, TRAZO[c], 1.2, 1) +
    linea("M-4 -14L36 -8M-4 14L36 8", TRAZO[c], 2.6, "none", 'stroke-dasharray="3.5 3.2"') +
    circulo(-4, -14, 3.4, OSCURO[c], TRAZO[c], 1.4) + circulo(-4, 14, 3.4, OSCURO[c], TRAZO[c], 1.4);
}

const giroDiagonal = (dx, dy) => (dx < 0 ? (dy > 0 ? 45 : -45) : (dy > 0 ? 135 : -135));

// Zapador visto desde arriba; el pico va aparte para poder moverlo
function zapador(c, dx, dy, anguloPico = 0) {
  return `<g transform="rotate(${giroDiagonal(dx, dy)} 20 20) translate(20 20) scale(1.12) translate(-20 -20)">
    <g class="pico" transform="rotate(${anguloPico} 24 22)">
      ${linea("M25 24V-2", TRAZO[c], 5)}${linea("M25 24V-2", MADERA, 2.4)}
      ${linea("M16 4Q25 -8 34 4", TRAZO[c], 6)}${linea("M16 4Q25 -8 34 4", PIEDRA, 3)}
      ${linea("M11 21L22 15M28 21L26 11", TRAZO[c], 5.5)}${linea("M11 21L22 15M28 21L26 11", CLARO[c], 2.8)}</g>
    <ellipse cx="20" cy="23" rx="12" ry="7" fill="${OSCURO[c]}" stroke="${TRAZO[c]}" stroke-width="2"/>
    ${circulo(19, 23, 7.6, CLARO[c], TRAZO[c], 2)}${circulo(19, 23, 3.6, PIEDRA, TRAZO[c], 1.3)}</g>`;
}

// Aldea fundada por un colono, centrada en 0,0. obra: de 0 (solar) a 1 (terminada)
function aldea(c, obra = 1) {
  const alto = 13 * Math.min(1, obra / 0.65);
  return rect(-9, 10 - alto, 18, alto, "#fff4d6", TRAZO[c], 1.8, 1.5) +
    (obra > 0.5 ? rect(-2.8, 3, 5.6, 7, MADERA_OSCURA, TRAZO[c], 1.2, 1) : "") +
    (obra > 0.7 ? linea("M-12.5 -2L0 -13L12.5 -2Z", TRAZO[c], 1.8, OSCURO[c]) : "");
}

// Colono con sombrero y hatillo, centrado en 0,0. paso: de -1 a 1; martillo: ángulo o null
function colono(c, paso = 0, haciaIzquierda = false, martillo = null) {
  return `<g transform="translate(0 ${-Math.abs(paso) * 2}) scale(${haciaIzquierda ? -1.15 : 1.15} 1.15)">
    ${linea(`M-3 7L${-3 + paso * 4} 14M3 7L${3 - paso * 4} 14`, TRAZO[c], 3.4)}
    ${martillo === null
      ? linea("M-13 -1L7 -8", MADERA_OSCURA, 2) + circulo(-12, 1, 4.8, MADERA, TRAZO[c], 1.5)
      : `<g transform="rotate(${martillo} 5 2)">${linea("M5 2L15 -5", MADERA_OSCURA, 2.4)}${linea("M12 -9L18 -1", TRAZO[c], 6)}${linea("M12 -9L18 -1", PIEDRA, 3.4)}</g>`}
    ${linea("M-7 9Q-8 -3 0 -3Q8 -3 7 9Z", TRAZO[c], 1.8, CLARO[c])}
    ${circulo(0, -7, 5.6, "#f3cfa5", TRAZO[c], 1.6)}${circulo(3, -7, 0.9, TRAZO[c], "none", 0)}
    ${linea("M-5 -10Q-4 -16 0 -16Q4 -16 5 -10Z", TRAZO[c], 1.5, MADERA)}${linea("M-9 -10H9", TRAZO[c], 4)}${linea("M-9 -10H9", MADERA, 1.8)}</g>`;
}

// Caballo de Troya visto de lado, centrado en 0,0. abierto: con la trampilla bajada
function caballoTroya(c, abierto = false) {
  const patas = "M-9 11V3M-4 11V3M4 11V3M9 11V3", crin = "M3.5 -7L7.5 -17.5L11 -20";
  return rect(-15, 11, 30, 4, MADERA_OSCURA, TRAZO[c], 1.5, 1.5) +
    circulo(-10, 16, 3.4, MADERA, TRAZO[c], 1.5) + circulo(10, 16, 3.4, MADERA, TRAZO[c], 1.5) +
    linea(patas, TRAZO[c], 5) + linea(patas, MADERA, 2.4) + linea("M-13 -3Q-19 0 -17 7", TRAZO[c], 3.4) +
    linea("M-13 5V-3Q-12 -7 -7 -7H4L8 -17L12 -19L13 -16L19 -11L17 -7L12 -8L12 3Q12 5 10 5Z", TRAZO[c], 1.8, MADERA) +
    linea(crin, TRAZO[c], 5) + linea(crin, CLARO[c], 2.6) + circulo(13, -13, 1.1, TRAZO[c], "none", 0) +
    rect(-8, -4, 9, 7.5, abierto ? TRAZO[c] : "#c98d50", MADERA_OSCURA, 1.3, 1) +
    (abierto ? linea("M-8 3.5L-13 9", MADERA_OSCURA, 3) : linea("M-3.5 -4V3.5", MADERA_OSCURA, 1.2));
}

const NUBE = linea("M-9 5Q-13 5 -12 1Q-11 -3 -7 -3Q-6 -8 -1 -7Q4 -9 6 -4Q11 -5 11 0Q12 5 8 5Z", "#a9afc0", 1.3, "#eef0f6");

// Caldero que fabrica la niebla, centrado en 0,0. La llama mengua según lo que queda
function caldero(c, quedan = TURNOS_NIEBLA) {
  const t = TRAZO[c], fuego = 0.45 + 0.45 * quedan / TURNOS_NIEBLA;
  const llama = (x) => `<g transform="translate(${x} 15) scale(${fuego})"><g class="llama">${
    linea("M0 -9Q5 -4 4 0Q3 3 0 3Q-3 3 -4 0Q-5 -4 0 -9Z", "#b8431a", 1.2, "#ff8a3c")}</g></g>`;
  return llama(-4) + llama(4) + linea("M-9 9L-12 15M9 9L12 15", t, 3) +
    linea("M-12 -3Q-15 12 0 13Q15 12 12 -3Z", t, 1.8, "#3a3f52") + linea("M-11 3H11", CLARO[c], 2.6) +
    `<ellipse cx="0" cy="-3" rx="13" ry="4.4" fill="${PIEDRA}" stroke="${t}" stroke-width="1.8"/>
     <ellipse cx="0" cy="-3" rx="10" ry="2.8" fill="#6fd6b0" stroke="${t}" stroke-width="1"/>`;
}

// Casillas cubiertas para quien mira: la niebla del rival (opaca) y la suya (se ve a través)
function casillasConNiebla(V, jugador) {
  const rival = [], mia = [];
  const n = V.niebla[jugador];
  V.g.forEach((fila, x) => fila.forEach((c, y) => {
    // Las nubes suben con la casilla, y un poco más si es la cima
    const sube = altoDe(V, x, y) + (esCima(V, x, y) ? 6 : hayBosque(V, x, y) ? 9 : 0);
    if (V.velo?.[x][y] === 1) rival.push([x, y, sube]);
    else if (n && enRombo(n, x, y) && [0, MURO, jugador].includes(c) && !n.vistas.some((i) => i % 1000 === clave(x, y))) mia.push([x, y, sube]);
  }));
  return { rival, mia };
}

function dibujarNubes(casillas, opaca) {
  if (casillas.length === 0) return "";
  const fondo = casillas.map(([x, y, sube = 0]) => rect(y * Z - 0.5, x * Z - 0.5 - sube, Z + 1, Z + 1 + sube, "#e3e7ef", "none", 0, 5)).join("");
  // Posiciones y tamaños variados, pero siempre los mismos en cada casilla
  const nubes = casillas.map(([x, y, sube = 0]) => [[11, 13 - sube], [28, 27 - sube / 2]].map(([a, b], i) =>
    `<g transform="translate(${y * Z + a + (x * 7 + y * 5 + i * 3) % 7} ${x * Z + b + (x * 5 + y * 11 + i * 5) % 7}) scale(${1.15 + ((x + y + i) % 3) * 0.2})">${NUBE}</g>`).join("")).join("");
  return `<g opacity="${opaca ? 1 : 0.38}">${fondo}<g class="deriva">${nubes}</g></g>`;
}

// Corona centrada en 0,0, con las joyas del color del bando: marca dónde empieza cada uno y quién gana
function corona(c) {
  return linea("M-11 8L-13 -6L-6 0L0 -11L6 0L13 -6L11 8Z", TRAZO[c], 2.2, "#ffd866") +
    linea("M-10.4 4.5H10.4", TRAZO[c], 1.3) + [[-13, -7], [0, -12], [13, -7]].map(([x, y]) => circulo(x, y, 2.3, "#fff3c4", TRAZO[c], 1.4)).join("") +
    circulo(0, 0.6, 2, CLARO[c], TRAZO[c], 1.1);
}

// Soldado con lanza y escudo, centrado en 0,0
function soldado(c) {
  return linea("M-3 7V13M3 7V13", TRAZO[c], 3.2) + linea("M11 12V-15", TRAZO[c], 3.2) + linea("M11 12V-13", MADERA, 1.4) +
    linea("M8.6 -12L11 -18L13.4 -12Z", TRAZO[c], 1, "#c3c8d4") + linea("M-6.5 8Q-7 -3 0 -3Q7 -3 6.5 8Z", TRAZO[c], 1.7, CLARO[c]) +
    circulo(0, -7, 5.2, "#f3cfa5", TRAZO[c], 1.5) + linea("M-6 -7Q-6 -14 0 -14Q6 -14 6 -7L3 -8.5H-3Z", TRAZO[c], 1.5, PIEDRA) +
    linea("M0 -14V-17", OSCURO[c], 3) + circulo(-7, 3, 4.6, OSCURO[c], TRAZO[c], 1.5);
}

// ---------------- BOSQUES ----------------
// Árbol de cubos, con el pie en 0,14: ancho, alto de la pared y fondo de la copa
const HOJA_CLARA = "#8cc07a", HOJA = "#5f9a5b", HOJA_OSCURA = "#47794a", BORDE_HOJA = "#23402b";
const arbol = (w, h, f) => rect(-3, 2, 6, 12, "#8a6544", BORDE_HOJA, 1.8, 1) +
  rect(-w / 2, 2 - h - f, w, h + f, HOJA, BORDE_HOJA, 2.2, 5) + rect(-w / 2 + 1.1, 3.1 - h - f, w - 2.2, f, HOJA_CLARA, "none", 0, 4.5) +
  linea(`M${-w / 2 + 1} ${3 - h}H${w / 2 - 1}`, HOJA_OSCURA, 1.3);
const ARBOLEDA = `<g transform="translate(-8 -4)">${arbol(17, 8, 12)}</g><g transform="translate(9 1)">${arbol(18, 11, 12)}</g><g transform="translate(-5 9)">${arbol(15, 7, 10)}</g>`;

// ---------------- CIMAS EN RELIEVE ----------------
// Cada casilla de la ladera es una columna de altura distinta, y la cima un bloque encima de la más alta
const ROCA = "#a08f78", ROCA_OSCURA = "#84745f", ROCA_CLARA = "#ddd5c8", BORDE_ROCA = "#4a3f35";
const COLUMNAS = [[4, 7, 5], [6, 9, 7], [4, 6, 5]];
const ALTO_BLOQUE = 7;

// Cuánto sube el dibujo de una casilla, en unidades del SVG
function altoDe(V, x, y) {
  const m = V?.cimas?.find((c) => Math.abs(c.x - x) <= 1 && Math.abs(c.y - y) <= 1);
  return m && V.g[x]?.[y] !== MURO ? COLUMNAS[x - m.x + 1][y - m.y + 1] : 0;
}

function columna(V, x, y, arriba) {
  const X = y * Z, Y = x * Z, alto = altoDe(V, x, y), delante = x + 1 < V.g.length ? altoDe(V, x + 1, y) : 0;
  const pared = alto > delante ? rect(X, Y + Z - alto, Z, alto - delante + (delante ? 2 : 0), ROCA) + rect(X, Y + Z - delante - 3, Z, 3, ROCA_OSCURA) : "";
  const suelo = V.g[x][y] === 0 ? rect(X, Y, Z, Z, "#b3a48f") + rect(X + 1, Y + 1, 38, 34, ROCA_CLARA, "none", 0, 6) : "";
  return `${pared}<g transform="translate(0 ${-alto})">${suelo}${arriba}</g>`;
}

// El color del bloque dice de quién es la cima
// Lo que cuesta tomar la cima, escrito encima; un candado cuando ya no puede cambiar de manos
function precioCima(V, x, y) {
  const color = COLORES.includes(V.g[x][y]) ? TRAZO[V.g[x][y]] : BORDE_ROCA;
  return cimaCerrada(V, x, y)
    ? linea("M-4 -5V-8.5Q-4 -12 0 -12Q4 -12 4 -8.5V-5", color, 2.2) + rect(-6, -5.5, 12, 9.5, color, "none", 0, 2)
    : `<text y="2.5" text-anchor="middle" font-family="Anton, Impact, sans-serif" font-size="18" fill="${color}">${costeCima(V, x, y)}</text>`;
}

function bloqueCima(c) {
  const [arriba, pared, borde] = COLORES.includes(c) ? [CLARO[c], OSCURO[c], TRAZO[c]] : ["#efe7da", ROCA, BORDE_ROCA];
  return rect(-16, -17, 32, 26 + ALTO_BLOQUE, pared, borde, 2.4, 6) + rect(-14.8, -15.8, 29.6, 24, arriba, "none", 0, 5) +
    linea("M-16 9H16", borde, 1.6);
}

const centro = (x, y, V = null) => [y * Z + 20, x * Z + 20 - altoDe(V, x, y)];

// Doble línea discontinua entre dos puntos del SVG
function camino(x1, y1, x2, y2) {
  const largo = Math.hypot(x2 - x1, y2 - y1) || 1;
  const nx = (-(y2 - y1) / largo) * 6, ny = ((x2 - x1) / largo) * 6;
  return [1, -1].map((k) =>
    linea(`M${x1 + k * nx} ${y1 + k * ny}L${x2 + k * nx} ${y2 + k * ny}`, "#fff", 5.5) +
    linea(`M${x1 + k * nx} ${y1 + k * ny}L${x2 + k * nx} ${y2 + k * ny}`, MADERA_OSCURA, 3, "none", 'stroke-dasharray="4 5"')).join("");
}

// Agua: las casillas juntas forman una sola masa, con una línea de espuma alrededor.
// Se dibuja aparte porque no cambia en toda la partida y así las olas no saltan.
const AGUA = "#2a9aa6";
const AGUA_OSCURA = "#1d7d89";

// En una isla el mar sigue una casilla más allá del borde
function dibujarAgua(g, isla = false) {
  const es = (x, y) => (g[x]?.[y] === undefined ? isla && x >= -1 && y >= -1 && x <= g.length && y <= g[0].length : g[x][y] === MURO);
  const casillas = [];
  for (let x = -1; x <= g.length; x++) for (let y = -1; y <= g[0].length; y++) if (es(x, y)) casillas.push([x, y]);

  // Todas las casillas metidas "margen" hacia dentro y unidas con sus vecinas
  const masa = (margen, radio, color) => casillas.map(([x, y]) => {
    const X = y * Z, Y = x * Z, lado = Z - 2 * margen;
    return rect(X + margen, Y + margen, lado, lado, color, "none", 0, radio) +
      (es(x, y + 1) ? rect(X + 20, Y + margen, Z, lado, color) : "") +
      (es(x + 1, y) ? rect(X + margen, Y + 20, lado, Z, color) : "") +
      (es(x, y + 1) && es(x + 1, y) && es(x + 1, y + 1) ? rect(X + 20, Y + 20, Z, Z, color) : "");
  }).join("");
  const ola = (x, y, color) => linea(`M${x} ${y}q3.5 -4 7 0t7 0`, color, 2, "none", 'class="ola"');

  return masa(0.5, 8, AGUA_OSCURA) + masa(2, 7, "#d8f4f4") + masa(5, 5, AGUA) + casillas.filter(([x, y]) => g[x]?.[y] === MURO).map(([x, y], i) =>
    `<g transform="translate(${y * Z} ${x * Z})">${ola(i % 2 ? 12 : 16, 17, "#8fdbe0")}${
      i % 3 ? ola(i % 2 ? 17 : 11, 27, AGUA_OSCURA) : ""}</g>`).join("");
}

// Dibuja un estado { g, h, niebla, diag, puentes, rastro } de cualquier tamaño.
// opciones: ocultarZapador (jugador), puenteNuevo (el objeto), bases
function dibujarCastillos(V, opciones = {}) {
  const filas = V.g.length, columnas = V.g[0].length;
  const en = (x, y) => (x >= 0 && x < filas && y >= 0 && y < columnas ? V.g[x][y] : -1);
  const deAlguien = (c) => COLORES.includes(c);
  let suelo = "", muralla = "", piezas = "";
  const altas = []; // casillas en relieve: se dibujan después, de atrás hacia delante

  for (let x = 0; x < filas; x++) {
    for (let y = 0; y < columnas; y++) {
      const c = V.g[x][y], X = y * Z, Y = x * Z;
      const sube = altoDe(V, x, y);
      const antes = [suelo, muralla, piezas];
      if (sube) {
        suelo = muralla = piezas = "";
        altas.push([x, y]);
      }
      // Lo que se ha dibujado de esta casilla pasa a su columna
      const levantar = () => {
        if (!sube) return;
        altas[altas.length - 1].push(columna(V, x, y, suelo + muralla + piezas));
        [suelo, muralla, piezas] = antes;
      };
      if (!deAlguien(c)) {
        if (c === 0 && !sube) {
          suelo += rect(X + 1.5, Y + 1.5, 37, 37, hayBosque(V, x, y) ? "#a9c48d" : "#d6dae6", "none", 0, 6) +
            rect(X + 1.5, Y + 1.5, 37, 33, hayBosque(V, x, y) ? "#d5e5c3" : "#eceef4", "none", 0, 6);
        }
        levantar();
        continue;
      }

      suelo += rect(X - 0.3, Y - 0.3, Z + 0.6, Z + 0.6, PALIDO[c]);
      suelo += linea(`M${X + 20} ${Y + 17}v6M${X + 17} ${Y + 20}h6`, CLARO[c], 1.4, "none", 'opacity="0.7"');

      const fuera = LADOS.map(([a, b]) => en(x + a, y + b) !== c);
      fuera.forEach((si, k) => {
        if (si) muralla += `<use href="#muralla${c}" transform="translate(${X} ${Y}) rotate(${k * 90} 20 20)"/>`;
      });
      // Esquinas: [lado, lado, 1 si abajo o derecha en x, lo mismo en y]
      [[3, 0, 0, 0], [0, 1, 1, 0], [1, 2, 1, 1], [2, 3, 0, 1]].forEach(([i, k, der, aba]) => {
        const px = X + der * Z, py = Y + aba * Z;
        if (fuera[i] && fuera[k]) {
          muralla += rect(der ? px - 11 : px - 1, aba ? py - 11 : py - 1, 12, 12, CLARO[c], TRAZO[c], 1.6, 1.5);
        } else if (!fuera[i] && !fuera[k] && en(x + LADOS[i][0] + LADOS[k][0], y + LADOS[i][1] + LADOS[k][1]) !== c) {
          muralla += rect(der ? px - GROSOR : px, aba ? py - GROSOR : py, GROSOR, GROSOR, OSCURO[c], TRAZO[c], 1.4, 1);
        }
      });

      if (V.h[x][y] >= 2) {
        piezas += `<g transform="translate(${X} ${Y})">${torreon(c)}</g>`;
      } else if (V.niebla?.[c]?.x === x && V.niebla[c].y === y) {
        piezas += `<g transform="translate(${X + 20} ${Y + 20}) scale(0.9)">${caldero(c, V.niebla[c].quedan)}</g>` +
          circulo(X + 33, Y + 8, 7.5, "#fff", TRAZO[c], 1.5) +
          `<text x="${X + 33}" y="${Y + 12}" text-anchor="middle" font-size="11" font-weight="bold" fill="${TRAZO[c]}">${V.niebla[c].quedan}</text>`;
      } else if (V.aldeas?.some((v) => v.x === x && v.y === y)) {
        piezas += `<g transform="translate(${X + 20} ${Y + 21}) scale(0.85)">${aldea(c)}</g>`;
      } else if (opciones.bases && baseDe(V, x, y) === c) {
        const cx = X + 20, cy = Y + 20;
        piezas += `<g transform="translate(${cx} ${cy})">${corona(c)}</g>`;
      }
      levantar();
    }
  }

  const relieve = altas.map(([x, y]) => rect(y * Z + 4, x * Z + 4, 38, 42, "rgb(51 56 74 / 0.13)", "none", 0, 6)).join("") +
    altas.map(([x, y]) => rect(y * Z - 1.6, x * Z - altoDe(V, x, y) - 1.6, Z + 3.2, Z + altoDe(V, x, y) + 3.2, BORDE_ROCA, "none", 0, 6)).join("") +
    altas.map(([x, y, dibujo]) => dibujo + (esCima(V, x, y)
      ? `<g transform="translate(${centro(x, y, V)})">${bloqueCima(V.g[x][y])}${opciones.bases ? precioCima(V, x, y) : ""}</g>` : "")).join("");

  // De atrás hacia delante. En castillo, algo más pequeños para que se vea la muralla
  const arboles = (V.bosques || []).flat().sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([x, y]) =>
    `<g transform="translate(${y * Z + 20} ${x * Z + 20}) scale(${deAlguien(V.g[x][y]) ? 0.82 : 1})">${ARBOLEDA}</g>`).join("");

  const caminos = V.rastro.map((r) => camino(...centro(r.x, r.y, V), ...centro(r.a, r.b, V))).join("");
  const puentes = V.puentes.map((p) => {
    if (V.g[(p.x + p.a) / 2][(p.y + p.b) / 2] === p.c) return ""; // ya es castillo: no hace falta
    const dx = Math.sign(p.a - p.x), dy = Math.sign(p.b - p.y);
    const [cx, cy] = centro(p.x, p.y, V);
    return `<g transform="translate(${cx + dy * 11} ${cy + dx * 11}) rotate(${dx ? dx * 90 : dy > 0 ? 0 : 180})">
      <g class="${p === opciones.puenteNuevo ? "bajando" : ""}">${levadizo(p.c)}</g></g>`;
  }).join("");
  const tropas = COLORES.map((c) => {
    const d = V.diag[c];
    return !d || opciones.ocultarZapador === c ? "" :
      `<g transform="translate(${d.y * Z} ${d.x * Z - altoDe(V, d.x, d.y)})">${zapador(c, d.dx, d.dy)}</g>`;
  }).join("");

  // El cebo, si quien mira es su dueño. Medio transparente cuando ya han picado
  const cebos = COLORES.map((c) => {
    const k = V.caballos?.[c];
    if (!k || opciones.ocultarCaballo === c) return "";
    const [cx, cy] = centro(k.x, k.y, V);
    return `<g transform="translate(${cx} ${cy}) scale(0.72)" opacity="${V.g[k.x][k.y] === c ? 1 : 0.6}">${caballoTroya(c)}</g>`;
  }).join("");

  return suelo + muralla + relieve + arboles + caminos + puentes + piezas + tropas + cebos;
}

const svgCastillos = (filas, columnas, contenido) =>
  `<svg viewBox="0 0 ${columnas * Z} ${filas * Z}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${contenido}</svg>`;
