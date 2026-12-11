import { api } from "./api.js";
import "./style.css";
const $ = (s) => document.querySelector(s);
let room = "", timer = null, lastState = "";
const playerName = () => (($('#name')?.value || "Player").trim() || "Player").slice(0, 18);
function message(text) { const el = $("#msg"); if (el) el.textContent = text; }
function stopPolling() { if (timer) clearInterval(timer); timer = null; }
function home() {
  stopPolling(); room = ""; lastState = "";
  $("#app").innerHTML = `<header>🎯 <b>NUMBER BATTLE</b><small>ONLINE 1 VS 1</small></header><main><p class="eyebrow">GUESS SMART. WIN THE BATTLE.</p><h1>Ready to<br><span>challenge?</span></h1><section><label>PLAYER NAME</label><input id="name" maxlength="18" placeholder="Your name"><button id="create">＋ Create private room</button><button class="alt" id="random">⚡ Find random player</button><label>ROOM CODE</label><input id="code" inputmode="numeric" maxlength="6" placeholder="6-digit code"><button class="outline" id="join">Join room →</button><p class="muted">Create a room and share its code with a friend. Both players need this same website link.</p></section><p class="muted center">Private numbers · Live turns · Higher / Lower hints</p><div id="msg"></div></main>`;
  const act = async (fn) => { message("Please wait…"); try { await fn(); } catch (e) { message(e.message); } };
  $("#create").onclick = () => act(async () => { const x = await api("create", { name: playerName() }); enter(x.roomId); });
  $("#join").onclick = () => act(async () => { const x = await api("join", { roomId: $("#code").value.trim(), name: playerName() }); enter(x.roomId); });
  $("#random").onclick = () => act(async () => { const x = await api("match", { name: playerName() }); enter(x.roomId); });
  const inviteCode = new URLSearchParams(location.search).get("room");
  if (inviteCode) $("#code").value = inviteCode;
}
async function enter(id) {
  room = id; history.replaceState({}, "", `${location.pathname}?room=${id}`);
  $("#app").innerHTML = `<header>🎯 <b>NUMBER BATTLE</b><button id="leave" class="mini">Leave</button></header><main><section><small>SHARE THIS ROOM CODE</small><h1 class="roomcode">${id}</h1><button id="share" class="outline">Share invite</button><div id="players" class="players"></div><p id="status" class="muted">Loading match…</p><div id="play"></div><h3>Match activity</h3><div id="history"></div></section><div id="msg"></div></main>`;
  $("#leave").onclick = home;
  $("#share").onclick = async () => {
    const url = `${location.origin}${location.pathname}?room=${id}`;
    try { if (navigator.share) await navigator.share({ title: "Number Battle", text: `Join my room ${id}`, url }); else throw new Error(); }
    catch { try { await navigator.clipboard.writeText(`Join my Number Battle room ${id}: ${url}`); message("Invite link copied."); } catch { message(url); } }
  };
  await refresh(); timer = setInterval(refresh, 3500);
}
async function refresh() {
  if (!room) return;
  try {
    const d = await api("room", { roomId: room }, "GET");
    const p = d.players || [];
    $("#players").innerHTML = p.map((x, i) => `<div class="player">PLAYER ${i + 1}<b>${escapeHtml(x.name)}</b><small>${x.ready ? "READY" : "WAITING"}</small></div>`).join("");
    $("#status").textContent = d.state === "waiting" ? "Waiting for player 2…" : d.state === "choosing" ? "Both players lock a secret number." : d.state === "playing" ? (d.myTurn ? "Your turn to guess!" : "Opponent's turn…") : `Match finished: ${d.winnerName || ""}`;
    let html = "";
    if (d.state === "choosing" && !d.meReady) html = `<h3>Choose secret number (1–100)</h3><input id="secret" type="number" min="1" max="100" inputmode="numeric"><button id="lock">Lock secret</button>`;
    if (d.state === "playing" && d.myTurn) html = `<h3>Guess opponent's number</h3><input id="guess" type="number" min="1" max="100" inputmode="numeric"><button id="submit">Submit guess</button>`;
    if (d.state === "playing" && !d.myTurn) html = "<p>Wait for opponent to guess.</p>";
    if (d.state === "finished") html = `<h2>${d.youWon ? "🏆 YOU WON!" : "Match complete"}</h2><button id="again">Back to home</button>`;
    $("#play").innerHTML = html;
    $("#history").innerHTML = (d.history || []).slice().reverse().map(x => `<p>${escapeHtml(x.playerName)}: ${x.number} · ${escapeHtml(x.hint)}</p>`).join("");
    if ($("#lock")) $("#lock").onclick = async () => { try { await api("secret", { roomId: room, number: Number($("#secret").value) }); await refresh(); } catch (e) { message(e.message); } };
    if ($("#submit")) $("#submit").onclick = async () => { try { await api("guess", { roomId: room, number: Number($("#guess").value) }); await refresh(); } catch (e) { message(e.message); } };
    if ($("#again")) $("#again").onclick = home;
    if (lastState !== d.state) lastState = d.state;
  } catch (e) { message(e.message); }
}
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c])); }
home();
