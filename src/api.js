const PLAYER_KEY = "mistrader-number-battle-player-v1";
const API_BASE = "https://patient-lab-ed04mistradergamev2.miskat5807.workers.dev";

function playerToken() {
  let token = localStorage.getItem(PLAYER_KEY);
  if (!token) {
    token = crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
    localStorage.setItem(PLAYER_KEY, token);
  }
  return token;
}

export async function api(action, data = {}, method = "POST") {
  const url = new URL(`/api/${action}`, API_BASE);
  const options = {
    method,
    headers: {
      "content-type": "application/json",
      "x-player-token": playerToken()
    }
  };
  if (method === "GET") {
    for (const [key, value] of Object.entries(data)) {
      url.searchParams.set(key, String(value));
    }
  } else {
    options.body = JSON.stringify(data);
  }
  const response = await fetch(url, options);
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
  return result;
}