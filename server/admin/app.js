'use strict';
const $ = s => document.querySelector(s);
const view = $('#view'), login = $('#login'), dialog = $('dialog');
let page = 'Overview', generation = 0, chart, selected, search = '', closed = false;
const date = d => d ? new Date(d).toLocaleString() : 'Unknown';
function add(parent, tag, text, cls) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (cls) el.className = cls;
  parent.append(el);
  return el;
}
function button(parent, label, fn, cls) {
  const b = add(parent, 'button', label, cls);
  b.type = 'button';
  b.onclick = fn;
  return b;
}
function palette(dark) {
  document.documentElement.classList.toggle('dark', dark);
  const theme = $('#theme');
  theme.title = dark ? 'Light mode' : 'Dark mode';
  theme.setAttribute('aria-label', theme.title);
  theme.replaceChildren();
  icon(theme, dark ? 'sun' : 'moon');
  if (chart) drawSeries();
}
palette(localStorage.mode ? localStorage.mode === 'dark' : true);
$('#theme').onclick = () => {
  const dark = !document.documentElement.classList.contains('dark');
  localStorage.mode = dark ? 'dark' : 'light';
  palette(dark);
};
const mobileOwner = location.pathname.startsWith('/owner/');
let accountToken = '', ownerSession = '', expiry;
function stage(account) {
  for (const [panel, hidden] of [[$('#account'), !account], [$('#factors'), account]]) {
    panel.hidden = hidden;
    for (const input of panel.querySelectorAll('input')) input.disabled = hidden;
  }
  $('#login h1').textContent = account ? 'Chatly sign in' : 'Admin verification';
}
stage(mobileOwner);
function access(ok) {
  login.hidden = ok;
  $('main').hidden = $('#exit').hidden = !ok;
  if (!ok) {
    accountToken = ownerSession = '';
    clearTimeout(expiry);
    stage(mobileOwner);
    generation++;
    clearChart();
    view.replaceChildren();
    dialog.close();
    login.reset();
    search = '';
  }
}
async function api(path, body) {
  const headers = { 'Content-Type': 'application/json', 'X-Chatly': 'admin' };
  if (mobileOwner) {
    headers.Authorization = 'Bearer ' + accountToken;
    if (ownerSession) headers['X-Owner-Session'] = ownerSession;
  }
  const r = await fetch((mobileOwner ? '/api/owner/' : '/admin/') + path, {
    method: body ? 'POST' : 'GET', headers, body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 401 || r.status === 403) {
    access(false);
    throw Error(path === 'login' ? 'Check your password and use a fresh code.' : 'Sign in to continue.');
  }
  if (!r.ok) throw Error(r.status === 429 ? 'Too many attempts. Try again in 15 minutes.' :
    r.status === 404 ? 'Account or report unavailable.' : 'Could not complete the request. Refresh and check the result.');
  return r.json();
}
function failure(e) { $('#error').textContent = e.message; }
login.onsubmit = async e => {
  e.preventDefault();
  try {
    $('#error').textContent = '';
    const fields = Object.fromEntries(new FormData(login));
    login.reset();
    if (mobileOwner && !accountToken) {
      const response = await fetch('/api/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: fields.identifier, password: fields.accountPassword }),
      });
      if (response.status === 429) throw Error('Too many attempts. Try again in 15 minutes.');
      const result = await response.json();
      if (!response.ok || !result.user?.adminAvailable || !result.token) throw Error('Sign in with the verified owner account.');
      accountToken = result.token;
      stage(false);
      return;
    }
    const session = await api('login', fields);
    if (mobileOwner) {
      ownerSession = session.token;
      expiry = setTimeout(() => access(false), 3600000);
    }
    login.reset();
    render('Overview');
  } catch (err) { failure(err); }
};
$('#exit').onclick = async () => {
  try { await api('logout', {}); access(false); } catch (e) { failure(e); }
};
const statusOf = u => u.banned ? 'Banned' : Date.parse(u.suspendedUntil) > Date.now() ?
  'Suspended until ' + date(u.suspendedUntil) : u.online ? 'Online' : 'Offline';
function inspect(parent, id) {
  button(parent, 'View account', () => render('Accounts', id));
}
