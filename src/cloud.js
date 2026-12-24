// ============================================================================
// Cloud Save & Daily Leaderboard Client (talks to /pixelfx/api/ on cyagent.bond)
// Supports:
//   - Automatic zero-friction Guest Profile + 6-char Sync Code
//   - Optional Username/Password Binding & Login
//   - 6-char Sync Code Cross-Device Pull
//   - Debounced Cloud Save + Mid-Run Checkpoint Sync
//   - Daily Challenge Global Leaderboard
// ============================================================================

const AUTH_KEY = "elemental_roguelike_cloud_auth_v1";
const API_BASE = `${import.meta.env.BASE_URL || "/pixelfx/"}api`;

export function loadCloudAuth() {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (!p || !p.token) return null;
    return p;
  } catch {
    return null;
  }
}

export function saveCloudAuth(auth) {
  try {
    if (!auth) localStorage.removeItem(AUTH_KEY);
    else localStorage.setItem(AUTH_KEY, JSON.stringify(auth));
  } catch {
    // Ignore
  }
}

async function apiReq(path, { method = "GET", body = null, token = null } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers["X-Token"] = token;
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `请求失败 (${res.status})`);
  }
  return data;
}

export const cloud = {
  auth: loadCloudAuth(),
  status: "idle", // idle | syncing | synced | offline
  lastSyncAt: 0,
  _pushTimer: null,

  async init(localSave) {
    this.status = "syncing";
    try {
      if (this.auth?.token) {
        const res = await apiReq("/save", { token: this.auth.token });
        this.auth = { token: res.token, syncCode: res.syncCode, username: res.username || null };
        saveCloudAuth(this.auth);
        this.status = "synced";
        this.lastSyncAt = Date.now();
        return { ok: true, profile: res };
      }
      const res = await apiReq("/guest", { method: "POST", body: { save: localSave } });
      this.auth = { token: res.token, syncCode: res.syncCode, username: null };
      saveCloudAuth(this.auth);
      this.status = "synced";
      this.lastSyncAt = Date.now();
      return { ok: true, profile: res };
    } catch {
      this.status = "offline";
      return { ok: false, profile: null };
    }
  },

  async register(username, password, localSave) {
    const res = await apiReq("/register", {
      method: "POST",
      token: this.auth?.token || null,
      body: { username, password, save: localSave },
    });
    this.auth = { token: res.token, syncCode: res.syncCode, username: res.username };
    saveCloudAuth(this.auth);
    this.status = "synced";
    this.lastSyncAt = Date.now();
    return res;
  },

  async login(username, password) {
    const res = await apiReq("/login", {
      method: "POST",
      body: { username, password },
    });
    this.auth = { token: res.token, syncCode: res.syncCode, username: res.username };
    saveCloudAuth(this.auth);
    this.status = "synced";
    this.lastSyncAt = Date.now();
    return res;
  },

  async pullBySyncCode(syncCode) {
    const res = await apiReq("/sync-code", {
      method: "POST",
      body: { syncCode },
    });
    this.auth = { token: res.token, syncCode: res.syncCode, username: res.username || null };
    saveCloudAuth(this.auth);
    this.status = "synced";
    this.lastSyncAt = Date.now();
    return res;
  },

  schedulePush(saveObj, checkpoint = undefined) {
    if (!this.auth?.token) return;
    clearTimeout(this._pushTimer);
    this._pushTimer = setTimeout(() => {
      this.pushNow(saveObj, checkpoint);
    }, 900);
  },

  async pushNow(saveObj, checkpoint = undefined) {
    if (!this.auth?.token) return false;
    this.status = "syncing";
    try {
      const payload = { save: saveObj };
      if (checkpoint !== undefined) payload.checkpoint = checkpoint;
      await apiReq("/save", { method: "POST", token: this.auth.token, body: payload });
      this.status = "synced";
      this.lastSyncAt = Date.now();
      return true;
    } catch {
      this.status = "offline";
      return false;
    }
  },

  async getLeaderboard(date) {
    const q = date ? `?date=${encodeURIComponent(date)}` : "";
    return apiReq(`/leaderboard${q}`);
  },

  async submitLeaderboard(entry) {
    return apiReq("/leaderboard", {
      method: "POST",
      token: this.auth?.token || null,
      body: entry,
    });
  },
};
