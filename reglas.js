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
const CERCO = 3;        // casillas cercadas que se ocupan solas al empezar tu turno
const RONDAS_QUIETAS = 4; // rondas sin que nadie ocupe tierra libre tras las que se acaba la partida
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
// Cada jugador es un número, el mismo que llevan sus casillas: 1 y 2, y a partir del tercero 4 y 5 (el 3 es el agua).
// S.orden son los que juegan, en orden de turno; S.bases, dónde empieza cada uno si son más de dos
const bandos = (S) => S.orden || [1, 2];
const porBando = (orden, f) => Object.fromEntries(orden.map((j) => [j, f(j)]));
const esRival = (c, j) => c !== 0 && c !== MURO && c !== j;
const siguiente = (S) => { const o = bandos(S); return o[(o.indexOf(S.turno) + 1) % o.length]; };
// De quién es el castillo de partida que hay en x,y (0 si no hay)
const baseDe = (S, x, y) => (S.bases ? S.bases.find((b) => b.x === x && b.y === y)?.c || 0
  : x === 0 && y === 0 ? 1 : x === size - 1 && y === size - 1 ? 2 : 0);
// Casillas que no se pierden nunca: las cuatro esquinas o, si son más de dos, los castillos de partida
const esFija = (S, x, y) => (S.bases ? baseDe(S, x, y) !== 0 : esEsquina(x, y));

const DIRS = [[0, 1], [0, -1], [1, 0], [-1, 0]];
const DIAGS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const dentro = (x, y) => x >= 0 && x < size && y >= 0 && y < size;
const esEsquina = (x, y) => (x === 0 || x === size - 1) && (y === 0 || y === size - 1);
const clave = (x, y) => x * size + y;

// Con 3 o 4 jugadores el mapa es siempre el suyo: ver varios.js
function nuevaPartida(modelo, mecanicas, conCimas = false, lado = 10, conBosques = false, cuantos = 2) {
  const antes = size; // la partida que se está viendo puede ser de otro tamaño
  size = cuantos > 2 ? LADO_VARIOS : lado;
  try {
    return crearPartida(modelo, mecanicas, conCimas, conBosques, cuantos);
  } finally {
    size = antes;
  }
}

function crearPartida(modelo, mecanicas, conCimas, conBosques, cuantos) {
  const varios = cuantos > 2 ? crearMapaVarios(cuantos, modelo === "muros", conCimas, conBosques) : null;
  const orden = [1, 2, 4, 5].slice(0, cuantos);
  const cimas = varios ? varios.cimas : conCimas ? crearCimas() : [];
  const g = varios ? varios.g : crearGridInicial(modelo, cimas);
  return {
    modelo,                                          // "clasico" o "muros" (con agua)
    mecanicas: Boolean(mecanicas),
    cimas,                                           // [{ x, y }]
    orden,
    ...(varios && { bases: varios.bases, isla: varios.isla }),
    bosques: varios ? varios.bosques : conBosques ? crearBosques(g, cimas) : [],
    vistos: porBando(orden, () => []),               // casillas de bosque de cada uno ya descubiertas, y por quién (ver marca)
    emboscada: false,                                // si ya se ha usado en este turno
    g,                                               // 0 libre, 3 muro; las demás, de cada jugador
    h: gridVacio().map((f) => f.map(() => 1)),       // altura: 1 normal, 2 torreon
    niebla: porBando(orden, () => null),             // caldero: { x, y, quedan, vistas (descubiertas) }
    diag: porBando(orden, () => null),               // punta de la diagonal de cada jugador
    golpe: [],                                       // torres ya golpeadas en este turno
    turno: 1,
    mov: MOVIMIENTOS,
    puenteHecho: false,
    colonoUsado: false,
    puentes: [],                                     // { x, y } de dónde sale, { a, b } dónde acaba, c dueño
    caballos: porBando(orden, () => null),           // cebo de cada jugador: { x, y }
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
  niebla: porBando(bandos(S), (k) => copiarNiebla(S.niebla[k])),
  diag: { ...S.diag },
  caballos: { ...S.caballos },
  firmes: (S.firmes || []).slice(),
  nuevas: [],
  vistos: porBando(bandos(S), (k) => (S.vistos?.[k] || []).slice()),
  cimas: (S.cimas || []).map((m) => ({ ...m })),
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
// Cada vez que cambia de manos cuesta 1 más; cuando ya no llega con un turno entero, es de su dueño hasta el final
const cimaEn = (S, x, y) => S.cimas?.find((m) => m.x === x && m.y === y);
const costeCima = (S, x, y) => COSTE.cima + (cimaEn(S, x, y)?.veces || 0);
const cimaCerrada = (S, x, y) => costeCima(S, x, y) > MOVIMIENTOS;
// Se sube desde cualquiera de las casillas de la ladera
const puedeSubir = (t, x, y, j) => ladera({ x, y }).some(([a, b]) => t[a][b] === j);

// ---------------- NIEBLA ----------------
const enRombo = (n, x, y) => Math.abs(x - n.x) + Math.abs(y - n.y) <= RADIO_NIEBLA;

// Lo que descubre un jugador no lo saben los demás: se apunta la casilla y quién la ha visto
const marca = (j, x, y) => j * 1000 + clave(x, y);

// ¿De quién es la niebla que le tapa a j esta casilla? 0 si ninguna. No tapa las de otros jugadores ni las ya descubiertas
const nieblaSobre = (S, j, x, y) => bandos(S).find((k) => k !== j && S.niebla[k] && enRombo(S.niebla[k], x, y) &&
  [0, MURO, k].includes(S.g[x][y]) && !S.niebla[k].vistas.includes(marca(j, x, y))) || 0;

// Lo mismo con los bosques. Al acabar la partida se ve todo
const enEspesura = (S, j, x, y) => !S.fin && hayBosque(S, x, y) && S.g[x][y] !== j &&
  !(S.vistos?.[S.g[x][y]] || []).includes(marca(j, x, y));
const tapada = (S, j, x, y) => nieblaSobre(S, j, x, y) !== 0 || enEspesura(S, j, x, y);

function descubrir(S, j, x, y) {
  const k = nieblaSobre(S, j, x, y);
  if (k) S.niebla[k].vistas.push(marca(j, x, y));
  if (enEspesura(S, j, x, y)) S.vistos[S.g[x][y]]?.push(marca(j, x, y));
}

// Lo que ve un jugador. No ve el caballo del rival ni nada dentro de su niebla o de un bosque, que
// quedan marcados en "velo" (1 niebla, 2 bosque) y parecen libres. El agua sí se recuerda: ya la había visto.
function vistaDe(S, jugador) {
  const V = copiar(S);
  const rivales = bandos(S).filter((k) => k !== jugador);
  V.velo = gridVacio();
  rivales.forEach((k) => { V.caballos[k] = null; });
  if (!rivales.some((k) => S.niebla[k]) && !S.bosques?.length) return V;

  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      if (!tapada(S, jugador, x, y)) continue;
      V.velo[x][y] = nieblaSobre(S, jugador, x, y) ? 1 : 2;
      if (esRival(V.g[x][y], jugador)) {
        V.g[x][y] = 0;
        V.h[x][y] = 1;
      }
    }
  }
  const seVe = (x, y) => !V.velo[x][y];
  rivales.forEach((k) => { V.niebla[k] = null; });
  V.puentes = V.puentes.filter((p) => p.c === jugador || (seVe(p.x, p.y) && seVe(p.a, p.b)));
  V.rastro = V.rastro.filter((p) => p.c === jugador || (seVe(p.x, p.y) && seVe(p.a, p.b)));
  V.aldeas = V.aldeas.filter((v) => v.c === jugador || seVe(v.x, v.y));
  rivales.forEach((k) => { if (V.diag[k] && !seVe(V.diag[k].x, V.diag[k].y)) V.diag[k] = null; });
  return V;
}

// ---------------- PROTECCIÓN ----------------
function protegida(S, x, y, t = S.g) {
  const j = t[x][y];
  if (esFija(S, x, y) || S.h[x][y] >= 2) return true;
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
  if (cambia) {
    (S.nuevas ||= []).push(clave(x, y));
    if (S.firmes) S.firmes = S.firmes.filter((i) => i !== clave(x, y));
  }
  // En un bosque, si te la quitan lo has visto; si estaba libre, no te enteras
  if (cambia && S.vistos && hayBosque(S, x, y)) {
    S.vistos[j] = S.vistos[j].filter((i) => i % 1000 !== clave(x, y));
    if (esRival(S.g[x][y], j)) S.vistos[j].push(marca(S.g[x][y], x, y));
  }
  S.g[x][y] = j;
  S.h[x][y] = 1;
  // Con la cima cae la ladera entera, menos el agua y los torreones del rival
  if (cambia && esCima(S, x, y)) {
    const m = cimaEn(S, x, y);
    m.veces = (m.veces || 0) + 1;
    ladera({ x, y }).forEach(([a, b]) => {
      const c = S.g[a][b];
      if (c === 0 || (esRival(c, j) && S.h[a][b] < 2 && !(S.bases && esFija(S, a, b)))) tomar(S, a, b, j);
    });
  }
}

// Como en el juego normal (1+1, 2+2, 3+3), pero una torre solo pierde un nivel por turno
// Lo ganado atacando (conquista, puente, cima o caballo) no se pierde solo porque el rival ya tuviera
// castillo a los dos lados: para recuperarlo en línea tiene que poner ahí una casilla nueva.
// S.firmes son esas casillas; S.nuevas, las que han cambiado de dueño en la jugada en curso
const afianzar = (S, casillas) => { S.firmes = [...new Set([...(S.firmes || []), ...casillas.map(([x, y]) => clave(x, y))])]; };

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
            if (medio.some(([a, b]) => S.g[a][b] === j || S.g[a][b] === MURO || esCima(S, a, b) ||
              (S.bases && esFija(S, a, b)))) continue; // a la cima solo se sube, y los castillos de partida no caen
            if (S.firmes?.length && medio.some(([a, b]) => S.firmes.includes(clave(a, b))) &&
              !extremos.some(([a, b]) => S.nuevas.includes(clave(a, b)))) continue;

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

// Tierra cercada: una zona libre que solo toca el castillo de un jugador se le va ocupando sola, unas pocas
// casillas al empezar cada turno suyo. Así nadie alarga la partida dejándola sin cerrar, y los
// rivales tienen tiempo de abrirse paso: en cuanto uno toca la zona, deja de estar cercada.
function zonasCercadas(S, j) {
  const vistas = new Set();
  const zonas = [];
  for (let i = 0; i < size; i++) {
    for (let k = 0; k < size; k++) {
      if (S.g[i][k] !== 0 || vistas.has(clave(i, k))) continue;
      const zona = [[i, k]];
      const tocan = new Set();
      vistas.add(clave(i, k));
      for (let q = 0; q < zona.length; q++) {
        const [x, y] = zona[q];
        if (esCima(S, x, y)) ladera({ x, y }).forEach(([a, b]) => tocan.add(S.g[a][b])); // a la cima se sube también en diagonal
        for (const [dx, dy] of DIRS) {
          const a = x + dx, b = y + dy;
          if (!dentro(a, b)) continue;
          tocan.add(S.g[a][b]);
          if (S.g[a][b] === 0 && !vistas.has(clave(a, b))) {
            vistas.add(clave(a, b));
            zona.push([a, b]);
          }
        }
      }
      tocan.delete(0);
      tocan.delete(MURO);
      if (tocan.size === 1 && tocan.has(j)) zonas.push(zona);
    }
  }
  return zonas;
}

function ocuparCercadas(S, j) {
  // Empieza por las zonas pequeñas y, en cada una, por lo que ya toca el castillo
  const zonas = zonasCercadas(S, j).sort((a, b) => a.length - b.length);
  const hechas = [];
  for (const zona of zonas) {
    while (hechas.length < CERCO) {
      const c = zona.find(([x, y]) => S.g[x][y] === 0 && (esCima(S, x, y) ? puedeSubir(S.g, x, y, j) : toca(S.g, x, y, j)));
      if (!c) break;
      tomar(S, ...c, j);
      hechas.push(c);
    }
  }
  if (hechas.length > 0) resolver(S, j);
  return hechas;
}

// Hasta dónde podría llegar un equipo sin que nadie le responda, contando los puentes. Con más de dos
// jugadores, los rivales cuentan como un solo equipo: uno puede abrir la brecha por la que entre otro
function alcance(S, equipo) {
  const j = equipo[0];
  const t = S.g.map((f) => f.map((c) => (equipo.includes(c) ? j : c)));
  for (const k of equipo) {
    const cebo = S.caballos[k];
    if (cebo) t[cebo.x][cebo.y] = j; // aunque la hayan conquistado, volverá a ser suya
  }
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
        if (t[x][y] !== j && esCima(S, x, y) && !cimaCerrada(S, x, y) && puedeSubir(t, x, y, j)) {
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
  const orden = bandos(S);
  const llega = orden.map((j) => alcance(S, [j]).map((f) => f.map((c) => c === j)));
  const lleganOtros = orden.map((j, i) => {
    if (orden.length === 2) return llega[1 - i];
    const otros = orden.filter((k) => k !== j);
    return alcance(S, otros).map((f) => f.map((c) => c === otros[0]));
  });
  const nuevas = [];
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      if (S.g[x][y] !== 0) continue;
      const i = orden.findIndex((_, k) => llega[k][x][y] && !lleganOtros[k][x][y]);
      if (i >= 0) nuevas.push([x, y, orden[i]]);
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
    ![0, j].includes(S.g[(x + a) / 2][(y + b) / 2]) && S.g[a][b] !== MURO && S.g[a][b] !== j &&
    (S.g[a][b] === 0 || !protegida(S, a, b)));
}

// ¿Puede la diagonal pasar de x,y a la casilla siguiente? No se cuela entre dos
// casillas cerradas (muros o protegidas del rival), para respetar las zonas seguras.
function pasoDiagonal(S, x, y, dx, dy, j) {
  const a = x + dx, b = y + dy;
  if (!dentro(a, b) || esCima(S, a, b) || (S.g[a][b] !== 0 && S.g[a][b] !== j)) return false;
  const cerrada = (p, q) => S.g[p][q] === MURO || (esRival(S.g[p][q], j) && protegida(S, p, q));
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
// En las clasificatorias, S.permitidas son las mecánicas que ya ha desbloqueado quien juega
function jugadas(V, permitidas = V.permitidas || (V.mecanicas ? null : [])) {
  const j = V.turno;
  const puede = (tipo, coste) => V.mov >= coste && (!permitidas || permitidas.includes(tipo));
  const lista = [];
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      const c = V.g[x][y];
      if (esCima(V, x, y)) {
        if (c !== j && V.mov >= costeCima(V, x, y) && puedeSubir(V.g, x, y, j)) lista.push({ t: "cima", x, y, c: costeCima(V, x, y) });
      } else if (c === 0) {
        if (!toca(V.g, x, y, j)) continue;
        if (V.mov >= COSTE.expandir) lista.push({ t: "expandir", x, y, c: COSTE.expandir });
        if (!V.niebla[j] && puede("niebla", COSTE.niebla)) lista.push({ t: "niebla", x, y, c: COSTE.niebla });
        if (!V.diag[j] && puede("zapadores", COSTE.zapadores)) {
          for (const [dx, dy] of direccionesDiagonal(V, x, y, j)) {
            lista.push({ t: "zapadores", x, y, dx, dy, c: COSTE.zapadores });
          }
        }
      } else if (esRival(c, j)) {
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
        // Ni en el caldero ni en una casilla protegida: si no la pueden conquistar, el cebo no sirve
        if (V.g[x][y] === j && !protegida(V, x, y) && !esCaldero(V, j, x, y) && !esCima(V, x, y)) {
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
  const r = { descubierta: null, fallida: false, camino: null, cima: null, contra: 0 }; // contra: a quién ataca
  S.mov -= a.c;
  S.nuevas = [];

  if (a.t === "colono") {
    const caminos = caminosColono(vistaDe(S, j), j);
    S.colonoUsado = true;
    if (caminos.length > 0) {
      r.camino = caminos[azar(caminos.length)];
      const choque = r.camino.findIndex(([x, y]) => esRival(S.g[x][y], j));
      if (choque >= 0) {
        r.camino = r.camino.slice(0, choque + 1);
        r.descubierta = r.camino[choque];
        r.contra = S.g[r.descubierta[0]][r.descubierta[1]];
        descubrir(S, j, ...r.descubierta);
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
    if (S.firmes) S.firmes = S.firmes.filter((i) => i !== clave(a.x, a.y)); // un torreón se desgasta como todos
  } else {
    if (a.t === "puente") S.puenteHecho = true;
    if (a.t === "conquistar" && a.c < COSTE.conquistar) S.emboscada = true;
    const deRival = esRival(S.g[a.x][a.y], j);
    if (deRival) r.contra = S.g[a.x][a.y];
    if (deRival && tapada(S, j, a.x, a.y)) {
      descubrir(S, j, a.x, a.y); // parecía libre: movimiento perdido
      r.descubierta = [a.x, a.y];
    } else if (deRival && protegida(S, a.x, a.y)) {
      r.fallida = true; // la defendían casillas que no se ven: solo pierde 1
      S.mov += a.c - 1;
    } else {
      // Cómo estaba la ladera, para animar cómo cae
      if (a.t === "cima") r.cima = [[a.x, a.y], ...ladera(a)].map(([x, y]) => [x, y, S.g[x][y], S.h[x][y]]).filter((c) => c[2] !== j && c[2] !== MURO);
      tomar(S, a.x, a.y, j);
      if (deRival || a.t === "puente") afianzar(S, [[a.x, a.y]]);
      if (a.t === "cima") afianzar(S, ladera(a).filter(([x, y]) => S.nuevas.includes(clave(x, y))));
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
  // y con más de dos jugadores, también
  if (!(S.cimas?.length || S.bases) || !seguras) capturarRodeadas(S);
  if (seguras) asignarSeguras(S);
  for (const k of bandos(S)) {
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

  if (!S.g.some((f) => f.includes(0))) acabar(S);
}

const libresEn = (S) => S.g.flat().filter((c) => c === 0).length;

function acabar(S) {
  // Última jugada: si alguien ha picado, los soldados salen antes de contar
  S.ultimoCaballo = null;
  const antes = { g: S.g.map((f) => f.slice()), h: S.h.map((f) => f.slice()) }; // para poder animarlo
  for (const k of bandos(S)) {
    if (haPicado(S, k)) S.ultimoCaballo = { jugador: k, antes, ...asaltar(S, k) };
  }
  S.fin = true;
  S.niebla = porBando(bandos(S), () => null);
}

// ---------------- CABALLO DE TROYA ----------------
const haPicado = (S, j) => S.caballos[j] !== null && S.g[S.caballos[j].x][S.caballos[j].y] !== j;

// Recupera el cebo y las casillas de quien ha picado que lo tocan, si no están protegidas
function asaltar(S, j) {
  const { x, y } = S.caballos[j];
  const contra = S.g[x][y];
  S.caballos[j] = null;
  tomar(S, x, y, j);
  const casillas = DIRS.map(([dx, dy]) => [x + dx, y + dy])
    .filter(([a, b]) => S.g[a]?.[b] === contra && !protegida(S, a, b) && !esCima(S, a, b));
  casillas.forEach(([a, b]) => tomar(S, a, b, j));
  afianzar(S, [[x, y], ...casillas]);
  S.golpe = [];
  capturarLineas(S, j);
  return { x, y, casillas, contra };
}

function soltarCaballo(S, j) {
  if (!haPicado(S, j)) return null;
  const antes = S.g.map((f) => f.slice());
  const r = asaltar(S, j);
  resolver(S, j);
  // Todo lo que pierde quien picó, también lo que cae después al quedar rodeado
  r.total = S.g.flat().filter((c, i) => c === j && antes[Math.floor(i / size)][i % size] === r.contra).length;
  return r;
}

// Pasa el turno y hace crecer la diagonal de quien empieza
function pasarTurno(S) {
  const j = siguiente(S);
  Object.assign(S, { turno: j, mov: MOVIMIENTOS, golpe: [], puenteHecho: false, colonoUsado: false, emboscada: false, nuevas: [] });
  // Si nadie ocupa tierra libre en varias rondas, se cuenta como está
  const libres = libresEn(S);
  S.quietos = libres === S.libres ? (S.quietos || 0) + 1 : 0;
  S.libres = libres;
  const r = { crecida: null, descubierta: null, caballo: soltarCaballo(S, j), cercadas: [], apagada: false, contra: 0 };
  const mias = () => S.g.flat().filter((c) => c === j).length, tenia = mias();
  if (!S.fin) r.cercadas = ocuparCercadas(S, j);
  r.llenas = mias() - tenia; // con las que, al cerrarse la zona, ya son seguras
  if (!S.fin && r.cercadas.length === 0 && S.quietos >= RONDAS_QUIETAS * bandos(S).length) acabar(S);
  if (S.fin) return r;
  const n = S.niebla[j];
  if (n && --n.quedan === 0) {
    S.niebla[j] = null;
    r.apagada = true;
  }
  const d = S.diag[j];
  if (!d) return r;

  const a = d.x + d.dx, b = d.y + d.dy;
  if (dentro(a, b) && esRival(S.g[a][b], j) && tapada(S, j, a, b)) {
    r.contra = S.g[a][b];
    descubrir(S, j, a, b);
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

