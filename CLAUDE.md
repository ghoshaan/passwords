# Password manager piece: project brief

An interactive piece of creative writing in the form of a web page that resembles a password manager. The reader pieces together a story from saved logins. It will be hosted on GitHub Pages.

This file is for the author and for any coding assistant working in this repo.

## The rule that matters most

**The author writes all the copy. The assistant never does, unless the author asks for it.**

The current text (Ruth and Josie) was drafted by an assistant at the author's request, and expanded the same way on 28/12/2026, with the author's original entries (commit fada0e8) as inspiration. That was an exception. It is the author's to rewrite, and the rules below apply to any further work on it.

- Do not write, suggest in code, or fill in entries, usernames, passwords, hints, notes, security questions, alerts, titles or endings.
- Leave unwritten text as an empty string. Never use invented sample content.
- Ordinary interface labels ("Search", "Copy", "Show") may be used as defaults. Keep them all in `content/ui.json` so the author can rewrite them.
- Do not correct spelling, grammar, dates or inconsistencies in the content files. They may be deliberate. Ask instead.
- If asked for ideas, give questions or structural options, not lines.

## The story

Two sisters, Ruth and Josie Harker, have shared a vault since 2019. The reader is signed in as Ruth, who has not opened it since 09/06/2025 and is back only because of an inactivity notice. Most of what she finds is Josie's life.

The vault is their own space. Gareth, Josie's partner, never acts in it. He shows only as damage to Josie's side: recovery contacts, a shop closed, a driving test cancelled.

What the reader can work out:

- The Club Penguin password goes up one on each sister's birthday (Josie 14/05, Ruth 02/11). Each does the other's.
- Josie pays for the family plan, so the inactivity notice went to her too. "areyouthere" follows it by hours, and she covers it three minutes later.
- "the usual" is the password on Josie's email.

## What the author has decided

- The page resembles a password manager and is interactive.
- **It must be believable.** Nobody holds a conversation in a password manager. Passwords are ordinary passwords, never sentences or messages. Notes are what people really keep: reference numbers, dates, reminders. **Notes never tell the story.** They are short, functional and often missing. The story is in the dates, activity, contacts and gaps.
- An entry has a password only if the real thing would. A parcel has a tracking number, a railcard has a number and an expiry date.
- The story must be possible to work out. The first version was too hard to follow.
- Real details are disguised without losing what matters about them.
- The page simulates a desktop. It starts with a brief spinner, then notifications fill the screen: three changes to the same password since September, and a notice that Ruth will be removed from the family plan unless she signs in. The reader can open the entry or dismiss them.
- Dismissing them shows a desktop with one app, the password manager. The notifications can be reopened at any time from the bar at the top.
- Entries are in three sections: Shared, Ruth, Josie. Reading them is the main activity. Ruth's section stays small, and nothing in it is later than 09/06/2025.
- The reader answers by changing the Club Penguin password. Josie quickly puts it up one, so the reader knows she is there. She then adds a library card, puts her new number in the mobile plan and renews the railcard, one at a time. Each waits until the last has been opened and enough of her own entries have been read, so answering at once does not end the piece. Once all three have been opened, a last notification arrives. That is the ending.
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
- `shared`: what Josie does after the reader answers. An `id` already in `entries` changes that entry, and only the fields given. Any other `id` is a new entry. They happen in order. `afterOpened` is how many of Josie's own entries must have been opened first. Each has its notification at the same place in `shared` in `content/notifications.json`.
- `again` and `againActivity`: the password and activity line used when Josie changes the signal entry during the visit. The number at the end of the password goes up from the highest so far.

An entry needs `id`, `vault`, `site` and `activity`. Every other field is optional, and a missing field is not shown:

```json
{
  "id": "",
  "vault": "",
  "site": "",
  "username": "",
  "address": "",
  "membershipNumber": "",
  "policyNumber": "",
  "policyholder": "",
  "trackingNumber": "",
  "reference": "",
  "railcardNumber": "",
  "expires": "",
  "password": "",
  "previous": [{ "password": "", "until": "" }],
  "securityQuestions": [{ "question": "", "answer": "" }],
  "recoveryContact": "",
  "nextOfKin": "",
  "attempts": [""],
  "created": "",
  "notes": "",
  "activity": [""]
}
```

- `vault` is `shared`, `ruth` or `josie`. The sections and their order are in `content/ui.json`.
- `activity` is newest first. Each line starts with its date and a full stop, because the list shows the text before the first full stop.
- `"code": true` labels the password "Code".
- Dates are free text. Entries are sorted by name within each section.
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

