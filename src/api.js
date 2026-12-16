import { auth, ensureFirebaseUser } from "../firebase.js";
const PLAYER_KEY = "mistrader-number-battle-player-v1";
const API_BASE = "https://round-haze-ca07mistrader-auth-game.miskat5807.workers.dev";

async function authHeaders() {
  const user = await ensureFirebaseUser();
  const token = await user.getIdToken();
  return { "content-type": "application/json", "Authorization": `Bearer ${token}` };
}
function savedPlayerId(code) {
  try { return JSON.parse(localStorage.getItem(PLAYER_KEY) || "{}")[code] || ""; } catch { return ""; }
}
function savePlayerId(code, id) {
  let map = {};
  try { map = JSON.parse(localStorage.getItem(PLAYER_KEY) || "{}"); } catch {}
  map[code] = id;
  localStorage.setItem(PLAYER_KEY, JSON.stringify(map));
}
async function request(path, method = "GET", body) {
  const headers = await authHeaders();
  const response = await fetch(new URL(path, API_BASE), {
    method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.success === false) {
    throw new Error(result.message || result.error || `Request failed (${response.status})`);
  }
  return result;
}
function normalize(raw, code, playerId) {
  const players = raw.players || [];
  const me = players.find(p => p.id === playerId);
  const game = raw.game || {};
  let state = raw.status === "waiting" ? "waiting" : raw.status === "finished" ? "finished" : "playing";
  let myTurn = false, meReady = false;
  if (raw.status === "playing") {
    if (game.completed) state = "round-complete";
    else if (!game.secretLocked) {
      state = "choosing";
      meReady = game.setterId !== playerId;
    } else {
      myTurn = game.guesserId === playerId;
    }
  }
  const history = (raw.history || []).flatMap(round =>
    (round.attempts || []).filter(a => a.number != null).map(a => ({
      playerName: players.find(p => p.id === round.guesserId)?.name || "Player",
      number: a.number,
      hint: a.result === "CORRECT" ? "Correct! 🎯" : a.result === "HIGHER" ? "Higher ↑" : "Lower ↓",
      round: round.round
    }))
  );
  const winnerId = raw.finalResult?.winnerId || game.winnerId;
  return {
    roomId: code, state, players: players.map(p => ({ id: p.id, name: p.name, avatar: p.avatar || "", ready: p.id === game.setterId ? !!game.secretLocked : true })),
    history, chat: Array.isArray(raw.chat) ? raw.chat : [], myTurn, meReady, youWon: winnerId === playerId,
    winnerName: players.find(p => p.id === winnerId)?.name || "",
    isCreator: raw.creatorId === playerId, roundsPerPlayer: raw.roundsPerPlayer || raw.rounds,
    currentRound: raw.currentRound, totalRounds: raw.totalRounds,
    game, finalResult: raw.finalResult
  };
}
export async function api(action, data = {}, method = "POST") {
  if (action === "create") {
    const result = await request("/api/rooms", "POST", { name: data.name, rounds: data.rounds || 2, avatar: data.avatar || "" });
    const code = result.code || result.roomCode || result.roomId || result.room?.code || result.room?.roomCode || result.room?.id;
    if (!code) throw new Error("Room create response did not include a room code. Check the Worker API response.");
    const playerId = result.playerId || result.uid || result.userId || result.player?.id || result.user?.uid;
    if (!playerId) throw new Error("Room created, but player session ID is missing from the Worker response.");
    savePlayerId(code, playerId);
    return { roomId: code };
  }
  if (action === "join") {
    const code = String(data.roomId || "").toUpperCase();
    const result = await request(`/api/rooms/${encodeURIComponent(code)}/join`, "POST", { name: data.name, avatar: data.avatar || "" });
    const playerId = result.playerId || result.uid || result.userId || result.player?.id || result.user?.uid;
    if (!playerId) throw new Error("Joined room, but player session ID is missing from the Worker response.");
    savePlayerId(code, playerId);
    return { roomId: code };
  }
  if (action === "history") {
    const result = await request("/api/history", "GET");
    return { history: Array.isArray(result.history) ? result.history : [] };
  }
  if (action === "match") throw new Error("Random matchmaking is not available on the connected legacy server yet. Use a room code.");
  const code = data.roomId || "";
  const playerId = savedPlayerId(code);
  if (!playerId) throw new Error("Player session not found on this device. Join the room again.");
  if (action === "room") {
    const result = await request(`/api/rooms/${encodeURIComponent(code)}`);
    return normalize(result.room, code, playerId);
  }
  const routes = { start: "start", secret: "lock", guess: "guess", "next-round": "next-round", chat: "chat" };
  if (!routes[action]) throw new Error("Unknown game action.");
  const result = await request(`/api/rooms/${encodeURIComponent(code)}/${routes[action]}`, "POST", data);
  return result.room ? normalize(result.room, code, playerId) : result;
}
