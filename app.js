'use strict';

const BOOT_MS = 2000;    // how long the start-up spinner shows
const ANSWER_MS = 10000; // before each thing Josie does once the reader has answered
const FINAL_MS = 10000;  // from opening everything Josie changed to the last notification
const AGAIN_MS = 100000; // from opening the signal entry to one more change
const ENOUGH = 5;        // entries to have opened before that change
const SIGNAL = 'penguin';

const FIELDS = [
  'username', 'address', 'membershipNumber', 'policyNumber', 'policyholder',
  'trackingNumber', 'reference', 'railcardNumber', 'expires', 'password',
  'previous', 'securityQuestions', 'recoveryContact', 'nextOfKin', 'attempts',
  'created', 'notes', 'activity'
];
const MASK = '••••••••••'; // fixed length, so it says nothing about the password

const $ = (id) => document.getElementById(id);
const phone = matchMedia('(max-width: 820px)');
let ui = {};
let entries = [];
let later = {};            // what Josie does after the page has opened
let currentId = '';
let mails = [];            // received so far, newest first
let editing = false;
let signalOpenedAt = 0;
let answeredAt = 0;        // when the reader first changed the signal entry
let sentAgain = false;
const visited = new Set(); // entries opened in this visit
const shown = new Set();   // passwords left showing

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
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
function secret(entry, name, label, render, copyText, onEdit) {
  const key = `${entry.id}/${name}`;
  const value = el('div', 'value');
  const toggle = button('', () => {
    if (shown.has(key)) shown.delete(key);
    else shown.add(key);
    draw();
  });

  function draw() {
    const open = shown.has(key);
    if (open) {
      value.replaceChildren(render());
    } else {
      const dots = el('span', '', MASK);
      dots.setAttribute('aria-hidden', 'true');
      value.replaceChildren(dots, el('span', 'sr-only', ui.hidden));
    }
    toggle.textContent = open ? ui.hide : ui.show;
    toggle.setAttribute('aria-label', `${toggle.textContent} ${label}`);
  }
  draw();

  const row = el('div', 'secret', value, toggle);
  if (copyText) {
    const copy = button(ui.copy, async () => {
      let message = ui.copied;
      try {
        await navigator.clipboard.writeText(copyText);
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
  if (onEdit) {
    const edit = button(ui.edit, () => onEdit(row));
    edit.setAttribute('aria-label', `${ui.edit} ${label}`);
    row.append(edit);
  }
  return row;
}

function rows(lines) {
  return el('ul', 'rows', ...lines.map((line) => el('li', '', line)));
}

// The time of the action, in the same form as the dates in the content files.
function when(withTime = true) {
  const options = { day: '2-digit', month: '2-digit', year: 'numeric' };
  if (withTime) Object.assign(options, { hour: '2-digit', minute: '2-digit' });
  return new Date().toLocaleString('en-GB', options);
}

// A content line that starts with the "Just now" label takes the time of the
// action instead. Other lines are left as they are.
function dated(line) {
  return line.startsWith(ui.justNow) ? when() + line.slice(ui.justNow.length) : line;
}

function changePassword(entry, password, activity) {
  entry.previous = [{ password: entry.password, until: when(false) }, ...(entry.previous || [])];
  entry.password = password;
  entry.activity.unshift(dated(activity));
}

// Swaps the masked password for a plain field, as a real one would.
function editForm(entry, row) {
  editing = true;
  const input = el('input', '');
  input.id = 'new-password';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.value = entry.password;
  const label = el('label', '', ui.newPassword);
  label.htmlFor = input.id;
  const save = el('button', '', ui.save);
  save.type = 'submit';
  const finish = () => {
    drawList();
    drawDetail(entry);
    $('detail-pane').querySelector('.password button:last-child').focus();
  };
  const form = el('form', 'edit', label, input, save, button(ui.cancel, finish));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = input.value.trim();
    if (value && value !== entry.password) {
      changePassword(entry, value, `${ui.justNow}. ${ui.passwordChanged} by ${ui.reader}, ${ui.readerDevice}`);
      if (entry.id === SIGNAL && !answeredAt) answeredAt = Date.now();
      announce(ui.saved);
    }
    finish();
  });
  row.replaceChildren(form);
  input.focus();
  input.select();
}

function field(entry, name) {
  if (!(name in entry)) return null;
  const label = entry.code && name === 'password' ? ui.code : ui[name];
  let content = entry[name];
  if (name === 'password') {
    content = secret(entry, name, label, () => document.createTextNode(entry.password),
      entry.password, (row) => editForm(entry, row));
  } else if (name === 'previous') {
    content = secret(entry, name, label, () => el('ul', 'rows history', ...entry.previous.map((item) =>
      el('li', '', el('span', 'said', item.password), el('span', 'meta', `${ui.until} ${item.until}`)))));
  } else if (name === 'securityQuestions') {
    content = el('div', '', ...content.map((item, i) => el('div', '', item.question,
      secret(entry, `${name}${i}`, ui.answer, () => document.createTextNode(item.answer)))));
  } else if (Array.isArray(content)) {
    content = rows(content);
  }
  return el('div', `field ${name}`, el('dt', '', label), el('dd', '', content));
}

function drawList() {
  const query = $('search').value.trim().toLocaleLowerCase();
  // Only the names are searched, so a search gives nothing else away.
  const found = entries.filter((entry) => entry.site.toLocaleLowerCase().includes(query));

  const item = (entry) => {
    const link = el('a', '', el('span', 'site', entry.site));
    link.append(el('span', 'changed', entry.activity[0].split('. ')[0]));
    link.href = '#';
    link.dataset.id = entry.id;
    link.addEventListener('click', (event) => go(event, entry.id));
    if (entry.id === currentId) link.setAttribute('aria-current', 'true');
    return el('li', '', link);
  };
  // One section for each vault, in the order they have in ui.json.
  $('entries').replaceChildren(...Object.entries(ui.vaults).flatMap(([vault, label]) => {
    const own = found.filter((entry) => entry.vault === vault);
    return own.length ? [el('h2', '', label), el('ul', '', ...own.map(item))] : [];
  }));
  $('no-results').textContent = found.length ? '' : ui.noResults;
}

function drawDetail(entry) {
  const pane = $('detail-pane');
  editing = false;
  if (!entry) {
    pane.replaceChildren();
    return;
  }
  visited.add(entry.id);
  if (entry.id === SIGNAL && !signalOpenedAt) signalOpenedAt = Date.now();

  const back = el('a', 'back', ui.back);
  back.href = '#';
  back.addEventListener('click', (event) => go(event, ''));
  const heading = el('h2', '', entry.site);
  heading.tabIndex = -1;
  const list = el('dl', 'fields', ...FIELDS.map((name) => field(entry, name)).filter(Boolean));
  pane.replaceChildren(back, heading, list);
  pane.scrollTop = 0;
}

function focusEntry(id) {
  const link = [...$('entries').querySelectorAll('a')].find((a) => a.dataset.id === id);
  if (link) link.focus();
}

// Whether the app is open, and at which entry, lives in the browser's history,
// so the back button works on a phone. No state means the desktop.
function go(event, id) {
  if (event.metaKey || event.ctrlKey || event.shiftKey) return; // new tab or window
  event.preventDefault();
  if (id !== currentId || !history.state?.app) history.pushState({ app: true, id }, '');
  route();
}

function route() {
  const running = Boolean(history.state?.app);
  const wasRunning = !$('app').hidden;
  $('app').hidden = !running;
  $('desktop').hidden = running;
  if (!running) $('search').value = '';
  const entry = running ? entries.find((e) => e.id === history.state.id) : undefined;
  const previous = currentId;
  currentId = entry ? entry.id : '';
  document.body.classList.toggle('open', Boolean(entry));
  drawList();
  drawDetail(entry);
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

// Notifications fill the screen, newest first. It is a modal dialog, so
// nothing behind it can be reached until it is dismissed.
function showMail() {
  const messages = mails.map((mail) => {
    const lines = ['from', 'when', 'subject', 'body'].map((name) => el('p', name, mail[name]));
    const target = entries.find((e) => e.id === mail.entry);
    if (!target) return el('div', 'message', ...lines);
    return el('div', 'message', ...lines, button(`${ui.openEntry} ${target.site}`, (event) => {
      $('mail').close();
      go(event, mail.entry);
    }));
  });
  const end = el('div', 'mail-end secret', button(ui.dismiss, () => $('mail').close()));
  $('mail').setAttribute('aria-label', mails[0].subject);
  $('mail').replaceChildren(...messages, end);
  $('mail').showModal();
  $('mail').scrollTop = 0;
}

const bySite = (a, b) => a.site.localeCompare(b.site);

// Browsers allow sound only once the reader has clicked or pressed a key, so
// the notifications already waiting at the start are silent.
let audio;
function allowSound() {
  if (!window.AudioContext) return;
  audio ||= new AudioContext();
  if (audio.state !== 'running') audio.resume().catch(() => {});
}

// Two short soft notes, made here so there is no sound file to load.
function chime(context) {
  [[660, 0], [880, 0.14]].forEach(([pitch, delay]) => {
    const at = context.currentTime + delay;
    const note = context.createOscillator();
    const volume = context.createGain();
    note.frequency.value = pitch;
    volume.gain.setValueAtTime(0, at);
    volume.gain.linearRampToValueAtTime(0.15, at + 0.01);
    volume.gain.exponentialRampToValueAtTime(0.001, at + 0.5);
    note.connect(volume).connect(context.destination);
    note.start(at);
    note.stop(at + 0.5);
  });
}

function receive(mail) {
  mails.unshift({ ...mail, when: when() });
  drawList();
  if (currentId) drawDetail(entries.find((e) => e.id === currentId));
  showMail();
  if (audio) chime(audio);
}

// Once everything Josie changed has been opened, one last notification arrives
// after a wait. It is sent only once, and only once it has been written (its
// subject is not empty). Like the others, it does not arrive over an open
// notification or while the reader is typing.
let allOpenedAt = 0;
let exitSent = false;
let sharedSent = 0;        // how many of the shared changes Josie has made
function checkExit() {
  if (exitSent || sharedSent < later.shared.length || !later.exitMail?.subject) return;
  if (!later.shared.every(({ id }) => visited.has(id))) return;
  allOpenedAt ||= Date.now();
  if ($('mail').open || editing || Date.now() - allOpenedAt < FINAL_MS) return;
  exitSent = true;
  receive(later.exitMail);
}

// An id already in the list changes that entry. Any other id is a new entry.
// Either has to be opened, or opened again, before the last notification.
function applyShared({ afterOpened, ...change }) {
  const entry = entries.find((e) => e.id === change.id);
  const activity = [...change.activity.map(dated), ...(entry?.activity || [])];
  if (entry) Object.assign(entry, change, { activity });
  else entries.push({ ...change, activity });
  visited.delete(change.id);
}

// The next number up from any the signal entry has had.
function nextPassword(entry) {
  const stem = later.again.replace(/\d+$/, '');
  const numbers = [entry, ...entry.previous]
    .filter(({ password }) => password.startsWith(stem))
    .map(({ password }) => Number(password.slice(stem.length)))
    .filter(Number.isSafeInteger);
  return stem + String(Math.max(0, ...numbers) + 1).padStart(2, '0');
}

function josieChangesPassword() {
  const entry = entries.find((e) => e.id === SIGNAL);
  changePassword(entry, nextPassword(entry), later.againActivity);
  receive(later.againMail);
}

// How many of Josie's own entries have been opened, not counting new ones.
function josieOpened() {
  return entries.filter((e) => e.vault === 'josie' && visited.has(e.id)
    && !later.shared.some(({ id }) => id === e.id)).length;
}

// Josie can only see that the password has changed. If the reader does not
// change it, she changes it once more. If the reader does, she changes it back
// up one, then makes the shared changes one at a time. Each waits until the
// last has been opened, and enough of her entries have been. Nothing arrives
// over an open notification or while the reader is typing.
let replied = false;
let readyAt = 0;
function checkJosie() {
  if ($('mail').open || editing) return;
  const now = Date.now();
  if (!answeredAt) {
    if (sentAgain || !signalOpenedAt || visited.size < ENOUGH || now - signalOpenedAt < AGAIN_MS) return;
    sentAgain = true;
    josieChangesPassword();
    return;
  }
  if (!replied) {
    if (now - answeredAt < ANSWER_MS) return;
    replied = true;
    josieChangesPassword();
    return;
  }
  const next = later.shared[sharedSent];
  const last = later.shared[sharedSent - 1];
  if (!next || (last && !visited.has(last.id)) || josieOpened() < next.afterOpened) return;
  readyAt ||= now;
  if (now - readyAt < ANSWER_MS) return;
  readyAt = 0;
  applyShared(next);
  entries.sort(bySite);
  receive(later.sharedMail[sharedSent]);
  sharedSent += 1;
}

async function load(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

async function start() {
  const booted = new Promise((resolve) => { setTimeout(resolve, BOOT_MS); });
  let content;
  let notifications;
  [ui, content, notifications] = await Promise.all([
    load('content/ui.json'), load('content/entries.json'), load('content/notifications.json')
  ]);
  entries = content.entries.sort(bySite);
  later = {
    ...content,
    sharedMail: notifications.shared,
    againMail: notifications.again,
    exitMail: notifications.exit
  };
  mails = notifications.received;

  document.title = ui.pageTitle;
  $('page-title').textContent = ui.pageTitle;
  $('account').textContent = ui.account;
  $('boot-label').textContent = ui.starting;
  $('open-mail-label').textContent = ui.notification;
  $('open-app-label').textContent = ui.pageTitle;
  $('close-app').textContent = ui.close;
  $('search-label').textContent = ui.search;
  $('entries-nav').setAttribute('aria-label', ui.entries);
  $('detail-pane').setAttribute('aria-label', ui.details);

  addEventListener('pointerdown', allowSound);
  addEventListener('keydown', allowSound);
  $('search').addEventListener('input', drawList);
  addEventListener('popstate', route);
  // Escape in an entry goes back to its place in the list.
  $('detail-pane').addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || editing) return;
    if (phone.matches) go(event, '');
    else focusEntry(currentId);
  });
  $('open-app').addEventListener('click', (event) => go(event, ''));
  $('close-app').addEventListener('click', () => {
    history.pushState(null, '');
    route();
  });
  $('open-mail').addEventListener('click', showMail);

  // Every visit starts at the desktop, even after a reload.
  history.replaceState(null, '');
  await booted;
  $('boot').hidden = true;
  $('bar').hidden = false;
  route();
  showMail();
  setInterval(() => {
    checkJosie();
    checkExit();
  }, 1000);
}

start().catch((error) => console.error('Could not load the content files.', error));
