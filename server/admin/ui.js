function profile(data) {
  const u = data.user;
  button(view, 'Back to accounts', () => render('Accounts'));
  const card = add(view, 'article');
  add(card, 'h2', (u.name || u.username || u._id) + ' · ' + statusOf(u));
  add(card, 'p', [u._id, u.username, u.email, u.emailVerified ? 'Verified email' : 'Email unverified', u.phone].filter(Boolean).join(' · '));
  add(card, 'p', 'Joined ' + date(u.createdAt) + ' · Last seen ' + date(u.lastSeen));
  const row = add(card, 'div', null, 'actions');
  for (const [action, label] of [['suspend', 'Suspend 24 hours'], ['ban', 'Ban indefinitely'], ['restore', 'Restore access']]) {
    if (u.banned && action !== 'restore') continue;
    button(row, label, () => {
      $('#decision h2').textContent = label;
      $('#decision p').textContent = (u.name || '') + ' · ' + u._id;
      $('#decision').reset();
      dialog.showModal();
      $('#decision').onsubmit = async e => {
        e.preventDefault();
        const reason = $('#decision input').value.trim();
        if (!reason) return;
        dialog.close();
        try {
          await api('users/' + u._id, { action, reason });
          render('Accounts', u._id);
        } catch (err) { failure(err); }
      };
    }, action === 'restore' ? '' : 'danger');
  }
  add(view, 'h2', 'Recent activity');
  const history = [
    ...data.events.map(x => [x.at, x.action]),
    ...data.messages.map(x => [x.createdAt, 'Sent ' + x.type]),
    ...data.calls.map(x => [x.createdAt, 'Started ' + x.callType + ' call']),
  ].sort((a,b) => Date.parse(b[0]) - Date.parse(a[0]));
  if (!history.length) add(view, 'p', 'No recent activity.');
  for (const [at, label] of history) add(view, 'article', label + ' · ' + date(at));
}
$('#cancel').onclick = () => dialog.close();
function list(rows, before) {
  if (page === 'Accounts') {
    const form = add(view, 'form', null, 'actions');
    const input = add(form, 'input');
    input.placeholder = 'Name, username, ID, email or phone';
    input.value = search;
    add(form, 'button', 'Search', 'primary');
    form.onsubmit = e => { e.preventDefault(); search = input.value; render(page); };
  }
  if (page === 'Reports') button(view, closed ? 'Show open reports' : 'Show reviewed reports', () => {
    closed = !closed;
    render(page);
  });
  if (page === 'Alerts') add(view, 'p', 'Signals for manual review. A short link or repeated text alone does not prove fraud.');
  if (!rows.length) add(view, 'article', 'No entries found.');
  for (const item of rows) {
    const card = add(view, 'article');
    if (page === 'Accounts') {
      add(card, 'h2', (item.name || item.username || item._id) + ' · ' + statusOf(item));
      add(card, 'p', (item.username || item._id) + ' · Joined ' + date(item.createdAt));
      inspect(card, item._id);
    } else if (page === 'Reports') {
      add(card, 'h2', item.reason || 'Account report');
      add(card, 'p', date(item.createdAt) + ' · Reporter ' + item.reporter + ' · Subject ' + item.reported);
      if (item.evidence?.type) {
        add(card, 'p', item.evidence.type + ' · ' + date(item.evidence.sent));
        add(card, 'blockquote', item.evidence.text || 'No caption. Attachment withheld.');
      }
      const row = add(card, 'div', null, 'actions');
      inspect(row, item.reported);
      button(row, closed ? 'Reopen' : 'Mark reviewed', async () => {
        try { await api('reports/' + item._id, { closed: !closed }); render(page); }
        catch (err) { failure(err); }
      });
    } else {
      add(card, 'h2', item.action);
      add(card, 'p', [date(item.at), item.target, item.note].filter(Boolean).join(' · '));
      if (item.target) inspect(card, item.target);
    }
  }
  const row = add(view, 'div', null, 'actions');
  if (before) button(row, 'First page', () => render(page));
  if (rows.length === 30 && ['Accounts','Reports'].includes(page)) {
    button(row, 'Next page', () => render(page, null, rows.at(-1)._id));
  }
}
async function render(next, id, before = '') {
  const current = ++generation;
  page = next;
  selected = id;
  $('#error').textContent = '';
  const path = page === 'Overview' ? 'stats' : page === 'Accounts' ?
    (id ? 'users/' + id : 'users?q=' + encodeURIComponent(search) + '&before=' + before) :
    page === 'Reports' ? 'reports?closed=' + (closed ? '1' : '') + '&before=' + before :
    'events?kind=' + (page === 'Alerts' ? 'alert' : 'audit');
  try {
    const [data, flags] = await Promise.all([api(path), next === 'Overview' ?
      api('events?kind=alert').catch(() => null) : null]);
    if (generation !== current) return;
    access(true);
    $('#title').textContent = id ? 'Account details' : page;
    $('#updated').textContent = '';
    for (const b of document.querySelectorAll('nav button')) b.classList.toggle('selected', b.textContent === page);
    clearChart();
    view.replaceChildren();
    if (page === 'Overview') overview(data, flags);
    else if (id) profile(data);
    else list(data, before);
  } catch (e) {
    if (current === generation) { clearChart(); view.replaceChildren(); failure(e); }
  }
}
for (const [idx,b] of [...document.querySelectorAll('nav button')].entries()) {
  const name = b.textContent;
  icon(b, ['home','people','flag','bell','history'][idx]);
  b.onclick = () => { window.scrollTo(0,0); render(name); };
}
for (const id of ['exit','refresh']) {
  const b = $('#' + id);
  b.title = b.textContent;
  b.setAttribute('aria-label', b.title);
  b.replaceChildren();
  icon(b,id);
}
$('#refresh').onclick = () => render(page, selected);
setInterval(() => {
  if (!document.hidden && login.hidden && page === 'Overview') render(page);
}, 60000);
if (mobileOwner) access(false); else render('Overview');
