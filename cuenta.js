// ==================== CUENTA DE GOOGLE ====================
// Guarda el pueblo en la cuenta para no perderlo al cambiar de móvil. Es opcional: sin ella se juega igual
// con un nombre. En la base de datos solo van el nombre elegido y los números del pueblo, no el correo.
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getDatabase, ref, get, set, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

const auth = getAuth(getApp());
const db = getDatabase(getApp());
auth.languageCode = "es";

let usuario = null;
let lista = false;   // ya se ha leído el pueblo de la cuenta: antes no se guarda, para no pisarlo
let ocupada = false;

// La última cuenta usada aquí: dice si el pueblo de este móvil ya era suyo
const recordar = (uid) => { try { uid ? localStorage.setItem("territorio-cuenta", uid) : localStorage.removeItem("territorio-cuenta"); } catch { /* sin guardar */ } };
const ultima = () => { try { return localStorage.getItem("territorio-cuenta"); } catch { return null; } };

const FALLOS = {
  "auth/configuration-not-found": "Google aún no está activado en el juego. Juega con tu nombre: luego podrás guardarlo.",
  "auth/operation-not-allowed": "Google aún no está activado en el juego. Juega con tu nombre: luego podrás guardarlo.",
  "auth/unauthorized-domain": "Falta autorizar esta página en Firebase para entrar con Google.",
  "auth/popup-blocked": "El navegador ha bloqueado la ventana de Google. Permítela y prueba otra vez.",
  "auth/network-request-failed": "No se ha podido conectar. Comprueba tu conexión.",
  "auth/popup-closed-by-user": "", "auth/cancelled-popup-request": "", "auth/user-cancelled": ""
};
const contar = (error) => {
  console.error(error);
  avisarCuenta(FALLOS[error.code] ?? "No se ha podido entrar con Google. Prueba otra vez en un momento.");
};

onAuthStateChanged(auth, async (u) => {
  usuario = u;
  lista = false;
  if (!u) return pintarSala();
  try {
    const guardado = (await get(ref(db, `pueblos/${u.uid}`))).val();
    if (usuario !== u) return;
    const mismaCuenta = ultima() === u.uid;
    recordar(u.uid);
    lista = true;
    const { nombre, vecinos, rango, jugadas, ganadas } = guardado || {};
    avisoCuenta = "";
    window.pueblo.unir(guardado && { nombre, vecinos, rango, jugadas, ganadas }, u.displayName || "", mismaCuenta);
  } catch (error) {
    contar(error);
  }
});

window.cuenta = {
  correo: () => usuario?.email || "",
  ocupada: () => ocupada,

  async entrar() {
    if (ocupada) return;
    ocupada = true;
    avisarCuenta("");
    const proveedor = new GoogleAuthProvider();
    proveedor.setCustomParameters({ prompt: "select_account" });
    try {
      await signInWithPopup(auth, proveedor);
    } catch (error) {
      contar(error);
    }
    ocupada = false;
    pintarSala();
  },

  async cerrar() {
    lista = false;
    await signOut(auth);
    recordar(null);
    window.pueblo.vaciar();
  },

  guardar({ nombre, vecinos, rango, jugadas, ganadas }) {
    if (!usuario || !lista) return;
    set(ref(db, `pueblos/${usuario.uid}`), { nombre, vecinos, rango, jugadas, ganadas, visto: serverTimestamp() }).catch(console.error);
  }
};
pintarSala();
