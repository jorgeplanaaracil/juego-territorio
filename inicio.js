// ==================== PANTALLAS DE INICIO: PORTADA, CÓDIGO, SALA Y MÁQUINA ====================
// Se carga después de juego.js. online.js crea las salas y entra en ellas.

let pantalla = "portada"; // sin partida: "portada" o "codigo"
let conectando = false;
let aviso = "";

// Lo que se elige en la portada; se recuerda para la próxima vez
const LADO_GRANDE = 15;
let opciones = { agua: true, mecanicas: true, cimas: true, grande: false, bosques: true, jugadores: 2, segundos: 30 };
const TIEMPOS = [15, 30, 60, 0]; // segundos por turno; 0 es sin límite
try { opciones = { ...opciones, ...JSON.parse(localStorage.getItem("territorio-opciones-2")) }; } catch { /* sin guardar */ }

function recordarOpciones(agua, mecanicas, cimas = opciones.cimas, grande = opciones.grande, bosques = opciones.bosques, cuantos = opciones.jugadores, segundos = opciones.segundos) {
  opciones = { agua, mecanicas, cimas, grande, bosques, jugadores: cuantos, segundos };
  try { localStorage.setItem("territorio-opciones-2", JSON.stringify(opciones)); } catch { /* sin guardar */ }
}

const cuantosElegidos = () => ([3, 4].includes(opciones.jugadores) ? opciones.jugadores : 2);
const partidaElegida = () => ({ ...nuevaPartida(opciones.agua ? "muros" : "clasico", opciones.mecanicas,
  opciones.cimas, opciones.grande ? LADO_GRANDE : 10, opciones.bosques, cuantosElegidos()), segundos: opciones.segundos });

function avisar(texto) {
  aviso = texto;
  pintarSala();
}

// ---------------- TABLERO DE MUESTRA ----------------
const MUESTRA = ["1110002222", "1111000222", "1130033022", "1100330022", "1110030002", "0111000222", "0011100022", "1111000222"];
const TORRES_MUESTRA = [[1, 3, 2], [3, 1, 2], [5, 3, 2], [2, 8, 2], [6, 8, 2], [4, 2, 2]];

function dibujarMuestra() {
  const { agua, mecanicas } = opciones;
  const cimas = opciones.cimas ? [{ x: 6, y: 6 }] : [];
  const bosques = opciones.bosques ? [[[0, 4], [0, 5], [1, 5]]] : [];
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

// El mismo yelmo de las imágenes, en el color de cada pueblo
const yelmo = (c) => `<svg viewBox="-22 -31 44 54" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${
  linea("M-16 14V-4Q-16 -19 0 -19Q16 -19 16 -4V14L0 20Z", TRAZO[c], 2.6, CLARO[c]) + linea("M0 -19V-2", TRAZO[c], 2.2) +
  linea("M-11 -2H11L9 4H-9Z", TRAZO[c], 1.6, TRAZO[c]) + linea("M0 4V17M-6 9V13M6 9V13", TRAZO[c], 2) +
  linea("M0 -19Q4 -29 14 -26Q9 -22 4 -18Z", TRAZO[c], 2, "#ffd866")}</svg>`;

// "Caballo de Troya" -> "caballo", "Torreón" -> "torreon"
const tipoDe = (m) => m.nombre.split(" ")[0].toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

// ---------------- PINTAR ----------------
function pintarSala() {
  if (!S) return;
  const enSala = fase === "sala";
  if (window.pueblo?.sinNombre() && pantalla === "portada") pantalla = "entrada";
  const actual = !enSala ? "juego" : modo === "online" ? "sala" : modo === "maquina" ? "maquina" : pantalla;
  ["entrada", "portada", "libre", "clasif", "camino", "codigo", "sala", "maquina", "juego"].forEach((p) => { if ($(p)) $(p).hidden = p !== actual; });
  document.querySelector('meta[name="theme-color"]').content =
    { portada: "#a83232", entrada: "#a83232", sala: "#a83232", juego: "#f4f5fa" }[actual] || "#234a96";
  window.pueblo?.pintar();

  // El Jugador A manda sobre las opciones; los demás ven las que hay
  const invitado = modo === "online" && yo !== 1;
  const cuantos = invitado ? bandos(S).length : cuantosElegidos();
  const otros = bandos(S).filter((j) => j !== yo);
  const agua = invitado ? S.modelo === "muros" : opciones.agua;
  const mecanicas = invitado ? S.mecanicas : opciones.mecanicas;
  const cimas = invitado ? S.cimas?.length > 0 : opciones.cimas;
  const grande = invitado ? S.g.length > 10 : opciones.grande;
  const bosques = invitado ? S.bosques?.length > 0 : opciones.bosques;
  const segundos = invitado ? S.segundos ?? 30 : opciones.segundos;
  document.querySelectorAll("[data-opcion]").forEach((b) => {
    const si = { agua, mecanicas, cimas, grande: grande || cuantos > 2, bosques, jugadores: true, segundos: segundos > 0 }[b.dataset.opcion];
    // Jugadores, mapa y tiempo se eligen, no se apagan: siempre iluminados
    b.setAttribute("aria-pressed", si || ["jugadores", "grande", "segundos"].includes(b.dataset.opcion));
    b.querySelector("span").innerText = b.dataset.opcion === "segundos" ? (si ? `${segundos} segundos por turno` : "Sin límite de tiempo") : b.dataset.opcion === "jugadores" ? `${cuantos} jugadores` : b.dataset.opcion === "grande" ? cuantos === 3 ? "Mapa isla" : cuantos === 4 ? "Mapa 13×13" : `Mapa ${si ? "15×15" : "10×10"}` : `${si ? "Con" : "Sin"} ${b.dataset.opcion === "mecanicas" ? "mecánicas" : b.dataset.opcion}`;
    // Con más de dos el mapa es el suyo, y no se pueden quitar sitios cuando ya ha entrado alguien
    b.disabled = conectando || invitado || (b.dataset.opcion === "grande" && cuantos > 2) ||
      (b.dataset.opcion === "jugadores" && modo === "online" && otros.some((j) => jugadores[ASIENTOS[j]]?.id));
  });
  document.querySelectorAll("[data-de]").forEach((i) => i.classList.toggle("quitado", !{ agua, cimas, bosques }[i.dataset.de]));
  document.querySelectorAll(".abreTerreno").forEach((b) => {
    b.setAttribute("aria-pressed", agua || cimas || bosques);
    b.disabled = conectando;
  });
  $("terrenoNota").innerText = invitado ? "Lo elige quien ha creado la sala" : "Pulsa para poner o quitar";
  if (actual === "juego" && $("terreno").open) $("terreno").close();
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
  GUIA.forEach((m) => { m.tarjeta.hidden = !sale[m.cuando || "mecanicas"] || (!enSala && Boolean(S.permitidas) && !m.cuando && !S.permitidas.includes(tipoDe(m))); });
  $("guiaNota").innerText = enSala || S.fin || S.segundos === 0 ? "Cómo se usa cada una" : modo === "online" ? "El tiempo sigue corriendo" : "El tiempo se para mientras lees";
  $("cerrarGuia").innerText = enSala ? "Cerrar la guía" : "Volver a la partida";
  $("mecanicas").hidden = enSala || !S.mecanicas;

  const varios = bandos(S).length > 2;
  const rival = jugadores[ASIENTOS[otros[0]]];
  const faltan = modo === "online" ? otros.filter((j) => !conectadoEn(j)) : [];
  const hayRival = faltan.length === 0;
  const seFue = modo === "online" && !hayRival;
  $("statusTexto").innerText = !seFue ? "" : !varios ? "⚠️ El rival se ha desconectado"
    : `⚠️ ${faltan.map((j) => PUEBLO[j]).join(" y ")}: sin conexión. Se ${faltan.length > 1 ? "saltan sus turnos" : "salta su turno"}`;

  // En plena partida, los invitados solo puede salir si ya no tiene con quién jugar
  $("btnSala").hidden = enSala || modo === null || (yo !== 1 && !S.fin && !seFue);
  $("btnSala").innerText = S.clasif ? (S.fin ? "Volver al pueblo" : "Salir y seguir luego") : modo === "maquina" ? "Dejar la partida" : yo === 1 ? "Volver a la sala" : "Salir de la sala";

  $("tuBando").innerText = `Tú llevas a los Xelvanos${varios ? `, contra ${otros.length} máquinas` : ""}`;

  if (actual !== "sala") return;
  $("sala").classList.toggle("varios", varios);
  $("plazas").innerHTML = !varios ? "" : bandos(S).map((j) => {
    const esta = j === yo || conectadoEn(j);
    return `<li class="${esta ? "" : "ausente"}">${yelmo(j)}<b>${PUEBLO[j]}</b><span>${j === yo ? "Tú" : esta ? "Preparado" : jugadores[ASIENTOS[j]]?.id ? "Sin conexión" : "Esperando…"}</span></li>`;
  }).join("");
  [...$("codigoSala").children].forEach((t, i) => { t.innerText = window.online.sala()[i]; });
  $("codigoSala").setAttribute("aria-label", `Código de sala ${window.online.sala()}`);
  const estado = (j) => (j === yo ? "Tú, preparado" : hayRival ? "Ya está aquí" : rival?.id ? "Se ha desconectado" : "Esperando rival…");
  [1, 2].forEach((j) => {
    $(`estado${j}`).innerText = estado(j);
    $(`yelmo${j}`).classList.toggle("ausente", j !== yo && !hayRival);
  });
  $("btnIniciar").hidden = yo !== 1 || !hayRival;
  $("btnEnviar").hidden = hayRival;
  $("salaNota").innerText = varios ? (!hayRival ? aviso || (faltan.length === 1 ? `Falta ${PUEBLO[faltan[0]]}` : `Faltan ${faltan.length} jugadores`)
    : yo === 1 ? "Ya estáis todos" : "Ya estáis todos. Empieza la partida quien ha creado la sala") : hayRival ? (yo === 1 ? "Puedes cambiar las opciones antes de empezar" : "Los Xelvanos empiezan la partida")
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
  llena: "Esa sala ya está completa.",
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
    if (error.name !== "AbortError") avisar(`El código de la sala es ${codigo}: pásaselo a quien vaya a jugar`);
  }
}

// ---------------- BOTONES ----------------
document.querySelectorAll(".abreTerreno").forEach((b) => b.addEventListener("click", () => $("terreno").showModal()));
$("cerrarTerreno").addEventListener("click", () => $("terreno").close());
$("terreno").addEventListener("click", (e) => { if (e.target === $("terreno")) $("terreno").close(); }); // tocar fuera
document.querySelectorAll("[data-opcion]").forEach((b) => b.addEventListener("click", () => {
  if (modo !== null && !puedoPreparar()) return;
  const cual = b.dataset.opcion;
  const nuevas = { ...opciones, [cual]: cual === "jugadores" ? { 2: 3, 3: 4, 4: 2 }[cuantosElegidos()]
    : cual === "segundos" ? TIEMPOS[(TIEMPOS.indexOf(opciones.segundos) + 1) % TIEMPOS.length] : !opciones[cual] };
  recordarOpciones(nuevas.agua, nuevas.mecanicas, nuevas.cimas, nuevas.grande, nuevas.bosques, nuevas.jugadores, nuevas.segundos);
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
  if (yo !== 1 || S.clasif) return volverAPortada();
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
