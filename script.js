
const tablero = document.getElementById("tablero");
const turnoTexto = document.getElementById("turnoTexto");
const tiempoTexto = document.getElementById("tiempoTexto");
const movimientosTexto = document.getElementById("movimientosTexto");
const ganadorTexto = document.getElementById("ganadorTexto");
const azulTexto = document.getElementById("azulTexto");
const rojoTexto = document.getElementById("rojoTexto");
const neutrasTexto = document.getElementById("neutrasTexto");

const size = 10;

// ---------------- ESTADO ----------------
let grid = [];
let turno = 1;
let movimientos = 5;

let gameStarted = false;

let jugadores = {};

const DURACION_TURNO = 10;
// Si el jugador del turno se ha desconectado, el rival pasa el turno tras este margen
const MARGEN_RIVAL_MS = 3000;

let turnStart = 0;
let pasandoTurno = false;
let ultimoEstado = null; // último estado recibido de Firebase

// ---------------- TURN CHECK ----------------
function esMiTurno() {
  if (!window.playerId) return false;
  if (!gameStarted) return false;
  return (window.playerId === "A" && turno === 1) ||
         (window.playerId === "B" && turno === 2);
}

// ---------------- TABLERO ----------------
for (let i = 0; i < size; i++) {
  grid[i] = [];

  for (let j = 0; j < size; j++) {
    grid[i][j] = 0;

    const celda = document.createElement("div");
    celda.classList.add("celda");
    celda.dataset.x = i;
    celda.dataset.y = j;

    if (i === 0 && j === 0) grid[i][j] = 1;
    if (i === size - 1 && j === size - 1) grid[i][j] = 2;

    actualizarColor(celda, i, j);

    celda.addEventListener("pointerdown", (e) => {
      e.preventDefault();

      if (!esMiTurno()) return;
      if (tiempoRestanteMs() <= 0) return;

      const x = +celda.dataset.x;
      const y = +celda.dataset.y;

      // LÓGICA DE MOVIMIENTO: EXPANSIÓN O CONQUISTA
      if (esExpandible(x, y, turno)) {
        if (movimientos <= 0) return;
        grid[x][y] = turno;
        movimientos--;
      }
      else if (puedeConquistar(x, y, turno)) {
        if (movimientos < 2) return;
        grid[x][y] = turno;
        movimientos -= 2;
      }
      else {
        return;
      }

      capturarCeldas(turno);
      capturarZonasEncerradas();

      const turnoVisto = turnStart;

      if (tableroLleno()) {
        gameStarted = false;
      } else if (movimientos === 0) {
        siguienteTurno();
      }

      pintarEstado();
      enviarEstado(turnoVisto);
    });

    tablero.appendChild(celda);
  }
}

// ---------------- EXPANSIÓN ----------------
function esExpandible(x, y, jugador) {
  if (grid[x][y] !== 0) return false;

  return (
    (x > 0 && grid[x - 1][y] === jugador) ||
    (x < size - 1 && grid[x + 1][y] === jugador) ||
    (y > 0 && grid[x][y - 1] === jugador) ||
    (y < size - 1 && grid[x][y + 1] === jugador)
  );
}

// ---------------- CONQUISTA ----------------
function esProtegida(x, y, jugador, t = grid) {
  // Esquinas: NUNCA se pueden conquistar
  if ((x === 0 || x === size - 1) && (y === 0 || y === size - 1)) {
    return true;
  }

  const esInterior = x > 0 && x < size - 1 && y > 0 && y < size - 1;

  if (esInterior) {
    // Interior: protegida si tiene 2 en línea del mismo jugador (arriba-abajo o izquierda-derecha)
    let bloqueVertical = t[x - 1][y] === jugador && t[x + 1][y] === jugador;
    let bloqueHorizontal = t[x][y - 1] === jugador && t[x][y + 1] === jugador;
    return bloqueVertical || bloqueHorizontal;
  } else {
    // Borde (no esquina): protegida si tiene 2+ de sus vecinos del mismo jugador
    const dirs = [[0, 1], [0, -1], [1, 0], [-1, 0]];
    let aliados = 0;

    for (const [dx, dy] of dirs) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && nx < size && ny >= 0 && ny < size) {
        if (t[nx][ny] === jugador) aliados++;
      }
    }

    return aliados >= 2;
  }
}

function puedeConquistar(x, y, jugador) {
  const rival = jugador === 1 ? 2 : 1;

  // SOLO casillas del rival
  if (grid[x][y] !== rival) return false;

  // contacto mínimo
  let tieneContacto =
    (x > 0 && grid[x - 1][y] === jugador) ||
    (x < size - 1 && grid[x + 1][y] === jugador) ||
    (y > 0 && grid[x][y - 1] === jugador) ||
    (y < size - 1 && grid[x][y + 1] === jugador);

  if (!tieneContacto) return false;

  // Verificar si está protegida
  if (esProtegida(x, y, rival)) return false;

  return true;
}

// ---------------- CAPTURAS ----------------
function capturarCeldas(jugador) {
  let cambios = true;

  while (cambios) {
    cambios = false;

    for (let i = 0; i < size; i++) {
      for (let j = 0; j < size; j++) {

        // VERTICAL: patrones de tamaño N (1+1, 2+2, 3+3)
        // Patrón: J^N E^N J^N (N amigos, N enemigos, N amigos)
        for (let n = 1; n <= 3; n++) {
          if (i + 3 * n <= size) {
            let esValido = true;

            // Verificar N amigos arriba
            for (let k = 0; k < n; k++) {
              if (grid[i + k][j] !== jugador) esValido = false;
            }

            // Verificar N casillas (enemiga o neutra) en el medio
            for (let k = 0; k < n; k++) {
              if (grid[i + n + k][j] === jugador) esValido = false;
            }

            // Verificar N amigos abajo
            for (let k = 0; k < n; k++) {
              if (grid[i + 2 * n + k][j] !== jugador) esValido = false;
            }

            if (esValido) {
              // Capturar todos los N enemigos
              for (let k = 0; k < n; k++) {
                grid[i + n + k][j] = jugador;
              }
              cambios = true;
            }
          }
        }

        // HORIZONTAL: patrones de tamaño N (1+1, 2+2, 3+3)
        // Patrón: J^N E^N J^N (N amigos, N enemigos, N amigos)
        for (let n = 1; n <= 3; n++) {
          if (j + 3 * n <= size) {
            let esValido = true;

            // Verificar N amigos a la izquierda
            for (let k = 0; k < n; k++) {
              if (grid[i][j + k] !== jugador) esValido = false;
            }

            // Verificar N casillas (enemiga o neutra) en el medio
            for (let k = 0; k < n; k++) {
              if (grid[i][j + n + k] === jugador) esValido = false;
            }

            // Verificar N amigos a la derecha
            for (let k = 0; k < n; k++) {
              if (grid[i][j + 2 * n + k] !== jugador) esValido = false;
            }

            if (esValido) {
              // Capturar todos los N enemigos
              for (let k = 0; k < n; k++) {
                grid[i][j + n + k] = jugador;
              }
              cambios = true;
            }
          }
        }
      }
    }
  }
}

// ---------------- ZONAS ENCERRADAS ----------------
function capturarZonasEncerradas() {
  const visitadas = Array(size).fill().map(() => Array(size).fill(false));

  for (let i = 0; i < size; i++) {
    for (let j = 0; j < size; j++) {
      // Solo buscar en celdas neutras sin visitar
      if (grid[i][j] === 0 && !visitadas[i][j]) {
        // Hacer flood fill para encontrar la zona
        const zona = [];
        const borde = new Set(); // Casillas del borde que rodean la zona
        const jugadoresAdyacentes = new Set();
        const cola = [[i, j]];
        visitadas[i][j] = true;

        while (cola.length > 0) {
          const [x, y] = cola.shift();
          zona.push([x, y]);

          // Revisar los 4 vecinos
          const dirs = [[0, 1], [0, -1], [1, 0], [-1, 0]];
          for (const [dx, dy] of dirs) {
            const nx = x + dx;
            const ny = y + dy;

            if (nx >= 0 && nx < size && ny >= 0 && ny < size) {
              if (grid[nx][ny] === 0 && !visitadas[nx][ny]) {
                // Es una celda neutra sin visitar, agregamos a la cola
                visitadas[nx][ny] = true;
                cola.push([nx, ny]);
              } else if (grid[nx][ny] !== 0) {
                // Es una celda de jugador, registramos qué jugador la rodea
                jugadoresAdyacentes.add(grid[nx][ny]);
                borde.add(`${nx},${ny}`); // Guardamos coordenadas como string
              }
            }
          }
        }

        // Si la zona está rodeada por un SOLO jugador
        if (jugadoresAdyacentes.size === 1) {
          const propietario = Array.from(jugadoresAdyacentes)[0];

          // Verificar que TODAS las casillas del borde sean inexpugnables
          let todasInexpugnables = true;
          for (const coordStr of borde) {
            const [bx, by] = coordStr.split(",").map(Number);
            if (!esProtegida(bx, by, propietario)) {
              todasInexpugnables = false;
              break;
            }
          }

          // Solo asignar si todos los bordes son inexpugnables
          if (todasInexpugnables) {
            for (const [x, y] of zona) {
              grid[x][y] = propietario;
            }
          }
        }
      }
    }
  }

  asignarZonasSeguras();
}

// ---------------- ZONAS SEGURAS ----------------
// Hasta dónde podría llegar un jugador en el mejor de los casos: movimientos
// ilimitados y un rival que nunca responde. Lo que queda fuera no podrá
// ocuparlo jamás, porque las jugadas del rival solo pueden reducir su alcance.
function calcularAlcance(jugador) {
  const t = structuredClone(grid);
  const es = (x, y) => x >= 0 && x < size && y >= 0 && y < size && t[x][y] === jugador;
  let cambios = true;

  const ocupar = (x, y) => {
    t[x][y] = jugador;
    cambios = true;
  };

  while (cambios) {
    cambios = false;

    for (let x = 0; x < size; x++) {
      for (let y = 0; y < size; y++) {
        // Expansión a neutras y conquista de rivales sin proteger
        if (t[x][y] !== jugador &&
            (es(x - 1, y) || es(x + 1, y) || es(x, y - 1) || es(x, y + 1)) &&
            (t[x][y] === 0 || !esProtegida(x, y, t[x][y], t))) {
          ocupar(x, y);
        }

        // Capturas en línea (1+1, 2+2, 3+3): también afectan a casillas protegidas
        for (const [dx, dy] of [[1, 0], [0, 1]]) {
          for (let n = 1; n <= 3; n++) {
            let extremos = true;
            for (let k = 0; k < n; k++) {
              if (!es(x + k * dx, y + k * dy) ||
                  !es(x + (2 * n + k) * dx, y + (2 * n + k) * dy)) extremos = false;
            }
            if (!extremos) continue;

            for (let k = n; k < 2 * n; k++) {
              if (!es(x + k * dx, y + k * dy)) ocupar(x + k * dx, y + k * dy);
            }
          }
        }
      }
    }
  }

  return t;
}

// Las neutras que ya solo puede ocupar un jugador pasan a ser suyas
function asignarZonasSeguras() {
  const alcance1 = calcularAlcance(1);
  const alcance2 = calcularAlcance(2);

  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      if (grid[x][y] !== 0) continue;

      const llega1 = alcance1[x][y] === 1;
      const llega2 = alcance2[x][y] === 2;
      if (llega1 && !llega2) grid[x][y] = 1;
      if (llega2 && !llega1) grid[x][y] = 2;
    }
  }
}

// ---------------- VISUAL ----------------
function actualizarColor(celda, x, y) {
  celda.classList.remove("jugador1", "jugador2");

  if (grid[x][y] === 1) celda.classList.add("jugador1");
  if (grid[x][y] === 2) celda.classList.add("jugador2");
}

let gridPintado = null;     // lo que se ve ahora en pantalla
let partidaPintada = false; // si había partida en curso al pintarlo

function actualizarTableroVisual() {
  const celdas = tablero.children;
  const cambiadas = [];
  let hayRobo = false;

  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      const celda = celdas[x * size + y];
      actualizarColor(celda, x, y);

      const antes = gridPintado ? gridPintado[x][y] : 0;
      if (grid[x][y] !== 0 && grid[x][y] !== antes) {
        cambiadas.push(celda);
        if (antes !== 0) hayRobo = true;
      }
    }
  }

  // Una sola casilla vacía es una expansión normal; lo demás es una captura.
  // Al entrar en una sala o reiniciar no se anima nada.
  if (partidaPintada && (hayRobo || cambiadas.length > 1)) animarImpacto(cambiadas);

  gridPintado = structuredClone(grid);
  partidaPintada = gameStarted;
}

function animarImpacto(celdas) {
  celdas.forEach((celda) => celda.classList.remove("impacto"));
  void tablero.offsetWidth; // permite repetir la animación en la misma casilla
  celdas.forEach((celda) => celda.classList.add("impacto"));
}

tablero.addEventListener("animationend", (e) => e.target.classList.remove("impacto"));

// ---------------- UI ----------------
function actualizarUI() {
  turnoTexto.innerText = esMiTurno() ? "Tu turno" : "Turno del rival";
  movimientosTexto.innerText = `${movimientos} mov.`;
  
  // Actualizar color de fondo según turno (solo si el juego ha comenzado)
  if (gameStarted) {
    document.body.className = turno === 1 ? "turno-1" : "turno-2";
  } else {
    document.body.className = "";
  }
}

// ---------------- TIMER ----------------
// ahora() usa la hora del servidor: todos los dispositivos ven la misma cuenta atrás
function tiempoRestanteMs() {
  return turnStart + DURACION_TURNO * 1000 - window.ahora();
}

setInterval(() => {
  if (!gameStarted) return;

  const restante = tiempoRestanteMs();
  const segundos = Math.min(DURACION_TURNO, Math.max(0, Math.ceil(restante / 1000)));
  tiempoTexto.innerText = `${segundos} s`;

  const limite = esMiTurno() ? 0 : -MARGEN_RIVAL_MS;
  if (restante <= limite) cambiarTurno();
}, 200);

// ---------------- TURNOS ----------------
function siguienteTurno() {
  turno = turno === 1 ? 2 : 1;
  movimientos = 5;
  turnStart = window.ahora();
}

async function cambiarTurno() {
  if (!gameStarted || !window.playerId || pasandoTurno) return;

  pasandoTurno = true;
  const turnoVisto = turnStart;
  siguienteTurno();
  pintarEstado();
  await enviarEstado(turnoVisto);
  pasandoTurno = false;
}

async function enviarEstado(turnoVisto) {
  let guardado = false;
  try {
    guardado = await window.sendGameState({
      grid: structuredClone(grid),
      turno,
      movimientos,
      turnStart,
      gameStarted
    }, turnoVisto);
  } catch (error) {
    console.error(error);
  }

  // Si no se ha guardado, volver a lo que hay en el servidor
  if (!guardado && ultimoEstado) window.renderGame(ultimoEstado);
}

// ---------------- MARCADOR Y FIN ----------------
function contarCeldas() {
  const celdas = grid.flat();
  const azul = celdas.filter((c) => c === 1).length;
  const rojo = celdas.filter((c) => c === 2).length;
  return { azul, rojo, neutras: size * size - azul - rojo };
}

function tableroLleno() {
  return contarCeldas().neutras === 0;
}

function pintarTramo(tramo, nombre, celdas) {
  tramo.innerText = celdas;
  tramo.style.flexGrow = celdas;
  tramo.classList.toggle("vacio", celdas === 0);
  tramo.setAttribute("aria-label", `${nombre}: ${celdas}`);
}

function actualizarMarcador() {
  const { azul, rojo, neutras } = contarCeldas();

  pintarTramo(azulTexto, "Azul", azul);
  pintarTramo(neutrasTexto, "Neutras", neutras);
  pintarTramo(rojoTexto, "Rojo", rojo);

  if (neutras > 0) {
    ganadorTexto.innerText = "";
  } else if (azul > rojo) {
    ganadorTexto.innerText = "🎉 ¡Gana Azul (Jugador A)!";
  } else if (rojo > azul) {
    ganadorTexto.innerText = "🎉 ¡Gana Rojo (Jugador B)!";
  } else {
    ganadorTexto.innerText = "🤝 ¡Empate!";
  }
}

// ---------------- BOTONES Y ESTADO ----------------
function mostrarCabecera(enPartida) {
  document.getElementById("cabecera").hidden = !enPartida;
  document.getElementById("sala").hidden = enPartida;
}

function actualizarBotones() {
  const btnIniciar = document.getElementById("btnIniciar");
  const btnReiniciar = document.getElementById("btnReiniciar");
  const statusTexto = document.getElementById("statusTexto");

  const soyA = window.playerId === "A";
  const terminada = tableroLleno();
  const rival = jugadores[soyA ? "B" : "A"];
  const faltaRival = !rival || !rival.id;

  // La sala deja su sitio a la cabecera mientras hay partida (también al acabar)
  mostrarCabecera(gameStarted || terminada);
  document.getElementById("datosTurno").style.display = terminada ? "none" : "";

  // Iniciar: solo A y antes de empezar. Reiniciar: solo A, durante o al acabar.
  btnIniciar.style.display = soyA && !gameStarted && !terminada ? "inline-block" : "none";
  btnIniciar.disabled = faltaRival || !rival.online;
  btnIniciar.innerText = btnIniciar.disabled ? "Esperando otro jugador..." : "Iniciar Partida";
  btnReiniciar.style.display = soyA && (gameStarted || terminada) ? "inline-block" : "none";

  if (faltaRival) {
    statusTexto.innerText = `⏳ Esperando a Jugador ${soyA ? "B" : "A"}...`;
  } else if (!rival.online) {
    statusTexto.innerText = "⚠️ El rival se ha desconectado";
  } else if (terminada) {
    statusTexto.innerText = soyA ? "" : "El Jugador A puede reiniciar";
  } else if (gameStarted) {
    statusTexto.innerText = "";
  } else {
    statusTexto.innerText = soyA ? "✓ Listo para jugar" : "⏳ Esperando a que Jugador A inicie...";
  }
}

function pintarEstado() {
  actualizarTableroVisual();
  actualizarUI();
  actualizarMarcador();
  actualizarBotones();
}

// ---------------- FIREBASE SYNC ----------------
window.renderGame = function(data) {
  if (!data) return;

  ultimoEstado = data;

  if (data.grid) grid = structuredClone(data.grid);
  if (typeof data.turno === "number") turno = data.turno;
  if (typeof data.movimientos === "number") movimientos = data.movimientos;
  if (data.turnStart) turnStart = data.turnStart;

  gameStarted = data.gameStarted ?? false;
  jugadores = data.jugadores || {};

  if (!gameStarted) tiempoTexto.innerText = `${DURACION_TURNO} s`;

  pintarEstado();
};

window.perderAsiento = function() {
  gameStarted = false;
  mostrarCabecera(false);
  document.body.className = "";
  document.getElementById("btnIniciar").style.display = "none";
  document.getElementById("btnReiniciar").style.display = "none";
  document.getElementById("statusTexto").innerText = "Otra persona ha ocupado tu sitio en la sala";
};
