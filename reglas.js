// ==================== REGLAS DEL JUEGO ====================
// Valen para todos los modos: online, contra la máquina, con mecánicas o sin ellas.
// No toca la página: solo calcula. Mecánicas:
//   torreon    casilla reforzada: no se puede conquistar
//   puente     cruza el agua o una casilla del rival, desde una casilla normal del castillo
//   zapadores  avanzan solos en diagonal
//   niebla     un caldero que oculta lo que hay a su alrededor
//   caballo    cebo: si el rival lo conquista, al turno siguiente salen los soldados
//   colono     camina hasta una casilla libre y funda una aldea
// Y un elemento del terreno, con mecánicas o sin ellas:
//   cima       quien la ocupa se queda también las casillas de su ladera, aunque sean del rival
// Los costes están juntos aquí para poder ajustarlos.
const COSTE = {
  expandir: 1,
  conquistar: 2,
  niebla: 1.5,
  zapadores: 2,
  torreon: 1,    // subir de altura 1 a 2
  puente: 3,
  colono: 1,
  caballo: 3,
  cima: 3
};
const RADIO_NIEBLA = 2;  // casillas en recto desde el caldero: un rombo de 13
const TURNOS_NIEBLA = 4; // turnos de su dueño
const MOVIMIENTOS = 5;
let size = 10; // lado del tablero; en juego.js lo pone usarTablero() según la partida
const MURO = 3;

// ---------------- MODELOS DE TABLERO ----------------
function ponerBases(t) {
  t[0][0] = 1;                 // Jugador A (Xelvanos), esquina superior izquierda
  t[size - 1][size - 1] = 2;   // Jugador B (Tuejanos), esquina inferior derecha
  return t;
}

function gridVacio() {
  return Array(size).fill().map(() => Array(size).fill(0));
}

function crearGridInicial(modeloElegido, cimas = []) {
  return ponerBases(modeloElegido === "muros" ? crearMuros(cimas) : gridVacio());
}

// Mismo tablero (con sus muros) y solo las dos bases ocupadas
function limpiarGrid(t) {
  return ponerBases(t.map((fila) => fila.map((c) => (c === MURO ? MURO : 0))));
}

const azar = (n) => Math.floor(Math.random() * n);

// Muros al azar: tramos de 1 a 3 casillas, cada uno con su gemelo girado 180°
// para que el tablero sea igual visto desde las dos esquinas.
function crearMuros(cimas = []) {
  const veces = size * size / 100; // en mapas grandes, más agua en proporción
  const objetivo = 2 * Math.round(veces * (cimas.length ? 3 + azar(3) : 5 + azar(4))); // en 10×10: 10-16 casillas; con cimas, 6-10
  let t = gridVacio();
  let puestas = 0;

  for (let intento = 0; intento < 300 * veces && puestas < objetivo; intento++) {
    const prueba = structuredClone(t);
    let x = azar(size);
    let y = azar(size);
    let nuevas = 0;
    const largo = Math.min(1 + azar(3), (objetivo - puestas) / 2);

    for (let k = 0; k < largo; k++) {
      if (x < 0 || x >= size || y < 0 || y >= size) break;
      if (prueba[x][y] === 0) nuevas += 2;
      prueba[x][y] = MURO;
      prueba[size - 1 - x][size - 1 - y] = MURO;
      if (azar(2)) x += azar(2) ? 1 : -1;
      else y += azar(2) ? 1 : -1;
    }

    if (nuevas > 0 && tableroValido(prueba) && cimas.every((m) => prueba[m.x][m.y] !== MURO &&
      ladera(m).filter(([a, b]) => prueba[a][b] === MURO).length <= 2)) {
      t = prueba;
      puestas += nuevas;
    }
  }

  return t;
}

// Dos cimas gemelas, cada una a la misma distancia de un castillo que la otra del otro.
// Entre las dos laderas queda siempre hueco, y ninguna toca las bases
// En los mapas grandes hay otra en el centro, a la misma distancia de los dos
function crearCimas() {
  const medio = (size - 1) / 2;
  const central = size > 10 && Number.isInteger(medio) ? [{ x: medio, y: medio }] : [];
  const separadas = (x, y, a, b) => Math.max(Math.abs(x - a), Math.abs(y - b)) >= 4;
  for (;;) {
    const x = 2 + azar(size - 4), y = 1 + azar(size - 2);
    const [a, b] = [size - 1 - x, size - 1 - y];
    if (x + y < 0.6 * size || x + y > size - 1 || !separadas(x, y, a, b)) continue;
    if (central.length > 0 && !separadas(x, y, medio, medio)) continue;
    return [{ x, y }, { x: a, y: b }, ...central];
  }
}

// Bases despejadas, todo comunicado y sin callejones de una sola entrada
function tableroValido(t) {
  const libre = (x, y) => x >= 0 && x < size && y >= 0 && y < size && t[x][y] !== MURO;
  const vecinas = (x, y) => [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]
    .filter(([a, b]) => libre(a, b));

  let libres = 0;
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      const cercaDeBase = Math.min(x + y, 2 * (size - 1) - x - y) <= 2;
      if (!libre(x, y)) {
        if (cercaDeBase) return false;
        continue;
      }
      libres++;
      if (vecinas(x, y).length < 2) return false;
    }
  }

  const vistas = new Set(["0,0"]);
  const cola = [[0, 0]];
  while (cola.length > 0) {
    for (const [a, b] of vecinas(...cola.pop())) {
      if (vistas.has(`${a},${b}`)) continue;
      vistas.add(`${a},${b}`);
      cola.push([a, b]);
    }
  }
  return vistas.size === libres;
}

// ---------------- ESTADO ----------------
const DIRS = [[0, 1], [0, -1], [1, 0], [-1, 0]];
const DIAGS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const dentro = (x, y) => x >= 0 && x < size && y >= 0 && y < size;
const esEsquina = (x, y) => (x === 0 || x === size - 1) && (y === 0 || y === size - 1);
const clave = (x, y) => x * size + y;

function nuevaPartida(modelo, mecanicas, conCimas = false, lado = 10, conBosques = false) {
  const antes = size; // la partida que se está viendo puede ser de otro tamaño
  size = lado;
  try {
    return crearPartida(modelo, mecanicas, conCimas, conBosques);
  } finally {
    size = antes;
  }
}

function crearPartida(modelo, mecanicas, conCimas, conBosques) {
  const cimas = conCimas ? crearCimas() : [];
  const g = crearGridInicial(modelo, cimas);
  return {
    modelo,                                          // "clasico" o "muros" (con agua)
    mecanicas: Boolean(mecanicas),
    cimas,                                           // [{ x, y }]
    bosques: conBosques ? crearBosques(g, cimas) : [],
    vistos: { 1: [], 2: [] },                        // casillas de bosque de cada uno que el otro ya ha descubierto
    emboscada: false,                                // si ya se ha usado en este turno
    g,                                               // 0 libre, 1 Xelvanos, 2 Tuejanos, 3 muro
    h: gridVacio().map((f) => f.map(() => 1)),       // altura: 1 normal, 2 torreon
    niebla: { 1: null, 2: null },                    // caldero: { x, y, quedan, vistas (descubiertas) }
    diag: { 1: null, 2: null },                      // punta de la diagonal de cada jugador
    golpe: [],                                       // torres ya golpeadas en este turno
    turno: 1,
    mov: MOVIMIENTOS,
    puenteHecho: false,
    colonoUsado: false,
    puentes: [],                                     // { x, y } de dónde sale, { a, b } dónde acaba, c dueño
    caballos: { 1: null, 2: null },                  // cebo de cada jugador: { x, y }
    aldeas: [],                                      // casillas fundadas por colonos
    rastro: [],                                      // camino de los zapadores, casilla a casilla
    fin: false
  };
}

const copiarNiebla = (n) => n && { ...n, vistas: n.vistas.slice() };
const copiar = (S) => ({
  ...S,
  g: S.g.map((f) => f.slice()),
  h: S.h.map((f) => f.slice()),
  niebla: { 1: copiarNiebla(S.niebla[1]), 2: copiarNiebla(S.niebla[2]) },
  diag: { ...S.diag },
  caballos: { ...S.caballos },
  vistos: { 1: (S.vistos?.[1] || []).slice(), 2: (S.vistos?.[2] || []).slice() },
  golpe: S.golpe.slice(),
  puentes: S.puentes.slice(),
  rastro: S.rastro.slice(),
  aldeas: S.aldeas.slice()
});

// ---------------- BOSQUES ----------------
// Cada bosque es una lista de casillas [x, y]. Ocuparlas y conquistarlas cuesta lo normal, y dan tres ventajas:
//   escondite  el rival no ve si una casilla del bosque es tuya ni lo que tienes dentro
//   emboscada  una vez por turno, conquistar una casilla pegada a tu bosque cuesta 1 menos
//   madera     con el bosque entero, los puentes cuestan 1 menos
const tieneMadera = (S, j) => Boolean(S.bosques?.some((b) => b.every(([x, y]) => S.g[x][y] === j)));
const costePuente = (S, j) => COSTE.puente - (tieneMadera(S, j) ? 1 : 0);
const costeConquista = (S, j, x, y) => COSTE.conquistar -
  (!S.emboscada && DIRS.some(([dx, dy]) => S.g[x + dx]?.[y + dy] === j && hayBosque(S, x + dx, y + dy)) ? 1 : 0);
const hayBosque = (S, x, y) => Boolean(S.bosques?.some((b) => b.some(([a, c]) => a === x && c === y)));

// Bosques de 3 o 4 casillas, cada uno con su gemelo. Ni en el agua, ni en las laderas, ni junto a los castillos
function crearBosques(g, cimas) {
  const parejas = size > 10 ? 2 : 1;
  const puestas = new Set();
  const bosques = [];
  const enRelieve = (x, y) => cimas.some((m) => Math.max(Math.abs(m.x - x), Math.abs(m.y - y)) <= 1);
  const vale = (x, y) => dentro(x, y) && g[x][y] === 0 && !enRelieve(x, y) &&
    Math.min(x + y, 2 * (size - 1) - x - y) >= 3 && !puestas.has(`${x},${y}`);
  for (let intento = 0; intento < 600 && bosques.length < 2 * parejas; intento++) {
    const b = [[azar(size), azar(size)]];
    if (!vale(...b[0])) continue;
    const largo = 3 + azar(2);
    for (let k = 0; k < 12 && b.length < largo; k++) {
      const [x, y] = b[azar(b.length)], [dx, dy] = DIRS[azar(4)];
      if (vale(x + dx, y + dy) && !b.some(([p, q]) => p === x + dx && q === y + dy)) b.push([x + dx, y + dy]);
    }
    const gemelo = b.map(([x, y]) => [size - 1 - x, size - 1 - y]);
    // Separado de su gemelo: si se tocaran, parecerían uno solo
    const pegados = b.some(([x, y]) => gemelo.some(([p, q]) => Math.abs(p - x) + Math.abs(q - y) <= 1));
    if (b.length < 3 || pegados) continue;
    bosques.push(b, gemelo);
    [...b, ...gemelo].forEach(([x, y]) => [[0, 0], ...DIRS].forEach(([dx, dy]) => puestas.add(`${x + dx},${y + dy}`)));
  }
  return bosques;
}

// ---------------- CIMAS ----------------
const ladera = (m) => [...DIRS, ...DIAGS].map(([dx, dy]) => [m.x + dx, m.y + dy]).filter(([a, b]) => dentro(a, b));
const esCima = (S, x, y) => Boolean(S.cimas?.some((m) => m.x === x && m.y === y));
const enLadera = (S, x, y) => Boolean(S.cimas?.some((m) => Math.max(Math.abs(m.x - x), Math.abs(m.y - y)) === 1));
// Se sube desde cualquiera de las casillas de la ladera
const puedeSubir = (t, x, y, j) => ladera({ x, y }).some(([a, b]) => t[a][b] === j);

// ---------------- NIEBLA ----------------
const enRombo = (n, x, y) => Math.abs(x - n.x) + Math.abs(y - n.y) <= RADIO_NIEBLA;

// ¿La niebla de k tapa esta casilla? Nunca las del rival ni las ya descubiertas
const enNiebla = (S, k, x, y) => Boolean(S.niebla[k]) && enRombo(S.niebla[k], x, y) &&
  S.g[x][y] !== 3 - k && !S.niebla[k].vistas.includes(clave(x, y));

// Lo mismo con los bosques. Al acabar la partida se ve todo
const enEspesura = (S, k, x, y) => !S.fin && hayBosque(S, x, y) && S.g[x][y] !== 3 - k && !S.vistos?.[k].includes(clave(x, y));
const tapada = (S, k, x, y) => enNiebla(S, k, x, y) || enEspesura(S, k, x, y);

function descubrir(S, k, x, y) {
  if (enNiebla(S, k, x, y)) S.niebla[k].vistas.push(clave(x, y));
  if (enEspesura(S, k, x, y)) S.vistos[k].push(clave(x, y));
}

// Lo que ve un jugador. No ve el caballo del rival ni nada dentro de su niebla o de un bosque, que
// quedan marcados en "velo" (1 niebla, 2 bosque) y parecen libres. El agua sí se recuerda: ya la había visto.
function vistaDe(S, jugador) {
  const V = copiar(S);
  const rival = 3 - jugador;
  V.velo = gridVacio();
  V.caballos[rival] = null;
  if (!S.niebla[rival] && !S.bosques?.length) return V;

  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      if (!tapada(S, rival, x, y)) continue;
      V.velo[x][y] = enNiebla(S, rival, x, y) ? 1 : 2;
      if (V.g[x][y] === rival) {
        V.g[x][y] = 0;
        V.h[x][y] = 1;
      }
    }
  }
  const seVe = (x, y) => !V.velo[x][y];
  V.niebla[rival] = null;
  V.puentes = V.puentes.filter((p) => p.c === jugador || (seVe(p.x, p.y) && seVe(p.a, p.b)));
  V.rastro = V.rastro.filter((p) => p.c === jugador || (seVe(p.x, p.y) && seVe(p.a, p.b)));
  V.aldeas = V.aldeas.filter((v) => v.c === jugador || seVe(v.x, v.y));
  if (V.diag[rival] && !seVe(V.diag[rival].x, V.diag[rival].y)) V.diag[rival] = null;
  return V;
}

// ---------------- PROTECCIÓN ----------------
function protegida(S, x, y, t = S.g) {
  const j = t[x][y];
  if (esEsquina(x, y) || S.h[x][y] >= 2) return true;
  // Ni la cima ni su ladera están nunca seguras: solo aguantan los torreones
  if (esCima(S, x, y) || enLadera(S, x, y)) return false;

  const v = DIRS.map(([dx, dy]) => {
    const a = x + dx, b = y + dy;
    return dentro(a, b) ? t[a][b] : MURO;
  });
  if (!v.includes(MURO)) return (v[0] === j && v[1] === j) || (v[2] === j && v[3] === j);
  return v.filter((c) => c === j).length >= 2;
}

const toca = (t, x, y, j) => DIRS.some(([dx, dy]) => t[x + dx]?.[y + dy] === j);

// ---------------- CAPTURAS Y ZONAS ----------------
function tomar(S, x, y, j) {
  const cambia = S.g[x][y] !== j;
  // En un bosque, si te la quitan lo has visto; si estaba libre, no te enteras
  if (cambia && S.vistos && hayBosque(S, x, y)) {
    S.vistos[j] = S.vistos[j].filter((i) => i !== clave(x, y));
    if (S.g[x][y] === 3 - j) S.vistos[j].push(clave(x, y));
  }
  S.g[x][y] = j;
  S.h[x][y] = 1;
  // Con la cima cae la ladera entera, menos el agua y los torreones del rival
  if (cambia && esCima(S, x, y)) {
    ladera({ x, y }).forEach(([a, b]) => {
      const c = S.g[a][b];
      if (c === 0 || (c === 3 - j && S.h[a][b] < 2)) tomar(S, a, b, j);
    });
  }
}

// Como en el juego normal (1+1, 2+2, 3+3), pero una torre solo pierde un nivel por turno
function capturarLineas(S, j) {
  let cambios = true;
  while (cambios) {
    cambios = false;
    for (let x = 0; x < size; x++) {
      for (let y = 0; y < size; y++) {
        for (const [dx, dy] of [[1, 0], [0, 1]]) {
          for (let n = 1; n <= 3; n++) {
            if (!dentro(x + (3 * n - 1) * dx, y + (3 * n - 1) * dy)) continue;
            const c = Array(3 * n).fill().map((_, k) => [x + k * dx, y + k * dy]);
            const medio = c.slice(n, 2 * n);
            const extremos = [...c.slice(0, n), ...c.slice(2 * n)];
            if (extremos.some(([a, b]) => S.g[a][b] !== j)) continue;
            if (medio.some(([a, b]) => S.g[a][b] === j || S.g[a][b] === MURO || esCima(S, a, b))) continue; // a la cima solo se sube

            let hecho = false;
            for (const [a, b] of medio) {
              if (S.golpe.includes(clave(a, b))) continue;
              if (S.g[a][b] !== 0 && S.h[a][b] >= 2) {
                S.h[a][b]--;
                S.golpe.push(clave(a, b));
              } else {
                tomar(S, a, b, j);
              }
              hecho = true;
            }
            if (hecho) {
              cambios = true;
            }
          }
        }
      }
    }
  }
}

// Zona libre rodeada por un solo jugador con todo el borde protegido
function capturarRodeadas(S) {
  const vistas = new Set();
  for (let i = 0; i < size; i++) {
    for (let k = 0; k < size; k++) {
      if (S.g[i][k] !== 0 || vistas.has(clave(i, k))) continue;
      const zona = [[i, k]];
      const borde = [];
      vistas.add(clave(i, k));
      for (let q = 0; q < zona.length; q++) {
        for (const [dx, dy] of DIRS) {
          const a = zona[q][0] + dx, b = zona[q][1] + dy;
          if (!dentro(a, b) || S.g[a][b] === MURO) continue;
          if (S.g[a][b] !== 0) borde.push([a, b]);
          else if (!vistas.has(clave(a, b))) {
            vistas.add(clave(a, b));
            zona.push([a, b]);
          }
        }
      }
      if (borde.length === 0) continue;
      const j = S.g[borde[0][0]][borde[0][1]];
      if (borde.every(([a, b]) => S.g[a][b] === j && protegida(S, a, b))) {
        zona.forEach(([a, b]) => tomar(S, a, b, j));
      }
    }
  }
}

// Hasta dónde podría llegar j sin que nadie le responda, contando los puentes
function alcance(S, j) {
  const t = S.g.map((f) => f.slice());
  const cebo = S.caballos[j];
  if (cebo) t[cebo.x][cebo.y] = j; // aunque la hayan conquistado, volverá a ser suya
  const es = (x, y) => t[x]?.[y] === j;
  let cambios = true;
  while (cambios) {
    cambios = false;
    for (let x = 0; x < size; x++) {
      for (let y = 0; y < size; y++) {
        if (t[x][y] !== j && t[x][y] !== MURO &&
            DIRS.some(([dx, dy]) => es(x + dx, y + dy) || (S.mecanicas && es(x + 2 * dx, y + 2 * dy))) &&
            (t[x][y] === 0 || !protegida(S, x, y, t))) {
          t[x][y] = j;
          cambios = true;
        }
        if (t[x][y] !== j && esCima(S, x, y) && puedeSubir(t, x, y, j)) {
          t[x][y] = j;
          cambios = true;
        }
        if (t[x][y] !== j && t[x][y] !== MURO && (t[x][y] === 0 || S.h[x][y] < 2) &&
            S.cimas?.some((m) => t[m.x][m.y] === j && Math.max(Math.abs(m.x - x), Math.abs(m.y - y)) === 1)) {
          t[x][y] = j;
          cambios = true;
        }
        for (const [dx, dy] of [[1, 0], [0, 1]]) {
          for (let n = 1; n <= 3; n++) {
            let vale = true;
            for (let k = 0; k < n && vale; k++) {
              vale = es(x + k * dx, y + k * dy) && es(x + (2 * n + k) * dx, y + (2 * n + k) * dy) &&
                t[x + (n + k) * dx][y + (n + k) * dy] !== MURO;
            }
            if (!vale) continue;
            for (let k = n; k < 2 * n; k++) {
              if (!es(x + k * dx, y + k * dy)) {
                t[x + k * dx][y + k * dy] = j;
                cambios = true;
              }
            }
          }
        }
      }
    }
  }
  return t;
}

function asignarSeguras(S) {
  const a1 = alcance(S, 1), a2 = alcance(S, 2);
  const nuevas = [];
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      if (S.g[x][y] !== 0) continue;
      const l1 = a1[x][y] === 1, l2 = a2[x][y] === 2;
      if (l1 !== l2) nuevas.push([x, y, l1 ? 1 : 2]);
    }
  }
  nuevas.forEach(([x, y, j]) => tomar(S, x, y, j));
  return nuevas;
}

// ---------------- JUGADAS ----------------
// Un puente no sale de un torreón, y solo tiene sentido sobre agua o sobre castillo rival
function finalesPuente(S, x, y) {
  const j = S.g[x][y];
  if (S.h[x][y] >= 2) return [];
  return DIRS.map(([dx, dy]) => [x + 2 * dx, y + 2 * dy]).filter(([a, b]) =>
    dentro(a, b) && !esCima(S, a, b) && !esCima(S, (x + a) / 2, (y + b) / 2) &&
    [MURO, 3 - j].includes(S.g[(x + a) / 2][(y + b) / 2]) && S.g[a][b] !== MURO && S.g[a][b] !== j &&
    (S.g[a][b] === 0 || !protegida(S, a, b)));
}

// ¿Puede la diagonal pasar de x,y a la casilla siguiente? No se cuela entre dos
// casillas cerradas (muros o protegidas del rival), para respetar las zonas seguras.
function pasoDiagonal(S, x, y, dx, dy, j) {
  const a = x + dx, b = y + dy;
  if (!dentro(a, b) || esCima(S, a, b) || (S.g[a][b] !== 0 && S.g[a][b] !== j)) return false;
  const cerrada = (p, q) => S.g[p][q] === MURO || (S.g[p][q] === 3 - j && protegida(S, p, q));
  return !(cerrada(a, y) && cerrada(x, b));
}

const direccionesDiagonal = (S, x, y, j) =>
  DIAGS.filter(([dx, dy]) => S.g[x + dx]?.[y + dy] === 0 && pasoDiagonal(S, x, y, dx, dy, j));

// Adónde puede llegar andando un colono de j, según lo que ve su jugador. Sale de
// su castillo y pisa solo casillas que ve libres: ni agua ni castillo rival. Devuelve caminos [salida, ..., destino].
function caminosColono(V, j) {
  const previa = new Map();
  const cola = [];
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      if (V.g[x][y] === j) {
        previa.set(clave(x, y), null);
        cola.push([x, y]);
      }
    }
  }
  const destinos = [];
  for (let i = 0; i < cola.length; i++) {
    const [x, y] = cola[i];
    for (const [dx, dy] of DIRS) {
      const a = x + dx, b = y + dy;
      if (V.g[a]?.[b] !== 0 || esCima(V, a, b) || previa.has(clave(a, b))) continue;
      previa.set(clave(a, b), [x, y]);
      cola.push([a, b]);
      destinos.push([a, b]);
    }
  }
  // Mejor lejos que pegado al castillo: para eso ya está ampliarlo
  const lejos = destinos.filter(([x, y]) => !toca(V.g, x, y, j));
  return (lejos.length > 0 ? lejos : destinos).map((d) => {
    const camino = [d];
    while (previa.get(clave(...camino[0]))) camino.unshift(previa.get(clave(...camino[0])));
    return camino;
  });
}

const esCaldero = (S, j, x, y) => S.niebla[j]?.x === x && S.niebla[j]?.y === y;

// Todas las jugadas legales del jugador del turno, según lo que ve (usar con vistaDe)
function jugadas(V, permitidas = V.mecanicas ? null : []) {
  const j = V.turno;
  const puede = (tipo, coste) => V.mov >= coste && (!permitidas || permitidas.includes(tipo));
  const lista = [];
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      const c = V.g[x][y];
      if (esCima(V, x, y)) {
        if (c !== j && V.mov >= COSTE.cima && puedeSubir(V.g, x, y, j)) lista.push({ t: "cima", x, y, c: COSTE.cima });
      } else if (c === 0) {
        if (!toca(V.g, x, y, j)) continue;
        if (V.mov >= COSTE.expandir) lista.push({ t: "expandir", x, y, c: COSTE.expandir });
        if (!V.niebla[j] && puede("niebla", COSTE.niebla)) lista.push({ t: "niebla", x, y, c: COSTE.niebla });
        if (!V.diag[j] && puede("zapadores", COSTE.zapadores)) {
          for (const [dx, dy] of direccionesDiagonal(V, x, y, j)) {
            lista.push({ t: "zapadores", x, y, dx, dy, c: COSTE.zapadores });
          }
        }
      } else if (c === 3 - j) {
        const coste = costeConquista(V, j, x, y);
        if (V.mov >= coste && toca(V.g, x, y, j) && !protegida(V, x, y)) lista.push({ t: "conquistar", x, y, c: coste });
      } else if (c === j) {
        const cebo = V.caballos[j]?.x === x && V.caballos[j]?.y === y;
        if (V.h[x][y] === 1 && !cebo && !esCaldero(V, j, x, y) && puede("torreon", COSTE.torreon)) lista.push({ t: "torreon", x, y, c: COSTE.torreon });
        if (!V.puenteHecho && puede("puente", costePuente(V, j))) {
          for (const [a, b] of finalesPuente(V, x, y)) lista.push({ t: "puente", x: a, y: b, desde: [x, y], c: costePuente(V, j) });
        }
      }
    }
  }
  if (!V.caballos[j] && puede("caballo", COSTE.caballo)) {
    for (let x = 0; x < size; x++) {
      for (let y = 0; y < size; y++) {
        // Ni en el caldero, ni en la esquina, ni en un torreón: los dos últimos no se pueden conquistar
        if (V.g[x][y] === j && V.h[x][y] === 1 && !esCaldero(V, j, x, y) && !esEsquina(x, y) && !esCima(V, x, y)) {
          lista.push({ t: "caballo", x, y, c: COSTE.caballo });
        }
      }
    }
  }
  if (!V.colonoUsado && puede("colono", COSTE.colono) && caminosColono(V, j).length > 0) lista.push({ t: "colono", c: COSTE.colono });
  return lista;
}

// Hace la jugada (ya comprobada) y devuelve lo que ha pasado
function hacer(S, a) {
  const j = S.turno;
  const r = { descubierta: null, fallida: false, camino: null, cima: null };
  S.mov -= a.c;

  if (a.t === "colono") {
    const caminos = caminosColono(vistaDe(S, j), j);
    S.colonoUsado = true;
    if (caminos.length > 0) {
      r.camino = caminos[azar(caminos.length)];
      const choque = r.camino.findIndex(([x, y]) => S.g[x][y] === 3 - j);
      if (choque >= 0) {
        r.camino = r.camino.slice(0, choque + 1);
        r.descubierta = r.camino[choque];
        descubrir(S, 3 - j, ...r.descubierta);
      } else {
        const [x, y] = r.camino[r.camino.length - 1];
        tomar(S, x, y, j);
        S.aldeas.push({ x, y, c: j });
      }
    }
  } else if (a.t === "caballo") {
    S.caballos[j] = { x: a.x, y: a.y };
  } else if (a.t === "torreon") {
    S.h[a.x][a.y]++;
  } else {
    if (a.t === "puente") S.puenteHecho = true;
    if (a.t === "conquistar" && a.c < COSTE.conquistar) S.emboscada = true;
    const deRival = S.g[a.x][a.y] === 3 - j;
    if (deRival && tapada(S, 3 - j, a.x, a.y)) {
      descubrir(S, 3 - j, a.x, a.y); // parecía libre: movimiento perdido
      r.descubierta = [a.x, a.y];
    } else if (deRival && protegida(S, a.x, a.y)) {
      r.fallida = true; // la defendían casillas que no se ven: solo pierde 1
      S.mov += a.c - 1;
    } else {
      // Cómo estaba la ladera, para animar cómo cae
      if (a.t === "cima") r.cima = [[a.x, a.y], ...ladera(a)].map(([x, y]) => [x, y, S.g[x][y], S.h[x][y]]).filter((c) => c[2] !== j && c[2] !== MURO);
      tomar(S, a.x, a.y, j);
      if (r.cima) r.cima = r.cima.filter(([x, y]) => S.g[x][y] === j);
      if (a.t === "niebla") S.niebla[j] = { x: a.x, y: a.y, quedan: TURNOS_NIEBLA, vistas: [] };
      if (a.t === "puente") S.puentes.push({ x: a.desde[0], y: a.desde[1], a: a.x, b: a.y, c: j });
      if (a.t === "zapadores") S.diag[j] = { x: a.x, y: a.y, dx: a.dx, dy: a.dy };
    }
  }

  resolver(S, j);
  return r;
}

function resolver(S, j, seguras = true) {
  capturarLineas(S, j);
  // Con cimas una muralla puede caer de golpe: solo vale el cálculo completo de zonas seguras
  if (!S.cimas?.length || !seguras) capturarRodeadas(S);
  if (seguras) asignarSeguras(S);
  for (const k of [1, 2]) {
    const d = S.diag[k];
    if (d && S.g[d.x][d.y] !== k) S.diag[k] = null; // le han conquistado la punta
    const n = S.niebla[k];
    if (n && S.g[n.x][n.y] !== k) S.niebla[k] = null; // sin caldero no hay niebla
  }
  // Un puente cae si se pierde un extremo; el camino, si se pierde una de sus casillas
  const unidas = (p) => S.g[p.x][p.y] === p.c && S.g[p.a][p.b] === p.c;
  S.puentes = S.puentes.filter(unidas);
  S.rastro = S.rastro.filter(unidas);
  S.aldeas = S.aldeas.filter((v) => S.g[v.x][v.y] === v.c);

  if (!S.g.some((f) => f.includes(0))) {
    // Última jugada: si alguien ha picado, los soldados salen antes de contar
    S.ultimoCaballo = null;
    const antes = { g: S.g.map((f) => f.slice()), h: S.h.map((f) => f.slice()) }; // para poder animarlo
    for (const k of [1, 2]) {
      if (haPicado(S, k)) S.ultimoCaballo = { jugador: k, antes, ...asaltar(S, k) };
    }
    S.fin = true;
    S.niebla = { 1: null, 2: null };
  }
}

// ---------------- CABALLO DE TROYA ----------------
const haPicado = (S, j) => S.caballos[j] !== null && S.g[S.caballos[j].x][S.caballos[j].y] === 3 - j;

// Recupera el cebo y las rivales que lo tocan, si no están protegidas
function asaltar(S, j) {
  const { x, y } = S.caballos[j];
  S.caballos[j] = null;
  tomar(S, x, y, j);
  const casillas = DIRS.map(([dx, dy]) => [x + dx, y + dy])
    .filter(([a, b]) => S.g[a]?.[b] === 3 - j && !protegida(S, a, b) && !esCima(S, a, b));
  casillas.forEach(([a, b]) => tomar(S, a, b, j));
  S.golpe = [];
  capturarLineas(S, j);
  return { x, y, casillas };
}

function soltarCaballo(S, j) {
  if (!haPicado(S, j)) return null;
  const r = asaltar(S, j);
  resolver(S, j);
  return r;
}

// Pasa el turno y hace crecer la diagonal de quien empieza
function pasarTurno(S) {
  const j = 3 - S.turno;
  Object.assign(S, { turno: j, mov: MOVIMIENTOS, golpe: [], puenteHecho: false, colonoUsado: false, emboscada: false });
  const r = { crecida: null, descubierta: null, caballo: soltarCaballo(S, j), apagada: false };
  const n = S.niebla[j];
  if (n && --n.quedan === 0) {
    S.niebla[j] = null;
    r.apagada = true;
  }
  const d = S.diag[j];
  if (!d) return r;

  const a = d.x + d.dx, b = d.y + d.dy;
  if (dentro(a, b) && S.g[a][b] === 3 - j && tapada(S, 3 - j, a, b)) {
    descubrir(S, 3 - j, a, b);
    r.descubierta = [a, b];
    S.diag[j] = null;
  } else if (!pasoDiagonal(S, d.x, d.y, d.dx, d.dy, j)) {
    S.diag[j] = null;
  } else {
    if (S.g[a][b] === 0) tomar(S, a, b, j);
    S.rastro.push({ x: d.x, y: d.y, a, b, c: j });
    S.diag[j] = { ...d, x: a, y: b };
    r.crecida = [a, b];
    resolver(S, j);
  }
  return r;
}

