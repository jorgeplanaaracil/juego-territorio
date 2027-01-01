// ==================== PANTALLAS DE INICIO: PORTADA, CÓDIGO, SALA Y MÁQUINA ====================
// Se carga después de juego.js. online.js crea las salas y entra en ellas.

let pantalla = "portada"; // sin partida: "portada" o "codigo"
let conectando = false;
let aviso = "";

// Lo que se elige en la portada; se recuerda para la próxima vez
// Las cimas, los bosques y el mapa grande, de momento, solo se pueden elegir en la página de prueba
const HAY_CIMAS = document.querySelector("[data-opcion=cimas]") !== null;
const HAY_GRANDE = document.querySelector("[data-opcion=grande]") !== null;
const HAY_BOSQUES = document.querySelector("[data-opcion=bosques]") !== null;
const LADO_GRANDE = 15;
let opciones = { agua: true, mecanicas: true, cimas: true, grande: true, bosques: true };
try { opciones = { ...opciones, ...JSON.parse(localStorage.getItem("territorio-opciones")) }; } catch { /* sin guardar */ }

function recordarOpciones(agua, mecanicas, cimas = opciones.cimas, grande = opciones.grande, bosques = opciones.bosques) {
  opciones = { agua, mecanicas, cimas, grande, bosques };
  try { localStorage.setItem("territorio-opciones", JSON.stringify(opciones)); } catch { /* sin guardar */ }
}

const partidaElegida = () => nuevaPartida(opciones.agua ? "muros" : "clasico", opciones.mecanicas,
  HAY_CIMAS && opciones.cimas, HAY_GRANDE && opciones.grande ? LADO_GRANDE : 10, HAY_BOSQUES && opciones.bosques);

function avisar(texto) {
  aviso = texto;
  pintarSala();
}

// ---------------- TABLERO DE MUESTRA ----------------
const MUESTRA = ["1110002222", "1111000222", "1130033022", "1100330022", "1110030002", "0111000222", "0011100022", "1111000222"];
const TORRES_MUESTRA = [[1, 3, 2], [3, 1, 2], [5, 3, 2], [2, 8, 2], [6, 8, 2], [4, 2, 2]];

function dibujarMuestra() {
  const { agua, mecanicas } = opciones;
  const cimas = HAY_CIMAS && opciones.cimas ? [{ x: 6, y: 6 }] : [];
  const bosques = HAY_BOSQUES && opciones.bosques && mecanicas ? [[[0, 4], [0, 5], [1, 5]]] : [];
  const g = MUESTRA.map((f) => [...f].map((c) => (+c === MURO && !agua ? 0 : +c)));
  const h = g.map((f) => f.map(() => 1));
  if (mecanicas) TORRES_MUESTRA.forEach(([x, y, alto]) => { h[x][y] = alto; });
  const V = {
    g, h, cimas, bosques, niebla: { 1: null, 2: null }, diag: { 1: null, 2: null }, caballos: { 1: null, 2: null }, puentes: [], rastro: [],
    aldeas: mecanicas ? [{ x: 7, y: 0, c: 1 }, { x: 0, y: 7, c: 2 }] : []
  };
  $("muestra").innerHTML = svgCastillos(g.length, g[0].length, `<defs>${DEFINICIONES}</defs>${dibujarCastillos(V)}${dibujarAgua(g)}`);
  $("muestra").setAttribute("aria-label", `Tablero de ejemplo ${agua ? "con" : "sin"} agua y ${mecanicas ? "con" : "sin"} mecánicas`);
}

// ---------------- PINTAR ----------------
function pintarSala() {
  if (!S) return;
  const enSala = fase === "sala";
  const actual = !enSala ? "juego" : modo === "online" ? "sala" : modo === "maquina" ? "maquina" : pantalla;
  ["portada", "codigo", "sala", "maquina", "juego"].forEach((p) => { $(p).hidden = p !== actual; });
  document.querySelector('meta[name="theme-color"]').content =
    { portada: "#a83232", sala: "#a83232", codigo: "#234a96", maquina: "#234a96", juego: "#f4f5fa" }[actual];

  // El Jugador A manda sobre las opciones; el B ve las que hay
  const agua = modo === "online" && yo === 2 ? S.modelo === "muros" : opciones.agua;
  const mecanicas = modo === "online" && yo === 2 ? S.mecanicas : opciones.mecanicas;
  const cimas = modo === "online" && yo === 2 ? S.cimas?.length > 0 : HAY_CIMAS && opciones.cimas;
  const grande = modo === "online" && yo === 2 ? S.g.length > 10 : HAY_GRANDE && opciones.grande;
  // Los bosques solo sirven con mecánicas: dan madera para los puentes
  const bosques = mecanicas && (modo === "online" && yo === 2 ? S.bosques?.length > 0 : HAY_BOSQUES && opciones.bosques);
  document.querySelectorAll("[data-opcion]").forEach((b) => {
    const si = { agua, mecanicas, cimas, grande, bosques }[b.dataset.opcion];
    b.setAttribute("aria-pressed", si);
    b.querySelector("span").innerText = b.dataset.opcion === "grande" ? `Mapa ${si ? "15×15" : "10×10"}` : `${si ? "Con" : "Sin"} ${b.dataset.opcion === "mecanicas" ? "mecánicas" : b.dataset.opcion}`;
    b.disabled = conectando || (modo === "online" && yo === 2) || (b.dataset.opcion === "bosques" && !mecanicas);
  });
  document.querySelectorAll("[data-nivel]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.nivel === nivel));
  document.querySelectorAll(".aviso").forEach((p) => { p.innerText = aviso; });
  ["btnOnline", "btnMaquina", "btnCodigo"].forEach((id) => { $(id).disabled = conectando; });
  $("btnOnlineTexto").innerText = conectando ? "Creando sala…" : "Jugar online";
  $("btnEntrar").innerText = conectando ? "Entrando…" : "Entrar";
  pintarCodigo();

  const conMecanicas = enSala ? mecanicas : S.mecanicas, conCimas = enSala ? cimas : S.cimas?.length > 0;
  const conBosques = enSala ? bosques : S.bosques?.length > 0;
  $("guia").hidden = modo === null;
  const sale = { siempre: true, mecanicas: conMecanicas, cimas: conCimas, bosques: conBosques };
  GUIA.forEach((m) => { m.tarjeta.hidden = !sale[m.cuando || "mecanicas"]; });
  $("guiaNota").innerText = enSala || S.fin ? "Cómo se usa cada una" : modo === "online" ? "El tiempo sigue corriendo" : "El tiempo se para mientras lees";
  $("cerrarGuia").innerText = enSala ? "Cerrar la guía" : "Volver a la partida";
  $("mecanicas").hidden = enSala || !S.mecanicas;

  const rival = jugadores[yo === 1 ? "B" : "A"];
  const hayRival = Boolean(rival?.id && rival.online);
  const seFue = modo === "online" && !hayRival;
  $("statusTexto").innerText = seFue ? "⚠️ El rival se ha desconectado" : "";

  // En plena partida, el Jugador B solo puede salir si ya no tiene con quién jugar
  $("btnSala").hidden = enSala || modo === null || (yo === 2 && !S.fin && !seFue);
  $("btnSala").innerText = modo === "maquina" ? "Dejar la partida" : yo === 1 ? "Volver a la sala" : "Salir de la sala";

  if (actual !== "sala") return;
  [...$("codigoSala").children].forEach((t, i) => { t.innerText = window.online.sala()[i]; });
  $("codigoSala").setAttribute("aria-label", `Código de sala ${window.online.sala()}`);
  const estado = (j) => (j === yo ? "Tú, preparado" : hayRival ? "Ya está aquí" : rival?.id ? "Se ha desconectado" : "Esperando rival…");
  [1, 2].forEach((j) => {
    $(`estado${j}`).innerText = estado(j);
    $(`yelmo${j}`).classList.toggle("ausente", j !== yo && !hayRival);
  });
  $("btnIniciar").hidden = yo !== 1 || !hayRival;
  $("btnEnviar").hidden = hayRival;
  $("salaNota").innerText = hayRival ? (yo === 1 ? "Puedes cambiar las opciones antes de empezar" : "Los Xelvanos empiezan la partida")
    : aviso || (yo === 1 ? "Podrás empezar cuando entre el rival" : "Los Xelvanos aún no están en la sala");
}

// ---------------- CÓDIGO ----------------
function pintarCodigo() {
  const texto = $("codigoInput").value;
  const enfocado = document.activeElement === $("codigoInput");
  [...$("torresCodigo").children].forEach((t, i) => {
    t.innerText = texto[i] || "";
    t.classList.toggle("toca", enfocado && i === Math.min(texto.length, 3));
  });
  $("btnEntrar").disabled = conectando || texto.length !== 4;
}
$("codigoInput").addEventListener("input", () => {
  $("codigoInput").value = $("codigoInput").value.replace(/\D/g, "").slice(0, 4);
  aviso = "";
  pintarSala();
});
["focus", "blur"].forEach((e) => $("codigoInput").addEventListener(e, pintarCodigo));

// ---------------- SALAS ----------------
const FALLOS = {
  llena: "Esa sala ya tiene dos jugadores.",
  no: "No hay ninguna sala con ese código.",
  red: "No se ha podido conectar. Comprueba tu conexión."
};

async function conectar(accion) {
  if (conectando) return;
  if (!window.online) return avisar("Las salas aún no han cargado. Espera un momento o juega contra la máquina.");
  conectando = true;
  avisar("");
  let fallo = "";
  try {
    fallo = FALLOS[await accion()] || "";
  } catch (error) {
    console.error(error);
    fallo = FALLOS.red;
  }
  conectando = false;
  avisar(fallo);
}

function irA(nombre) {
  pantalla = nombre;
  aviso = "";
  pintarSala();
  window.scrollTo(0, 0);
}

// Vuelve a la portada y, si estaba en una sala, deja su sitio libre
function volverAPortada() {
  if (modo === "online") window.online.salir().catch(console.error);
  $("guia").open = false;
  pantalla = "portada";
  aviso = "";
  salir();
  window.scrollTo(0, 0);
}

// online.js avisa al cargar: si se ha recargado la página en una sala, vuelve a ella
window.juego.salasListas = (codigo) => {
  if (codigo && modo === null) conectar(async () => { await window.online.entrar(codigo, true); });
};

async function enviarCodigo() {
  const codigo = window.online.sala();
  const enlace = `${location.origin}${location.pathname}?sala=${codigo}`;
  const texto = `Te reto a Xelvanos vs Tuejanos. Código de sala: ${codigo}`;
  try {
    if (navigator.share) return await navigator.share({ text: texto, url: enlace });
    await navigator.clipboard.writeText(`${texto} ${enlace}`);
    avisar("Código copiado: ya puedes pegarlo");
  } catch (error) {
    if (error.name !== "AbortError") avisar(`Pásale el código ${codigo} a tu rival`);
  }
}

// ---------------- BOTONES ----------------
document.querySelectorAll("[data-opcion]").forEach((b) => b.addEventListener("click", () => {
  if (modo !== null && !puedoPreparar()) return;
  const cual = b.dataset.opcion;
  const nuevas = { ...opciones, [cual]: !opciones[cual] };
  recordarOpciones(nuevas.agua, nuevas.mecanicas, nuevas.cimas, nuevas.grande, nuevas.bosques);
  dibujarMuestra();
  if (modo === null) return pintarSala();
  poner(partidaElegida(), "sala");
  pintarSala();
}));
document.querySelectorAll("[data-nivel]").forEach((b) => b.addEventListener("click", () => {
  nivel = b.dataset.nivel;
  pintarSala();
}));
document.querySelectorAll(".volver").forEach((b) => b.addEventListener("click", volverAPortada));

$("btnOnline").addEventListener("click", () => conectar(() => window.online.crear()));
$("btnCodigo").addEventListener("click", () => {
  irA("codigo");
  $("codigoInput").focus();
});
$("formCodigo").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!$("btnEntrar").disabled) conectar(() => window.online.entrar($("codigoInput").value));
});
$("btnEnviar").addEventListener("click", enviarCodigo);
$("btnMaquina").addEventListener("click", () => {
  modo = "maquina";
  aviso = "";
  poner(partidaElegida(), "sala");
  window.scrollTo(0, 0);
});
["btnIniciar", "btnEmpezar"].forEach((id) => $(id).addEventListener("click", () => {
  if (!puedoPreparar() || fase !== "sala") return;
  $("guia").open = false;
  poner(partidaElegida(), "juego");
  window.scrollTo(0, 0);
}));
$("btnSala").addEventListener("click", () => {
  if (yo === 2) return volverAPortada();
  $("guia").open = false;
  poner(partidaElegida(), "sala");
});

// Enlace que ha enviado el rival: el código ya viene puesto
const invitacion = new URLSearchParams(location.search).get("sala");
if (/^\d{4}$/.test(invitacion || "")) {
  $("codigoInput").value = invitacion;
  pantalla = "codigo";
  history.replaceState(null, "", location.pathname);
}
dibujarMuestra();
