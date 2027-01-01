// ==================== CÓMO PIENSA LA MÁQUINA ====================
// Prueba jugadas sobre copias de la partida. No hace trampas: solo mira lo que ve su jugador.
//   ancho:     cuántos planes distintos mantiene en cada paso del turno
//   respuesta: cuántos planes comprueba contra la mejor respuesta del rival
//   despiste:  probabilidad de hacer una jugada cualquiera
const NIVELES = {
  facil: { ancho: 1, respuesta: 0, despiste: 0.45 },
  normal: { ancho: 2, respuesta: 0, despiste: 0.1 },
  dificil: { ancho: 8, respuesta: 8, despiste: 0 }
};
const TIEMPO_PENSAR_MS = 500;

// Cuánto aprecia cada mecánica (en casillas), ajustado con partidas simuladas
const PESOS = { zapadores: 0.7, torreon: 0.5, colono: 1.2, caballo: 3, niebla: 1.2, cima: 3, madera: 2.5 };

function valorar(S, j) {
  // Con varios rivales, quitarle una casilla a uno vale menos que ganarla, porque los demás siguen igual
  const orden = bandos(S), pesoRival = 1 / (orden.length - 1);
  let nota = 0, dif = 0, libres = 0;
  const suma = porBando(orden, () => 0);
  // Distancias: la mía y la del rival que esté más cerca
  const dist = { mia: Array(size * size).fill(99), rival: Array(size * size).fill(99) };
  const cola = { mia: [], rival: [] };
  const tocaRival = (x, y, c) => DIRS.some(([dx, dy]) => S.g[x + dx]?.[y + dy] !== undefined && esRival(S.g[x + dx][y + dy], c));
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      const c = S.g[x][y];
      if (c === 0) libres++;
      if (c === 0 || c === MURO) continue;
      const signo = c === j ? 1 : -pesoRival, lado = c === j ? "mia" : "rival";
      dif += signo;
      suma[c]++;
      dist[lado][clave(x, y)] = 0;
      cola[lado].push([x, y]);
      const frontera = tocaRival(x, y, c);
      if (S.h[x][y] === 2 && frontera) nota += signo * PESOS.torreon;
      if (frontera && !protegida(S, x, y)) nota += c === j ? -0.45 : toca(S.g, x, y, j) ? 0.25 : 0;
    }
  }
  if (libres === 0) {
    const ventaja = suma[j] - Math.max(...orden.filter((k) => k !== j).map((k) => suma[k]));
    return ventaja * 10 + Math.sign(ventaja) * 1000;
  }
  for (const k of ["mia", "rival"]) {
    for (let i = 0; i < cola[k].length; i++) {
      const [x, y] = cola[k][i];
      for (const [dx, dy] of DIRS) {
        const a = x + dx, b = y + dy;
        if (S.g[a]?.[b] !== 0 || dist[k][clave(a, b)] < 99) continue;
        dist[k][clave(a, b)] = dist[k][clave(x, y)] + 1;
        cola[k].push([a, b]);
      }
    }
  }
  for (const k of orden) {
    const signo = k === j ? 1 : -pesoRival;
    const cebo = S.caballos[k];
    if (cebo && S.g[cebo.x][cebo.y] === k) {
      nota += signo * PESOS.caballo * (tocaRival(cebo.x, cebo.y, k) && !protegida(S, cebo.x, cebo.y) ? 1 : 0.15);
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
  for (let i = 0; i < size * size; i++) {
    if (S.g[Math.floor(i / size)][i % size] !== 0) continue;
    nota += 0.6 * (Math.sign(dist.rival[i] - dist.mia[i]) || 0);
  }
  // La cima vale por la ladera que arrastra: interesa tenerla o, al menos, estar más cerca
  for (const m of S.cimas || []) {
    const c = S.g[m.x][m.y], i = clave(m.x, m.y);
    nota += PESOS.cima * (c === j ? 1 : c !== 0 ? -pesoRival : 0.5 * (Math.sign(dist.rival[i] - dist.mia[i]) || 0));
  }
  // Un bosque entero abarata los puentes; a medias, ya es un paso
  for (const b of S.bosques || []) {
    for (const k of orden) {
      const suyas = b.filter(([x, y]) => S.g[x][y] === k).length;
      nota += (k === j ? 1 : -pesoRival) * (suyas === b.length ? PESOS.madera : 0.3 * suyas);
    }
  }
  return nota + dif;
}

// Resultado de una jugada según lo que ve quien la hace
function imaginar(V, a, j) {
  const N = copiar(V);
  N.mov -= a.c;
  if (a.t === "colono") {
    N.colonoUsado = true; // no sabe dónde acabará
    return N;
  }
  if (a.t === "caballo") N.caballos[j] = { x: a.x, y: a.y };
  else if (a.t === "torreon") N.h[a.x][a.y]++;
  else {
    tomar(N, a.x, a.y, j);
    if (a.t === "niebla") N.niebla[j] = { x: a.x, y: a.y, quedan: TURNOS_NIEBLA, vistas: [] };
    if (a.t === "puente") N.puenteHecho = true;
    if (a.t === "conquistar" && a.c < COSTE.conquistar) N.emboscada = true;
    if (a.t === "zapadores") N.diag[j] = { x: a.x, y: a.y, dx: a.dx, dy: a.dy };
  }
  resolver(N, j, false);
  return N;
}

// Planes para lo que queda de turno, de mejor a peor: { V, plan, nota }
function buscarPlanes(S, ancho, limite = Infinity) {
  const j = S.turno;
  const inicio = { V: vistaDe(S, j), plan: [], extra: 0, nota: 0 };
  const pasos = new Map([[S.mov * 2, new Map([["", inicio]])]]);
  const planes = [];

  for (let m = S.mov * 2; m > 0; m--) {
    if (!pasos.has(m)) continue;
    const nodos = [...pasos.get(m).values()].sort((a, b) => b.nota - a.nota).slice(0, ancho);
    for (const nodo of nodos) {
      if (nodo.plan.length > 0) planes.push(nodo);
      if (nodo.V.fin || (nodo.plan.length > 0 && performance.now() > limite)) continue;
      for (const a of jugadas(nodo.V)) {
        // El caballo solo le interesa donde el rival puede picar
        if (a.t === "caballo" && !(DIRS.some(([dx, dy]) => esRival(nodo.V.g[a.x + dx]?.[a.y + dy] ?? 0, j)) && !protegida(nodo.V, a.x, a.y))) continue;
        const V = imaginar(nodo.V, a, j);
        const extra = nodo.extra + (a.t === "colono" ? PESOS.colono : 0) + (a.t === "niebla" ? PESOS.niebla : 0);
        const nuevo = { V, plan: [...nodo.plan, a], extra, nota: valorar(V, j) + extra + Math.random() * 0.1 };
        const resto = V.mov * 2;
        if (resto === 0) {
          planes.push(nuevo);
          continue;
        }
        const id = V.g.join() + V.h.join() + JSON.stringify([V.diag, V.caballos, V.niebla]);
        if (!pasos.has(resto)) pasos.set(resto, new Map());
        if (!pasos.get(resto).has(id)) pasos.get(resto).set(id, nuevo);
      }
    }
  }
  return planes.sort((a, b) => b.nota - a.nota);
}

// Próximas jugadas. Los niveles con despistes piensan jugada a jugada
function pensar(S, nivel) {
  const { ancho, respuesta, despiste } = NIVELES[nivel];
  const j = S.turno;

  if (Math.random() < despiste) {
    const lista = jugadas(vistaDe(S, j));
    if (lista.length === 0) return [];
    // Con mecánicas elige antes el tipo: si no, casi todo serían torreones
    const tipos = [...new Set(lista.map((a) => a.t))];
    const tipo = tipos[azar(tipos.length)];
    const opciones = S.mecanicas ? lista.filter((a) => a.t === tipo) : lista;
    return [opciones[azar(opciones.length)]];
  }

  const limite = performance.now() + TIEMPO_PENSAR_MS;
  const planes = buscarPlanes(S, ancho, limite);
  if (planes.length === 0) return [];
  if (respuesta === 0) return planes[0].plan.slice(0, 1);

  let mejor = planes[0];
  let mejorNota = -Infinity;
  for (const candidato of planes.slice(0, respuesta)) {
    const C = copiar(candidato.V);
    Object.assign(C, { turno: siguiente(C), mov: MOVIMIENTOS, golpe: [], puenteHecho: false, colonoUsado: false, emboscada: false });
    const replica = C.fin ? null : buscarPlanes(C, 1)[0];
    const nota = valorar(replica ? replica.V : C, j) + candidato.nota * 0.3;
    if (nota > mejorNota) {
      mejorNota = nota;
      mejor = candidato;
    }
    if (performance.now() > limite) break;
  }
  return mejor.plan;
}
