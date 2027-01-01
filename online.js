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

// Cuántos asientos tiene una sala: depende de para cuántos jugadores sea
function letrasDe(sala) {
  let cuantos = 2;
  try { cuantos = JSON.parse(sala.estado).orden?.length || 2; } catch { /* sala sin partida */ }
  return ["A", "B", "C", "D"].slice(0, cuantos);
}

// Un asiento desconectado queda libre para otra persona pasado este tiempo
const ASIENTO_CADUCA_MS = 5 * 60000;
// Una sala sin nadie durante este tiempo se da por terminada y su código se reutiliza
const SALA_CADUCA_MS = 30 * 60000;

let roomCode = null;
let playerId = null;
let conectado = false;
let dejarDeEscuchar = null;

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

// -------------------- ASIENTOS --------------------
// jugadores: { A: { id, online, visto }, B: { ... } }, y C y D si son más de dos
function asientoLibre(asiento) {
  if (!asiento || !asiento.id) return true;
  return !asiento.online && window.ahora() - (asiento.visto || 0) > ASIENTO_CADUCA_MS;
}

// El asiento que ya era mío, aunque haya cerrado la página
function miAsiento(jugadores, letras) {
  return letras.find((l) => jugadores[l]?.id === miId) ||
    letras.find((l) => jugadores[l] && !jugadores[l].online && misIds.includes(jugadores[l].id)) ||
    null;
}

// Quien entra ocupa primero el B: quien ha creado la sala puede estar un rato fuera
// mandando el código y no debe perder el suyo
const elegirAsiento = (jugadores, letras) =>
  miAsiento(jugadores, letras) || [...letras.slice(1), "A"].find((l) => asientoLibre(jugadores[l])) || null;

function salaTerminada(sala) {
  if (!sala || !sala.estado) return true;
  return letrasDe(sala).every((l) => {
    const a = sala.jugadores?.[l];
    return !a?.id || (!a.online && window.ahora() - (a.visto || 0) > SALA_CADUCA_MS);
  });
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
  guardar("sessionStorage", "territorio-sala", null);
  await onDisconnect(asiento).cancel();
  await runTransaction(asiento, (a) => {
    if (!a) return a;
    if (a.id !== miId) return;
    return null;
  });
}

// -------------------- CREAR Y ENTRAR --------------------
// Transacciones: aunque dos personas entren a la vez, cada asiento es de una sola
const sentado = () => ({ id: miId, online: true, visto: window.ahora() });

// Busca un código libre y se sienta como Jugador A
async function crear() {
  await salirDeSala();
  for (let intento = 0; intento < 12; intento++) {
    const code = String(1000 + Math.floor(Math.random() * 9000));
    const resultado = await runTransaction(ref(db, "rooms/" + code), (sala) => {
      if (!salaTerminada(sala)) return;
      return { ...window.juego.salaNueva(), jugadores: { A: sentado() } };
    }, { applyLocally: false });
    if (resultado.committed) return sentarse(code, "A");
  }
  return "red";
}

// Entra en una sala que ya existe. Con soloMio, solo si ya estaba sentado en ella
async function entrar(code, soloMio = false) {
  await salirDeSala();
  let asiento = null;
  let fallo = "no";
  const resultado = await runTransaction(ref(db, "rooms/" + code), (sala) => {
    asiento = null;
    fallo = "no";
    // null puede ser solo que aún no ha llegado del servidor: se devuelve tal cual para que lo compruebe
    if (!sala) return sala;
    const jugadores = sala.jugadores || {};
    const letras = letrasDe(sala);
    asiento = miAsiento(jugadores, letras);
    if (!asiento && (soloMio || salaTerminada(sala))) return;
    asiento = asiento || elegirAsiento(jugadores, letras);
    if (!asiento) {
      fallo = "llena";
      return;
    }
    return { ...sala, jugadores: { ...jugadores, [asiento]: sentado() } };
  }, { applyLocally: false });

  if (!resultado.committed || !asiento) {
    if (soloMio) guardar("sessionStorage", "territorio-sala", null);
    return fallo;
  }
  return sentarse(code, asiento);
}

function sentarse(code, asiento) {
  const roomRef = ref(db, "rooms/" + code);
  roomCode = code;
  playerId = asiento;
  guardar("sessionStorage", "territorio-sala", code);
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
      guardar("sessionStorage", "territorio-sala", null);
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

window.online = { crear, entrar, publicar, salir: salirDeSala, sala: () => roomCode };
window.juego.salasListas(leer("sessionStorage", "territorio-sala"));
