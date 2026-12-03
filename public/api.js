// Shared browser helpers: identity ("sign in as"), API calls, polling, rendering.
// Identity lives in sessionStorage, so each browser tab can be a different user.

export const currentUserId = () => sessionStorage.getItem('userId');

export async function api(method, path, body) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-User-Id': currentUserId() ?? '' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
}

export const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

let toastTimer;
export function toast(msg, isError = false) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.className = `show${isError ? ' error' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.className = ''), isError ? 4000 : 2200);
}

/** Runs an action, shows errors as a toast, then calls `after` (usually a refresh). */
export async function act(fn, after, okMsg) {
  try {
    const out = await fn();
    if (okMsg) toast(typeof okMsg === 'function' ? okMsg(out) : okMsg);
    if (after) await after(out);
    return out;
  } catch (e) {
    toast(e.message, true);
    return undefined;
  }
}

/** Calls fn now and every `ms` milliseconds (dashboard auto-refresh). */
export function poll(fn, ms = 3000) {
  fn();
  return setInterval(fn, ms);
}

/**
 * Replaces a region's HTML only when it changed and the user is not interacting with it,
 * so polling doesn't wipe a half-typed input or close an open <select>.
 */
const lastHtml = new WeakMap();
export function renderInto(el, html, { force = false } = {}) {
  if (typeof el === 'string') el = document.getElementById(el);
  if (!el) return;
  if (!force && lastHtml.get(el) === html) return;
  const active = document.activeElement;
  const editing = active && el.contains(active) && ['INPUT', 'SELECT', 'TEXTAREA'].includes(active.tagName);
  if (!force && editing) return;
  el.innerHTML = html;
  lastHtml.set(el, html);
}

/** Ensures someone is signed in (optionally of a given kind); otherwise go to the picker. */
export async function requireUser(kind) {
  const back = () => location.replace(`/?next=${encodeURIComponent(location.pathname + location.search)}`);
  if (!currentUserId()) return back();
  const me = await api('GET', '/me').catch(() => null);
  if (!me || (kind && me.kind !== kind)) return back();
  const who = document.getElementById('who');
  if (who) {
    who.innerHTML = `Signed in as <strong>${esc(me.displayName)}</strong> (${esc(me.role ?? 'Student')}) · <a href="/">switch user</a>`;
  }
  return me;
}

export const fmtTime = (iso) => (iso ? new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—');
export const minutesAgo = (iso) => (iso ? Math.max(0, Math.floor((Date.now() - new Date(iso)) / 60000)) : 0);
export const label = (s) => String(s ?? '').replace(/_/g, ' ').toLowerCase();
export const medal = (i) => ['🥇', '🥈', '🥉'][i] ?? `#${i + 1}`;

/** Delegated click handler: <button data-action="name" data-x="..."> -> handlers.name(dataset, el). */
export function onAction(root, handlers) {
  root.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-action]');
    if (!el || !root.contains(el) || el.tagName === 'FORM') return;
    const fn = handlers[el.dataset.action];
    if (fn) {
      ev.preventDefault();
      fn(el.dataset, el);
    }
  });
  root.addEventListener('submit', (ev) => {
    const form = ev.target.closest('form[data-action]');
    if (!form) return;
    const fn = handlers[form.dataset.action];
    if (fn) {
      ev.preventDefault();
      fn(Object.fromEntries(new FormData(form)), form);
    }
  });
}
