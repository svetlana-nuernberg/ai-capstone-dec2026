# CurbNotes

A mobile debrief assistant for real estate agents. After an appointment the agent speaks or types a short debrief. CurbNotes proposes CRM field updates, scheduled follow-ups and sensitive-detail tags, each with the words it came from. Nothing is saved until the agent approves it.

This is my capstone for an AI product management bootcamp: a click-through prototype, the product documents behind it, the Demo Day decks and the evals.

## What's here

| | Open it | Source |
|---|---|---|
| **Prototype** | [Click-through prototype](https://svetlana-nuernberg.github.io/ai-capstone-dec2026/) | The files at the top of this repository |
| **PRD** | [PRD page](https://svetlana-nuernberg.github.io/ai-capstone-dec2026/prd/), with its visuals | [Markdown](capstone/2026-12-08-curbnotes-prd.md) |
| **PRFAQ** | [PRFAQ page](https://svetlana-nuernberg.github.io/ai-capstone-dec2026/prd/docs/prfaq.html) | [Markdown](capstone/2026-12-10-curbnotes-prfaq.md) |
| **Demo Day deck** | [4 slides](https://svetlana-nuernberg.github.io/ai-capstone-dec2026/decks/demo-day/) · [PDF](decks/curbnotes-demo-day-deck.pdf) | |
| **Full deck** | [19 slides](https://svetlana-nuernberg.github.io/ai-capstone-dec2026/decks/full/) · [PDF](decks/curbnotes-full-deck.pdf) | |
| **Evals** | [Evals overview](https://svetlana-nuernberg.github.io/ai-capstone-dec2026/prd/docs/evals.html) | [Overview and harness](capstone/evals/) · [60 golden debriefs and answer key](capstone/debriefs/) · [27 synthetic contacts](capstone/dataset/) |

Good to know:

- **All people, addresses and debriefs are synthetic.** Market figures come from public sources.
- **No eval run has been scored yet.** The harness, the golden debriefs and the matcher's self-check are here; the judge calibration labels are drafts.
- **This prototype is scripted.** The PRD mentions a Live AI mode that sends a debrief to a model. That is a separate build and is not in this repository.

## The prototype

- **Nothing is connected.** There is no CRM, no calendar, no speech to text and no model call. The cards come from a hand-labeled answer key.
- **No key or sign-in is needed.**

### Open it

- **Online:** the GitHub Pages link in this repository's About box.
- **Locally:** download the repository, then from its folder run:

```bash
python3 -m http.server 8765
```

and open `http://localhost:8765`.

It is built for a phone screen. On a computer it shows inside a phone frame.

### Find your way around

The app opens on a splash screen. **Get started** begins a guided tour of about two minutes; the next thing to tap has a gold ring.

**Help** (top right) is available on every screen:

- **Start the guided tour** restarts the demo.
- **More scenarios and setup** has nine guided scenarios, simulation switches and a library of 60 sample debriefs.
- **About CurbNotes** explains what the app does and how a curbnote works.

### Its files

| File | What it is |
|---|---|
| `index.html` | The page |
| `app.js` | Screens, navigation and the guided tours |
| `pipeline.js` | Returns the scripted card for a debrief |
| `today.js` | Moves the demo dates to the demo day |
| `data/prototype-data.js` | Synthetic contacts, appointments and debriefs |
| `styles/` | Design tokens and components |
| `assets/` | Logo marks and the persona photo |

## The rest of the repository

| Folder | What it is |
|---|---|
| `capstone/` | The PRD and the PRFAQ as Markdown, the evals overview and harness, the golden debriefs and the synthetic contacts |
| `prd/` | The PRD as a web page, built from the Markdown in `capstone/` |
| `decks/` | Both decks, each as a web page and a PDF |

To run the evals self-check, which needs no key and makes no model call:

```bash
cd capstone/evals && python3 test_score_facts.py
```
