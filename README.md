# CurbNotes: click-through prototype

A mobile debrief assistant for real estate agents. After an appointment the agent speaks or types a short debrief. CurbNotes proposes CRM field updates, scheduled follow-ups and sensitive-detail tags, each with the words it came from. Nothing is saved until the agent approves it.

This is a click-through prototype for an AI product management bootcamp capstone.

- **All people, addresses and debriefs are synthetic.**
- **Nothing is connected.** There is no CRM, no calendar, no speech to text and no model call. The cards come from a hand-labeled answer key.
- **No key or sign-in is needed.**

## Open it

- **Online:** the GitHub Pages link in this repository's About box.
- **Locally:** download the repository, then from its folder run:

```bash
python3 -m http.server 8765
```

and open `http://localhost:8765`.

It is built for a phone screen. On a computer it shows inside a phone frame.

## Find your way around

The app opens on a splash screen. **Get started** begins a guided tour of about two minutes; the next thing to tap has a gold ring.

**Help** (top right) is available on every screen:

- **Start the guided tour** restarts the demo.
- **More scenarios and setup** has nine guided scenarios, simulation switches and a library of 60 sample debriefs.
- **About CurbNotes** explains what the app does and how a curbnote works.

## What's in here

| File | What it is |
|---|---|
| `index.html` | The page |
| `app.js` | Screens, navigation and the guided tours |
| `pipeline.js` | Returns the scripted card for a debrief |
| `today.js` | Moves the demo dates to the demo day |
| `data/prototype-data.js` | Synthetic contacts, appointments and debriefs |
| `styles/` | Design tokens and components |
| `assets/` | Logo marks and the persona photo |
