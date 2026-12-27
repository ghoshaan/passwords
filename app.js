'use strict';

// true: fields that are present but empty show their own name in grey.
// false: they are blank rows.
// Fields missing from an entry are never shown.
const DRAFT = false;

const PIN = '1999'; // readable by anyone who looks at this file
const IDLE_MS = 2 * 60 * 1000; // no activity for this long returns to the PIN screen
const MAIL_AFTER = 4; // different entries opened before the email notification
const MAIL_DELAY_MS = 1500;

const FIELDS = [
  'username', 'password', 'securityQuestions', 'recoveryContact',
  'created', 'lastChanged', 'notes'
];
const MASK = '••••••••••'; // fixed length, so it says nothing about the password

const $ = (id) => document.getElementById(id);
const phone = matchMedia('(max-width: 820px)');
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
  if (!DRAFT || !(name in object)) return '';
  return el('span', 'draft', name);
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

function questionList(items) {
  return el('ul', 'sub', ...items.map((item) => {
    const dl = el('dl', '');
    for (const part of ['question', 'answer']) {
      if (!(part in item)) continue;
      const content = part === 'answer' ? secret(item, part, ui[part], false) : valueOf(item, part);
      dl.append(el('div', '', el('dt', '', ui[part]), el('dd', '', content)));
    }
    return el('li', '', dl);
  }));
}

function drawList() {
  const query = $('search').value.trim().toLocaleLowerCase();
  // Only the site is searched, because it is all the list shows. A search
  // cannot give away anything else.
  const found = entries.filter((entry) =>
    String(entry.site || '').toLocaleLowerCase().includes(query));

  // Alphabetical by site.
  found.sort((a, b) =>
    String(a.site || '').localeCompare(String(b.site || ''), undefined, { sensitivity: 'base' }));

  $('entries').replaceChildren(...found.map((entry) => {
    const link = el('a', '');
    link.append(el('span', 'site', valueOf(entry, 'site')));
    link.href = '#';
    link.dataset.id = entry.id;
    link.addEventListener('click', (event) => go(event, entry.id));
    if (entry.id === currentId) link.setAttribute('aria-current', 'true');
    return el('li', '', link);
  }));
  $('no-results').textContent = found.length ? '' : ui.noResults;
}

// The site as a link that opens in a new tab. A site that is not a web address
// stays as plain text.
function siteLink(entry) {
  const site = String(entry.site || '').trim();
  const address = /^https?:\/\//i.test(site) ? site : `https://${site}`;
  if (!/^https?:\/\/[^\s/@]+\.[^\s/@.]+(\/\S*)?$/i.test(address) || !URL.canParse(address)) return valueOf(entry, 'site');
  const link = el('a', '', text(entry.site));
  link.href = address;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

function drawDetail(entry) {
  const pane = $('detail-pane');
  if (!entry) {
    pane.replaceChildren();
    return;
  }
  const back = el('a', 'back', ui.back);
  back.href = '#';
  back.addEventListener('click', (event) => go(event, ''));
  const heading = el('h2', '', siteLink(entry));
  heading.tabIndex = -1;

  const list = el('dl', 'fields');
  for (const name of FIELDS) {
    if (!(name in entry)) continue;
    let content;
    if (name === 'password') content = secret(entry, name, ui[name], true);
    else if (name === 'securityQuestions') content = questionList(entry[name]);
    else content = valueOf(entry, name);
    list.append(el('div', `field ${name}`, el('dt', '', ui[name]), el('dd', '', content)));
  }
  pane.replaceChildren(back, heading, list);
  pane.scrollTop = 0;
}

function focusEntry(id) {
  const link = [...$('entries').querySelectorAll('a')].find((a) => a.dataset.id === id);
  if (link) link.focus();
}

// The open entry lives in the browser's history, not the address, so the back
// button works on a phone and the entry's id is never shown.
function go(event, id) {
  if (event.metaKey || event.ctrlKey || event.shiftKey) return; // new tab or window
  event.preventDefault();
  if (id !== currentId) history.pushState({ id }, '');
  route(true);
}

function route(moveFocus) {
  if (locked) return;
  const id = history.state?.id;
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
  route(Boolean(history.state?.id));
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
  $('page-title').hidden = !ui.pageTitle && !(DRAFT && 'pageTitle' in ui);
  $('lock-title').replaceChildren(valueOf(ui, 'pageTitle'));
  $('lock-title').hidden = $('page-title').hidden;
  $('pin-label').textContent = ui.pin;
  $('pin-note').replaceChildren(valueOf(ui, 'pinNote'));
  $('unlock').textContent = ui.unlock;
  $('search-label').textContent = ui.search;
  $('entries-nav').setAttribute('aria-label', ui.entries);
  $('detail-pane').setAttribute('aria-label', ui.details);

  $('search').addEventListener('input', drawList);
  addEventListener('popstate', () => route(true));
  // Escape in an entry goes back to its place in the list.
  $('detail-pane').addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (phone.matches) go(event, '');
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
