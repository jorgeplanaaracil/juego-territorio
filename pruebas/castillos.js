// ==================== DIBUJO DE LOS CASTILLOS ====================
// Las casillas juntas de un jugador forman un castillo rodeado por una muralla
// continua. Todo se dibuja en un solo SVG con casillas de 40 x 40.
const Z = 40;
const GROSOR = 9;
const TRAZO = { 1: "#0a1f47", 2: "#4a0c0c" };
const CLARO = { 1: "#6c9df2", 2: "#f28585" };
const OSCURO = { 1: "#4576cf", 2: "#cf5e5e" };
const PALIDO = { 1: "#dbe7fd", 2: "#fde0e0" };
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
const DEFINICIONES = [1, 2].map((c) => `<g id="muralla${c}">${rect(0, 0, Z, GROSOR, OSCURO[c])}
    ${[2.7, 16, 29.3].map((x) => rect(x, -1.5, 8, 7, CLARO[c], TRAZO[c], 1.2, 1)).join("")}
    ${linea(`M0 ${GROSOR}H${Z}`, TRAZO[c], 1.4)}</g>`).join("");

function torreon(c) {
  const almenas = [[1, 1], [15.5, 1], [30, 1], [1, 15.5], [30, 15.5], [1, 30], [15.5, 30], [30, 30]];
  return rect(1, 1, 38, 38, OSCURO[c], TRAZO[c], 2, 3) +
    almenas.map(([x, y]) => rect(x, y, 9, 9, CLARO[c], TRAZO[c], 1.5, 1.5)).join("") +
    rect(8, 8, 24, 24, PALIDO[c], TRAZO[c], 1.4, 2);
}

// Constructor visto desde arriba. giro: 0 arriba, 90 derecha...
function constructorPuentes(c, giro) {
  return `<g transform="rotate(${giro} 20 20)">${circulo(20, 20, 9.5, CLARO[c], TRAZO[c], 2)}
    ${linea("M20 26V3", TRAZO[c], 7)}${linea("M20 26V3", PALIDO[c], 4)}
    ${rect(12.5, 23, 15, 6.5, OSCURO[c], TRAZO[c], 1.6, 2)}${rect(10, -3, 20, 7, MADERA, TRAZO[c], 1.6, 1.5)}
    ${linea("M16.7 -3V4M23.3 -3V4", MADERA_OSCURA, 1.2)}${circulo(20, 19, 3, PIEDRA, TRAZO[c], 1.3)}</g>`;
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

// Fuelle y brasero que fabrican la niebla, centrados en 0,0. soplando: se mueve
function fuelle(c, soplando = false) {
  const t = TRAZO[c];
  return linea("M3 6L1 15M15 6L17 15", t, 2.4) + linea("M1 1Q1 9 9 9Q17 9 17 1Z", t, 1.7, PIEDRA) +
    circulo(5, 0, 2.6, "#ff8a3c", "#b8431a", 1) + circulo(9, -1, 2.8, "#ffb347", "#b8431a", 1) + circulo(13, 0, 2.6, "#ff8a3c", "#b8431a", 1) +
    linea("M0 3L-4 4", t, 4.4) + linea("M0 3L-4 4", PIEDRA, 2) +
    linea("M-4 4L-17 11L-16 3Z", t, 1.2, OSCURO[c]) + linea("M-4 5L-15 12Q-18 13 -18 9Z", t, 1.5, MADERA) +
    `<g class="${soplando ? "soplando" : ""}">${linea("M-4 3L-16 -5Q-19 -6 -19 -2Z", t, 1.5, MADERA)}${linea("M-18 -4L-21 -6", t, 2.6)}</g>`;
}

const NUBE = linea("M-9 5Q-13 5 -12 1Q-11 -3 -7 -3Q-6 -8 -1 -7Q4 -9 6 -4Q11 -5 11 0Q12 5 8 5Z", "#a9afc0", 1.3, "#eef0f6");

// Bocanadas sobre las casillas con niebla. Va aparte para que no salten al repintar
const casillasConNiebla = (V) => V.nieblas.filter((n) => V.inv[n.x][n.y]);
function dibujarNiebla(V) {
  return casillasConNiebla(V).map((n) => {
    const [cx, cy] = centro(n.x, n.y);
    return `<g transform="translate(${cx + 4} ${cy})">` + [[-13, -9], [5, -12], [-5, -14]].map(([x, y], i) =>
      `<g class="bocanada" style="--x: ${x}px; --y: ${y}px; animation-delay: ${-1.1 * i}s">${NUBE}</g>`).join("") + "</g>";
  }).join("");
}

// Soldado con lanza y escudo, centrado en 0,0
function soldado(c) {
  return linea("M-3 7V13M3 7V13", TRAZO[c], 3.2) + linea("M11 12V-15", TRAZO[c], 3.2) + linea("M11 12V-13", MADERA, 1.4) +
    linea("M8.6 -12L11 -18L13.4 -12Z", TRAZO[c], 1, "#c3c8d4") + linea("M-6.5 8Q-7 -3 0 -3Q7 -3 6.5 8Z", TRAZO[c], 1.7, CLARO[c]) +
    circulo(0, -7, 5.2, "#f3cfa5", TRAZO[c], 1.5) + linea("M-6 -7Q-6 -14 0 -14Q6 -14 6 -7L3 -8.5H-3Z", TRAZO[c], 1.5, PIEDRA) +
    linea("M0 -14V-17", OSCURO[c], 3) + circulo(-7, 3, 4.6, OSCURO[c], TRAZO[c], 1.5);
}

const centro = (x, y) => [y * Z + 20, x * Z + 20];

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

function dibujarAgua(g) {
  const es = (x, y) => g[x]?.[y] === MURO;
  const casillas = [];
  g.forEach((fila, x) => fila.forEach((c, y) => { if (c === MURO) casillas.push([x, y]); }));

  // Todas las casillas metidas "margen" hacia dentro y unidas con sus vecinas
  const masa = (margen, radio, color) => casillas.map(([x, y]) => {
    const X = y * Z, Y = x * Z, lado = Z - 2 * margen;
    return rect(X + margen, Y + margen, lado, lado, color, "none", 0, radio) +
      (es(x, y + 1) ? rect(X + 20, Y + margen, Z, lado, color) : "") +
      (es(x + 1, y) ? rect(X + margen, Y + 20, lado, Z, color) : "") +
      (es(x, y + 1) && es(x + 1, y) && es(x + 1, y + 1) ? rect(X + 20, Y + 20, Z, Z, color) : "");
  }).join("");
  const ola = (x, y, color) => linea(`M${x} ${y}q3.5 -4 7 0t7 0`, color, 2, "none", 'class="ola"');

  return masa(0.5, 8, AGUA_OSCURA) + masa(2, 7, "#d8f4f4") + masa(5, 5, AGUA) + casillas.map(([x, y], i) =>
    `<g transform="translate(${y * Z} ${x * Z})">${ola(i % 2 ? 12 : 16, 17, "#8fdbe0")}${
      i % 3 ? ola(i % 2 ? 17 : 11, 27, AGUA_OSCURA) : ""}</g>`).join("");
}

// Dibuja un estado { g, h, inv, diag, puentes, rastro } de cualquier tamaño.
// opciones: ocultarZapador (jugador), puenteNuevo (índice), bases
function dibujarCastillos(V, opciones = {}) {
  const filas = V.g.length, columnas = V.g[0].length;
  const en = (x, y) => (x >= 0 && x < filas && y >= 0 && y < columnas ? V.g[x][y] : -1);
  const deAlguien = (c) => c === 1 || c === 2;
  let suelo = "", muralla = "", piezas = "";

  for (let x = 0; x < filas; x++) {
    for (let y = 0; y < columnas; y++) {
      const c = V.g[x][y], X = y * Z, Y = x * Z;
      if (!deAlguien(c)) {
        if (c === 0) {
          suelo += rect(X + 1.5, Y + 1.5, 37, 37, "#d6dae6", "none", 0, 6) + rect(X + 1.5, Y + 1.5, 37, 33, "#eceef4", "none", 0, 6);
        }
        continue;
      }

      suelo += rect(X - 0.3, Y - 0.3, Z + 0.6, Z + 0.6, PALIDO[c]);
      if (V.inv[x][y]) {
        suelo += rect(X + 5, Y + 5, 30, 30, "#fff", "none", 0, 6);
      } else {
        suelo += linea(`M${X + 20} ${Y + 17}v6M${X + 17} ${Y + 20}h6`, CLARO[c], 1.4, "none", 'opacity="0.7"');
      }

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
        const p = V.puentes.filter((q) => q.x === x && q.y === y).pop();
        const giro = p ? (p.a < x ? 0 : p.b > y ? 90 : p.a > x ? 180 : 270) : 45;
        piezas += `<g transform="translate(${X} ${Y})">${torreon(c)}${V.h[x][y] === 3 ? constructorPuentes(c, giro) : ""}</g>`;
      } else if (V.nieblas?.some((n) => n.x === x && n.y === y) && !(V.caballos?.[c]?.x === x && V.caballos[c].y === y)) {
        piezas += `<g transform="translate(${X + 21} ${Y + 20}) scale(0.78)">${fuelle(c, Boolean(V.inv[x][y]))}</g>`;
      } else if (V.aldeas?.some((v) => v.x === x && v.y === y)) {
        piezas += `<g transform="translate(${X + 20} ${Y + 21}) scale(0.85)">${aldea(c)}</g>`;
      } else if (opciones.bases && esEsquina(x, y) && (x === 0) === (y === 0) && c === (x === 0 ? 1 : 2)) {
        const cx = X + 20, cy = Y + 20;
        piezas += rect(cx - 10, cy - 10, 20, 20, OSCURO[c], TRAZO[c], 1.8, 2) +
          linea(`M${cx} ${cy + 3}V${cy - 17}`, TRAZO[c], 1.8) +
          linea(`M${cx} ${cy - 17}l11 4l-11 4Z`, TRAZO[c], 1.3, "#ffd866");
      }
    }
  }

  const caminos = V.rastro.map((r) => camino(...centro(r.x, r.y), ...centro(r.a, r.b))).join("");
  const puentes = V.puentes.map((p, i) => {
    if (V.g[(p.x + p.a) / 2][(p.y + p.b) / 2] === p.c) return ""; // ya es castillo: no hace falta
    const dx = Math.sign(p.a - p.x), dy = Math.sign(p.b - p.y);
    const [cx, cy] = centro(p.x, p.y);
    return `<g transform="translate(${cx + dy * 11} ${cy + dx * 11}) rotate(${dx ? dx * 90 : dy > 0 ? 0 : 180})">
      <g class="${i === opciones.puenteNuevo ? "bajando" : ""}">${levadizo(p.c)}</g></g>`;
  }).join("");
  const tropas = [1, 2].map((c) => {
    const d = V.diag[c];
    return !d || opciones.ocultarZapador === c ? "" :
      `<g transform="translate(${d.y * Z} ${d.x * Z})">${zapador(c, d.dx, d.dy)}</g>`;
  }).join("");

  // El cebo, si quien mira es su dueño. Medio transparente cuando ya han picado
  const cebos = [1, 2].map((c) => {
    const k = V.caballos?.[c];
    if (!k || opciones.ocultarCaballo === c) return "";
    const [cx, cy] = centro(k.x, k.y);
    return `<g transform="translate(${cx} ${cy}) scale(0.72)" opacity="${V.g[k.x][k.y] === c ? 1 : 0.6}">${caballoTroya(c)}</g>`;
  }).join("");

  return suelo + muralla + caminos + puentes + piezas + tropas + cebos;
}

const svgCastillos = (filas, columnas, contenido) =>
  `<svg viewBox="0 0 ${columnas * Z} ${filas * Z}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${contenido}</svg>`;
