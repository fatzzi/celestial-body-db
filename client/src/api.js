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
export async function api(method, path, body) {
  const session = getSession();
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(session ? { Authorization: `Bearer ${session.token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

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

export const get = (p) => api('GET', p);
export const post = (p, b) => api('POST', p, b ?? {});
export const put = (p, b) => api('PUT', p, b ?? {});
export const patch = (p, b) => api('PATCH', p, b ?? {});
export const del = (p) => api('DELETE', p);
