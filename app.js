'use strict';

// true: unwritten text shows its own field name in grey, and fields missing
// from an entry show as "name (missing)".
// false: empty fields are blank rows, and missing fields are not shown.
const DRAFT = true;

const PIN = '1999'; // readable by anyone who looks at this file
const IDLE_MS = 2 * 60 * 1000; // no activity for this long returns to the PIN screen
const MAIL_AFTER = 4; // different entries opened before the email notification
const MAIL_DELAY_MS = 1500;

const FIELDS = [
  'username', 'password', 'hint', 'securityQuestions', 'recoveryContact',
  'created', 'lastChanged', 'attempts', 'notes'
];
const LISTS = {
  securityQuestions: ['question', 'answer'],
  attempts: ['when', 'where', 'result']
};
const MASK = '••••••••••'; // fixed length, so it says nothing about the password

const $ = (id) => document.getElementById(id);
const phone = matchMedia('(max-width: 700px)');
let ui = {};
let entries = [];
let currentId = '';
let mail = {};
let mailState = 'waiting'; // then 'open', then 'dismissed': once per page load
let locked = true;
let lastActive = 0;
const opened = new Set();

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

// Text only, never HTML. Runs of Bengali are wrapped in lang="bn".
function text(value) {
  const out = document.createDocumentFragment();
  const bengali = /([\u0980-\u09FF](?:[\u0980-\u09FF\u0964\u0965\u200C\u200D\s]*[\u0980-\u09FF\u0964\u0965])?)/;
  String(value).split(bengali).forEach((part, i) => {
    if (!part) return;
    if (i % 2) {
      const span = el('span', '', part);
      span.lang = 'bn';
      out.append(span);
    } else {
      out.append(part);
    }
  });
  return out;
}

// The value, or in draft mode the field's own name.
function valueOf(object, name) {
  const value = object[name];
  if (value !== undefined && value !== null && value !== '') return text(value);
  if (!DRAFT) return '';
  return el('span', 'draft', name in object ? name : `${name} (missing)`);
}

function button(label, onClick) {
  const node = el('button', '', label);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

function announce(message) {
  $('announce').textContent = '';
  setTimeout(() => { $('announce').textContent = message; }, 50);
}

// A masked value with a show/hide control. Hidden text is not in the page
// until it is shown, so a screen reader hears only "Hidden".
function secret(object, name, label, canCopy) {
  if (!object[name]) return el('div', 'value', valueOf(object, name));

  const value = el('span', 'value');
  let shown = false;
  const toggle = button('', () => { shown = !shown; draw(); });

  function draw() {
    if (shown) {
      value.replaceChildren(text(object[name]));
    } else {
      const dots = el('span', '', MASK);
      dots.setAttribute('aria-hidden', 'true');
      value.replaceChildren(dots, el('span', 'sr-only', ui.hidden));
    }
    toggle.textContent = shown ? ui.hide : ui.show;
    toggle.setAttribute('aria-label', `${toggle.textContent} ${label}`);
  }
  draw();

  const row = el('div', 'secret', value, toggle);
  if (canCopy) {
    const copy = button(ui.copy, async () => {
      let message = ui.copied;
      try {
        await navigator.clipboard.writeText(object[name]);
      } catch {
        message = ui.copyFailed;
      }
      copy.textContent = message;
      announce(message);
      setTimeout(() => { copy.textContent = ui.copy; }, 2000);
    });
    copy.setAttribute('aria-label', `${ui.copy} ${label}`);
    row.append(copy);
  }
  return row;
}

function subList(entry, name) {
  const items = entry[name];
  if (!Array.isArray(items) || !items.length) return valueOf({ ...entry, [name]: name in entry ? '' : undefined }, name);
  return el('ul', 'sub', ...items.map((item) => {
    const dl = el('dl', '');
    for (const part of LISTS[name]) {
      if (!(part in item) && !DRAFT) continue;
      const content = part === 'answer' ? secret(item, part, ui[part], false) : valueOf(item, part);
      dl.append(el('div', '', el('dt', '', ui[part]), el('dd', '', content)));
    }
    return el('li', '', dl);
  }));
}

function statusText(entry) {
  return { locked: ui.statusLocked, deleted: ui.statusDeleted }[entry.status] || '';
}

function drawList() {
  const query = $('search').value.trim().toLocaleLowerCase();
  // Only what the list itself shows is searched, so a search cannot give away
  // a hidden password or answer.
  const found = entries.filter((entry) => !query ||
    [entry.site, entry.username].some((v) => String(v || '').toLocaleLowerCase().includes(query)));

  // Entries with nothing to sort by go last, in file order.
  const byDate = $('sort').value === 'changed';
  const key = (entry) => String((byDate ? entry.sortDate : entry.site) || '');
  found.sort((a, b) => {
    const x = key(a);
    const y = key(b);
    if (!x || !y) return (x ? 0 : 1) - (y ? 0 : 1);
    return byDate ? y.localeCompare(x) : x.localeCompare(y, undefined, { sensitivity: 'base' });
  });

  $('entries').replaceChildren(...found.map((entry) => {
    const link = el('a', '',
      el('span', 'site', valueOf(entry, 'site')),
      el('span', 'user', valueOf(entry, 'username')));
    link.href = `#${encodeURIComponent(entry.id)}`;
    link.dataset.id = entry.id;
    if (!entry.site && !DRAFT) link.prepend(el('span', 'sr-only', ui.noName));
    if (statusText(entry)) link.append(el('span', 'status', statusText(entry)));
    if (DRAFT) link.append(el('span', 'draft id', entry.id));
    if (entry.id === currentId) link.setAttribute('aria-current', 'true');
    return el('li', '', link);
  }));
  $('no-results').textContent = found.length ? '' : ui.noResults;
}

function drawDetail(entry) {
  const pane = $('detail-pane');
  if (!entry) {
    pane.replaceChildren();
    return;
  }
  const back = el('a', 'back', ui.back);
  back.href = '#';
  const heading = el('h2', '', valueOf(entry, 'site'));
  if (!entry.site && !DRAFT) heading.append(el('span', 'sr-only', ui.noName));
  heading.tabIndex = -1;

  const list = el('dl', 'fields');
  for (const name of FIELDS) {
    if (!(name in entry) && !DRAFT) continue;
    let content;
    if (name === 'password') content = secret(entry, name, ui[name], true);
    else if (name in LISTS) content = subList(entry, name);
    else content = valueOf(entry, name);
    list.append(el('div', `field ${name}`, el('dt', '', ui[name]), el('dd', '', content)));
  }
  pane.replaceChildren(back, heading);
  if (statusText(entry)) pane.append(el('p', 'status', statusText(entry)));
  pane.append(list);
  pane.scrollTop = 0;
}

function focusEntry(id) {
  const link = [...$('entries').querySelectorAll('a')].find((a) => a.dataset.id === id);
  if (link) link.focus();
}

// The open entry lives in the address (#entry-01), so the browser's own back
// button works on a phone.
function route(moveFocus) {
  if (locked) return;
  let id = location.hash.slice(1);
  try { id = decodeURIComponent(id); } catch { /* use it as it is */ }
  const entry = entries.find((e) => e.id === id);
  const previous = currentId;
  currentId = entry ? entry.id : '';
  document.body.classList.toggle('open', Boolean(entry));
  drawList();
  drawDetail(entry);
  if (entry) {
    opened.add(entry.id);
    if (opened.size === MAIL_AFTER && mailState === 'waiting') {
      mailState = 'due';
      setTimeout(() => { mailState = 'open'; drawMail(); }, MAIL_DELAY_MS);
    }
  }
  if (!moveFocus) return;
  if (entry) {
    if (phone.matches) scrollTo(0, 0);
    $('detail-pane').querySelector('h2').focus();
  } else {
    focusEntry(previous);
  }
}

// The email notification. It waits for the reader to dismiss it, and if the
// page locks first it is still there after unlocking.
function drawMail() {
  const written = Object.values(mail).some(Boolean);
  if (locked || mailState !== 'open' || (!written && !DRAFT)) {
    $('mail').replaceChildren();
    return;
  }
  const dismiss = button(ui.dismiss, () => {
    mailState = 'dismissed';
    drawMail();
    ($('detail-pane').querySelector('h2') || $('app')).focus();
  });
  $('mail').replaceChildren(el('div', 'message',
    el('p', 'from', valueOf(mail, 'from')),
    el('p', 'when', valueOf(mail, 'when')),
    el('p', 'subject', valueOf(mail, 'subject')),
    el('p', 'body', valueOf(mail, 'body')),
    dismiss));
}

function lock(message) {
  locked = true;
  currentId = '';
  document.body.classList.remove('open');
  // Close the open entry and forget the search, so nothing stays revealed.
  history.replaceState(null, '', location.pathname + location.search);
  $('search').value = '';
  drawDetail(null);
  showLock(message);
}

function showLock(message) {
  $('app').hidden = true;
  drawMail();
  $('logged-out').replaceChildren(text(message));
  $('pin-error').textContent = '';
  $('pin').value = '';
  $('lock').hidden = false;
  $('pin').focus();
}

function unlock(event) {
  event.preventDefault();
  const right = $('pin').value.trim() === PIN;
  $('pin').value = '';
  $('pin-error').textContent = '';
  if (!right) {
    setTimeout(() => { $('pin-error').textContent = ui.wrongPin; }, 50);
    $('pin').focus();
    return;
  }
  locked = false;
  lastActive = Date.now();
  $('lock').hidden = true;
  $('app').hidden = false;
  $('app').focus();
  route(Boolean(location.hash.slice(1)));
  drawMail();
}

// Compares clock times, so it still holds after the tab or computer sleeps.
function checkIdle() {
  if (!locked && Date.now() - lastActive >= IDLE_MS) lock(ui.loggedOut);
}

function active() {
  checkIdle();
  lastActive = Date.now();
}

async function load(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

async function start() {
  [ui, entries, mail] = await Promise.all([
    load('content/ui.json'), load('content/entries.json'), load('content/notification.json')
  ]);

  document.title = ui.pageTitle || (DRAFT ? 'pageTitle' : '');
  $('page-title').replaceChildren(valueOf(ui, 'pageTitle'));
  $('page-title').hidden = !ui.pageTitle && !DRAFT;
  $('lock-title').replaceChildren(valueOf(ui, 'pageTitle'));
  $('lock-title').hidden = $('page-title').hidden;
  $('pin-label').textContent = ui.pin;
  $('pin-note').replaceChildren(valueOf(ui, 'pinNote'));
  $('unlock').textContent = ui.unlock;
  $('search-label').textContent = ui.search;
  $('sort-label').textContent = ui.sort;
  $('sort').options[0].textContent = ui.sortName;
  $('sort').options[1].textContent = ui.sortChanged;
  $('entries-nav').setAttribute('aria-label', ui.entries);
  $('detail-pane').setAttribute('aria-label', ui.details);

  $('search').addEventListener('input', drawList);
  $('sort').addEventListener('change', drawList);
  addEventListener('hashchange', () => route(true));
  // Escape in an entry goes back to its place in the list.
  $('detail-pane').addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (phone.matches) location.hash = '';
    else focusEntry(currentId);
  });

  $('pin-form').addEventListener('submit', unlock);
  for (const type of ['pointerdown', 'pointermove', 'keydown', 'input', 'wheel', 'touchmove', 'scroll']) {
    addEventListener(type, active, { capture: true, passive: true });
  }
  document.addEventListener('visibilitychange', checkIdle);
  setInterval(checkIdle, 1000);

  showLock('');
}

// ui.json may be what failed to load, so this message goes to the console only.
start().catch((error) => console.error('Could not load the content files.', error));
