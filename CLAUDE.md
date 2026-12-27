# Password manager piece: project brief

An interactive piece of creative writing in the form of a web page that resembles a password manager. The reader pieces together a story from saved logins. It will be hosted on GitHub Pages.

This file is for the author and for any coding assistant working in this repo.

## The rule that matters most

**The author writes all the copy. The assistant never does.**

- Do not write, suggest in code, or fill in entries, usernames, passwords, hints, notes, security questions, alerts, titles or endings.
- Leave unwritten text as an empty string. While `DRAFT` is on, show the field's own name in grey, such as `notes`, so the layout can be judged. Never use invented sample content.
- Ordinary interface labels ("Search", "Copy", "Show") may be used as defaults. Keep them all in `content/ui.json` so the author can rewrite them.
- Do not correct spelling, grammar, dates or inconsistencies in the content files. They may be deliberate. Ask instead.
- If asked for ideas, give questions or structural options, not lines.

## What the author has decided

- The page resembles a password manager and is interactive.
- Logins, passwords and security details stand for themselves, with as little explanation as possible.
- Real details are disguised without losing what matters about them.
- The page simulates a desktop. It starts with a brief spinner, then an email notification fills the screen: an unsuccessful login attempt. It lives at `content/notification.json`. The reader can only dismiss it.
- Dismissing it shows a desktop with one app, the password manager. The notification can be reopened at any time from the bar at the top.
- There is no PIN and no logout after inactivity.
- Showing a password reveals prose, not a password. The `password` field in `entries.json` holds that prose.
- A search with no match just says "No results".

So do not add an introduction, an "about" panel, tooltips that interpret, or a content summary unless the author asks.

## Suggested structure

Plain HTML, CSS and JavaScript. No framework, build step, analytics or backend.

```
index.html
style.css
app.js
content/
  entries.json    the piece itself, written by the author
  ui.json         interface labels
  notification.json  the email notification, written by the author
.nojekyll         empty file, so GitHub Pages serves files as they are
.gitignore        must include private/
private/          local drafts and real details, never committed
```

One entry in `content/entries.json`. Every field except `id` is optional:

```json
{
  "id": "entry-01",
  "site": "",
  "username": "",
  "password": "",
  "hint": "",
  "securityQuestions": [{ "question": "", "answer": "" }],
  "recoveryContact": "",
  "created": "",
  "lastChanged": "",
  "attempts": [{ "when": "", "where": "", "result": "" }],
  "notes": "",
  "status": "active"
}
```

- `status` is `active`, `locked` or `deleted`.
- Dates are free text, so the author can be vague. Add a separate `sortDate` (YYYY-MM-DD) if sorting by date is needed.
- Outside draft mode, hide a field that is missing. Show a field that is present but empty as a blank row. The difference is meaningful.

## First version

1. A list of entries beside a detail view. On a phone, the list opens into the detail view.
2. Search, and sorting by name or last changed.
3. Passwords masked, with controls to show and copy them.
4. Security answers hidden until opened.
5. A `DRAFT` constant at the top of `app.js`.
6. Blank entries only, enough to test scrolling.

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
- Assume no password or email in `/entries.json/` is real.

## Running and publishing

- Run locally with `python3 -m http.server`, then open `http://localhost:8000`. Opening `index.html` directly will block loading the JSON files.
- To publish, go to the repo's Settings, then Pages, and deploy from the `main` branch, root folder.
- This file will be public too if it is in a published folder.

