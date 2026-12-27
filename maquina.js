// ==================== CÓMO PIENSA LA MÁQUINA ====================
// Prueba jugadas sobre copias del tablero con las mismas reglas que script.js.
// Cada nivel busca más o menos:
//   ancho:     cuántos planes distintos mantiene en cada paso del turno
//   respuesta: cuántos planes comprueba contra la mejor respuesta del rival
//   despiste:  probabilidad de hacer una jugada cualquiera
const NIVELES = {
  facil: { ancho: 1, respuesta: 0, despiste: 0.45 },
  normal: { ancho: 2, respuesta: 0, despiste: 0.1 },
  dificil: { ancho: 8, respuesta: 8, despiste: 0 }
};
const TIEMPO_PENSAR_MS = 500;

// Ejecuta fn usando t como tablero y después deja el tablero real como estaba
function conTablero(t, fn) {
  const real = grid;
  grid = t;
  try {
    return fn();
  } finally {
    grid = real;
  }
}

function jugadasPosibles(t, jugador, movs) {
  return conTablero(t, () => {
    const lista = [];
    for (let x = 0; x < size; x++) {
      for (let y = 0; y < size; y++) {
        if (movs >= 1 && esExpandible(x, y, jugador)) lista.push({ x, y, coste: 1 });
        else if (movs >= 2 && puedeConquistar(x, y, jugador)) lista.push({ x, y, coste: 2 });
      }
    }
    return lista;
  });
}

function simular(t, jugada, jugador) {
  const copia = t.map((fila) => fila.slice());
  copia[jugada.x][jugada.y] = jugador;
  conTablero(copia, () => {
    capturarCeldas(jugador);
    capturarZonasEncerradas();
  });
  return copia;
}

const DIRECCIONES = [[0, 1], [0, -1], [1, 0], [-1, 0]];

// Nota de un tablero para un jugador, justo antes de que le toque al rival
function valorar(t, jugador) {
  const rival = 3 - jugador;
  let nota = 0;
  let neutras = 0;
  let diferencia = 0;
  const distancia = [null, [], []];
  const colas = [null, [], []];

  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      const c = t[x][y];
      if (c === 0) neutras++;
      if (c !== 1 && c !== 2) continue;

      diferencia += c === jugador ? 1 : -1;
      distancia[c][x * size + y] = 0;
      colas[c].push([x, y]);

      // Casillas que el otro puede conquistar ya
      const otro = 3 - c;
      if (DIRECCIONES.some(([dx, dy]) => t[x + dx]?.[y + dy] === otro) && !esProtegida(x, y, c, t)) {
        nota += c === jugador ? -0.45 : 0.25;
      }
    }
  }

  if (neutras === 0) return diferencia * 10 + Math.sign(diferencia) * 1000;

  // Neutras a las que cada uno llega antes
  for (const j of [1, 2]) {
    const cola = colas[j];
    for (let i = 0; i < cola.length; i++) {
      const [x, y] = cola[i];
      const d = distancia[j][x * size + y];
      for (const [dx, dy] of DIRECCIONES) {
        const a = x + dx;
        const b = y + dy;
        if (t[a]?.[b] !== 0 || distancia[j][a * size + b] !== undefined) continue;
        distancia[j][a * size + b] = d + 1;
        cola.push([a, b]);
      }
    }
  }
  for (let i = 0; i < size * size; i++) {
    if (t[Math.floor(i / size)][i % size] !== 0) continue;
    const mia = distancia[jugador][i] ?? 99;
    const suya = distancia[rival][i] ?? 99;
    if (mia < suya) nota += 0.6;
    if (suya < mia) nota -= 0.6;
  }

  return nota + diferencia;
}

// Mejores planes para un turno completo, de mejor a peor
function buscarPlanes(t, jugador, movs, ancho) {
  const pasos = Array(movs + 1).fill().map(() => new Map());
  const finales = [];
  pasos[movs].set("", { t, plan: [], nota: 0 });

  for (let m = movs; m > 0; m--) {
    const mejores = [...pasos[m].values()].sort((a, b) => b.nota - a.nota).slice(0, ancho);
    for (const nodo of mejores) {
      const jugadas = jugadasPosibles(nodo.t, jugador, m);
      if (jugadas.length === 0) finales.push(nodo);

      for (const jugada of jugadas) {
        const nuevo = simular(nodo.t, jugada, jugador);
        const clave = nuevo.join();
        const destino = pasos[m - jugada.coste];
        if (destino.has(clave)) continue;
        destino.set(clave, {
          t: nuevo,
          plan: [...nodo.plan, jugada],
          nota: valorar(nuevo, jugador) + Math.random() * 0.1
        });
      }
    }
  }

  return [...finales, ...pasos[0].values()].sort((a, b) => b.nota - a.nota);
}

// Lista de jugadas para el turno entero
function pensarTurno(t, jugador, movs, nivel) {
  const { ancho, respuesta, despiste } = NIVELES[nivel];

  if (despiste > 0) {
    const plan = [];
    let actual = t;
    while (movs > 0) {
      const jugadas = jugadasPosibles(actual, jugador, movs);
      if (jugadas.length === 0) break;
      const jugada = Math.random() < despiste
        ? jugadas[azar(jugadas.length)]
        : buscarPlanes(actual, jugador, movs, ancho)[0].plan[0];
      plan.push(jugada);
      movs -= jugada.coste;
      actual = simular(actual, jugada, jugador);
    }
    return plan;
  }

  const limite = performance.now() + TIEMPO_PENSAR_MS;
  const planes = buscarPlanes(t, jugador, movs, ancho);
  let mejor = planes[0];
  let mejorNota = -Infinity;

  for (const candidato of planes.slice(0, respuesta)) {
    const replica = buscarPlanes(candidato.t, 3 - jugador, 5, 1)[0];
    const nota = valorar(replica.t, jugador) + candidato.nota * 0.3;
    if (nota > mejorNota) {
      mejorNota = nota;
      mejor = candidato;
    }
    if (performance.now() > limite) break;
  }
  return mejor.plan;
}

// ==================== PARTIDA CONTRA LA MÁQUINA ====================
// Todo ocurre en este dispositivo: no usa sala ni Firebase.
// La persona es siempre el Jugador A (Azul) y la máquina, el B (Rojo).
const PAUSA_JUGADA_MS = 650;

let nivel = "normal";
let partidaMaquina = 0;      // cambia en cada partida: anula jugadas pendientes
let maquinaJugando = false;
let ocultaDesde = null;

const botonesNivel = [...document.querySelectorAll("#niveles button")];

function prepararMaquina(empezar, tableroNuevo) {
  partidaMaquina++;
  maquinaJugando = false;
  window.renderGame({
    modelo,
    grid: tableroNuevo,
    turno: 1,
    movimientos: 5,
    turnStart: window.ahora(),
    gameStarted: empezar,
    jugadores: { A: { id: "persona", online: true }, B: { id: "maquina", online: true } }
  });
}

function elegirTablero(modeloNuevo) {
  modelo = modeloNuevo;
  prepararMaquina(false, crearGridInicial(modelo));
}

function pintarNivel() {
  botonesNivel.forEach((b) => b.setAttribute("aria-pressed", b.dataset.nivel === nivel));
}

function entrarContraMaquina() {
  if (contraMaquina) return;
  window.salirDeSala?.().catch(console.error); // si estaba en una sala, deja su sitio libre

  contraMaquina = true;
  window.playerId = "A";
  document.getElementById("roomTexto").innerText = "Contra la máquina";
  document.getElementById("playerTexto").innerText = "Juegas con Azul";
  pintarNivel();
  elegirTablero("clasico");
}

// La llama la página al entrar en una sala
window.salirDeMaquina = function() {
  if (!contraMaquina) return;
  contraMaquina = false;
  partidaMaquina++;
  maquinaJugando = false;
  window.playerId = null;
  document.getElementById("roomTexto").innerText = "Sala: -";
  document.getElementById("playerTexto").innerText = "Jugador: -";
  document.getElementById("statusTexto").innerText = "";
  modelo = "clasico";
  grid = crearGridInicial(modelo);
  actualizarTableroVisual();
  ocultarControles();
};

// La llama script.js cada vez que repinta: si le toca a la máquina, empieza
function avisarMaquina() {
  if (!contraMaquina || !gameStarted || turno !== 2 || maquinaJugando) return;
  turnoMaquina();
}

const esperar = (ms) => new Promise((fin) => setTimeout(fin, ms));

async function turnoMaquina() {
  const partida = partidaMaquina;
  const sigue = () => contraMaquina && partida === partidaMaquina && gameStarted && turno === 2;
  maquinaJugando = true;

  let plan = [];
  while (true) {
    await esperar(PAUSA_JUGADA_MS);
    while (document.hidden) await esperar(300);
    if (partida !== partidaMaquina) return; // otra partida: ya tiene su propio turno
    if (!sigue()) break;

    if (plan.length === 0) plan = pensarTurno(grid, 2, movimientos, nivel);
    const jugada = plan.shift();
    if (!jugada) {
      maquinaJugando = false;
      cambiarTurno(); // sin jugadas posibles
      return;
    }
    // Al cerrarse una zona, el resto del plan puede dejar de valer: vuelve a pensar
    if (!jugar(jugada.x, jugada.y)) plan = [];
    if (!sigue()) break;
  }
  maquinaJugando = false;
}

// Con la pantalla apagada o en otra app, el reloj se para
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    ocultaDesde = window.ahora();
  } else if (ocultaDesde !== null) {
    if (contraMaquina && gameStarted) turnStart += window.ahora() - ocultaDesde;
    ocultaDesde = null;
  }
});

// Los botones de tablero son los mismos que en las salas; aquí solo actúan contra la máquina
function alPulsar(id, accion) {
  document.getElementById(id).addEventListener("click", () => {
    if (contraMaquina) accion();
  });
}

document.getElementById("btnMaquina").addEventListener("click", entrarContraMaquina);
alPulsar("btnIniciar", () => prepararMaquina(true, limpiarGrid(grid)));
alPulsar("btnReiniciar", () => elegirTablero(modelo));
alPulsar("modeloClasico", () => elegirTablero("clasico"));
alPulsar("modeloMuros", () => { if (modelo !== "muros") elegirTablero("muros"); });
alPulsar("otrosMuros", () => elegirTablero("muros"));
botonesNivel.forEach((b) => b.addEventListener("click", () => {
  nivel = b.dataset.nivel;
  pintarNivel();
}));
