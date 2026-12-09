// =====================================================================
// Small wrapper around fetch() for talking to the Express API.
// * adds the login token to every request
// * every response carries the SQL the server ran; we pass it to the
//   SQL panel (see components/SqlPanel.jsx) through a tiny event bus
// =====================================================================

const TOKEN_KEY = 'celestial_token';
const USER_KEY = 'celestial_user';

export function getSession() {
  try {
    const user = JSON.parse(localStorage.getItem(USER_KEY));
    const token = localStorage.getItem(TOKEN_KEY);
    return token && user ? { token, user } : null;
  } catch {
    return null;
  }
}

export function saveSession({ token, user }) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

// ---- SQL event bus -------------------------------------------------
const listeners = new Set();
export function onSql(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function emitSql(entry) {
  listeners.forEach((fn) => fn(entry));
}

// ---- request -------------------------------------------------------
// opts.signal lets a page cancel a request it no longer needs (see
// useLoad in components/ui.jsx). Every request also gives up after 20 s,
// so a page shows an error instead of "Loading…" forever.
const TIMEOUT_MS = 20000;

function withTimeout(signal) {
  if (typeof AbortSignal.timeout !== 'function') return signal;
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  if (!signal) return timeout;
  return typeof AbortSignal.any === 'function' ? AbortSignal.any([signal, timeout]) : signal;
}

export async function api(method, path, body, opts = {}) {
  const session = getSession();
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      signal: withTimeout(opts.signal),
      headers: {
        'Content-Type': 'application/json',
        ...(session ? { Authorization: `Bearer ${session.token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;   // cancelled on purpose: callers ignore it
    throw new Error(
      err.name === 'TimeoutError'
        ? 'The server took too long to answer.'
        : 'Cannot reach the server. Is the API running?'
    );
  }

  let payload = {};
  try {
    payload = await res.json();
  } catch {
    /* empty body */
  }

  if (payload.sql && payload.sql.length) {
    emitSql({ method, path, ok: res.ok, error: payload.error, statements: payload.sql, at: new Date() });
  }

  if (res.status === 401 && session) {
    clearSession();
    window.location.href = '/login';
  }
  if (!res.ok) {
    const err = new Error(payload.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return payload.data;
}

export const get = (p, opts) => api('GET', p, undefined, opts);
export const post = (p, b) => api('POST', p, b ?? {});
export const put = (p, b) => api('PUT', p, b ?? {});
export const patch = (p, b) => api('PATCH', p, b ?? {});
export const del = (p) => api('DELETE', p);
