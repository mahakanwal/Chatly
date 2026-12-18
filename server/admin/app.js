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
  $('#theme').textContent = dark ? 'Light mode' : 'Dark mode';
  chart?.();
}
palette(localStorage.mode ? localStorage.mode === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);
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
    chart = null;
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
function overview(s) {
  const grid = add(view, 'div', null, 'grid');
  const joins = n => s.days.slice(-n).reduce((a, d) => a + d.joins, 0);
  for (const [label, n] of Object.entries({
    'Registered users': s.users, 'Online now': s.online, 'Open reports': s.reports,
    'New today': joins(1), 'New in 7 days': joins(7), 'New in 30 days': joins(30),
    Messages: s.messages, Images: s.images, 'Call attempts': s.calls,
  })) {
    const card = add(grid, 'article');
    add(card, 'p', label);
    add(card, 'strong', n.toLocaleString());
  }
  const box = add(view, 'article');
  add(box, 'h2', 'Activity over 30 days');
  add(box, 'p', 'Daily active senders and new accounts · UTC');
  const canvas = add(box, 'canvas');
  canvas.setAttribute('aria-label', 'Daily senders and signups. Expand daily values below for details.');
  chart = () => {
    const w = canvas.clientWidth, h = 240;
    canvas.width = w * 2;
    canvas.height = h * 2;
    const c = canvas.getContext('2d');
    c.scale(2, 2);
    const color = name => getComputedStyle(document.documentElement).getPropertyValue('--' + name);
    const max = Math.max(4, ...s.days.flatMap(d => [d.active, d.joins]));
    const step = Math.ceil(max / 4);
    const x = i => 42 + (w - 70) * i / 29;
    c.font = '12px system-ui';
    for (let i = 0; i <= 4; i++) {
      c.fillStyle = color('line');
      c.fillRect(40, 207 - i * 41, w - 60, 1);
      c.fillStyle = color('sub');
      c.fillText(i * step, 0, 211 - i * 41);
      c.fillText(s.days[Math.round(i * 29 / 4)].date.slice(5), x(i * 29 / 4) - 15, 231);
    }
    for (const [field, label, offset, col] of [['active', 'Senders', 8, 'red'], ['joins', 'Signups', 118, 'blue']]) {
      c.fillStyle = c.strokeStyle = color(col);
      c.fillRect(offset, 8, 12, 4);
      c.fillText(label, offset + 18, 14);
      c.lineWidth = 2.5;
      c.beginPath();
      s.days.forEach((d, i) => c.lineTo(x(i), 207 - d[field] * 41 / step));
      c.stroke();
    }
  };
  chart();
  const details = add(box, 'details');
  add(details, 'summary', 'Daily values');
  for (const d of s.days) add(details, 'p', d.date + ' · ' + d.active + ' senders · ' + d.joins + ' signups');
  add(view, 'p', 'Updated ' + date(s.at) + ' · Refreshes every minute. Counts reflect stored records.');
}
window.addEventListener('resize', () => chart?.());
const statusOf = u => u.banned ? 'Banned' : Date.parse(u.suspendedUntil) > Date.now() ?
  'Suspended until ' + date(u.suspendedUntil) : u.online ? 'Online' : 'Offline';
function inspect(parent, id) {
  button(parent, 'View account', () => render('Accounts', id));
}
