import { api } from "./api.js";
import "./style.css";

const $ = (selector) => document.querySelector(selector);
let room = "";
let pollTimer = null;
const AVATAR_KEY = "mistrader-number-battle-avatar-v1";
let selectedAvatar = localStorage.getItem(AVATAR_KEY) || "";

function showMessage(message) {
  const el = $("#message");
  if (el) el.textContent = message || "";
}
function stopPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
}
function safe(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}
async function compressAvatar(file) {
  if (file.size > 10 * 1024 * 1024) throw new Error("Image too large");
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas"); canvas.width = 96; canvas.height = 96;
  const ctx = canvas.getContext("2d");
  const scale = Math.max(96 / bitmap.width, 96 / bitmap.height);
  const w = bitmap.width * scale, h = bitmap.height * scale;
  ctx.drawImage(bitmap, (96 - w) / 2, (96 - h) / 2, w, h); bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.62);
}
function playerName() {
  return ($("#player-name")?.value || "Player").trim().slice(0, 18) || "Player";
}
function shell(content) {
  $("#app").innerHTML = `
    <div class="page">
      <header class="topbar">
        <div class="brand-mark">M</div>
        <div class="brand-copy"><strong>MISTRADER</strong><span>NUMBER BATTLE</span></div>
        <div class="online"><i></i> ONLINE</div>
      </header>
      ${content}
      <footer>© MISTRADER · PLAY FAIR · HAVE FUN</footer>
    </div>`;
}
function home() {
  stopPolling();
  room = "";
  history.replaceState({}, "", location.pathname);
  shell(`
    <main class="hero">
      <div class="hero-badge"><i></i> LIVE 1 VS 1 ARENA <b>•</b> FREE TO PLAY</div>
      <h1>GUESS SMART.<br><em>WIN THE BATTLE.</em></h1>
      <p class="intro">Challenge a friend, lock your secret number, and take turns guessing. First to find the number wins.</p>
      <section class="panel">
        <label for="player-name">YOUR PLAYER NAME</label>
        <input id="player-name" maxlength="18" placeholder="Enter your name" autocomplete="nickname" />
        <label for="avatar-file">PROFILE PHOTO (OPTIONAL)</label>
        <div class="avatar-picker"><img id="avatar-preview" alt="Profile preview" src="" /><div><input id="avatar-file" type="file" accept="image/*" /><small>Choose a photo. It is saved only when you select it.</small></div><button id="remove-avatar" type="button" class="small-btn">Remove</button></div>
        <button id="create" class="primary">＋ Create private room</button>
        <button id="random" class="secondary">⚡ Find random player</button>
        <div class="or"><span>OR JOIN WITH A CODE</span></div>
        <label for="room-code">SIX-DIGIT ROOM CODE</label>
        <input id="room-code" inputmode="numeric" maxlength="6" placeholder="000000" />
        <button id="join" class="outline">Join room <b>→</b></button>
      </section>
      <div class="features">
        <div><b>01</b><span>Private rooms</span></div>
        <div><b>02</b><span>Live turns</span></div>
        <div><b>03</b><span>Higher / Lower hints</span></div>
      </div>
      <div id="message" class="message"></div>
    </main>`);
  const preview = $("#avatar-preview");
  if (preview) { preview.src = selectedAvatar || ""; preview.style.display = selectedAvatar ? "block" : "none"; }
  $("#avatar-file").onchange = async (event) => {
    const file = event.target.files?.[0]; if (!file) return;
    if (!file.type.startsWith("image/")) { showMessage("Please choose an image."); return; }
    try { selectedAvatar = await compressAvatar(file); localStorage.setItem(AVATAR_KEY, selectedAvatar); preview.src = selectedAvatar; preview.style.display = "block"; showMessage("Photo selected."); }
    catch { showMessage("Could not read this photo. Try another image."); }
  };
  $("#remove-avatar").onclick = () => { selectedAvatar = ""; localStorage.removeItem(AVATAR_KEY); preview.src = ""; preview.style.display = "none"; $("#avatar-file").value = ""; };
  const run = async (fn) => {
    showMessage("Connecting…");
    try { await fn(); } catch (error) { showMessage(error.message); }
  };
  $("#create").onclick = () => run(async () => {
    const result = await api("create", { name: playerName(), avatar: selectedAvatar });
    await enterRoom(result.roomId);
  });
  $("#random").onclick = () => run(async () => {
    const result = await api("match", { name: playerName(), avatar: selectedAvatar });
    await enterRoom(result.roomId);
  });
  $("#join").onclick = () => run(async () => {
    const result = await api("join", { roomId: $("#room-code").value.trim(), name: playerName(), avatar: selectedAvatar });
    await enterRoom(result.roomId);
  });
  const invite = new URLSearchParams(location.search).get("room");
  if (invite) $("#room-code").value = invite;
}
async function enterRoom(id) {
  room = id;
  history.replaceState({}, "", `${location.pathname}?room=${id}`);
  shell(`
    <main class="game">
      <div class="game-head"><div><div class="eyebrow"><span></span> PRIVATE MATCH</div><h1>THE <em>ARENA</em></h1><p class="room-code-label">ROOM CODE <strong>${id}</strong></p></div><button id="leave" class="small-btn">← Home</button></div>
      <section class="panel room-panel">
        <div class="share-row"><div><small>YOUR BATTLE LOBBY</small><strong>Invite your opponent</strong></div><button id="share" class="copy-btn">Share invite ↗</button></div>
        <div id="players" class="players"></div>
        <div id="status" class="status">Loading match…</div>
        <div id="play-area"></div>
        <div class="activity"><h3>Match activity</h3><div id="history"></div></div>
      </section>
      <div id="message" class="message"></div>
    </main>`);
  $("#leave").onclick = home;
  $("#share").onclick = async () => {
    const url = `${location.origin}${location.pathname}?room=${id}`;
    const text = `Join my MISTRADER Number Battle room: ${id}`;
    try {
      if (navigator.share) await navigator.share({ title: "MISTRADER Number Battle", text, url });
      else { await navigator.clipboard.writeText(`${text} ${url}`); showMessage("Invite link copied."); }
    } catch {
      try { await navigator.clipboard.writeText(`${text} ${url}`); showMessage("Invite link copied."); }
      catch { showMessage(url); }
    }
  };
  await refreshRoom();
  pollTimer = setInterval(refreshRoom, 2500);
}
async function refreshRoom() {
  if (!room) return;
  try {
    const data = await api("room", { roomId: room }, "GET");
    const players = data.players || [];
    $("#players").innerHTML = players.map((p, i) => `
      <div class="player-card"><div class="player-identity">${p.avatar ? `<img class="player-avatar" src="${safe(p.avatar)}" alt="">` : `<div class="player-avatar initials">${safe((p.name || "P").slice(0,1).toUpperCase())}</div>`}<div><span>PLAYER ${i + 1}</span><strong>${safe(p.name)}</strong></div></div><small>${p.ready ? "SECRET LOCKED" : "WAITING"}</small></div>
    `).join("") + (players.length < 2 ? `<div class="player-card waiting"><div class="player-identity"><div class="player-avatar initials">?</div><div><span>PLAYER 2</span><strong>Waiting…</strong></div></div><small>NOT CONNECTED</small></div>` : "");
    const status = data.state === "waiting" ? "Waiting for player 2 to join…" :
      data.state === "choosing" ? "Both players must lock a secret number." :
      data.state === "playing" ? (data.myTurn ? "Your turn. Make a guess!" : "Opponent's turn. Stay sharp…") :
      `Match finished · ${data.winnerName || "Game over"}`;
    $("#status").textContent = status;
    let controls = "";
    if (data.state === "choosing" && !data.meReady) {
      controls = `<div class="game-action"><small>01 · SECRET NUMBER</small><h2>Lock your number</h2><p>Pick a number from 1 to 100. Your opponent cannot see it.</p><input id="secret-number" type="number" min="1" max="100" placeholder="1–100" inputmode="numeric"><button id="lock-secret" class="primary">Lock my number</button></div>`;
    } else if (data.state === "choosing" && data.meReady) {
      controls = `<div class="waiting-note">✓ Your secret is locked. Waiting for your opponent…</div>`;
    } else if (data.state === "playing" && data.myTurn) {
      controls = `<div class="game-action"><small>02 · YOUR TURN</small><h2>Make your move</h2><p>Enter your guess. The hint will tell you higher or lower.</p><input id="guess-number" type="number" min="1" max="100" placeholder="Your guess" inputmode="numeric"><button id="submit-guess" class="primary">Submit guess</button></div>`;
    } else if (data.state === "playing") {
      controls = `<div class="waiting-note">Opponent is thinking. Your turn will appear here.</div>`;
    } else if (data.state === "finished") {
      controls = `<div class="result"><div class="trophy">${data.youWon ? "🏆" : "🎯"}</div><h2>${data.youWon ? "YOU WON!" : "MATCH COMPLETE"}</h2><p>${safe(data.winnerName)} found the number.</p><button id="back-home" class="primary">Back to home</button></div>`;
    }
    $("#play-area").innerHTML = controls;
    $("#history").innerHTML = (data.history || []).slice().reverse().map((item) =>
      `<div class="history-item"><span>${safe(item.playerName)} guessed <b>${item.number}</b></span><strong>${safe(item.hint)}</strong></div>`
    ).join("") || `<p class="empty">No guesses yet. The battle is about to begin.</p>`;
    if ($("#lock-secret")) $("#lock-secret").onclick = async () => {
      try {
        const number = Number($("#secret-number").value);
        await api("secret", { roomId: room, number });
        await refreshRoom();
      } catch (error) { showMessage(error.message); }
    };
    if ($("#submit-guess")) $("#submit-guess").onclick = async () => {
      try {
        const number = Number($("#guess-number").value);
        const result = await api("guess", { roomId: room, number });
        showMessage(result.hint);
        await refreshRoom();
      } catch (error) { showMessage(error.message); }
    };
    if ($("#back-home")) $("#back-home").onclick = home;
  } catch (error) {
    showMessage(error.message);
  }
}
home();
const invite = new URLSearchParams(location.search).get("room");
if (invite) {
  // The code is prefilled on the home screen; the player chooses Join.
}