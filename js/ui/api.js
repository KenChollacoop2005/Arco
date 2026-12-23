import { API_BASE, API_DEV_HOSTS, API_TIMEOUT_MS, SESSION_STORE_KEY, PUZZLE_BASE_HEADER } from '../config.js';

// Dev server for local pages, the Worker everywhere else
export const apiBase = (host = location.hostname) => (API_DEV_HOSTS.includes(host) ? API_BASE.dev : API_BASE.production);

// Daily files beside this local page, for the dev Worker to read
export const localPuzzleBase = (href = location.href) => new URL('puzzles/', href).href;

// Accounts server client; the session token stays in this browser only
export function createApi(storage, base = apiBase(), puzzleBase = base === API_BASE.dev ? localPuzzleBase() : null) {
  const listeners = [];
  const recoveryListeners = [];
  const read = () => {
    try {
      const stored = JSON.parse(storage.getItem(SESSION_STORE_KEY));
      return stored && typeof stored.token === 'string' && stored.expires > Date.now() && stored.user ? stored : null;
    } catch {
      return null;
    }
  };
  let session = read();
  const write = (next) => {
    session = next;
    try {
      if (next) storage.setItem(SESSION_STORE_KEY, JSON.stringify(next));
      else storage.removeItem(SESSION_STORE_KEY);
    } catch {
      // storage blocked: the session lasts this page only
    }
    for (const listener of listeners) listener(session ? session.user : null);
  };

  // JSON request; network trouble comes back as error offline
  async function request(method, path, body, extra = {}) {
    const headers = { 'Content-Type': 'application/json', ...extra };
    if (session) headers.Authorization = `Bearer ${session.token}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
    try {
      const response = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: controller.signal });
      const data = await response.json().catch(() => null);
      if (response.status === 401 && session && data && data.error === 'signed-out') write(null);
      // A gateway error page instead of the Worker counts as the server being down
      const error = response.ok ? null : data && data.error ? data.error : response.status >= 500 && !data ? 'offline' : 'server';
      return { ok: response.ok, status: response.status, data: data || {}, error };
    } catch {
      return { ok: false, status: 0, data: {}, error: 'offline' };
    } finally {
      clearTimeout(timer);
    }
  }

  // Signed in; an account with no recovery code hands its ticket to the listeners
  const signedIn = (result) => {
    if (!result.ok) return result;
    write({ token: result.data.token, expires: result.data.expires, user: result.data.user });
    if (result.data.recoveryTicket) for (const listener of recoveryListeners) listener(result.data.recoveryTicket);
    return result;
  };

  const enter = async (path, username, password) => signedIn(await request('POST', path, { username, password }));

  // New recovery code for a ticket
  const makeRecovery = async (ticket) => {
    const result = await request('POST', '/account/recovery', { ticket });
    if (result.ok && session) write({ ...session, user: { ...session.user, hasRecovery: true } });
    return result;
  };

  return {
    user: () => (session ? session.user : null),
    onChange: (listener) => listeners.push(listener),
    onRecoveryTicket: (listener) => recoveryListeners.push(listener),
    makeRecovery,
    // Settings: the password buys a ticket, then a new code replaces the old one
    async newRecovery(password) {
      const checked = await request('POST', '/account/password/check', { password });
      if (!checked.ok) return checked;
      return makeRecovery(checked.data.ticket);
    },
    // Forgot password: code check, then new password
    async recover(username, code, password) {
      const checked = await request('POST', '/recover/check', { username, code });
      if (!checked.ok) return checked;
      return signedIn(await request('POST', '/recover', { username, ticket: checked.data.ticket, password }));
    },
    signUp: (username, password) => enter('/signup', username, password),
    signIn: (username, password) => enter('/signin', username, password),
    async signOut() {
      if (session) await request('POST', '/signout');
      write(null);
    },
    async deleteAccount(password) {
      const result = await request('POST', '/account/delete', { password });
      if (result.ok) write(null);
      return result;
    },
    // Fresh user row; a dead token signs out
    async refresh() {
      if (!session) return null;
      const result = await request('GET', '/me');
      if (result.ok) write({ ...session, user: result.data.user });
      return session ? session.user : null;
    },
    // Once a day; the user row comes back renamed
    async changeUsername(username) {
      const result = await request('POST', '/account/username', { username });
      if (result.ok && session) write({ ...session, user: result.data.user });
      return result;
    },
    // Two steps, one password hash each: check the current one, then set the new one
    async changePassword(password, next) {
      const checked = await request('POST', '/account/password/check', { password });
      if (!checked.ok) return checked;
      return request('POST', '/account/password', { ticket: checked.data.ticket, next });
    },
    // A local page tells the dev Worker where its daily files are
    submit: (entry) => request('POST', '/submit', entry, puzzleBase ? { [PUZZLE_BASE_HEADER]: puzzleBase } : {}),
    // Today's board one page at a time; scope friends keeps you and your list
    leaderboard: (puzzleId, { offset = 0, scope = null } = {}) => request('GET', `/leaderboard?${puzzleId ? `puzzle=${encodeURIComponent(puzzleId)}&` : ''}offset=${offset}${scope ? `&scope=${scope}` : ''}`),
    profile: (playerId) => request('GET', `/profile?id=${encodeURIComponent(playerId)}`),
    board: (kind, { offset = 0 } = {}) => request('GET', `/boards?kind=${encodeURIComponent(kind)}&offset=${offset}`),
    friends: () => request('GET', '/friends'),
    addFriend: (playerId) => request('POST', '/friends/add', { id: playerId }),
    removeFriend: (playerId) => request('POST', '/friends/remove', { id: playerId }),
    setShowcase: (badges) => request('POST', '/account/showcase', { badges }),
    // Saved resident or null; the session copy updates every avatar
    async setAvatar(avatar) {
      const result = await request('POST', '/account/avatar', { avatar });
      if (result.ok && session) write({ ...session, user: { ...session.user, avatar: result.data.avatar } });
      return result;
    },
    readSync: () => request('GET', '/sync'),
    // Bug report or idea; the session goes along when there is one
    sendFeedback: (entry) => request('POST', '/feedback', entry),
    // How to play seen; the account keeps it for every device
    async markTutorial() {
      const result = await request('POST', '/account/tutorial', {});
      if (result.ok && session) write({ ...session, user: result.data.user });
      return result;
    },
    // Game settings kept on the account, such as on-screen controls
    async saveSettings(settings) {
      const result = await request('POST', '/account/settings', { settings });
      if (result.ok && session) write({ ...session, user: result.data.user });
      return result;
    },
    // The player's signature, picked once
    async saveSignature(signature) {
      const result = await request('POST', '/account/signature', { signature });
      if (result.ok && session) write({ ...session, user: result.data.user });
      return result;
    },
    writeSync: (lists) => request('POST', '/sync', lists),
    // Owned items, rewards and Deliveries: the server rolls and stores; this only asks and shows
    owned: () => request('GET', '/owned'),
    reward: (date = null) => request('GET', `/rewards${date ? `?date=${encodeURIComponent(date)}` : ''}`),
    pickReward: (date, choice) => request('POST', '/rewards/pick', { date, choice }),
    openDelivery: (id) => request('POST', '/deliveries/open', { id }),
    // The Arcology: read (made on the first visit), save the draft, file plans, help seen
    arcology: () => request('GET', '/arcology'),
    saveArcologyDraft: (plan) => request('POST', '/arcology/draft', { plan }),
    claimCrop: (plan, pid, index) => request('POST', '/arcology/claim', { plan, pid, index }),
    fileArcology: (plan, facts, working = []) => request('POST', '/arcology/file', { plan, facts, working }),
    arcologySeen: () => request('POST', '/arcology/seen', {}),
  };
}
