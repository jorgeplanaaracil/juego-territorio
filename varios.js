// ==================== MAPAS PARA 3 Y 4 JUGADORES ====================
// Con 3, una isla; con 4, un cuadrado con un castillo en cada esquina. En los dos hay una cima en
// el centro, un bosque entre cada dos vecinos y agua alrededor de la cima.
const LADO_VARIOS = 13;
const CENTRO_VARIOS = 6;

// Isla de 3: un círculo algo abombado hacia cada castillo
const ISLA = Array(LADO_VARIOS).fill().map((_, x) => Array(LADO_VARIOS).fill().map((_, y) => {
  const dx = x - CENTRO_VARIOS, dy = y - CENTRO_VARIOS;
  return Math.hypot(dx, dy) <= 6.35 * (1 + 0.11 * Math.cos(3 * (Math.atan2(dx, dy) + Math.PI / 2))) + 0.15;
}));
// Sitios para los 3 castillos: a los mismos pasos unos de otros y de la cima, y con terreno parecido.
// Cada uno vale también reflejado de izquierda a derecha
const CASTILLOS_ISLA = [
  [[1, 6], [7, 11], [7, 1]], [[1, 5], [7, 11], [10, 3]], [[1, 6], [8, 11], [7, 1]], [[1, 5], [7, 11], [10, 2]]
];

function mezclar(lista) {
  for (let i = lista.length - 1; i > 0; i--) {
    const k = azar(i + 1);
    [lista[i], lista[k]] = [lista[k], lista[i]];
  }
  return lista;
}

// Pasos desde una casilla a todas las demás, sin cruzar el agua
function pasosDesde(g, [x0, y0]) {
  const d = g.map((f) => f.map(() => 99));
  d[x0][y0] = 0;
  const cola = [[x0, y0]];
  for (let i = 0; i < cola.length; i++) {
    const [x, y] = cola[i];
    for (const [dx, dy] of DIRS) {
      const a = x + dx, b = y + dy;
      if (!dentro(a, b) || g[a][b] === MURO || d[a][b] < 99) continue;
      d[a][b] = d[x][y] + 1;
      cola.push([a, b]);
    }
  }
  return d;
}

// Lo desigual que es un mapa para sus jugadores: pasos a la cima, a los bosques y al rival, y terreno más cercano a cada uno
function desigualdad(g, castillos, bosques) {
  const d = castillos.map((c) => pasosDesde(g, c));
  const dif = (v) => Math.max(...v) - Math.min(...v);
  const aCima = d.map((m) => Math.min(...ladera({ x: CENTRO_VARIOS, y: CENTRO_VARIOS }).map(([a, b]) => m[a][b])));
  const aBosques = d.map((m) => bosques.map((b) => Math.min(...b.map(([x, y]) => m[x][y]))).sort((p, q) => p - q));
  const aRival = d.map((m, i) => Math.min(...castillos.filter((_, k) => k !== i).map(([x, y]) => m[x][y])));
  const terreno = d.map(() => 0);
  g.forEach((f, x) => f.forEach((c, y) => {
    if (c === MURO) return;
    const cerca = Math.min(...d.map((m) => m[x][y])), empatan = d.filter((m) => m[x][y] === cerca).length;
    d.forEach((m, i) => { if (m[x][y] === cerca) terreno[i] += 1 / empatan; });
  }));
  return 6 * dif(aCima) + 3 * (bosques.length ? dif(aBosques.map((b) => b[0])) + dif(aBosques.map((b) => b[1])) : 0) + 2.5 * dif(aRival) + 0.8 * dif(terreno);
}

// Un intento: reparte bosques (si no vienen ya puestos) y lagos, y devuelve null si algo no cabe
function intentarMapa(cuantos, castillos, agua, conBosques, puestos = null) {
  const g = Array(LADO_VARIOS).fill().map((_, x) => Array(LADO_VARIOS).fill().map((_, y) => (cuantos === 3 && !ISLA[x][y] ? MURO : 0)));
  const medio = CENTRO_VARIOS;
  const ocupadas = new Set();
  const reservar = (x, y) => ocupadas.add(`${x},${y}`);
  const libre = ([x, y]) => dentro(x, y) && g[x][y] === 0 && !ocupadas.has(`${x},${y}`);
  for (let x = medio - 1; x <= medio + 1; x++) for (let y = medio - 1; y <= medio + 1; y++) reservar(x, y);
  castillos.forEach(([x, y]) => {
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (Math.abs(a) + Math.abs(b) <= 2) reservar(x + a, y + b);
  });

  // Mancha de varias casillas alrededor de un punto dado por su ángulo y su distancia al centro
  const mancha = (angulo, lejos, largo) => {
    const b = [[Math.round(medio + lejos * Math.sin(angulo)), Math.round(medio + lejos * Math.cos(angulo))]];
    for (let k = 0; k < 15 && b.length < largo; k++) {
      const [x, y] = b[azar(b.length)], [dx, dy] = DIRS[azar(4)];
      if (!b.some(([p, q]) => p === x + dx && q === y + dy)) b.push([x + dx, y + dy]);
    }
    return b;
  };
  const angulos = castillos.map(([x, y]) => Math.atan2(x - medio, y - medio));
  const entre = angulos.map((a, i) => {
    const b = angulos[(i + 1) % cuantos];
    return Math.atan2(Math.sin(a) + Math.sin(b), Math.cos(a) + Math.cos(b));
  });

  // Una mancha por jugador. Con 4 son la misma girada, y así el mapa es idéntico para todos
  const repartir = (direcciones, lejos, largo, separada) => {
    const grupo = [];
    const modelo = cuantos === 4 && mancha(direcciones[0] + (Math.random() - 0.5) * 0.9, lejos, largo);
    for (let i = 0; i < cuantos; i++) {
      const b = modelo ? modelo.map(([x, y]) => {
        for (let k = 0; k < i; k++) [x, y] = [y, LADO_VARIOS - 1 - x];
        return [x, y];
      }) : mancha(direcciones[i] + (Math.random() - 0.5) * 0.4, lejos + (Math.random() - 0.5) * 1.2, largo);
      if (!b.every(libre)) return null;
      b.forEach(([x, y]) => {
        reservar(x, y);
        if (separada) DIRS.forEach(([dx, dy]) => reservar(x + dx, y + dy));
      });
      grupo.push(b);
    }
    return grupo;
  };

  const borde = cuantos === 3 ? 4.5 : 5.6, cerca = cuantos === 3 ? 2.7 : 3.4;
  const bosques = puestos || (conBosques ? repartir(entre, borde, 3 + azar(2), true) : []);
  if (!bosques) return null;
  if (puestos) puestos.flat().forEach(([x, y]) => [[0, 0], ...DIRS].forEach(([dx, dy]) => reservar(x + dx, y + dy)));
  if (agua) {
    const lagos = [repartir(angulos, cerca + 0.4, 2 + azar(cuantos === 4 ? 2 : 1), false)];
    if (lagos[0]) lagos.push(repartir(entre, cerca, 1 + azar(2), false));
    if (lagos.includes(null)) return null;
    lagos.flat(2).forEach(([x, y]) => { g[x][y] = MURO; });
  }

  // Sin callejones, todo comunicado y con la cima abierta al menos por la mitad
  const d = pasosDesde(g, castillos[0]);
  let pegadas = 0;
  for (let x = 0; x < LADO_VARIOS; x++) {
    for (let y = 0; y < LADO_VARIOS; y++) {
      if (g[x][y] === MURO) {
        if (Math.abs(x - medio) + Math.abs(y - medio) <= 3) pegadas++;
        continue;
      }
      if (d[x][y] === 99 || DIRS.filter(([dx, dy]) => dentro(x + dx, y + dy) && g[x + dx][y + dy] !== MURO).length < 2) return null;
    }
  }
  return pegadas > 6 ? null : { g, bosques };
}

// De muchos mapas al azar se queda con el más igualado: primero coloca los bosques y luego, alrededor, el agua
function crearMapaVarios(cuantos, agua, conCimas, conBosques) {
  const esquinas = [[0, 0], [0, LADO_VARIOS - 1], [LADO_VARIOS - 1, LADO_VARIOS - 1], [LADO_VARIOS - 1, 0]];
  const elegir = (intentar, cuantosBuenos) => {
    let mejor = null;
    for (let intento = 0, buenos = 0; buenos < cuantosBuenos && intento < 1200; intento++) {
      const mapa = intentar();
      if (!mapa) continue;
      buenos++;
      const nota = desigualdad(mapa.g, mapa.castillos, mapa.bosques);
      if (!mejor || nota < mejor.nota) mejor = { ...mapa, nota };
    }
    return mejor;
  };
  const sinAgua = () => {
    const espejo = azar(2);
    const castillos = cuantos === 4 ? esquinas
      : CASTILLOS_ISLA[azar(CASTILLOS_ISLA.length)].map(([x, y]) => [x, espejo ? LADO_VARIOS - 1 - y : y]);
    const mapa = intentarMapa(cuantos, castillos, false, conBosques);
    return mapa && { ...mapa, castillos };
  };
  // Hay repartos de bosques que casi no dejan sitio al agua: entonces se prueba con otros
  let mejor = null;
  for (let vuelta = 0; !mejor || (vuelta < 4 && mejor.nota > 14); vuelta++) {
    const tierra = elegir(sinAgua, cuantos === 4 ? 1 : 50);
    const mapa = !agua ? tierra : tierra && elegir(() => {
      const m = intentarMapa(cuantos, tierra.castillos, true, conBosques, tierra.bosques);
      return m && { ...m, castillos: tierra.castillos };
    }, cuantos === 4 ? 1 : 40);
    if (mapa && (!mejor || mapa.nota < mejor.nota)) mejor = mapa;
  }

  // Con 4, Xelva empieza siempre arriba a la izquierda. En la isla cambia de sitio, por si alguno es algo mejor
  const giro = cuantos === 3 ? azar(3) : 0;
  const bases = [1, 2, 4, 5].slice(0, cuantos).map((c, i) => {
    const [x, y] = mejor.castillos[(i + giro) % cuantos];
    return { x, y, c };
  });
  bases.forEach(({ x, y, c }) => { mejor.g[x][y] = c; });
  return { g: mejor.g, bosques: mejor.bosques, cimas: conCimas ? [{ x: CENTRO_VARIOS, y: CENTRO_VARIOS }] : [], bases, isla: cuantos === 3, nota: mejor.nota };
}
