'use strict';

// true: fields that are present but empty show their own name in grey.
// false: they are blank rows.
// Fields missing from an entry are never shown.
const DRAFT = false;

const BOOT_MS = 2000; // how long the start-up spinner shows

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

// Whether the app is open, and at which entry, lives in the browser's history,
// not the address, so the back button works on a phone and the entry's id is
// never shown. No state means the desktop.
function go(event, id) {
  if (event.metaKey || event.ctrlKey || event.shiftKey) return; // new tab or window
  event.preventDefault();
  if (id !== currentId || !history.state?.app) history.pushState({ app: true, id }, '');
  route(true);
}

function route(moveFocus) {
  const running = Boolean(history.state?.app);
  const wasRunning = !$('app').hidden;
  $('app').hidden = !running;
  $('desktop').hidden = running;
  if (!running) $('search').value = '';
  const id = history.state?.id;
  const entry = entries.find((e) => e.id === id);
  const previous = currentId;
  currentId = entry ? entry.id : '';
  document.body.classList.toggle('open', Boolean(entry));
  drawList();
  drawDetail(entry);
  if (!moveFocus) return;
  if (!running) {
    $('open-app').focus();
  } else if (entry) {
    if (phone.matches) scrollTo(0, 0);
    $('detail-pane').querySelector('h2').focus();
  } else if (!wasRunning) {
    $('app').focus();
  } else {
    focusEntry(previous);
  }
}

// The email notification fills the screen. It is a modal dialog, so nothing
// behind it can be reached until it is dismissed, and focus then returns to
// wherever the reader was.
function drawMail() {
  const line = (name) => {
    const node = el('p', name, valueOf(mail, name));
    node.id = `mail-${name}`;
    return node;
  };
  $('mail').replaceChildren(el('div', 'message',
    line('from'), line('when'), line('subject'), line('body'),
    button(ui.dismiss, () => $('mail').close())));
}

function showDesktop() {
  $('boot').hidden = true;
  $('bar').hidden = false;
  route(true);
  // An unwritten notification is skipped, except in draft mode.
  if (DRAFT || Object.values(mail).some(Boolean)) $('mail').showModal();
  else $('open-mail').hidden = true;
}

async function load(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

async function start() {
  const booted = new Promise((resolve) => { setTimeout(resolve, BOOT_MS); });
  [ui, entries, mail] = await Promise.all([
    load('content/ui.json'), load('content/entries.json'), load('content/notification.json')
  ]);

  document.title = ui.pageTitle || (DRAFT ? 'pageTitle' : '');
  $('page-title').replaceChildren(valueOf(ui, 'pageTitle'));
  $('page-title').hidden = !ui.pageTitle && !(DRAFT && 'pageTitle' in ui);
  $('boot-label').textContent = ui.starting;
  $('open-mail-label').textContent = ui.notification;
  $('open-app-label').replaceChildren(valueOf(ui, 'pageTitle'));
  $('close-app').textContent = ui.close;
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

  $('open-app').addEventListener('click', (event) => go(event, ''));
  $('close-app').addEventListener('click', () => {
    history.pushState(null, '');
    route(true);
  });
  $('open-mail').addEventListener('click', () => $('mail').showModal());

  // Every visit starts at the desktop, even after a reload.
  history.replaceState(null, '');
  drawMail();
  await booted;
  showDesktop();
}

// ui.json may be what failed to load, so this message goes to the console only.
start().catch((error) => console.error('Could not load the content files.', error));
