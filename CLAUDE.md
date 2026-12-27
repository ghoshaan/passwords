# Password manager piece: project brief

An interactive piece of creative writing in the form of a web page that resembles a password manager. The reader pieces together a story from saved logins. It will be hosted on GitHub Pages.

This file is for the author and for any coding assistant working in this repo.

## The rule that matters most

**The author writes all the copy. The assistant never does, unless the author asks for it.**

The current text (Ruth and Josie) was drafted by an assistant at the author's request. That was an exception. It is the author's to rewrite, and the rules below apply to any further work on it.

- Do not write, suggest in code, or fill in entries, usernames, passwords, hints, notes, security questions, alerts, titles or endings.
- Leave unwritten text as an empty string. Never use invented sample content.
- Ordinary interface labels ("Search", "Copy", "Show") may be used as defaults. Keep them all in `content/ui.json` so the author can rewrite them.
- Do not correct spelling, grammar, dates or inconsistencies in the content files. They may be deliberate. Ask instead.
- If asked for ideas, give questions or structural options, not lines.

## The story

Two sisters, Ruth and Josie Harker, share a vault. The reader is signed in as Ruth. Josie has been cut off by her partner, Gareth, and the vault is the only way she can still reach her sister. She changes the password of an account that no longer exists, hoping Ruth will notice.

The entries show the rest: recovery contacts changed to Gareth, a phone number that left the plan, a parcel returned, a welfare check closed.

## What the author has decided

- The page resembles a password manager and is interactive.
- **It must be believable.** Nobody holds a conversation in a password manager. Passwords are ordinary passwords, never sentences or messages. Notes are what people really keep: reference numbers, dates, reminders.
- An entry has a password only if the real thing would. A parcel has a tracking number, a railcard has a number and an expiry date.
- The story must be possible to work out. The first version was too hard to follow.
- Real details are disguised without losing what matters about them.
- The page simulates a desktop. It starts with a brief spinner, then notifications fill the screen: three changes to the same password since September. The reader can open the entry or dismiss them.
- Dismissing them shows a desktop with one app, the password manager. The notifications can be reopened at any time from the bar at the top.
- The reader answers by changing the Club Penguin password. Josie then shares two new entries: a front door and Gareth's work rota. That is the ending.
- If the reader does not answer, Josie changes the password once more, and nothing else happens.
- A soft sound plays when a notification arrives during the visit. The ones waiting at the start are silent, because browsers block sound until the reader has clicked or pressed a key.
- There is no PIN and no logout after inactivity.
- A search with no match just says "No results".

So do not add an introduction, an "about" panel, tooltips that interpret, or a content summary unless the author asks.

## Suggested structure

Plain HTML, CSS and JavaScript. No framework, build step, analytics or backend.

```
index.html
style.css
app.js
content/
  entries.json        the entries, and what Josie does later
  ui.json             interface labels
  notifications.json  the notifications
.nojekyll             empty file, so GitHub Pages serves files as they are
.gitignore            must include private/
private/              local drafts and real details, never committed
```

`content/entries.json` has four parts:

- `entries`: the entries at the start.
- `shared`: the entries Josie adds after the reader answers.
- `again` and `againActivity`: the password and activity line used if the reader does not answer.

An entry needs `id`, `site` and `activity`. Every other field is optional, and a missing field is not shown:

```json
{
  "id": "",
  "site": "",
  "username": "",
  "address": "",
  "policyNumber": "",
  "trackingNumber": "",
  "reference": "",
  "railcardNumber": "",
  "expires": "",
  "password": "",
  "previous": [{ "password": "", "until": "" }],
  "recoveryContact": "",
  "nextOfKin": "",
  "attempts": [""],
  "notes": "",
  "activity": [""]
}
```

- `activity` is newest first. Each line starts with its date and a full stop, because the list shows the text before the first full stop.
- `"code": true` labels the password "Code".
- Dates are free text. Entries are sorted by name.
- `app.js` finds the signal entry by its id, `penguin`. The waits before Josie acts are constants at the top of the file.

## Look and behaviour

- It should be believable as a dull, everyday tool. The restraint is part of the piece.
- Do not copy a real product's name, logo or branding.
- Everything works by keyboard and screen reader, with visible focus and large targets. A masked password is announced as hidden, not read out. Respect reduced motion.
- Support Bengali script: a font stack that includes it, and `lang="bn"` on Bengali text.
- Render all content as text (`textContent`), not HTML. Preserve line breaks in notes.
- Use relative paths, because a project site is served from `/repo-name/`.

## Privacy

- **Nothing on the page is truly hidden.** Anyone can read masked passwords, locked entries and unused fields in the source files. If it must stay secret, it cannot be in the repo.
- **Git keeps history.** Deleting a real detail later does not remove it from earlier commits. Disguise before the first commit, and keep real material in `private/`.
- Assume no password or email in `/entries.json/` is real. Phone numbers use the 07700 900 range, which is reserved for fiction.

## Running and publishing

- Run locally with `python3 -m http.server`, then open `http://localhost:8000`. Opening `index.html` directly will block loading the JSON files.
- To publish, go to the repo's Settings, then Pages, and deploy from the `main` branch, root folder.
- This file will be public too if it is in a published folder.

