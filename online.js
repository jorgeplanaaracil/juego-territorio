// ==================== SALAS ONLINE (FIREBASE) ====================
// Se encarga de las salas, los asientos y de enviar y recibir. El juego está en juego.js.
import {
  initializeApp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";

import {
  getDatabase,
  ref,
  onValue,
  onDisconnect,
  runTransaction,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

// 🔑 CONFIG FIREBASE
const firebaseConfig = {
  apiKey: "AIzaSyD7j4yB8fzPQKMUZc-fv0D-btiFTlhr8WI",
  authDomain: "juego-territorio-d71a5.firebaseapp.com",
  databaseURL: "https://juego-territorio-d71a5-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "juego-territorio-d71a5",
  storageBucket: "juego-territorio-d71a5.firebasestorage.app",
  messagingSenderId: "334538740328",
  appId: "1:334538740328:web:d688ece7b676682bb721dd"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

// Un asiento desconectado queda libre para otra persona pasado este tiempo
const ASIENTO_CADUCA_MS = 60000;

let roomCode = null;
let playerId = null;
let conectado = false;
let dejarDeEscuchar = null;

const roomInput = document.getElementById("roomInput");
const joinBtn = document.getElementById("joinBtn");
const roomTexto = document.getElementById("roomTexto");
const playerTexto = document.getElementById("playerTexto");

// -------------------- RELOJ COMÚN --------------------
// Diferencia entre el reloj de este dispositivo y el del servidor
let desfase = 0;
onValue(ref(db, ".info/serverTimeOffset"), (snap) => {
  desfase = snap.val() || 0;
});
window.ahora = () => Date.now() + desfase;

// -------------------- IDENTIDAD --------------------
// Cada pestaña tiene su propio id y lo conserva al recargar. Mientras la página
// está abierta se quita de sessionStorage: así, una pestaña duplicada no lo copia.
function leer(almacen, clave) {
  try { return window[almacen].getItem(clave); } catch { return null; }
}
function guardar(almacen, clave, valor) {
  try {
    if (valor === null) window[almacen].removeItem(clave);
    else window[almacen].setItem(clave, valor);
  } catch { /* almacenamiento no disponible */ }
}

const miId = leer("sessionStorage", "territorio-id") ||
  Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

guardar("sessionStorage", "territorio-id", null);
window.addEventListener("pagehide", () => guardar("sessionStorage", "territorio-id", miId));
window.addEventListener("pageshow", () => guardar("sessionStorage", "territorio-id", null));

// Ids usados en este navegador: permiten recuperar el asiento tras cerrar la app
let misIds = [];
try { misIds = JSON.parse(leer("localStorage", "territorio-ids")) || []; } catch { /* vacío */ }
misIds = [miId, ...misIds.filter((id) => id !== miId)].slice(0, 20);
guardar("localStorage", "territorio-ids", JSON.stringify(misIds));

roomInput.value = leer("sessionStorage", "territorio-sala") || "";

// -------------------- ASIENTOS --------------------
// jugadores: { A: { id, online, visto }, B: { ... } }
function asientoLibre(asiento) {
  if (!asiento || !asiento.id) return true;
  return !asiento.online && window.ahora() - (asiento.visto || 0) > ASIENTO_CADUCA_MS;
}

function elegirAsiento(jugadores) {
  const letras = ["A", "B"];
  return letras.find((l) => jugadores[l]?.id === miId) ||
    letras.find((l) => jugadores[l] && !jugadores[l].online && misIds.includes(jugadores[l].id)) ||
    letras.find((l) => asientoLibre(jugadores[l])) ||
    null;
}

function refAsiento() {
  return ref(db, "rooms/" + roomCode + "/jugadores/" + playerId);
}

function marcarPresencia() {
  if (!playerId) return;
  onDisconnect(refAsiento()).update({ online: false, visto: serverTimestamp() });
  runTransaction(refAsiento(), (asiento) => {
    if (!asiento) return asiento;
    if (asiento.id !== miId) return;
    return { ...asiento, online: true };
  });
}

onValue(ref(db, ".info/connected"), (snap) => {
  conectado = snap.val() === true;
  if (conectado) marcarPresencia();
});

async function salirDeSala() {
  if (!playerId) return;
  dejarDeEscuchar?.();
  const asiento = refAsiento();
  playerId = null;
  await onDisconnect(asiento).cancel();
  await runTransaction(asiento, (a) => {
    if (!a) return a;
    if (a.id !== miId) return;
    return null;
  });
}

// -------------------- JOIN ROOM --------------------
async function joinRoom(code) {
  window.juego.salir();
  await salirDeSala();

  const roomRef = ref(db, "rooms/" + code);
  let asiento = null;

  // Transacción: aunque dos personas entren a la vez, cada asiento es de una sola
  const resultado = await runTransaction(roomRef, (sala) => {
    const jugadores = sala?.jugadores || {};
    const abandonada = !sala || !sala.estado ||
      (elegirAsiento(jugadores) === "A" && jugadores.A?.id !== miId &&
        asientoLibre(jugadores.A) && asientoLibre(jugadores.B));

    const nueva = abandonada ? { ...window.juego.salaNueva(), jugadores: {} } : { ...sala, jugadores: { ...jugadores } };
    asiento = elegirAsiento(nueva.jugadores);
    if (!asiento) return;

    nueva.jugadores[asiento] = { id: miId, online: true, visto: window.ahora() };
    return nueva;
  }, { applyLocally: false });

  if (!resultado.committed) {
    roomTexto.innerText = "Sala: -";
    playerTexto.innerText = "Jugador: -";
    alert("La sala " + code + " ya tiene dos jugadores. Prueba con otro código.");
    return;
  }

  roomCode = code;
  playerId = asiento;
  guardar("sessionStorage", "territorio-sala", code);

  roomTexto.innerText = "Sala: " + code;
  playerTexto.innerText = "Jugador: " + playerId + (playerId === "A" ? " (Azul)" : " (Rojo)");

  window.juego.entrar(playerId);
  marcarPresencia();

  // 🔥 escuchar cambios en tiempo real
  dejarDeEscuchar = onValue(roomRef, (snapshot) => {
    const data = snapshot.val();
    if (!data) return;

    const mio = data.jugadores?.[playerId];
    if (mio && mio.id !== miId) {
      // Estuvimos desconectados demasiado tiempo y otra persona ocupó el asiento
      dejarDeEscuchar?.();
      onDisconnect(refAsiento()).cancel();
      playerId = null;
      playerTexto.innerText = "Jugador: -";
      window.juego.perderAsiento();
      return;
    }
    // Un corte antiguo puede llegar tarde y marcarnos como desconectados
    if (mio && !mio.online && conectado) marcarPresencia();

    window.juego.recibir(data);
  });
}

// -------------------- ENVIAR ESTADO --------------------
// Cada cambio lleva un número. Solo se guarda si va justo detrás del que hay en el
// servidor: así una jugada que llega tarde no pisa las siguientes. Con nBase = null se
// guarda siempre (empezar partida o volver a la sala, que solo hace el Jugador A).
async function publicar(datos, nBase) {
  if (!roomCode || !playerId) return false;

  const resultado = await runTransaction(ref(db, "rooms/" + roomCode), (sala) => {
    if (!sala) return sala;
    if (nBase !== null && sala.n !== nBase) return;
    return { ...sala, ...datos, n: (sala.n || 0) + 1 };
  });
  return resultado.committed;
}

window.online = { publicar, salir: salirDeSala };

// -------------------- BOTONES --------------------
joinBtn.addEventListener("click", async () => {
  const code = roomInput.value.trim();

  if (!/^\d{4}$/.test(code)) {
    alert("Código de 4 dígitos");
    return;
  }
  if (playerId && code === roomCode) return;

  joinBtn.disabled = true;
  try {
    await joinRoom(code);
  } catch (error) {
    console.error(error);
    alert("No se ha podido entrar en la sala. Comprueba tu conexión.");
  } finally {
    joinBtn.disabled = false;
  }
});
