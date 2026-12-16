import { api } from "./api.js";
import { signInWithEmail, createEmailAccount, resetEmailPassword, signInAsGuest, watchAuth, logOut } from "../firebase.js";
import "./style.css";

const $ = (selector) => document.querySelector(selector);
let room = "";
let selectedRounds = 2;
let pollTimer = null;
let countdownTimer = null;
let audioContext = null;
let lastBeepSecond = null;
let activeDeadline = null;
let lastRoomRenderKey = null;
let currentUser = null;
let selectedAvatar = "";
function avatarStorageKey() {
  return currentUser?.uid ? `mistrader-number-battle-avatar-${currentUser.uid}` : "";
}
const NAME_KEY = "mistrader-number-battle-name";
const SETTINGS_KEY = "mistrader-number-battle-settings";
let savedName = localStorage.getItem(NAME_KEY) || "";
let settings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{"motion":true}');

function showMessage(message) {
  const el = $("#message");
  if (el) el.textContent = message || "";
}
function stopPolling() {
  if (pollTimer) clearInterval(pollTimer);
  if (countdownTimer) clearInterval(countdownTimer);
  pollTimer = null;
  countdownTimer = null;
  lastBeepSecond = null;
}
function unlockGameAudio() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx && !audioContext) audioContext = new AudioCtx();
    if (audioContext && audioContext.state === "suspended") audioContext.resume();
  } catch {}
}
function playTimerBeep(secondsLeft) {
  try {
    unlockGameAudio();
    if (!audioContext || audioContext.state !== "running") return;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = secondsLeft <= 2 ? 1250 : secondsLeft <= 5 ? 980 : 780;
    gain.gain.setValueAtTime(secondsLeft <= 2 ? 0.2 : 0.13, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.11);
    oscillator.connect(gain); gain.connect(audioContext.destination);
    oscillator.start(); oscillator.stop(audioContext.currentTime + 0.12);
  } catch {}
}
function startTurnCountdown(deadline) {
  if (activeDeadline === Number(deadline) && countdownTimer) return;
  if (countdownTimer) clearInterval(countdownTimer);
  activeDeadline = Number(deadline);
  lastBeepSecond = null;
  const tick = () => {
    const el = $("#turn-timer");
    if (!el) { clearInterval(countdownTimer); countdownTimer = null; return; }
    const seconds = Math.max(0, Math.ceil((Number(deadline) - Date.now()) / 1000));
    el.textContent = "00:" + String(seconds).padStart(2, "0");
    el.classList.toggle("urgent", seconds <= 5);
    if (settings.timerSound !== false && seconds > 0 && seconds <= 5 && lastBeepSecond !== seconds) {
      lastBeepSecond = seconds;
      playTimerBeep(seconds);
    }
  };
  tick();
  countdownTimer = setInterval(tick, 150);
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
  return ($("#player-name")?.value || savedName || "Player").trim().slice(0, 18) || "Player";
}
function shell(content) {
  $("#app").innerHTML = `
    <div class="page">
      <header class="topbar">
        <div class="brand-mark">${selectedAvatar ? `<img class="brand-photo" src="${safe(selectedAvatar)}" alt="Profile photo">` : "M"}</div>
        <div class="brand-copy"><strong>MISTRADER</strong><span>NUMBER BATTLE</span></div>
        <div class="online"><i></i> ONLINE</div>
      </header>
      ${content}
      <footer>© MISTRADER · PLAY FAIR · HAVE FUN</footer>
    </div>`;
}
function loginScreen() {
  stopPolling();
  let mode = "login";
  shell(`
    <main class="hero">
      <div class="hero-badge"><i></i> SECURE PLAYER ACCESS</div>
      <h1>WELCOME TO<br><em>NUMBER BATTLE.</em></h1>
      <p class="intro">Login with your email and password to play private matches with friends.</p>
      <section class="panel">
        <label for="auth-email">EMAIL ADDRESS</label>
        <input id="auth-email" type="email" autocomplete="email" placeholder="you@example.com">
        <label for="auth-password">PASSWORD</label>
        <input id="auth-password" type="password" autocomplete="current-password" placeholder="Enter password">
        <button id="auth-submit" class="primary">Login</button>\n        <div class="auth-divider"><span>OR</span></div>\n        <button id="guest-submit" class="outline" type="button">Continue as Guest</button>
        <button id="auth-toggle" class="outline" type="button">Create new account</button>
        <button id="auth-reset" class="small-btn" type="button">Forgot password?</button>
        <div id="login-message" class="message"></div>
      </section>
    </main>`);
  const email = () => $("#auth-email").value.trim();
  const password = () => $("#auth-password").value;
  $("#guest-submit").onclick = async () => {
    const button = $("#guest-submit");
    button.disabled = true;
    button.textContent = "Starting guest session…";
    $("#login-message").textContent = "";
    try {
      await signInAsGuest();
    } catch (error) {
      $("#login-message").textContent = error.code === "auth/operation-not-allowed"
        ? "Guest mode is not enabled in Firebase yet. Please try again later."
        : error.message || "Could not start guest mode.";
      button.disabled = false;
      button.textContent = "Continue as Guest";
    }
  };
  $("#auth-toggle").onclick = () => {
    mode = mode === "login" ? "signup" : "login";
    $("#auth-submit").textContent = mode === "login" ? "Login" : "Create account";
    $("#auth-toggle").textContent = mode === "login" ? "Create new account" : "I already have an account";
    $("#auth-password").autocomplete = mode === "login" ? "current-password" : "new-password";
    $("#login-message").textContent = "";
  };
  $("#auth-submit").onclick = async () => {
    const button = $("#auth-submit");
    button.disabled = true;
    $("#login-message").textContent = "";
    try {
      if (!email() || !password()) throw new Error("Enter your email and password.");
      if (mode === "login") await signInWithEmail(email(), password());
      else {
        if (password().length < 6) throw new Error("Password must be at least 6 characters.");
        await createEmailAccount(email(), password());
      }
    } catch (error) {
      const messages = {
        "auth/invalid-credential": "Email or password is incorrect.",
        "auth/email-already-in-use": "This email already has an account. Please login.",
        "auth/weak-password": "Password must be at least 6 characters.",
        "auth/invalid-email": "Enter a valid email address."
      };
      $("#login-message").textContent = messages[error.code] || error.message || "Authentication failed.";
    } finally {
      button.disabled = false;
    }
  };
  $("#auth-reset").onclick = async () => {
    try {
      await resetEmailPassword(email());
      $("#login-message").textContent = "Password reset link sent. Check your email.";
    } catch (error) {
      $("#login-message").textContent = error.code === "auth/user-not-found" ? "No account found with this email." : error.message;
    }
  };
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
        <input id="player-name" maxlength="18" placeholder="Enter your name" autocomplete="nickname" value="${safe(savedName)}" />
        <label>ROUNDS PER PLAYER</label><div class="round-picker" id="round-picker">${[2,4,6,8,10].map(n => `<button type="button" class="round-option ${n===selectedRounds?"active":""}" data-round="${n}">${n}<small>Rounds</small></button>`).join("")}</div>
        <button id="create" class="primary">＋ Create private room</button>
        <div class="or"><span>OR JOIN WITH A CODE</span></div>
        <label for="room-code">SIX-DIGIT ROOM CODE</label>
        <input id="room-code" inputmode="numeric" maxlength="6" placeholder="000000" />
        <button id="join" class="outline">Join room <b>→</b></button>
      </section>
      <nav class="quick-nav"><button id="open-profile" class="nav-tile"><span>◉</span><b>My profile</b><small>Photo & player name</small></button><button id="open-settings" class="nav-tile"><span>⚙</span><b>Settings</b><small>App preferences</small></button><div class="nav-tile disabled"><span>♛</span><b>Leaderboard</b><small>Coming soon</small></div></nav>
      <div class="features">
        <div><b>01</b><span>Private rooms</span></div>
        <div><b>02</b><span>Live turns</span></div>
        <div><b>03</b><span>Higher / Lower hints</span></div>
      </div>
      <div id="message" class="message"></div>
    </main>`);
  $("#player-name").onchange = () => { savedName = playerName(); localStorage.setItem(NAME_KEY, savedName); };
  $("#round-picker").querySelectorAll("[data-round]").forEach(button => button.onclick = () => { selectedRounds = Number(button.dataset.round); $("#round-picker").querySelectorAll("[data-round]").forEach(b => b.classList.toggle("active", b === button)); });
  $("#open-profile").onclick = profileScreen;
  $("#open-settings").onclick = settingsScreen;
  const run = async (fn) => {
    showMessage("Connecting…");
    try { await fn(); } catch (error) { showMessage(error.message); }
  };
  $("#create").onclick = () => run(async () => {
    const result = await api("create", { name: playerName(), rounds: selectedRounds, avatar: selectedAvatar });
    await enterRoom(result.roomId);
  });
  $("#join").onclick = () => run(async () => {
    const result = await api("join", { roomId: $("#room-code").value.trim(), name: playerName(), avatar: selectedAvatar });
    await enterRoom(result.roomId);
  });
  const invite = new URLSearchParams(location.search).get("room");
  if (invite) $("#room-code").value = invite;
}
function profileScreen() {
 stopPolling();
 shell('<main class="subpage"><div class="subpage-head"><button id="profile-back" class="small-btn">← Back</button><span class="section-kicker">PLAYER IDENTITY</span></div><section class="panel profile-panel"><div class="profile-cover"><div class="profile-avatar-wrap" id="profile-cover-avatar"></div><div><span class="section-kicker">MISTRADER PLAYER</span><h1 class="profile-title" id="profile-cover-name"></h1><p>Make your player identity yours.</p></div></div><div class="profile-account"><span>ACCOUNT</span><strong>' + (currentUser?.isAnonymous ? "GUEST" : safe(currentUser?.email || "Email account")) + '</strong></div><label for="profile-name">PLAYER NAME</label><input id="profile-name" maxlength="18" placeholder="Enter your player name"><label for="profile-photo">PROFILE PICTURE</label><div class="avatar-picker"><img id="profile-preview" alt="Photo preview" src=""><div><input id="profile-photo" type="file" accept="image/*"><small>Stored on this device and shared with your opponent during a match.</small></div><button id="profile-remove-photo" type="button" class="small-btn">Remove</button></div><button id="profile-save" class="primary profile-save">Save profile <b>→</b></button><button id="profile-logout" type="button" class="small-btn">Sign out</button><div id="profile-message" class="message"></div></section><section class="panel profile-panel"><div class="section-kicker">YOUR RECORD</div><h2>Match history</h2><div id="profile-stats" class="result-stats"><div><strong>—</strong><span>MATCHES</span></div><div><strong>—</strong><span>WIN RATE</span></div></div><div id="profile-record" class="result-stats"><div><strong>—</strong><span>WINS</span></div><div><strong>—</strong><span>LOSSES</span></div><div><strong>—</strong><span>DRAWS</span></div></div><div id="profile-history"><p class="empty">Loading your match history…</p></div></section></main>');
 $("#profile-back").onclick = home;
 $("#profile-name").value = savedName;
 $("#profile-cover-name").textContent = savedName || "Your profile";
 const draw = () => { $("#profile-cover-avatar").innerHTML = selectedAvatar ? '<img class="profile-avatar" src="' + safe(selectedAvatar) + '" alt="Profile photo">' : '<div class="profile-avatar-fallback">' + safe((savedName || "P").slice(0,1).toUpperCase()) + '</div>'; $("#profile-preview").src = selectedAvatar || ""; $("#profile-preview").style.display = selectedAvatar ? "block" : "none"; }; draw();
 $("#profile-photo").onchange = async e => { const file=e.target.files && e.target.files[0]; if(!file)return; try { selectedAvatar=await compressAvatar(file); draw(); } catch { $("#profile-message").textContent="Could not load this image. Try another."; } };
 $("#profile-remove-photo").onclick = () => { selectedAvatar=""; draw(); $("#profile-photo").value=""; };
 $("#profile-save").onclick = () => { savedName=($("#profile-name").value || "Player").trim().slice(0,18) || "Player"; localStorage.setItem(NAME_KEY,savedName); const avatarKey=avatarStorageKey(); if(avatarKey){if(selectedAvatar)localStorage.setItem(avatarKey,selectedAvatar);else localStorage.removeItem(avatarKey);} $("#profile-cover-name").textContent=savedName; $("#profile-message").textContent="Profile saved on this device."; draw(); };
 $("#profile-logout").onclick = async () => { try { await logOut(); } catch (error) { $("#profile-message").textContent = error.message; } };
 const loadMatchHistory = async () => {
   try {
     const result = await api("history", {}, "GET");
     const items = result.history || [];
     const wins = items.filter(x => x.outcome === "WIN").length;
     const losses = items.filter(x => x.outcome === "LOSS").length;
     const draws = items.filter(x => x.outcome === "DRAW").length;
     const rate = items.length ? Math.round(wins / items.length * 100) : 0;
     $("#profile-stats").innerHTML = '<div><strong>'+items.length+'</strong><span>MATCHES</span></div><div><strong>'+rate+'%</strong><span>WIN RATE</span></div>';
     $("#profile-record").innerHTML = '<div><strong>'+wins+'</strong><span>WINS</span></div><div><strong>'+losses+'</strong><span>LOSSES</span></div><div><strong>'+draws+'</strong><span>DRAWS</span></div>';
     $("#profile-history").innerHTML = items.length ? items.map(x => '<details class="history-item"><summary><b>'+safe(x.opponentName || "Opponent")+'</b> · '+safe(x.outcome)+'<small>'+safe(new Date(x.completedAt || Date.now()).toLocaleDateString())+' · '+safe(x.totalRounds || 0)+' rounds · '+safe(x.myAttempts || 0)+' vs '+safe(x.opponentAttempts || 0)+' attempts</small></summary><p>'+safe(x.summary || "Match summary")+'</p></details>').join("") : '<p class="empty">No completed matches yet. Your results will appear here.</p>';
   } catch (error) {
     $("#profile-history").innerHTML = '<p class="empty">Match history is not available yet. '+safe(error.message)+'</p>';
   }
 };
 loadMatchHistory();
}
function settingsScreen() {
 stopPolling();
 shell('<main class="subpage"><div class="subpage-head"><button id="settings-back" class="small-btn">← Back</button><span class="section-kicker">PREFERENCES</span></div><section class="panel settings-panel"><div class="section-kicker">APP EXPERIENCE</div><h1 class="settings-title">Settings</h1><div class="setting-row"><div><b>Motion effects</b><small>Use subtle transitions and animations.</small></div><label class="switch"><input id="motion-toggle" type="checkbox"><span></span></label></div><div class="setting-row"><div><b>Timer sound</b><small>Tick sound in the last 5 seconds, louder near timeout.</small></div><label class="switch"><input id="timer-sound-toggle" type="checkbox"><span></span></label></div><div class="setting-row"><div><b>Profile photo</b><small id="photo-setting-note"></small></div><span class="setting-value">OPTIONAL</span></div><div class="setting-row"><div><b>Game rules</b><small>1 vs 1 · numbers 1–100 · Higher / Lower clues · turn-based play.</small></div><span class="setting-value">FIXED</span></div><button id="settings-done" class="primary profile-save">Done <b>→</b></button></section></main>');
 $("#settings-back").onclick = home; $("#settings-done").onclick = home; $("#motion-toggle").checked = settings.motion !== false; $("#timer-sound-toggle").checked = settings.timerSound !== false; $("#timer-sound-toggle").onchange = e => { settings.timerSound=e.target.checked; localStorage.setItem(SETTINGS_KEY,JSON.stringify(settings)); }; $("#photo-setting-note").textContent = selectedAvatar ? "A photo is saved on this device." : "No photo selected."; $("#motion-toggle").onchange = e => { settings.motion=e.target.checked; localStorage.setItem(SETTINGS_KEY,JSON.stringify(settings)); document.documentElement.classList.toggle("reduce-motion",!settings.motion); };
}
async function enterRoom(id) {
  room = id;
  lastRoomRenderKey = null;
  history.replaceState({}, "", `${location.pathname}?room=${id}`);
  shell(`
    <main class="game">
      <div class="game-head"><div><div class="eyebrow"><span></span> PRIVATE MATCH</div><h1>THE <em>ARENA</em></h1><p class="room-code-label">ROOM CODE <strong>${id}</strong></p></div><button id="leave" class="small-btn">← Home</button></div>
      <section class="panel room-panel">
        <div class="share-row"><div><small>YOUR BATTLE LOBBY</small><strong>Invite your opponent</strong></div><button id="share" class="copy-btn">Share invite ↗</button></div>
        <div id="players" class="players"></div>
        <div id="status" class="status">Loading match…</div>
        <div id="play-area"></div>
        <section class="activity"><button id="activity-toggle" class="activity-toggle" type="button" aria-expanded="false"><span><b>Match activity</b><small>Full guess history</small></span><strong>Show history ↓</strong></button><div id="history" hidden></div></section><section class="chat-panel"><div class="chat-heading"><h3>Live chat</h3><small>ROOM MESSAGES</small></div><div id="chat-messages" class="chat-messages"><p class="empty">Loading chat…</p></div><form id="chat-form" class="chat-form"><input id="chat-input" type="text" maxlength="300" placeholder="Message your opponent…" autocomplete="off"><button id="send-chat" class="primary" type="submit">Send</button></form></section>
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
    const roomAtRequest = room;
    const data = await api("room", { roomId: roomAtRequest }, "GET");
    if (!room || room !== roomAtRequest || !$("#players") || !$("#status") || !$("#play-area") || !$("#history")) return;
    const players = data.players || [];
    $("#players").innerHTML = players.map((p, i) => `
      <div class="player-card"><div class="player-identity">${p.avatar ? `<img class="player-avatar" src="${safe(p.avatar)}" alt="">` : `<div class="player-avatar initials">${safe((p.name || "P").slice(0,1).toUpperCase())}</div>`}<div><span>PLAYER ${i + 1}</span><strong>${safe(p.name)}</strong></div></div><small>${p.ready ? "SECRET LOCKED" : "WAITING"}</small></div>
    `).join("") + (players.length < 2 ? `<div class="player-card waiting"><div class="player-identity"><div class="player-avatar initials">?</div><div><span>PLAYER 2</span><strong>Waiting…</strong></div></div><small>NOT CONNECTED</small></div>` : "");
    const status = data.state === "waiting" ? (data.players.length === 2 ? "Both players are here. The room creator can start." : "Waiting for player 2 to join…") :
      data.state === "choosing" ? "Both players must lock a secret number." :
      data.state === "playing" ? (data.myTurn ? "Your turn. Make a guess!" : "Opponent's turn. Stay sharp…") :
      `Match finished · ${data.winnerName || "Game over"}`;
    $("#status").textContent = status;
    let controls = "";
    if (data.state === "waiting" && data.players.length === 2 && data.isCreator) {
      controls = `<div class="game-action"><small>READY TO PLAY</small><h2>Both players joined</h2><p>Start the match when both players are ready.</p><button id="start-match" class="primary">Start match →</button></div>`;
    } else if (data.state === "waiting" && data.players.length === 2) {
      controls = `<div class="waiting-note">Both players are here. Waiting for the room creator to start the match…</div>`;
    } else if (data.state === "choosing" && !data.meReady) {
      controls = `<div class="game-action"><small>01 · SECRET NUMBER</small><h2>Lock your number</h2><p>Pick a number from 1 to 100. Your opponent cannot see it.</p><input id="secret-number" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" autocomplete="off" placeholder="1–100"><button id="lock-secret" class="primary">Lock my number</button></div>`;
    } else if (data.state === "choosing" && data.meReady) {
      controls = `<div class="waiting-note">✓ Your secret is locked. Waiting for your opponent…</div>`;
    } else if (data.state === "playing" && data.myTurn) {
      controls = `<div class="game-action"><small>02 · YOUR TURN</small><h2>Make your move</h2><p>Enter your guess. The hint will tell you higher or lower.</p><input id="guess-number" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" autocomplete="off" placeholder="Your guess"><button id="submit-guess" class="primary">Submit guess</button></div>`;
    } else if (data.state === "playing") {
      controls = `<div class="waiting-note">Opponent is thinking. Your turn will appear here.</div>`;
    } else if (data.state === "round-complete") {
      controls = `<div class="result round-result"><div class="section-kicker">ROUND ${data.currentRound} COMPLETE</div><h2>ROUND FINISHED</h2><p>${data.currentRound} of ${data.totalRounds} total rounds completed.</p><button id="view-summary" class="outline summary-toggle" type="button">View round summary <b>⌄</b></button><div id="round-summary" class="round-summary" hidden></div>${data.isCreator ? `<button id="next-round" class="primary">${data.currentRound >= data.totalRounds ? "Finish match" : "Next round"} →</button>` : `<div class="waiting-note">Waiting for the room creator to continue…</div>`}</div>`;
    } else if (data.state === "finished") {
      controls = `<div class="result"><div class="result-orbit"><div class="trophy">${data.youWon ? "🏆" : "✦"}</div></div><div class="section-kicker">BATTLE COMPLETE</div><h2 class="winner-name">${data.finalResult?.isDraw ? "IT’S A DRAW" : safe(data.winnerName || (data.youWon ? "YOU WIN" : "MATCH FINISHED"))}</h2><p>${data.finalResult?.isDraw ? "The match ended in a draw." : `<b>${safe(data.winnerName)}</b> won with fewer valid guesses.`}</p><div class="result-stats"><div><strong>${data.finalResult?.totals?.find(x => x.playerId === data.players?.[0]?.id)?.attempts ?? 0}</strong><span>${safe(data.players?.[0]?.name || "PLAYER 1")} ATTEMPTS</span></div><div><strong>${data.finalResult?.totals?.find(x => x.playerId === data.players?.[1]?.id)?.attempts ?? 0}</strong><span>${safe(data.players?.[1]?.name || "PLAYER 2")} ATTEMPTS</span></div></div><button id="back-home" class="primary">Return to home <b>→</b></button></div>`;
    }
    const liveAttempts = data.game?.attempts || [];
    const latestAttempt = liveAttempts[liveAttempts.length - 1];
    const feedback = latestAttempt ? '<div class="guess-feedback"><strong>' + (latestAttempt.result === "HIGHER" ? "TOO LOW ↑" : latestAttempt.result === "LOWER" ? "TOO HIGH ↓" : latestAttempt.result === "CORRECT" ? "CORRECT! 🎯" : "") + '</strong><span>GUESS: ' + safe(latestAttempt.number) + '</span></div>' : "";
    const secret = data.game?.secretNumber != null ? '<div class="secret-card"><span>YOUR SECRET NUMBER</span><strong>' + safe(data.game.secretNumber) + '</strong></div>' : "";
    const guesses = '<section class="round-attempts"><h3>CURRENT ROUND GUESSES</h3><div class="attempt-list">' + (liveAttempts.map((a,i)=>'<span>' + (i+1) + '. ' + safe(a.number) + '</span>').join("") || "No guesses yet") + '</div></section>';
    if (data.state === "playing" && data.game?.deadline) {
      controls = '<div class="turn-clock"><span>TIME LEFT</span><strong id="turn-timer">00:30</strong><small>Last 5 seconds: faster warning beeps</small></div>' + secret + feedback + guesses + controls;
    } else if (data.state === "choosing") { controls = secret + guesses + controls; }
    else if (data.state === "round-complete") { controls = guesses + controls; }
    const playArea = $("#play-area");
    if (playArea && playArea.dataset.rendered !== controls) {
      const focused = playArea.contains(document.activeElement) ? document.activeElement : null;
      const focusedId = focused?.id;
      const focusedValue = focused?.value;
      const selectionStart = focused?.selectionStart;
      const selectionEnd = focused?.selectionEnd;
      playArea.innerHTML = controls;
      playArea.dataset.rendered = controls;
      if (focusedId) {
        const restored = document.getElementById(focusedId);
        if (restored) {
          restored.value = focusedValue ?? "";
          restored.focus({ preventScroll: true });
          try { if (selectionStart != null) restored.setSelectionRange(selectionStart, selectionEnd); } catch {}
        }
      }
    }
    if ($("#view-summary")) $("#view-summary").onclick = () => {
      const panel = $("#round-summary");
      if (!panel) return;
      const opening = panel.hidden;
      if (opening) {
        const counts = (data.history || []).reduce((acc, item) => {
          acc[item.playerName] = (acc[item.playerName] || 0) + 1;
          return acc;
        }, {});
        panel.innerHTML = '<div class="summary-players">' + (data.players || []).map((p, i) =>
          '<div class="summary-player"><small>PLAYER ' + (i + 1) + '</small><b>' + safe(p.name) + '</b><strong>' + (counts[p.name] || 0) + '</strong><span>VALID GUESSES</span></div>'
        ).join("") + '</div><p>Fewer valid guesses across the full match wins.</p>';
      }
      panel.hidden = !opening;
      $("#view-summary").innerHTML = opening ? 'Hide round summary <b>⌃</b>' : 'View round summary <b>⌄</b>';
    };
    if (data.state === "playing" && data.game?.deadline) startTurnCountdown(data.game.deadline);
    else if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; lastBeepSecond = null; activeDeadline = null; }
    const activityToggle = $("#activity-toggle");
    const activityHistory = $("#history");
    if (activityToggle && activityHistory && !activityToggle.dataset.bound) {
      activityToggle.dataset.bound = "1";
      activityToggle.onclick = () => {
        activityHistory.hidden = !activityHistory.hidden;
        activityToggle.setAttribute("aria-expanded", String(!activityHistory.hidden));
        activityToggle.querySelector("strong").textContent = activityHistory.hidden ? "Show history ↓" : "Hide history ↑";
      };
    }
    if ($("#history")) $("#history").innerHTML = (data.history || []).slice().reverse().map((item) =>
      `<div class="history-item"><span>${safe(item.playerName)} guessed <b>${item.number}</b></span><strong>${safe(item.hint)}</strong></div>`
    ).join("") || `<p class="empty">No guesses yet. The battle is about to begin.</p>`;
    const chatMessages = $("#chat-messages");
    if (chatMessages) {
      const chat = data.chat || [];
      const chatHtml = chat.map(item => '<div class="chat-message"><b>' + safe(item.name || "Player") + '</b><span>' + safe(item.message || "") + '</span></div>').join("") || '<p class="empty">No messages yet. Say hello!</p>';
      if (chatMessages.dataset.rendered !== chatHtml) {
        const wasAtBottom = chatMessages.scrollHeight - chatMessages.scrollTop - chatMessages.clientHeight < 32;
        chatMessages.innerHTML = chatHtml;
        chatMessages.dataset.rendered = chatHtml;
        if (wasAtBottom) chatMessages.scrollTop = chatMessages.scrollHeight;
      }
    }
    const chatForm = $("#chat-form");
    if (chatForm && !chatForm.dataset.bound) {
      chatForm.dataset.bound = "1";
      chatForm.onsubmit = async event => {
        event.preventDefault();
        const field = $("#chat-input");
        const message = (field?.value || "").trim();
        if (!message) return;
        const send = $("#send-chat"); if (send) send.disabled = true;
        try { await api("chat", { roomId: room, message }); if (field) field.value = ""; await refreshRoom(); }
        catch (error) { showMessage(error.message); }
        finally { if ($("#send-chat")) $("#send-chat").disabled = false; }
      };
    }
    if ($("#start-match")) $("#start-match").onclick = async () => { try { await api("start", { roomId: room }); await refreshRoom(); } catch (error) { showMessage(error.message); } };
    if ($("#next-round")) $("#next-round").onclick = async () => { try { await api("next-round", { roomId: room }); await refreshRoom(); } catch (error) { showMessage(error.message); } };
    if ($("#lock-secret")) $("#lock-secret").onclick = async () => {
      unlockGameAudio();
      try {
        const rawNumber = ($("#secret-number")?.value || "").trim(); const number = Number(rawNumber); if (!/^[0-9]{1,3}$/.test(rawNumber) || number < 1 || number > 100) throw new Error("Enter a number from 1 to 100.");
        await api("secret", { roomId: room, number });
        await refreshRoom();
      } catch (error) { showMessage(error.message); }
    };
    if ($("#submit-guess")) $("#submit-guess").onclick = async () => {
      const submitButton = $("#submit-guess");
      if (submitButton.disabled) return;
      submitButton.disabled = true;
      submitButton.textContent = "Submitting…";
      unlockGameAudio();
      try {
        const rawNumber = ($("#guess-number")?.value || "").trim(); const number = Number(rawNumber); if (!/^[0-9]{1,3}$/.test(rawNumber) || number < 1 || number > 100) throw new Error("Enter a number from 1 to 100.");
        const result = await api("guess", { roomId: room, number });
        showMessage(result.hint);
        await refreshRoom();
      } catch (error) { showMessage(error.message); if ($("#submit-guess")) { $("#submit-guess").disabled = false; $("#submit-guess").textContent = "Submit guess"; } }
    };
    if ($("#back-home")) $("#back-home").onclick = home;
  } catch (error) {
    showMessage(error.message);
  }
}
watchAuth((user) => {
  currentUser = user || null;
  selectedAvatar = avatarStorageKey() ? (localStorage.getItem(avatarStorageKey()) || "") : "";
  if (user) {
    const invite = new URLSearchParams(location.search).get("room");
    if (invite) {
      enterRoom(invite.toUpperCase());
    } else {
      home();
    }
  } else {
    loginScreen();
  }
});