// ==================== MECÁNICAS (EN PRUEBAS) ====================
// Reglas del modo castillos con mecánicas. No toca la página: solo calcula.
// torreon: casilla reforzada. grua: el constructor, que va sobre un torreón y
// tiende puentes. zapadores: avanzan solos en diagonal. colono: camina hasta una
// casilla libre y funda una aldea. caballo: cebo en una casilla propia; si el rival
// la conquista, al turno siguiente salen los soldados.
// Los costes están juntos aquí para poder ajustarlos.
const COSTE = {
  expandir: 1,
  conquistar: 2,
  niebla: 1.5,
  zapadores: 2,
  torreon: 1,    // subir de altura 1 a 2
  grua: 1,  // subir de altura 2 a 3
  puente: 1,
  colono: 1,
  caballo: 3
};
const RADIO_NIEBLA = 2;  // casillas en recto desde el caldero: un rombo de 13
const TURNOS_NIEBLA = 4; // turnos de su dueño
const MOVIMIENTOS = 5;
const size = 10;
const MURO = 3;

// ---------------- MODELOS DE TABLERO ----------------
function ponerBases(t) {
  t[0][0] = 1;                 // Jugador A (Azul), esquina superior izquierda
  t[size - 1][size - 1] = 2;   // Jugador B (Rojo), esquina inferior derecha
  return t;
}

function gridVacio() {
  return Array(size).fill().map(() => Array(size).fill(0));
}

function crearGridInicial(modeloElegido) {
  return ponerBases(modeloElegido === "muros" ? crearMuros() : gridVacio());
}

// Mismo tablero (con sus muros) y solo las dos bases ocupadas
function limpiarGrid(t) {
  return ponerBases(t.map((fila) => fila.map((c) => (c === MURO ? MURO : 0))));
}

const azar = (n) => Math.floor(Math.random() * n);

// Muros al azar: tramos de 1 a 3 casillas, cada uno con su gemelo girado 180°
// para que el tablero sea igual visto desde las dos esquinas.
function crearMuros() {
  const objetivo = 10 + 2 * azar(4); // entre 10 y 16 casillas
  let t = gridVacio();
  let puestas = 0;

  for (let intento = 0; intento < 300 && puestas < objetivo; intento++) {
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

    if (nuevas > 0 && tableroValido(prueba)) {
      t = prueba;
      puestas += nuevas;
    }
  }

  return t;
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

function nuevaPartida(modelo) {
  return {
    g: crearGridInicial(modelo),                     // 0 libre, 1 azul, 2 rojo, 3 muro
    h: gridVacio().map((f) => f.map(() => 1)),       // altura: 1 normal, 2 torreon, 3 grua
    niebla: { 1: null, 2: null },                    // caldero: { x, y, quedan, vistas (descubiertas) }
    diag: { 1: null, 2: null },                      // punta de la diagonal de cada jugador
    golpe: [],                                       // torres ya golpeadas en este turno
    turno: 1,
    mov: MOVIMIENTOS,
    puenteHecho: false,
    colonoUsado: false,
    puentes: [],                                     // { x, y } torreón, { a, b } otro lado, c dueño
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
  golpe: S.golpe.slice(),
  puentes: S.puentes.slice(),
  rastro: S.rastro.slice(),
  aldeas: S.aldeas.slice()
});

// ---------------- NIEBLA ----------------
const enRombo = (n, x, y) => Math.abs(x - n.x) + Math.abs(y - n.y) <= RADIO_NIEBLA;

// ¿La niebla de k tapa esta casilla? Nunca las del rival ni las ya descubiertas
const tapada = (S, k, x, y) => Boolean(S.niebla[k]) && enRombo(S.niebla[k], x, y) &&
  S.g[x][y] !== 3 - k && !S.niebla[k].vistas.includes(clave(x, y));

const descubrir = (S, k, x, y) => S.niebla[k].vistas.push(clave(x, y));

// Lo que ve un jugador. No ve el caballo del rival ni nada dentro de su niebla, que
// queda marcada en "velo" y parece libre. El agua sí se recuerda: ya la había visto.
function vistaDe(S, jugador) {
  const V = copiar(S);
  const rival = 3 - jugador;
  V.velo = gridVacio();
  V.caballos[rival] = null;
  if (!S.niebla[rival]) return V;

  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      if (!tapada(S, rival, x, y)) continue;
      V.velo[x][y] = 1;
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
  S.g[x][y] = j;
  S.h[x][y] = 1;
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
            if (medio.some(([a, b]) => S.g[a][b] === j || S.g[a][b] === MURO)) continue;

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

// Hasta dónde podría llegar j sin que nadie le responda, contando la grua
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
            DIRS.some(([dx, dy]) => es(x + dx, y + dy) || es(x + 2 * dx, y + 2 * dy)) &&
            (t[x][y] === 0 || !protegida(S, x, y, t))) {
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
function finalesPuente(S, x, y) {
  const j = S.g[x][y];
  return DIRS.map(([dx, dy]) => [x + 2 * dx, y + 2 * dy]).filter(([a, b]) =>
    dentro(a, b) && S.g[a][b] !== MURO && S.g[a][b] !== j &&
    (S.g[a][b] === 0 || !protegida(S, a, b)));
}

// ¿Puede la diagonal pasar de x,y a la casilla siguiente? No se cuela entre dos
// casillas cerradas (muros o protegidas del rival), para respetar las zonas seguras.
function pasoDiagonal(S, x, y, dx, dy, j) {
  const a = x + dx, b = y + dy;
  if (!dentro(a, b) || (S.g[a][b] !== 0 && S.g[a][b] !== j)) return false;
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
      if (V.g[a]?.[b] !== 0 || previa.has(clave(a, b))) continue;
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
function jugadas(V, permitidas = null) {
  const j = V.turno;
  const puede = (tipo, coste) => V.mov >= coste && (!permitidas || permitidas.includes(tipo));
  const lista = [];
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      const c = V.g[x][y];
      if (c === 0) {
        if (!toca(V.g, x, y, j)) continue;
        if (V.mov >= COSTE.expandir) lista.push({ t: "expandir", x, y, c: COSTE.expandir });
        if (!V.niebla[j] && puede("niebla", COSTE.niebla)) lista.push({ t: "niebla", x, y, c: COSTE.niebla });
        if (!V.diag[j] && puede("zapadores", COSTE.zapadores)) {
          for (const [dx, dy] of direccionesDiagonal(V, x, y, j)) {
            lista.push({ t: "zapadores", x, y, dx, dy, c: COSTE.zapadores });
          }
        }
      } else if (c === 3 - j) {
        if (V.mov >= COSTE.conquistar && toca(V.g, x, y, j) && !protegida(V, x, y)) {
          lista.push({ t: "conquistar", x, y, c: COSTE.conquistar });
        }
      } else if (c === j) {
        const cebo = V.caballos[j]?.x === x && V.caballos[j]?.y === y;
        if (V.h[x][y] === 1 && !cebo && !esCaldero(V, j, x, y) && puede("torreon", COSTE.torreon)) lista.push({ t: "torreon", x, y, c: COSTE.torreon });
        if (V.h[x][y] === 2 && puede("grua", COSTE.grua)) lista.push({ t: "grua", x, y, c: COSTE.grua });
        if (V.h[x][y] === 3 && !V.puenteHecho && puede("grua", COSTE.puente)) {
          for (const [a, b] of finalesPuente(V, x, y)) lista.push({ t: "puente", x: a, y: b, desde: [x, y], c: COSTE.puente });
        }
      }
    }
  }
  if (!V.caballos[j] && puede("caballo", COSTE.caballo)) {
    for (let x = 0; x < size; x++) {
      for (let y = 0; y < size; y++) {
        // Ni en el caldero, ni en la esquina, ni en un torreón: los dos últimos no se pueden conquistar
        if (V.g[x][y] === j && V.h[x][y] === 1 && !esCaldero(V, j, x, y) && !esEsquina(x, y)) {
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
  const r = { descubierta: null, fallida: false, camino: null };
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
  } else if (a.t === "torreon" || a.t === "grua") {
    S.h[a.x][a.y]++;
  } else {
    if (a.t === "puente") S.puenteHecho = true;
    const deRival = S.g[a.x][a.y] === 3 - j;
    if (deRival && tapada(S, 3 - j, a.x, a.y)) {
      descubrir(S, 3 - j, a.x, a.y); // parecía libre: movimiento perdido
      r.descubierta = [a.x, a.y];
    } else if (deRival && protegida(S, a.x, a.y)) {
      r.fallida = true; // la defendían casillas que no se ven: solo pierde 1
      S.mov += a.c - 1;
    } else {
      tomar(S, a.x, a.y, j);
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
  capturarRodeadas(S);
  if (seguras) asignarSeguras(S);
  for (const k of [1, 2]) {
    const d = S.diag[k];
    if (d && S.g[d.x][d.y] !== k) S.diag[k] = null; // le han conquistado la punta
    const n = S.niebla[k];
    if (n && S.g[n.x][n.y] !== k) S.niebla[k] = null; // sin caldero no hay niebla
  }
  // Un puente cae si se pierde un extremo; el camino, si se pierde una de sus casillas
  const unidas = (p) => S.g[p.x][p.y] === p.c && S.g[p.a][p.b] === p.c;
  S.puentes = S.puentes.filter((p) => unidas(p) && S.h[p.x][p.y] >= 2);
  S.rastro = S.rastro.filter(unidas);
  S.aldeas = S.aldeas.filter((v) => S.g[v.x][v.y] === v.c);

  if (!S.g.some((f) => f.includes(0))) {
    // Última jugada: si alguien ha picado, los soldados salen antes de contar
    S.ultimoCaballo = null;
    for (const k of [1, 2]) {
      if (haPicado(S, k)) S.ultimoCaballo = { jugador: k, ...asaltar(S, k) };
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
    .filter(([a, b]) => S.g[a]?.[b] === 3 - j && !protegida(S, a, b));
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
  Object.assign(S, { turno: j, mov: MOVIMIENTOS, golpe: [], puenteHecho: false, colonoUsado: false });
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

// ---------------- MÁQUINA ----------------
// Cuánto aprecia cada mecánica (en casillas), ajustado con partidas simuladas
const PESOS = { zapadores: 0.7, grua: 4, torreon: 0.5, colono: 1.2, caballo: 3, niebla: 1.2 };

function valorarM(S, j) {
  let nota = 0, dif = 0, libres = 0;
  const dist = { 1: Array(100).fill(99), 2: Array(100).fill(99) };
  const cola = { 1: [], 2: [] };
  const torres = { 1: 0, 2: 0 };
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      const c = S.g[x][y];
      if (c === 0) libres++;
      if (c !== 1 && c !== 2) continue;
      dif += c === j ? 1 : -1;
      dist[c][clave(x, y)] = 0;
      cola[c].push([x, y]);
      if (S.h[x][y] === 3) torres[c] = 1;
      if (S.h[x][y] === 2 && toca(S.g, x, y, 3 - c)) nota += (c === j ? 1 : -1) * PESOS.torreon;
      if (toca(S.g, x, y, 3 - c) && !protegida(S, x, y)) nota += c === j ? -0.45 : 0.25;
    }
  }
  if (libres === 0) return dif * 10 + Math.sign(dif) * 1000;
  for (const k of [1, 2]) {
    for (let i = 0; i < cola[k].length; i++) {
      const [x, y] = cola[k][i];
      for (const [dx, dy] of DIRS) {
        const a = x + dx, b = y + dy;
        if (S.g[a]?.[b] !== 0 || dist[k][clave(a, b)] < 99) continue;
        dist[k][clave(a, b)] = dist[k][clave(x, y)] + 1;
        cola[k].push([a, b]);
      }
    }
    const signo = k === j ? 1 : -1;
    nota += signo * torres[k] * PESOS.grua * Math.min(1, libres / 30);
    const cebo = S.caballos[k];
    if (cebo && S.g[cebo.x][cebo.y] === k) {
      nota += signo * PESOS.caballo * (toca(S.g, cebo.x, cebo.y, 3 - k) && !protegida(S, cebo.x, cebo.y) ? 1 : 0.15);
    }
    const d = S.diag[k];
    if (d) {
      let { x, y } = d;
      while (pasoDiagonal(S, x, y, d.dx, d.dy, k)) {
        x += d.dx;
        y += d.dy;
        nota += signo * PESOS.zapadores;
      }
    }
  }
  for (let i = 0; i < 100; i++) {
    if (S.g[Math.floor(i / size)][i % size] !== 0) continue;
    nota += 0.6 * (Math.sign(dist[3 - j][i] - dist[j][i]) || 0);
  }
  return nota + dif;
}

// Plan para el turno entero. No hace trampas: solo mira lo que ve su jugador.
function pensarM(S, ancho = 3, permitidas = null) {
  const j = S.turno;
  const pasos = new Map([[S.mov * 2, new Map([["", { V: vistaDe(S, j), plan: [], nota: 0 }]])]]);
  const inicio = [...pasos.get(S.mov * 2).values()][0];
  inicio.nota = valorarM(inicio.V, j);
  let mejor = null;

  for (let m = S.mov * 2; m > 0; m--) {
    if (!pasos.has(m)) continue;
    const nodos = [...pasos.get(m).values()].sort((a, b) => b.nota - a.nota).slice(0, ancho);
    for (const nodo of nodos) {
      if (nodo.plan.length > 0 && (!mejor || nodo.nota > mejor.nota)) mejor = nodo;
      if (nodo.V.fin) continue;
      for (const a of jugadas(nodo.V, permitidas)) {
        // El caballo solo le interesa donde el rival puede picar
        if (a.t === "caballo" && !(toca(nodo.V.g, a.x, a.y, 3 - j) && !protegida(nodo.V, a.x, a.y))) continue;
        const V = copiar(nodo.V);
        if (a.t === "colono") {
          V.mov -= a.c; // no sabe dónde caerá: lo valora como casilla y media
          V.colonoUsado = true;
        } else {
          V.mov -= a.c;
          if (a.t === "caballo") V.caballos[j] = { x: a.x, y: a.y };
          else if (a.t === "torreon" || a.t === "grua") V.h[a.x][a.y]++;
          else {
            tomar(V, a.x, a.y, j);
            if (a.t === "niebla") V.niebla[j] = { x: a.x, y: a.y, quedan: TURNOS_NIEBLA, vistas: [] };
            if (a.t === "puente") V.puenteHecho = true;
            if (a.t === "zapadores") V.diag[j] = { x: a.x, y: a.y, dx: a.dx, dy: a.dy };
          }
          resolver(V, j, false);
        }
        const extra = (nodo.extra || 0) + (a.t === "colono" ? PESOS.colono : 0) + (a.t === "niebla" ? PESOS.niebla : 0);
        const nuevo = { V, plan: [...nodo.plan, a], extra, nota: valorarM(V, j) + extra + Math.random() * 0.1 };
        const id = V.g.join() + V.h.join() + JSON.stringify([V.diag, V.caballos, V.niebla]);
        const destino = V.mov * 2;
        if (destino === 0) {
          if (!mejor || nuevo.nota > mejor.nota) mejor = nuevo;
        } else {
          if (!pasos.has(destino)) pasos.set(destino, new Map());
          if (!pasos.get(destino).has(id)) pasos.get(destino).set(id, nuevo);
        }
      }
    }
  }
  return mejor ? mejor.plan : [];
}
