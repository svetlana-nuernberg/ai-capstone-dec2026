/* CurbNotes click-through prototype.
 * Plain JS, no framework. State lives in S; render() redraws the phone.
 * Every screen uses the design system's cn- components; pt- classes are prototype chrome only.
 * All data is synthetic. Review cards come from the golden answer key through pipeline.js.
 */
(function () {
  "use strict";

  const D = window.CN_DATA;
  const DAY = D.day;
  const AGENT = DAY.agent;
  const DEB = Object.fromEntries(D.debriefs.map(d => [d.id, d]));
  const clone = o => JSON.parse(JSON.stringify(o));
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const icon = (name, cls = "") => `<span class="cn-icon ${cls}" aria-hidden="true">${name}</span>`;
  const plural = (n, word, many) => `${n} ${n === 1 ? word : (many || word + "s")}`;

  // ---------- Dates (the prototype's clock is simulated, in Laura's time zone) ----------
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const MONL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const WDL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const pad = n => String(n).padStart(2, "0");
  function parseT(s) {
    const m = String(s).match(/(\d+)-(\d+)-(\d+)(?:T(\d+):(\d+))?/);
    return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
  }
  const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const iso = d => `${isoDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const addMin = (d, n) => new Date(d.getTime() + n * 60000);
  const sameDay = (a, b) => isoDate(a) === isoDate(b);
  function fmtTime(d) { const h = d.getHours(); return `${h % 12 || 12}:${pad(d.getMinutes())} ${h >= 12 ? "PM" : "AM"}`; }
  const fmtDay = d => `${WD[d.getDay()]}, ${MON[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
  const fmtShort = d => `${MON[d.getMonth()]} ${d.getDate()}`;
  const fmtLong = d => `${WDL[d.getDay()]}, ${MON[d.getMonth()]} ${d.getDate()}`;
  const mmss = s => `${Math.floor(s / 60)}:${pad(Math.floor(s % 60))}`;
  function nextBusinessDay(d) { const n = new Date(d); do { n.setDate(n.getDate() + 1); } while (n.getDay() === 0 || n.getDay() === 6); return n; }

  // ---------- Values ----------
  function money(n) { n = Number(n); return n % 1000 === 0 ? `$${n / 1000}k` : `$${n.toLocaleString("en-US")}`; }
  function fmtVal(field, v) {
    if (v == null || v === "") return "—";
    if (Array.isArray(v)) return v.map(x => fmtVal(field, x)).join(" · ");
    if (["price_max", "price_min", "financing_amount"].includes(field) && !isNaN(Number(v))) return money(v);
    if (field === "timeline") return String(v).replace(/(\d+)-(\d+)/, "$1–$2");
    return String(v);
  }
  const TYPE_LABEL = { "buyer + seller": "Buyer and seller", buyer: "Buyer", seller: "Seller", "past client": "Past client", sphere: "Sphere", "referral partner": "Referral partner", investor: "Investor" };
  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
  const initials = c => (c.first_name[0] + c.last_name[0]).toUpperCase();
  const fullName = c => `${c.first_name} ${c.last_name}`;

  // ---------- State ----------
  let S = null;
  let recTimer = null;
  let toastTimer = null;
  let playTimer = null;

  function blankState(clockStr) {
    const contacts = {};
    clone(D.contacts).forEach(c => { contacts[c.id] = c; });
    return {
      clock: parseT(clockStr), contacts, appts: [], adhoc: [], cards: {}, cal: [], cardSeq: 0, taskSeq: 0,
      nav: [{ s: "today", p: {} }], lock: null, sheet: null, toast: null, rec: null, proc: null,
      query: "", heard: null, play: null, noteEdit: null, firstRun: false, conn: { calendar: true, crm: true }, nudgeDelay: AGENT.nudge_delay_min, forceDebrief: null,
      sw: { airplane: false, fail: false, driving: false }, tour: null, lastApproval: null, reviewShownAt: null,
      libNote: null, libOpen: S ? S.libOpen : false, undo: null,
      onboard: null, coachMin: false,
      login: null, // set while Laura is logged out: the simulated login screen shows instead of the app
      tip: null, // the id of the open info popover (compliance wording behind an info button), or null
      tourOffer: null, // a scenario id while its tour is offered in the collapsed coach bar but not running
      viewDay: null, // the day the Today screen shows, as YYYY-MM-DD; null means today
      recapDay: null, // the day the Curb Recap shows, as YYYY-MM-DD; null means today
    };
  }

  /* Laura's Tuesday. Each appointment's status follows the simulated clock: anything that ends later is
     upcoming; `target` makes one appointment "just ended" so its nudge can fire. */
  function initDay(clockStr, opts = {}) {
    // The demo day follows today's date (today.js). If the date changed since the page opened, move to it.
    const moved = CN_TODAY.sync();
    if (moved) clockStr = CN_TODAY.shiftStr(clockStr, moved);
    S = blankState(clockStr);
    const clk = S.clock;
    // The day before (DAY.earlier) fills the Curb Recap archive. The debrief library leaves it out, so each
    // golden debrief still runs against the clients as written.
    const earlier = opts.earlier === false ? [] : (DAY.earlier || []).map(a => ({ ...a, earlier: true }));
    [...DAY.appointments, ...DAY.tomorrow, ...earlier].forEach(a => {
      const ap = { ...a, startD: parseT(a.start), endD: parseT(a.end), cardId: null };
      if (opts.target === a.id) ap.status = "just_ended";
      else if (ap.endD > clk) ap.status = "upcoming";
      else if (a.status === "just_ended") ap.status = clk - ap.endD > 90 * 60000 ? "not_debriefed" : "just_ended";
      else if (a.status === "upcoming") ap.status = "not_debriefed"; // it has ended by now, with no curbnote
      else ap.status = a.status;
      S.appts.push(ap);
    });
    // Notes Laura already made today: reviewed ones are applied to the record; the rest wait in the queue.
    S.appts.forEach(ap => {
      if (ap.status !== "reviewed" && ap.status !== "not_reviewed") return;
      const card = makeCard(CNPipeline.scriptedResult(ap.debrief_id), ap.contact_id, ap.id, ap.endD);
      saveNote(card, ap.endD);
      card.status = "not_reviewed";
      if (ap.status === "reviewed") {
        Object.entries(ap.flag_decisions || {}).forEach(([k, v]) => { const it = item(card, k); if (it) it.decision = v; });
        approveCard(card, { silent: true, at: addMin(ap.endD, 2) });
      }
    });
  }

  const cur = () => S.nav[S.nav.length - 1];
  const appt = id => S.appts.find(a => a.id === id);
  const item = (card, key) => card.items.find(i => i.key === key);
  function go(s, p = {}, o = {}) {
    if (o.reset) S.nav = [{ s: "today", p: {} }];
    if (o.replace && S.nav.length > 1) S.nav.pop();
    if (!(o.reset && s === "today")) S.nav.push({ s, p });
    S.sheet = null; S.lock = null;
  }
  function back() { if (S.nav.length > 1) S.nav.pop(); S.sheet = null; }
  function tab(s) { S.nav = [{ s, p: {} }]; S.sheet = null; S.viewDay = null; S.recapDay = null; if (S.heard) { S.heard = null; S.query = ""; } }
  // Leaving a card for later: back to Today, or to the archived recap the note was started from.
  function leaveCard() { const d = S.recapDay; tab(d ? "recap" : "today"); S.recapDay = d; }
  // The nav is on every screen, so a tab can be tapped mid-note. A recording asks before it is thrown away;
  // a card that is still being built keeps its note; a card under review waits in the queue.
  function leaveTo(s) {
    const at = cur().s;
    if (at === "record" && S.rec) { S.sheet = { type: "discard", to: s }; return; }
    if (at === "processing" && S.proc) {
      if (S.proc.state === "error") ACT["keep-plain"]();
      else { const pr = S.proc; pr.cancelled = true; if (!pr.saved) { saveNote(S.cards[pr.cardId]); pr.saved = true; } showToast("Note saved. The card waits in your queue."); }
    }
    if (at === "review") { const k = S.cards[cur().p.cardId]; if (k && k.status === "not_reviewed") showToast("Your note is saved. The card waits in your queue."); }
    tab(s);
  }

  // ---------- Cards ----------
  function makeCard(res, contactId, apptId, at) {
    const id = "K" + (++S.cardSeq);
    const card = {
      id, debriefId: res.debriefId, source: res.source, contactId, apptId: apptId || null,
      transcript: res.transcript, seconds: res.seconds, items: [], fhReminder: false,
      status: "processing", plain: false, noteEdited: null, createdAt: iso(at || S.clock), changed: [], pending: 0,
    };
    fillCard(card, res);
    S.cards[id] = card;
    return card;
  }
  const LIST_FIELDS = ["must_haves", "deal_breakers", "budget_signals", "neighborhoods", "property_types", "property_condition", "life_event"]; // as in build_prototype.py
  function fillCard(card, res) {
    const items = [];
    // A live card's facts carry the field id only; the scripted ones already have a label.
    res.facts.forEach((f, i) => items.push({ key: "fact-" + i, kind: "fact", ...clone(f), label: f.label || D.meta.fields[f.field] || f.field, list: f.list != null ? f.list : LIST_FIELDS.includes(f.field), state: "selected" }));
    // An earlier day's appointment borrows a golden debrief recorded on another day, so its task dates are
    // counted again from when this note was made ("by Friday" is the Friday after it).
    const borrowed = card.apptId && appt(card.apptId) && appt(card.apptId).earlier;
    res.tasks.forEach((t, i) => items.push({ key: "task-" + i, kind: "task", ...clone(t), ...(borrowed && t.rule ? { due: CN_TODAY.resolve(t.rule, card.createdAt, t.params) } : {}), state: "selected" }));
    res.privateFlags.forEach((f, i) => items.push({ key: "private-" + i, kind: "private", ...clone(f), decision: "note", applied: false }));
    res.fairHousingFlags.forEach((f, i) => items.push({ key: "fh-" + i, kind: "fh", ...clone(f), decision: "note", applied: false }));
    res.otherPeople.forEach((p, i) => items.push({ key: "person-" + i, kind: "person", ...clone(p) }));
    card.items = items;
    card.transcript = res.transcript;
    card.seconds = res.seconds;
    card.fhReminder = res.fairHousingReminder;
    card.debriefId = res.debriefId;
    card.source = res.source;
  }
  const flags = card => card.items.filter(i => i.kind === "private" || i.kind === "fh");

  // The note as saved: private and fair housing passages stay in it, each with a tag that names the risk.
  // The words are highlighted in the tag's colour and the tags sit together after the note, so nothing breaks up the sentence.
  // Until Laura approves the card the highlight is also underlined. To take words out, Laura edits the note.
  const flagLabel = f => f.kind === "fh" ? `Fair housing · ${f.characteristic}` : `Private · ${f.category}`;
  const tagHTML = f => `<span class="pt-tag pt-tag-${f.kind}">${icon(f.kind === "fh" ? "balance" : "lock", "sm")}${esc(f.label || flagLabel(f))}</span>`;
  const liveFlags = card => flags(card).filter(f => !f.wrong);
  function noteSegments(card, text) {
    let segs = [{ text: text != null ? text : card.noteEdited != null ? card.noteEdited : card.transcript }];
    flags(card).forEach(f => {
      // Two flags on the same words (a health detail that is also a disability): one passage, both tags.
      const same = segs.find(s => s.flags && s.text.toLowerCase() === f.quote.toLowerCase());
      if (same) { same.flags.push(f); return; }
      const out = [];
      segs.forEach(seg => {
        if (seg.flags) { out.push(seg); return; }
        const i = seg.text.toLowerCase().indexOf(f.quote.toLowerCase());
        if (i < 0) { out.push(seg); return; }
        out.push({ text: seg.text.slice(0, i) });
        out.push({ text: seg.text.slice(i, i + f.quote.length), flags: [f] });
        out.push({ text: seg.text.slice(i + f.quote.length) });
      });
      segs = out;
    });
    segs.forEach(s => { if (s.flags) { s.live = s.flags.filter(f => !f.wrong); } });
    return segs;
  }
  // Tagged words: the tag's colour behind them, underlined too while the card waits for review.
  const taggedHTML = (s, inner, lit) => `<span class="pt-tagged is-${s.live[0].kind}${lit ? " is-lit" : ""}">${inner}</span>`;
  // The tags for a run of text, once each, in the order the words appear.
  function tagsOf(segs) {
    const seen = new Set(), out = [];
    segs.forEach(s => (s.live || []).forEach(f => { const k = f.kind + "|" + (f.label || flagLabel(f)); if (!seen.has(k)) { seen.add(k); out.push(f); } }));
    return out;
  }
  // In Curb Recall a quote keeps its tag: the words highlighted, the tag after the quote.
  function recallQuoteHTML(card, quote) {
    if (!card) return `“${esc(quote)}”`;
    const segs = noteSegments(card, quote), tags = tagsOf(segs).map(tagHTML).join("");
    const q = segs.map(s => s.live && s.live.length ? taggedHTML(s, esc(s.text), false) : esc(s.text)).join("");
    return `“${q}”${tags ? " " + tags : ""}`; // the space lets a tag move to the next line
  }
  // Plain text. `safe` leaves tagged passages out, for one-line summaries that can reach the recap email.
  function noteText(card, safe) {
    return noteSegments(card).map(s => s.live && s.live.length && safe ? "…" : s.text).join("").replace(/\s+/g, " ").trim();
  }
  // The note, tagged words highlighted, then its tags on a line of their own.
  function noteHTML(card) {
    const play = S.play && S.play.cardId === card.id ? S.play.quote : null;
    const lit = card.status !== "reviewed";
    const segs = noteSegments(card), tags = tagsOf(segs);
    return segs.map(s => {
      let t = esc(s.text);
      if (play) {
        const i = s.text.toLowerCase().indexOf(play.toLowerCase());
        if (i >= 0) t = esc(s.text.slice(0, i)) + `<mark>${esc(s.text.slice(i, i + play.length))}</mark>` + esc(s.text.slice(i + play.length));
      }
      return s.flags && s.live.length ? taggedHTML(s, t, lit) : t;
    }).join("") + (tags.length ? `<span class="pt-note-tags">${tags.map(tagHTML).join("")}</span>` : "");
  }

  function saveNote(card, at) {
    const c = S.contacts[card.contactId];
    c.notes.push({ date: isoDate(at || S.clock), author: AGENT.name, text: "", cardId: card.id });
    if (card.apptId) { const ap = appt(card.apptId); ap.cardId = card.id; if (ap.status !== "reviewed") ap.status = "not_reviewed"; }
  }

  function applyFact(c, it, card, at) {
    const f = it.field, v = it.value;
    const p = c.preferences = c.preferences || {};
    c.curb = c.curb || {};
    c.curb[f] = { value: v, quote: it.quote, date: isoDate(at), cardId: card.id };
    const listIn = (obj, key) => {
      obj[key] = Array.isArray(obj[key]) ? obj[key] : (obj[key] ? [obj[key]] : []);
      const i = it.replaces != null ? obj[key].findIndex(x => String(x) === String(it.replaces)) : -1;
      if (i >= 0) obj[key][i] = v; else obj[key].push(v);
    };
    switch (f) {
      case "timeline": c.timeline = v; break;
      case "motivation": case "timing": case "price_max": case "beds_min": case "listing_terms": case "preferred_contact": p[f] = v; break;
      case "must_haves": case "deal_breakers": case "budget_signals": case "neighborhoods": case "property_types": listIn(p, f); break;
      case "financing_status": c.financing = c.financing || {}; c.financing.status = v; break;
      case "financing_amount": c.financing = c.financing || {}; c.financing.amount = v; break;
      case "loan_type": c.financing = c.financing || {}; c.financing.loan_type = v; break;
      case "current_housing": c.current_housing = v; break;
      case "life_event": {
        c.life_events = c.life_events || [];
        const ev = it.replaces != null ? c.life_events.find(e => e.event === it.replaces) : null;
        if (ev) ev.event = v; else c.life_events.push({ date: isoDate(at), event: v, category: "life", sensitivity: "none" });
        break;
      }
      case "property_condition": listIn(c.curb, "_condition"); break;
    }
    if (!card.changed.includes(f)) card.changed.push(f);
  }

  function approveCard(card, o = {}) {
    const at = o.at || S.clock;
    if (!o.silent) S.undo = { cardId: card.id, snap: clone({ contacts: S.contacts, appts: S.appts, cards: S.cards, cal: S.cal, adhoc: S.adhoc, taskSeq: S.taskSeq }) };
    const c = S.contacts[card.contactId];
    const r = { nf: 0, nt: 0, sk: 0, tasks: [], filed: 0, tags: 0 };
    card.items.forEach(it => {
      if (it.kind === "fact") {
        if (it.state === "selected") { applyFact(c, it, card, at); it.state = "approved"; r.nf++; }
        else if (it.state !== "approved") r.sk++;
      } else if (it.kind === "task") {
        if (it.state === "selected") {
          const t = { id: "N" + (++S.taskSeq), title: it.title, due: it.due, type: "task", status: "open", cardId: card.id };
          c.tasks.push(t); S.cal.push({ ...t, contactId: c.id }); it.taskId = t.id; it.state = "approved"; r.nt++; r.tasks.push(t);
        } else if (it.state !== "approved") r.sk++;
      } else if ((it.kind === "private" || it.kind === "fh") && !it.applied) {
        it.applied = true;
        if (it.decision === "file" && !it.wrong) {
          // Filed by Laura's choice: her own words, with the tag that names the risk. Never a field value.
          c.filed_details = c.filed_details || [];
          c.filed_details.push({ date: isoDate(at), quote: it.quote, kind: it.kind, label: flagLabel(it), cardId: card.id, key: it.key });
          r.filed++;
        }
      }
    });
    r.tags = liveFlags(card).length;
    card.status = "reviewed";
    card.reviewedAt = iso(at);
    c.last_contacted = isoDate(at);
    if (card.apptId) appt(card.apptId).status = "reviewed";
    else if (!S.adhoc.includes(card.id)) S.adhoc.push(card.id);
    return r;
  }

  // ---------- After approval: Laura updates what was saved, by hand ----------
  function correctFact(card, it, v) {
    const c = S.contacts[card.contactId];
    const was = it.value, keep = it.replaces;
    it.value = v; it.replaces = was;           // swap the saved value for the new one
    applyFact(c, it, card, S.clock);
    it.replaces = keep; it.corrected = true;
  }
  function correctTask(card, it, title, due) {
    it.title = title; it.due = due; it.corrected = true;
    const c = S.contacts[card.contactId];
    [...(c.tasks || []), ...S.cal].filter(t => t.id === it.taskId).forEach(t => { t.title = title; t.due = due; });
  }
  function changeFlag(card, it, v) {
    if (it.decision === v) return;
    const c = S.contacts[card.contactId];
    c.filed_details = (c.filed_details || []).filter(d => !(d.cardId === card.id && d.key === it.key));
    it.decision = v;
    if (v === "file") c.filed_details.push({ date: isoDate(S.clock), quote: it.quote, kind: it.kind, label: flagLabel(it), cardId: card.id, key: it.key });
    showToast({ note: "Kept in the note only. The tag stays on it.", file: `Filed to ${fullName(c)}'s record with its tag.` }[v]);
  }

  // ---------- Which scripted debrief does a recording use? ----------
  function pickDebrief(contactId, apptId) {
    if (S.forceDebrief && DEB[S.forceDebrief] && DEB[S.forceDebrief].contact_id === contactId) return S.forceDebrief;
    if (apptId) return appt(apptId).debrief_id;
    const h = DAY.ad_hoc.find(a => a.contact_id === contactId && sameDay(parseT(a.at), S.clock));
    if (h) return h.debrief_id;
    const list = D.debriefs.filter(d => d.contact_id === contactId);
    const adhoc = list.find(d => d.trigger.type === "ad hoc search");
    return (adhoc || list[0] || {}).id || null;
  }

  // ---------- Client search: spelling and sound ----------
  const normName = s => s.toLowerCase().replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim();
  function lev(a, b) {
    const m = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) m[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return m[a.length][b.length];
  }
  const sim = (a, b) => 1 - lev(a, b) / Math.max(a.length, b.length, 1);
  function sound(w) {
    w = w.replace(/^c/, "k").replace(/ph/g, "f").replace(/th/g, "t").replace(/h/g, "");
    const map = { b: 1, f: 1, p: 1, v: 1, c: 2, g: 2, j: 2, k: 2, q: 2, s: 2, x: 2, z: 2, d: 3, t: 3, l: 4, m: 5, n: 5, r: 6 };
    let out = w[0] || "", last = map[w[0]];
    for (const ch of w.slice(1)) { const code = map[ch]; if (code && code !== last) out += code; last = code; }
    return (out + "000").slice(0, 4);
  }
  function score(c, q) {
    q = normName(q); if (!q) return 0;
    const first = c.first_name.toLowerCase(), last = c.last_name.toLowerCase(), full = `${first} ${last}`;
    let s = sim(q, full);
    if (full.startsWith(q)) s = Math.max(s, 0.95);
    const parts = q.split(" ");
    if (parts.length === 1) s = Math.max(s, sim(q, first) * 0.95, sim(q, last) * 0.95);
    if (parts.length >= 2 && sound(parts[0]) === sound(first) && sound(parts[parts.length - 1]) === sound(last)) s = Math.max(s, 0.85);
    return s;
  }
  function searchContacts(q, min) {
    return Object.values(S.contacts).map(c => ({ c, s: score(c, q) })).filter(x => x.s >= min).sort((a, b) => b.s - a.s).map(x => x.c);
  }

  // ---------- Actions ----------
  function startRecording(contactId, apptId, typed) {
    if (futureView()) { showToast("Nothing to record yet: that day hasn't happened."); return; }
    const debriefId = pickDebrief(contactId, apptId);
    S.forceDebrief = null;
    S.rec = { contactId, apptId: apptId || null, debriefId, started: Date.now(), elapsed: 0, paused: false, typed: !!typed, text: "" };
    go("record");
    startTimer();
  }
  function startTimer() {
    clearInterval(recTimer);
    let lastTick = Date.now();
    recTimer = setInterval(() => {
      const r = S && S.rec;
      if (!r) { clearInterval(recTimer); return; }
      const now = Date.now();
      if (!r.paused && !r.typed) r.elapsed += (now - lastTick) / 1000;
      lastTick = now;
      const t = document.getElementById("pt-timer");
      if (t) { t.textContent = mmss(r.elapsed); t.setAttribute("aria-label", `Recorded ${mmss(r.elapsed)}`); }
      const cue = document.getElementById("pt-cue");
      if (cue) cue.textContent = cueText(r);
      const pr = document.getElementById("pt-prompter");
      if (pr) { pr.innerHTML = prompterHTML(); syncPrompter(); }
    }, 250);
  }

  function finishRecording() {
    const r = S.rec;
    clearInterval(recTimer);
    const d = DEB[r.debriefId];
    const typedText = r.typed ? (document.getElementById("pt-typed") || {}).value || r.text : null;
    let res = CNPipeline.scriptedResult(r.typed && !useScript(r, typedText) ? null : r.debriefId, typedText);
    if (r.typed && !useScript(r, typedText)) res = CNPipeline.scriptedResult(null, typedText);
    // The card starts empty; the note is saved once it's transcribed.
    const empty = { ...res, facts: [], tasks: [], privateFlags: [], fairHousingFlags: [], otherPeople: [], fairHousingReminder: false };
    const card = makeCard(empty, r.contactId, r.apptId);
    S.proc = { cardId: card.id, debriefId: res.debriefId, typedText, step: 0, state: S.sw.airplane ? "offline" : "running", saved: false, secs: d && !r.typed ? Math.max(Math.round(r.elapsed), 0) || d.seconds : 0 };
    S.rec = null;
    go("processing", {}, { replace: true });
    if (S.proc.state === "running") runPipeline();
  }
  const useScript = (r, text) => !!r.debriefId && (!text || text.trim() === DEB[r.debriefId].transcript.trim());

  async function runPipeline() {
    const pr = S.proc;
    if (!pr) return;
    pr.state = "running"; pr.step = 0;
    const card = S.cards[pr.cardId];
    const fail = S.sw.fail;
    try {
      const res = await CNPipeline.processDebrief({
        debriefId: pr.debriefId, typedText: pr.typedText, fail,
        onStep: i => {
          if (S.proc !== pr) return;
          pr.step = i;
          if (i === 1 && !pr.saved) { saveNote(card); pr.saved = true; }
          render();
        },
      });
      if (S.proc !== pr) return;
      fillCard(card, res);
      card.status = "not_reviewed";
      S.proc = null;
      if (pr.cancelled) { render(); return; }
      if (cur().s === "processing") go("review", { cardId: card.id }, { replace: true });
      render();
    } catch (e) {
      if (S.proc !== pr) return;
      pr.state = "error";
      render();
    }
  }

  function showToast(text, undo) {
    S.toast = { text, undo: !!undo, id: Date.now() };
    clearTimeout(toastTimer);
    const id = S.toast.id;
    toastTimer = setTimeout(() => { if (S.toast && S.toast.id === id) { S.toast = null; render(); } }, 4000);
  }

  function doApprove(cardId) {
    const card = S.cards[cardId];
    const c = S.contacts[card.contactId];
    const secs = S.reviewShownAt ? (performance.now() - S.reviewShownAt) / 1000 : null;
    const wasReviewed = card.status === "reviewed";
    const r = approveCard(card);
    if (secs != null && !wasReviewed) S.lastApproval = { secs, name: fullName(c) };
    let msg;
    if (r.nf || r.nt) {
            const parts = [];
      if (r.nf) parts.push(plural(r.nf, "field"));
      if (r.nt) parts.push(`${plural(r.nt, "task")} (${r.tasks.map(x => fmtShort(parseT(x.due))).join(", ")})`);
      msg = `Saved to ${fullName(c)}: ${parts.join(", ")}; note reviewed.`;
    } else msg = "Note reviewed. Nothing else to save.";
    if (r.sk) msg += ` ${r.sk} skipped.`;
    if (r.filed) msg += ` ${plural(r.filed, "detail")} filed with ${r.filed === 1 ? "its tag" : "their tags"}.`;
    if (r.tags) msg += ` ${plural(r.tags, "tag")} ${r.tags === 1 ? "stays" : "stay"} on the note.`;
    showToast(msg, true);
    go("client", { contactId: card.contactId, apptId: card.apptId, changedCard: card.id }, { replace: true });
  }

  function undoApprove() {
    if (!S.undo) return;
    const { cardId, snap } = S.undo;
    Object.assign(S, snap);
    S.appts.forEach(a => { a.startD = new Date(a.startD); a.endD = new Date(a.endD); });
    S.undo = null; S.toast = null;
    go("review", { cardId }, { replace: true });
  }

  function openAppt(ap) {
    if (ap.status === "not_reviewed" && ap.cardId) go("review", { cardId: ap.cardId });
    else go("client", { contactId: ap.contact_id, apptId: ap.id });
  }

  // Saying a name is a search of the Clients list. One clear match opens that client; several close
  // matches are listed with details that tell them apart; none says so. Recording starts from the client's card.
  function spokenSearch(name) {
    const cands = searchContacts(name, 0.78);
    if (cur().s !== "clients") tab("clients");
    S.query = name;
    S.heard = { query: name, ids: cands.slice(0, 3).map(c => c.id) };
    if (cands.length === 1) go("client", { contactId: cands[0].id });
  }

  /* Maria Lopez's next meeting is the listing prep meeting her curbnote scheduled ("in early May").
     Its date is the approved task's date, so the meeting follows the card even if Laura changed the date there. */
  const HERO = "D51";
  function prepDue() {
    const t = S.cal.find(x => S.cards[x.cardId] && S.cards[x.cardId].debriefId === HERO);
    return t ? t.due : DEB[HERO].tasks[0].due;
  }
  function goPrepMeeting() {
    const due = prepDue();
    const c = S.contacts[DEB[HERO].contact_id];
    S.clock = parseT(`${due}T08:45`);
    // Months have passed: notes that were waiting have been reviewed, and earlier to-dos are done.
    Object.values(S.cards).filter(k => k.status === "not_reviewed").forEach(k => approveCard(k, { silent: true, at: parseT(k.createdAt) }));
    Object.values(S.contacts).forEach(x => (x.tasks || []).forEach(t => { if (t.due < due) t.status = "done"; }));
    let ap = appt("M1");
    if (!ap) {
      ap = { id: "M1", debrief_id: null, contact_id: c.id, type: "Listing prep meeting", place: appt("A6").place, startD: parseT(`${due}T09:00`), endD: parseT(`${due}T10:00`), status: "upcoming", cardId: null, summary: null };
      S.appts.push(ap);
    }
    S.lock = null; S.toast = null; S.undo = null; S.viewDay = null; S.recapDay = null;
    S.nav = [{ s: "today", p: {} }, { s: "client", p: { contactId: c.id, apptId: ap.id } }];
  }

  function goRecap() {
    S.clock = parseT(`${DAY.date}T19:00`);
    S.lock = null; S.toast = null;
    tab("recap");
  }

  const ACT = {
    back: () => back(),
    go: el => go(el.dataset.s),
    tab: el => leaveTo(el.dataset.s),
    "open-nudge": () => openNudge(appt(S.lock.apptId)),
    notifs: () => { S.sheet = { type: "notifs" }; },
    // A curbnote made without an appointment can be put on the calendar afterwards, for the record.
    // A short sheet asks for the title and times first; it suggests the half hour before the note was recorded.
    "log-meeting": el => {
      const card = S.cards[el.dataset.card];
      if (!card || card.apptId) return;
      const endD = parseT(card.createdAt), startD = addMin(endD, -30);
      const h = DAY.ad_hoc.find(x => x.debrief_id === card.debriefId);
      S.sheet = { type: "logmeet", cardId: card.id, title: h ? h.type.replace(/\s*\(.*\)$/, "") : "Meeting", start: iso(startD).slice(11), end: iso(endD).slice(11), error: null };
    },
    "log-save": () => {
      const sh = S.sheet, card = S.cards[sh.cardId];
      if (!card || card.apptId) { S.sheet = null; return; }
      const val = id => (document.getElementById(id) || {}).value || "";
      sh.title = val("pt-log-title").trim() || "Meeting"; sh.start = val("pt-log-start") || sh.start; sh.end = val("pt-log-end") || sh.end;
      const day = card.createdAt.slice(0, 10), startD = parseT(`${day}T${sh.start}`), endD = parseT(`${day}T${sh.end}`), id = "L" + card.id;
      if (!(endD > startD)) { sh.error = "The end time has to be after the start time."; return; }
      S.appts.push({ id, debrief_id: card.debriefId, contact_id: card.contactId, type: sh.title, place: "Added from your curbnote", start: iso(startD), end: iso(endD), startD, endD,
        status: card.status === "reviewed" ? "reviewed" : "not_reviewed", cardId: card.id, logged: true });
      card.apptId = id;
      S.adhoc = S.adhoc.filter(x => x !== card.id);
      S.sheet = null;
      showToast(`Added to your calendar: ${sh.title} with ${fullName(S.contacts[card.contactId])}, ${fmtDay(startD)}, ${fmtTime(startD)}–${fmtTime(endD)}.`);
    },
    "unlog-meeting": el => {
      const ap = appt(el.dataset.appt);
      if (!ap || !ap.logged) return;
      const card = S.cards[ap.cardId];
      S.appts = S.appts.filter(a => a !== ap);
      card.apptId = null;
      if (card.status === "reviewed" && !S.adhoc.includes(card.id)) S.adhoc.push(card.id);
      showToast("Removed from your calendar. The curbnote stays.");
    },
    "open-notif": el => openNudge(appt(el.dataset.appt)),
    unlock: () => { S.lock = null; tab("today"); },
    // Log out and back in: a simulated sign-in. The day's notes and cards stay as they are.
    logout: () => { S.login = { filled: false }; S.sheet = null; S.tour = null; S.toast = null; },
    "login-fill": () => { if (S.login) S.login.filled = true; },
    login: () => { if (!S.login || !S.login.filled) return; S.login = null; tab("today"); showToast(`Logged in as ${AGENT.name}.`); },
    "open-appt": el => openAppt(appt(el.dataset.appt)),
    "open-card": el => go("review", { cardId: el.dataset.card }),
    "open-contact": el => go("client", { contactId: el.dataset.contact }),
    record: el => startRecording(el.dataset.contact, el.dataset.appt || null, false),
    "record-typed": el => startRecording(el.dataset.contact, el.dataset.appt || null, true),
    "record-appt": el => { const ap = appt(el.dataset.appt); startRecording(ap.contact_id, ap.id, false); },
    pause: () => { S.rec.paused = !S.rec.paused; },
    done: () => finishRecording(),
    "cancel-rec": () => { S.sheet = { type: "discard" }; },
    discard: () => { clearInterval(recTimer); S.rec = null; const to = S.sheet && S.sheet.to; S.sheet = null; if (to) tab(to); else back(); },
    "keep-recording": () => { S.sheet = null; },
    "use-script": () => { const t = document.getElementById("pt-typed"); if (t && S.rec.debriefId) { t.value = DEB[S.rec.debriefId].transcript; S.rec.text = t.value; } },
    "save-typed": () => finishRecording(),
    retry: () => { S.sw.fail = false; runPipeline(); },
    "keep-plain": () => {
      const card = S.cards[S.proc.cardId];
      if (!S.proc.saved) saveNote(card);
      card.plain = true; card.status = "reviewed"; card.items = [];
      if (card.apptId) appt(card.apptId).status = "reviewed"; else S.adhoc.push(card.id);
      S.proc = null;
      showToast(`Saved as a plain note to ${fullName(S.contacts[card.contactId])}.`);
      go("client", { contactId: card.contactId, apptId: card.apptId }, { replace: true });
    },
    "cancel-proc": () => {
      const pr = S.proc; pr.cancelled = true;
      if (!pr.saved) { saveNote(S.cards[pr.cardId]); pr.saved = true; }
      showToast("Note saved. The card waits in your queue.");
      leaveCard();
    },
    toggle: el => { const it = item(S.cards[el.dataset.card], el.dataset.key); it.state = it.state === "selected" ? "skipped" : "selected"; },
    skip: el => { item(S.cards[el.dataset.card], el.dataset.key).state = "skipped"; },
    unskip: el => { item(S.cards[el.dataset.card], el.dataset.key).state = "selected"; },
    decide: el => {
      const card = S.cards[el.dataset.card], it = item(card, el.dataset.key);
      if (it.applied) changeFlag(card, it, el.dataset.v); else it.decision = el.dataset.v;
    },
    edit: el => { S.sheet = { type: "edit", cardId: el.dataset.card, key: el.dataset.key }; },
    "save-edit": () => {
      const card = S.cards[S.sheet.cardId];
      const it = item(card, S.sheet.key);
      const saved = it.state === "approved"; // already in the record: update it there too
      if (it.kind === "fact") {
        const raw = document.getElementById("pt-edit-value").value.trim();
        const v = ["price_max", "beds_min", "financing_amount"].includes(it.field) && raw !== "" && !isNaN(Number(raw)) ? Number(raw) : raw;
        if (saved) correctFact(card, it, v); else it.value = v;
      } else {
        const title = document.getElementById("pt-edit-title").value.trim() || it.title;
        const d = document.getElementById("pt-edit-date").value || it.due;
        if (saved) correctTask(card, it, title, d); else { it.title = title; it.due = d; }
      }
      it.edited = true; S.sheet = null;
      if (saved) showToast(`Updated in ${fullName(S.contacts[card.contactId])}'s record.`); else it.state = "selected";
    },
    "flag-wrong": el => {
      const card = S.cards[el.dataset.card], it = item(card, el.dataset.key);
      const c = S.contacts[card.contactId];
      it.wrong = !it.wrong;
      c.filed_details = (c.filed_details || []).filter(d => !(d.cardId === card.id && d.key === it.key));
      if (!it.wrong && it.applied && it.decision === "file") c.filed_details.push({ date: isoDate(S.clock), quote: it.quote, kind: it.kind, label: flagLabel(it), cardId: card.id, key: it.key });
      showToast(it.wrong ? "Tag removed. The words stay in your note." : "Tag put back.");
    },
    "never-said": () => { item(S.cards[S.sheet.cardId], S.sheet.key).state = "never_said"; S.sheet = null; },
    "close-sheet": () => { S.sheet = null; },
    "add-task": el => {
      const card = S.cards[el.dataset.card];
      const c = S.contacts[card.contactId];
      const key = "task-new-" + card.items.length;
      card.items.push({ key, kind: "task", title: `Follow up with ${c.first_name}`, due: isoDate(nextBusinessDay(S.clock)), time_phrase: null, quote: null, at: 0, state: "selected", added: true });
      S.sheet = { type: "edit", cardId: card.id, key };
    },
    play: el => {
      const it = item(S.cards[el.dataset.card], el.dataset.key);
      S.play = { cardId: el.dataset.card, quote: it.quote, at: it.at };
      clearTimeout(playTimer);
      playTimer = setTimeout(() => { S.play = null; render(); }, 3000);
      setTimeout(() => { const n = document.getElementById("pt-note"); if (n) n.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, 0);
    },
    "edit-note": el => { S.noteEdit = el.dataset.card; },
    "save-note": el => { const card = S.cards[el.dataset.card]; card.noteEdited = document.getElementById("pt-note-edit").value; S.noteEdit = null; },
    approve: el => doApprove(el.dataset.card),
    "review-later": () => { showToast("Your note is saved. The card waits in your queue."); leaveCard(); },
    undo: () => undoApprove(),
    "toast-close": () => { clearTimeout(toastTimer); S.toast = null; },
    say: () => { S.sheet = { type: "say" }; },
    "said": el => { S.sheet = null; spokenSearch(el.dataset.name); },
    "clear-query": () => { S.query = ""; S.heard = null; },
    "parked": () => { S.sw.driving = false; },
    connect: el => {
      const k = el.dataset.k;
      S.conn[k] = true;
      const both = S.conn.calendar && S.conn.crm;
      if (both) S.firstRun = false;
      showToast(both ? "Calendar and CRM connected. You'll get a nudge after each client appointment."
        : k === "calendar" ? "Calendar connected. Connect your CRM to finish." : "CRM connected. Connect your calendar to finish.");
    },
    "nudge-delay": el => { S.nudgeDelay = +el.dataset.min; showToast(`Nudges will arrive ${S.nudgeDelay} ${S.nudgeDelay === 1 ? "minute" : "minutes"} after an appointment ends.`); },
    // In-app intro, help and tour coach
    "onb-start": () => { S.onboard.i = 0; },
    "onb-next": () => { S.onboard.i = 1; },
    "onb-back": () => { S.onboard.i = 0; },
    "onb-done": () => { S.onboard = null; },
    intro: () => { S.onboard = splashState(); S.tour = null; S.sheet = null; },
    // About, from Help: the two intro screens on their own, over whatever Laura was doing. Closing them returns there.
    about: () => { S.onboard = { i: 0, t0: performance.now(), about: true }; S.sheet = null; },
    help: () => { S.sheet = { type: "help" }; },
    "pick-day": () => { const d = viewedDay(); S.sheet = { type: "day", y: d.getFullYear(), m: d.getMonth() }; },
    "cal-month": el => { const d = new Date(S.sheet.y, S.sheet.m + Number(el.dataset.step), 1); S.sheet = { type: "day", y: d.getFullYear(), m: d.getMonth() }; },
    "pick-date": el => { S.viewDay = el.dataset.d === isoDate(S.clock) ? null : el.dataset.d; S.sheet = null; },
    "view-today": () => { S.viewDay = null; S.sheet = null; },
    "recap-archive": () => { S.sheet = { type: "archive" }; },
    "recap-day": el => { S.recapDay = el.dataset.d; S.sheet = null; },
    "recap-today": () => { S.recapDay = null; S.sheet = null; },
    // No CRM is attached to the prototype, so the button says what it would do.
    "open-crm": el => { showToast(`Prototype: in the app, this opens ${fullName(S.contacts[el.dataset.contact])}'s record in your CRM.`); },
    "coach-min": () => { S.coachMin = !S.coachMin; },
    // Demo setup: a sheet inside the phone, opened from Help
    setup: () => { S.sheet = { type: "setup" }; },
    scenario: el => startScenario(el.dataset.id),
    // Get started (the splash): open the demo day at the nudge with the tour offered, not running.
    // Start tour in the collapsed coach bar runs it the usual way; Close preview puts the bar away.
    "get-started": () => { SCENARIOS.find(x => x.id === "demo").setup(); S.tourOffer = "demo"; },
    "offer-close": () => { S.tourOffer = null; },
    "tour-action": () => { const st = tourStep(); if (st && st.action) { st.action.fn(); advanceTour(); } },
    "end-tour": () => { S.tour = null; },
    "tour-show": () => { S.tourShow = true; S.coachMin = false; },
    sw: el => {
      const k = el.dataset.k;
      S.sw[k] = !S.sw[k];
      if (k === "airplane" && !S.sw.airplane && S.proc && S.proc.state === "offline") runPipeline();
    },
    library: el => loadDebrief(el.dataset.id),
    reset: () => { initDay(DAY.opens_at); S.lock = { apptId: "A6" }; },
    "first-run": () => { initDay(DAY.opens_at); S.firstRun = true; S.conn = { calendar: false, crm: false }; },
  };

  // ---------- Screens ----------
  function appbar(o) {
    let left = "";
    if (o.photo) left = `<button class="pt-avatar-btn" data-act="tab" data-s="settings" aria-label="Settings and profile"><img class="pt-photo" src="${AGENT.photo}" alt=""></button>`;
    else if (o.close) left = `<button class="cn-btn cn-btn-icon" data-act="${o.close}" aria-label="Close">${icon("close")}</button>`;
    else if (o.back !== false) left = `<button class="cn-btn cn-btn-icon" data-act="back" data-tour="back" aria-label="Back">${icon("arrow_back")}</button>`;
    return `<div class="pt-appbar"><div class="cn-appbar">${left}<div class="cn-appbar-text"${left ? "" : ' style="padding-left:12px"'}><p class="cn-appbar-title">${esc(o.title)}</p>${o.sub ? `<div class="cn-appbar-sub">${esc(o.sub)}</div>` : ""}</div>${o.right || ""}</div></div>`;
  }
  const TABS = ["today", "clients", "recap", "settings"];
  // The tab a screen belongs to: the last tab on the way here (a client opened from Clients stays under Clients).
  const navTab = () => { for (let i = S.nav.length - 1; i >= 0; i--) if (TABS.includes(S.nav[i].s)) return S.nav[i].s; return "today"; };
  function tabbar(curTab = navTab()) {
    const here = TABS.includes(cur().s);
    const t = (s, ic, label) => `<button class="cn-tab ${curTab === s ? "is-current" : ""}" data-act="tab" data-s="${s}" data-tour="tab-${s}" ${curTab === s && here ? 'aria-current="page"' : ""}>${icon(ic)}${label}</button>`;
    return `<nav class="cn-tabbar" aria-label="CurbNotes">${t("today", "today", "Today")}${t("clients", "group", "Clients")}${t("recap", "summarize", "Recap")}${t("settings", "settings", "Settings")}</nav>`;
  }
  const pill = (cls, ic, label, filled) => `<span class="cn-pill ${cls}">${icon(ic, filled ? "is-filled" : "")}${esc(label)}</span>`;
  // Compliance wording sits behind an info button: a popover that opens on tap and closes on the next tap anywhere outside it.
  const tipBtn = (id, label, cls = "") => `<button class="pt-tip-btn ${cls}" data-act="tip" data-id="${id}" aria-expanded="${S.tip === id}" aria-label="${esc(label)}">${icon("info", "sm")}</button>`;
  const tipHTML = (id, html, cls = "") => S.tip === id ? `<div class="pt-tip ${cls}" id="pt-tip" role="note">${html}</div>` : "";
  const TIPS = {
    fh: `<p><strong>Fair housing: handle with care.</strong> The tagged words may describe a characteristic protected by the federal Fair Housing Act: race, color, religion, sex, disability, familial status (such as having children) or national origin. State and local laws may protect more, such as age, marital status or source of income.</p><p>Don't let it shape which homes you show, what you say about a neighborhood or the terms you offer. Keep it only if it helps you serve your client. This reminder isn't legal advice. If you're unsure, ask your broker.</p>`,
    private: `<p><strong>Private: handle with care.</strong> The tagged words are personal to your client, such as health, money or a change at home. They stay in your note with this tag and are never filed to the record unless you choose.</p>`,
    debrief: `<p>Record your summary after the client has left, never the conversation. Recordings are deleted when you approve the card, or after 7 days.</p>`,
  };
  // The day the Today screen is showing: today, unless the day picker chose another.
  const viewedDay = () => S.viewDay ? parseT(`${S.viewDay}T12:00`) : S.clock;
  // A day ahead, opened from the day picker: those meetings haven't happened, so there is nothing to record.
  const futureView = () => !!S.viewDay && S.viewDay > isoDate(S.clock);
  // The day the Curb Recap is showing: today, unless the archive opened an earlier one.
  const recapDay = () => S.recapDay ? parseT(`${S.recapDay}T12:00`) : S.clock;
  const isPastAppt = ap => ap.endD < S.clock && !sameDay(ap.endD, S.clock);
  function apptPill(ap) {
    // Seen from a later day, an appointment that was still ahead (or had just ended) simply has no curbnote.
    const stale = (ap.status === "upcoming" || ap.status === "just_ended") && ap.endD < S.clock && !sameDay(ap.endD, S.clock);
    switch (stale ? "not_debriefed" : ap.status) {
      case "reviewed": return pill("cn-pill-saved", "check_circle", "Curbnoted", true);
      case "not_reviewed": return pill("cn-pill-waiting", "schedule", "Not yet reviewed");
      case "upcoming": return pill("cn-pill-neutral", "event", upLabel(ap));
      default: return pill("cn-pill-waiting", "mic_off", "Not debriefed");
    }
  }
  const upLabel = ap => ap.startD <= S.clock ? "In progress" : sameDay(ap.startD, S.clock) ? "Later today" : "Upcoming";
  const apptName = ap => { const c = S.contacts[ap.contact_id]; return fullName(c) + (ap.with ? ` & ${ap.with}` : ""); };
  const avatar = c => `<span class="cn-avatar">${initials(c)}</span>`;

  function scrLock() {
    const ap = appt(S.lock.apptId);
    const c = S.contacts[ap.contact_id];
    const nudge = S.sw.driving
      ? `<div class="cn-banner cn-banner-info" role="status">${icon("directions_car")}<div class="cn-banner-body"><strong>Nudges are held while you drive.</strong>Turn off Driving under Help, in Demo setup, to see it.</div></div>`
      : `<button class="cn-nudge" data-act="open-nudge" data-tour="nudge" aria-label="Notification from CurbNotes: How did the ${esc(ap.type.toLowerCase())} with ${esc(fullName(c))} go?"><img class="cn-nudge-app" src="assets/curbnotes-mark-light.svg" alt=""><span style="flex:1;min-width:0;display:block"><span class="cn-nudge-top"><span>CurbNotes</span><span>now</span></span><span class="cn-nudge-title" style="display:block">How did the ${esc(ap.type.toLowerCase())} with ${esc(fullName(c))} go?</span><span style="display:block">Add a curbnote.</span></span></button>`;
    return `<div class="pt-lock"><div class="pt-lock-time">${fmtTime(S.clock).replace(/ [AP]M/, "")}</div><div class="pt-lock-date">${fmtLong(S.clock)}</div>${nudge}<div class="pt-lock-hint">Lock screen · <button class="cn-link" data-act="unlock">Open CurbNotes</button></div></div>`;
  }

  // The nudges CurbNotes sent on a day: one per appointment that has ended, at its end time plus the nudge delay.
  // Whether a nudge is done is read from the appointment, so a note recorded from the lock screen, the
  // client card or the Recap marks it done here too.
  function notifsFor(day = viewedDay()) {
    if (!S.conn.calendar) return [];
    return S.appts.filter(a => sameDay(a.endD, day) && !a.logged).map(ap => ({ ap, at: addMin(ap.endD, S.nudgeDelay), done: !!ap.cardId })).filter(n => n.at <= S.clock).sort((a, b) => b.at - a.at);
  }
  const nudgeTitle = ap => `How did the ${ap.type.toLowerCase()} with ${fullName(S.contacts[ap.contact_id])} go?`;
  // A notification opens the client card with its appointment, ready to record: from the lock screen or from the bell.
  function openNudge(ap) { S.nav = [{ s: "today", p: {} }]; go("client", { contactId: ap.contact_id, apptId: ap.id }); }

  function scrToday() {
    const day = viewedDay(), isToday = !S.viewDay;
    const today = S.appts.filter(a => sameDay(a.startD, day)).sort((a, b) => a.startD - b.startD);
    const later = isToday ? S.appts.filter(a => a.startD > S.clock && !sameDay(a.startD, S.clock)) : [];
    const waiting = Object.values(S.cards).filter(k => k.status === "not_reviewed").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    let body = "";
    if (S.firstRun) {
      const need = [!S.conn.calendar && "calendar", !S.conn.crm && "CRM"].filter(Boolean);
      body += `<div class="cn-empty" style="margin-top:24px">${icon(S.conn.calendar ? "contacts" : "calendar_month", "lg")}<div class="cn-title">Connect your ${need.join(" and ")}</div><div class="cn-muted">${S.conn.calendar ? "Connect your CRM so CurbNotes can find your clients and save what you approve." : "Connect your calendar to get a nudge after each meeting."} You can still add a curbnote from a client's card.</div><button class="cn-btn cn-btn-primary" data-act="tab" data-s="settings" data-tour="open-settings">${icon("settings", "sm")}Open Settings</button><button class="cn-btn cn-btn-quiet" data-act="tab" data-s="clients">${icon("group", "sm")}Find a client</button></div>`;
      return screen({ top: appbar({ photo: true, title: "Today", sub: fmtLong(S.clock) }), body });
    }
    if (!isToday) body += `<div class="cn-banner cn-banner-info" role="status">${icon(day < S.clock ? "history" : "event_upcoming")}<div class="cn-banner-body"><strong>${day < S.clock ? "You're looking at a past day." : "You're looking at a day ahead."}</strong>${day < S.clock ? "" : "Curbnotes open once a meeting has happened. "}<button class="cn-link" data-act="view-today">Back to today</button></div></div>`;
    if (isToday && S.sw.driving) body += `<div class="cn-banner cn-banner-info" role="status">${icon("directions_car")}<div class="cn-banner-body"><strong>Review when you've parked.</strong>CurbNotes holds nudges and cards while you drive.</div></div>`;
    if (isToday && S.proc && S.proc.state === "offline") body += `<div class="cn-banner cn-banner-waiting" role="status">${icon("cloud_off")}<div class="cn-banner-body"><strong>1 curbnote saved on your phone, will sync.</strong>It uploads when you have signal.</div></div>`;
    if (isToday && waiting.length) body += `<div class="cn-banner cn-banner-waiting" role="status">${icon("schedule")}<div class="cn-banner-body"><strong>${plural(waiting.length, "note")} waiting for review</strong>Each note is already saved. <button class="cn-link" data-act="open-card" data-card="${waiting[0].id}">Review the oldest</button></div></div>`;
    const row = ap => {
      const c = S.contacts[ap.contact_id];
      return `<button class="cn-row pt-appt" data-act="open-appt" data-appt="${ap.id}" data-tour="appt-${ap.debrief_id}">${avatar(c)}<span class="cn-row-main"><span class="cn-row-name">${esc(apptName(ap))}</span><span class="pt-appt-type">${esc(ap.type)} · ${fmtTime(ap.startD)}</span><span class="cn-row-meta">${esc(ap.place)}</span><span class="pt-appt-pill">${apptPill(ap)}</span></span></button>`;
    };
    const debriefed = today.filter(a => a.status === "reviewed" || a.status === "not_reviewed").length;
    const ahead = !isToday && day > S.clock;
    // Follow-ups a curbnote put on the calendar for this day (not shown twice once they are an appointment).
    const followUps = S.cal.filter(t => t.due === isoDate(day) && !today.some(a => a.contact_id === t.contactId));
    if (today.length || isToday || !followUps.length) body += `<div class="cn-section-head"><h2 class="cn-title">Appointments</h2>${today.length || isToday ? `<span class="cn-count">${ahead ? `${today.length} scheduled` : `${debriefed} of ${today.length} debriefed`}</span>` : ""}</div>`;
    if (today.length) body += `<div class="cn-list">${today.map(row).join("")}</div>`;
    else if (isToday) body += `<div class="cn-empty">${icon("event_available", "lg")}<div class="cn-title">No appointments today</div><button class="cn-btn cn-btn-primary" data-act="tab" data-s="clients">${icon("group")}Find a client</button></div>`;
    else if (!followUps.length) body += `<div class="cn-empty">${icon("event_busy", "lg")}<div class="cn-title">No appointments scheduled</div><div class="cn-muted">Nothing is on your calendar for ${fmtDay(day)}.</div></div>`;
    if (followUps.length) body += `<div class="cn-section-head"><h2 class="cn-title">From your curbnotes</h2><span class="cn-count">${followUps.length} on your calendar</span></div><div class="cn-list">${followUps.map(t => { const c = S.contacts[t.contactId]; return `<button class="cn-row pt-appt" data-act="open-contact" data-contact="${c.id}">${avatar(c)}<span class="cn-row-main"><span class="cn-row-name">${esc(fullName(c))}</span><span class="pt-appt-type">${esc(t.title)}</span><span class="pt-appt-pill">${pill("cn-pill-neutral", "event_available", "Added by a curbnote")}</span></span></button>`; }).join("")}</div>`;
    const adhoc = S.adhoc.map(id => S.cards[id]).filter(k => sameDay(parseT(k.createdAt), day));
    if (adhoc.length) body += `<div class="cn-section-head"><h2 class="cn-title">Not on your calendar</h2></div><div class="cn-list">${adhoc.map(k => { const c = S.contacts[k.contactId]; return `<button class="cn-row pt-appt" data-act="open-contact" data-contact="${c.id}">${avatar(c)}<span class="cn-row-main"><span class="cn-row-name">${esc(fullName(c))}</span><span class="pt-appt-type">Curbnote · ${fmtTime(parseT(k.createdAt))}</span><span class="pt-appt-pill">${pill("cn-pill-saved", "check_circle", "Curbnoted", true)}</span></span></button>`; }).join("")}</div>`;
    if (later.length) body += `<div class="cn-section-head"><h2 class="cn-title">Tomorrow</h2></div><div class="cn-list">${later.map(row).join("")}</div>`;
    const notifs = notifsFor(day), need = notifs.filter(n => !n.done).length;
    const bell = `<button class="cn-btn cn-btn-icon pt-bell" data-act="notifs" data-tour="bell" aria-label="Notifications for ${isToday ? "today" : fmtDay(day)}: ${notifs.length ? `${notifs.length} received, ${need ? `${need} still ${need === 1 ? "needs" : "need"} a curbnote` : "all have a curbnote"}` : "none yet"}">${icon("notifications")}${need ? `<span class="pt-bell-badge" aria-hidden="true">${need}</span>` : ""}</button>`;
    const pick = `<button class="cn-btn cn-btn-icon" data-act="pick-day" aria-label="Choose a day. Showing ${isToday ? "today, " : ""}${fmtLong(day)}">${icon("calendar_month")}</button>`;
    return screen({ top: appbar({ photo: true, title: isToday ? "Today" : fmtLong(day), sub: isToday ? `${fmtLong(S.clock)} · ${fmtTime(S.clock)}` : `${day.getFullYear()} · today is ${fmtShort(S.clock)}`, right: bell + pick }), body });
  }

  function scrClients() {
    const h = S.heard;
    const list = h ? h.ids.map(id => S.contacts[id]) : Object.values(S.contacts).filter(c => !S.query || score(c, S.query) >= 0.6)
      .sort((a, b) => S.query ? score(b, S.query) - score(a, S.query) : a.last_name.localeCompare(b.last_name) || a.first_name.localeCompare(b.first_name));
    const said = h && h.ids.length > 1 ? `<div class="cn-caption" style="margin-bottom:8px">You said “${esc(h.query)}” · ${h.ids.length} clients match. Each row shows a detail that tells them apart.</div>` : "";
    const body = `${searchField("Find a client", true)}<div id="pt-results">${said}${clientRows(list, !!h)}</div>`;
    return screen({ top: appbar({ photo: true, title: "Clients", sub: `${Object.keys(S.contacts).length} contacts in your CRM` }), body });
  }
  // detail: after a spoken search, each row shows what tells close matches apart.
  function clientRows(list, detail) {
    if (!list.length) return `<div class="cn-banner cn-banner-info" role="status">${icon("search_off")}<div class="cn-banner-body"><strong>No client named “${esc(S.query)}”.</strong>Search again, or check the spelling. CurbNotes doesn't create contacts.</div></div>`;
    const meta = c => detail
      ? `${c.home_address.street.split(",")[0]}, ${c.home_address.city} · ${c.last_contacted ? "last contact " + fmtShort(parseT(c.last_contacted)) : "no contact yet"} · phone ending ${c.phones.primary.slice(-4)}`
      : `${TYPE_LABEL[c.contact_type] || c.contact_type} · ${c.home_address.city}`;
    // Every row can start a note without opening the client: the mic records, the keyboard types.
    const forWhom = c => `data-contact="${c.id}" data-appt=""`;
    return `<div class="cn-list">${list.map(c => `<div class="cn-row pt-crow"><button class="pt-crow-main" data-act="open-contact" data-contact="${c.id}">${avatar(c)}<span class="cn-row-main"><span class="cn-row-name">${esc(fullName(c))}</span><span class="cn-row-meta"${detail ? ' style="white-space:normal"' : ""}>${esc(meta(c))}</span></span></button><button class="cn-btn cn-btn-icon pt-crow-mic" data-act="record" ${forWhom(c)}${detail ? ` data-tour="match-${c.id}"` : ""} aria-label="Record a curbnote for ${esc(fullName(c))}">${icon("mic", "is-filled")}</button><button class="cn-btn cn-btn-icon" data-act="record-typed" ${forWhom(c)} aria-label="Type a note for ${esc(fullName(c))}">${icon("keyboard")}</button></div>`).join("")}</div>`;
  }
  function searchField(label, mic) {
    return `<div class="cn-field cn-search"><label for="pt-q" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">${label}</label>${icon("search")}<input id="pt-q" placeholder="${mic ? "Type or say a name" : "Type a name"}" value="${esc(S.query)}" autocomplete="off">${S.query ? `<button class="cn-btn cn-btn-icon" data-act="clear-query" aria-label="Clear">${icon("close")}</button>` : ""}${mic ? `<button class="cn-btn cn-btn-icon" data-act="say" data-tour="say" aria-label="Say a name">${icon("mic")}</button>` : ""}</div>`;
  }

  function recordRows(c, changed) {
    const p = c.preferences || {};
    const fin = c.financing && c.financing.status && c.financing.status !== "not applicable" ? cap(c.financing.status) + (c.financing.amount ? ` · ${money(c.financing.amount)}` : "") + (c.financing.loan_type ? ` · ${c.financing.loan_type}` : "") : null;
    // Property details and Property insights are groups of sub-fields, named the way most CRMs name them.
    // "Looking for" is the next home (buying criteria); "Current home" is the one they own.
    const has = (f) => changed && changed.includes(f);
    // Each pair is [label, value, changed]: only the line a curbnote changed turns green.
    const sub = (title, pairs) => { const on = pairs.filter(x => x[1] != null && x[1] !== ""); return on.length ? `<span class="pt-kv-sub">${title}</span>${on.map(([l, v, ch]) => `<span class="pt-kv-l">${l}</span><span><span class="${ch ? "pt-changed" : ""}">${esc(v)}</span></span>`).join("")}` : ""; };
    const h = c.property, yrs = n => n == null ? null : `${n} ${n === 1 ? "year" : "years"}`;
    const details = sub("Looking for", [["Bedrooms", p.beds_min != null ? `${p.beds_min}+` : null, has("beds_min")], ["Total baths", p.baths_min != null ? `${p.baths_min}+` : null]])
      + (h ? sub("Current home", [["Year built", h.year_built], ["Living area", h.sqft ? `${Number(h.sqft).toLocaleString("en-US")} sq ft` : null], ["Lot size", h.lot_acres ? `${h.lot_acres} acres` : null], ["Bedrooms", h.beds], ["Total baths", h.baths]]) : "");
    const filed = c.curb && c.curb._condition ? c.curb._condition.join(" · ") : null;
    const insights = (h ? sub("Current home", [["House age", h.year_built ? yrs(S.clock.getFullYear() - h.year_built) : null], ["Roof age", yrs(h.roof_age_years)], ["HVAC age", yrs(h.hvac_age_years)], ["Condition", h.condition_notes]]) : "")
      + sub("From your curbnotes", [["Noted", filed, has("property_condition")]]);
    const detailsHTML = details ? { html: details } : null, insightsHTML = insights ? { html: insights } : null;
    const rows = [
      ["Timeline", fmtVal("timeline", c.timeline), "timeline"],
      ["Timing", p.timing, "timing"],
      ["Motivation", p.motivation, "motivation"],
      ["Must-haves", fmtVal("must_haves", p.must_haves), "must_haves"],
      ["Deal-breakers", fmtVal("deal_breakers", p.deal_breakers), "deal_breakers"],
      ["Budget signals", fmtVal("budget_signals", p.budget_signals), "budget_signals"],
      ["Property details", detailsHTML, "beds_min"],
      ["Max price", p.price_max ? money(p.price_max) : null, "price_max"],
      ["Financing", fin, "financing_status"],
      ["Property insights", insightsHTML, "property_condition"],
    ].filter(r => r[1] != null && r[1] !== "" && r[1] !== "—");
    return rows.map(([k, v, f]) => {
      const ch = changed && changed.includes(f);
      const saved = ch ? `<span class="pt-kv-src">${icon("check_circle", "sm is-filled")}Saved after you approved</span>` : "";
      // The two property rows are groups: they mark their own changed line.
      if (v && v.html) return `<div class="pt-kv"><span class="pt-kv-k">${k}</span><span class="pt-kv-v pt-kv-group">${v.html}</span>${saved}</div>`;
      return `<div class="pt-kv"><span class="pt-kv-k">${k}</span><span class="pt-kv-v ${ch ? "pt-changed" : ""}">${esc(v)}</span>${saved}</div>`;
    }).join("");
  }

  // Details Laura chose to file: her own words, each with the tag that names the risk.
  function filedHTML(c) {
    const list = c.filed_details || [];
    if (!list.length) return "";
    return `<div class="pt-kv"><span class="pt-kv-k">Tagged details</span><span class="pt-kv-v cn-stack" style="gap:8px">${list.map(d => `<span class="cn-stack" style="gap:2px"><span>${tagHTML(d)}</span><span>“${esc(d.quote)}”</span><span class="cn-caption">Your words, filed by you on ${fmtShort(parseT(d.date))}</span></span>`).join("")}</span></div>`;
  }

  function recallHTML(c) {
    const curb = Object.entries(c.curb || {}).filter(([k]) => !k.startsWith("_")).sort((a, b) => b[1].date.localeCompare(a[1].date));
    const facts = curb.slice(0, 4).map(([f, v]) => `<div class="cn-recall-fact"><span class="cn-recall-k">${esc(D.meta.fields[f] || f)}</span><span class="cn-recall-v">${esc(fmtVal(f, v.value))}</span><span class="cn-recall-src">${recallQuoteHTML(S.cards[v.cardId], v.quote)} <span style="white-space:nowrap">· your curbnote, ${fmtShort(parseT(v.date))}</span></span></div>`);
    if (!facts.length) {
      const p = c.preferences || {};
      [["Timeline", fmtVal("timeline", c.timeline)], ["Motivation", p.motivation], ["Must-haves", fmtVal("must_haves", p.must_haves)]]
        .filter(x => x[1] && x[1] !== "—").forEach(([k, v]) => facts.push(`<div class="cn-recall-fact"><span class="cn-recall-k">${k}</span><span class="cn-recall-v">${esc(v)}</span><span class="cn-recall-src">From your CRM record</span></div>`));
    }
    const next = (c.tasks || []).filter(t => t.status !== "done" && t.due >= isoDate(S.clock)).sort((a, b) => a.due.localeCompare(b.due))[0];
    if (next) facts.push(`<div class="cn-recall-fact"><span class="cn-recall-k">Next step</span><span class="cn-recall-v">${esc(next.title)} · <span class="cn-date">${fmtShort(parseT(next.due))}</span></span><span class="cn-recall-src">${next.cardId ? "Task from your curbnote, on your calendar" : "Task in your CRM"}</span></div>`);
    if (!facts.length) return "";
    const last = c.last_contacted ? `Last met ${fmtShort(parseT(c.last_contacted))}` : "No meeting yet";
    return `<div class="cn-card cn-card-pad cn-recall"><div class="cn-section-head" style="padding:0"><h3 class="cn-title">Curb Recall</h3><span class="cn-caption">${last}</span></div>${facts.join("")}</div>`;
  }

  function notesHTML(c) {
    const notes = [...(c.notes || [])].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
    if (!notes.length) return `<div class="cn-caption">No notes yet.</div>`;
    return notes.map(n => {
      const card = n.cardId ? S.cards[n.cardId] : null;
      const label = card ? (card.status === "reviewed" ? pill("cn-pill-reviewed", "task_alt", "Reviewed") : pill("cn-pill-waiting", "schedule", "Not yet reviewed")) : "";
      const text = card ? noteHTML(card) : esc(n.text);
      const open = card && card.status !== "processing" ? `<button class="cn-link" data-act="open-card" data-card="${card.id}" data-tour="open-${card.debriefId}">${card.status === "reviewed" ? "Edit" : "Review"}</button>` : "";
      return `<div class="cn-stack" style="gap:2px"><div class="cn-caption" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${fmtShort(parseT(n.date))}${card ? " · Curbnote" : ""}${card && card.noteEdited != null ? " · edited by you" : ""} ${label}${open}</div><div>${text}</div></div>`;
    }).join(`<hr class="cn-hr">`);
  }

  function scrClient(p) {
    const c = S.contacts[p.contactId];
    const ap = p.apptId ? appt(p.apptId) : null;
    const changedCard = p.changedCard ? S.cards[p.changedCard] : null;
    let banner = "";
    if (ap) {
      const when = ap.endD <= S.clock
        ? `Ended ${fmtTime(ap.endD)}${S.clock - ap.endD < 60 * 60000 ? `, ${Math.max(1, Math.round((S.clock - ap.endD) / 60000))} min ago` : ""}`
        : `${sameDay(ap.startD, S.clock) ? "Today" : WDL[ap.startD.getDay()]}, ${fmtTime(ap.startD)}–${fmtTime(ap.endD)}`;
      banner = `<div class="cn-banner cn-banner-info" style="padding:8px 12px">${icon("home_work")}<div class="cn-banner-body"><strong>${esc(ap.type)} · ${esc(ap.place)}</strong><span class="cn-muted">${when}</span></div>${ap.status === "reviewed" ? pill("cn-pill-saved", "check_circle", "Curbnoted", true) : ""}</div>`;
      if (ap.status === "not_reviewed" && ap.cardId) banner += `<div class="cn-banner cn-banner-waiting">${icon("schedule")}<div class="cn-banner-body"><strong>Your curbnote is saved, not yet reviewed.</strong><button class="cn-link" data-act="open-card" data-card="${ap.cardId}">Review it now</button></div></div>`;
    }
    const head = `<div class="cn-card" style="overflow:hidden"><div class="cn-card-pad cn-stack" style="gap:12px">
      <div style="display:flex;gap:12px;align-items:center"><span class="cn-avatar lg">${initials(c)}</span><div><h2 class="cn-headline">${esc(fullName(c))}</h2><hr class="cn-rule"><div class="cn-caption" style="margin-top:6px">${esc(TYPE_LABEL[c.contact_type] || c.contact_type)}${c.financing && c.financing.status !== "not applicable" ? " · " + esc(cap(c.financing.status)) : ""}</div></div></div>
      ${banner}
    </div></div>`;
    const recall = recallHTML(c);
    const notes = `<div class="cn-card cn-card-pad cn-stack" style="gap:12px"><div class="cn-section-head" style="padding:0"><h3 class="cn-title">Last notes</h3><span class="cn-count">${Math.min(3, (c.notes || []).length)}</span></div>${notesHTML(c)}</div>`;
    const record = `<div class="cn-card cn-card-pad"><div class="cn-section-head" style="padding:0;margin-bottom:4px"><h3 class="cn-title">Client record</h3>${changedCard ? `<span class="cn-caption">${plural(changedCard.changed.length, "field")} updated</span>` : ""}</div>${recordRows(c, changedCard ? changedCard.changed : null)}${filedHTML(c)}${S.conn.crm ? `<button class="cn-btn cn-btn-secondary cn-btn-block" style="margin-top:12px" data-act="open-crm" data-contact="${c.id}">${icon("open_in_new", "sm")}Open in CRM</button>` : ""}</div>`;
    const tasks = (c.tasks || []).filter(t => t.status !== "done").sort((a, b) => a.due.localeCompare(b.due));
    const tasksHTML = tasks.length ? `<div class="cn-card cn-card-pad cn-stack" style="gap:8px"><div class="cn-section-head" style="padding:0"><h3 class="cn-title">Open tasks</h3><span class="cn-count">${tasks.length}</span></div>${tasks.slice(0, 5).map(t => {
      const overdue = t.due < isoDate(S.clock);
      const isNew = changedCard && t.cardId === changedCard.id;
      return `<div style="display:flex;gap:8px;align-items:flex-start"><span style="color:var(--${isNew ? "emerald-ink" : "ink-muted"})">${icon(isNew ? "event_available" : "event", "sm")}</span><div style="flex:1"><div class="${isNew ? "pt-changed" : ""}">${esc(t.title)}</div><div class="cn-caption"><span class="cn-date" style="font-size:13px">${fmtDay(parseT(t.due))}</span>${isNew ? " · added to your calendar" : ""}</div></div>${overdue ? pill("cn-pill-waiting", "schedule", "Overdue") : ""}</div>`;
    }).join("")}</div>` : "";
    const forWhom = `data-contact="${c.id}" data-appt="${ap ? ap.id : ""}"`;
    const fabs = `<button class="pt-fab pt-fab-type" data-act="record-typed" ${forWhom} aria-label="Type a note for ${esc(fullName(c))}" title="Type a note">${icon("keyboard")}</button><button class="pt-fab pt-fab-mic" data-act="record" ${forWhom} data-tour="record" aria-label="Record a curbnote for ${esc(fullName(c))}" title="Record a curbnote">${icon("mic", "is-filled")}</button>`;
    const sub = ap ? `${ap.type} · ${fmtLong(ap.startD)}` : "No appointment linked";
    const upcoming = ap && ap.status === "upcoming";
    // A day ahead: nothing has happened yet, so there are no record buttons.
    if (futureView()) return screen({ top: appbar({ title: "Client", sub }), body: head + `<div class="cn-banner cn-banner-info" role="status">${icon("mic_off")}<div class="cn-banner-body"><strong>Nothing to record yet.</strong>${ap ? "This meeting hasn't happened yet." : "You're looking at a day ahead."}</div></div>` + recall + tasksHTML + notes + record });
    const body = upcoming ? head + recall + tasksHTML + notes + record : head + recall + notes + record + tasksHTML;
    return screen({ top: appbar({ title: "Client", sub }), body, fabs });
  }

  function scrRecord() {
    const r = S.rec;
    const c = S.contacts[r.contactId];
    const ap = r.apptId ? appt(r.apptId) : null;
    const top = appbar({ close: "cancel-rec", title: r.typed ? "Type your curbnote" : "New curbnote", sub: `${fullName(c)}${ap ? " · " + ap.type : ""}` });
    if (r.typed) {
      const body = `<h1 class="cn-display" style="margin-top:8px">How did ${ap ? "the " + esc(ap.type.toLowerCase()) : "it"} go?</h1>
        <div class="cn-field"><label for="pt-typed">Your note</label><textarea id="pt-typed" rows="8" placeholder="What did ${esc(c.first_name)} tell you? Timing, must-haves, the next step.">${esc(r.text)}</textarea></div>
        ${r.debriefId ? `<div class="cn-caption">Prototype: typed notes aren't read for facts unless they match the script. <button class="cn-link" data-act="use-script">Use the scripted debrief</button></div>` : `<div class="cn-caption">Prototype: there's no scripted debrief for ${esc(c.first_name)}, so the note is saved with no facts.</div>`}`;
      const dock = `<div class="cn-dock"><div class="cn-dock-row"><button class="cn-btn cn-btn-primary" data-act="save-typed" data-tour="done">${icon("check_circle")}Save note</button></div><div class="cn-dock-note">Saved to ${esc(c.first_name)}'s notes right away.</div></div>`;
      return screen({ top, body, bottom: dock });
    }
    const bars = [10, 22, 30, 18, 36, 26, 14, 32, 40, 24, 16, 28, 38, 20, 12, 26, 34, 22, 30, 16, 24, 36, 18, 28, 14, 30, 20, 10].map(h => `<i style="height:${h}px"></i>`).join("");
    // Her words show on the phone as they're captured. The scripted debrief stands in for speech to text.
    const words = r.debriefId ? `<div class="pt-live">
          <div class="pt-live-head">${icon(r.paused ? "pause" : "graphic_eq", "sm")}<span>${r.paused ? "Paused. Your words so far" : "Capturing your words"}</span></div>
          <div class="pt-prompter" id="pt-prompter" aria-label="Your words, captured as you speak">${prompterHTML()}</div>
        </div>` : "";
    const body = `<h1 class="cn-display pt-rec-q" style="margin-top:8px">How did ${ap ? "the " + esc(ap.type.toLowerCase()) : "it"} go?</h1>
      <div class="cn-recorder pt-rec">
        <div class="cn-caption">${r.paused ? "Paused" : "Recording"} · ${esc(fullName(c))}</div>
        <div class="pt-rec-meter">
          <div class="cn-timer" id="pt-timer" role="timer" aria-label="Recorded ${mmss(r.elapsed)}">${mmss(r.elapsed)}</div>
          <div class="cn-wave ${r.paused ? "is-idle" : "is-live"}" aria-hidden="true">${bars}</div>
        </div>
        ${words}
        <div class="cn-cue" id="pt-cue">${cueText(r)}</div>
      </div>
      <div class="cn-caption" style="text-align:center">${r.debriefId ? `Prototype: no audio is recorded. Debrief ${esc(r.debriefId)} plays as if Laura said it, and the highlight shows the words captured so far.` : "Prototype: no audio is recorded. Tap stop when you like."}</div>`;
    const dock = `<div class="cn-dock pt-rec-dock">
        <div class="cn-record-row">
          <button class="cn-btn cn-btn-icon" data-act="pause" aria-label="${r.paused ? "Resume" : "Pause"}" style="border:1px solid var(--line-strong)">${icon(r.paused ? "play_arrow" : "pause")}</button>
          <button class="cn-record" data-act="done" data-tour="done" aria-label="Done">${icon("stop", "is-filled")}</button>
          <button class="cn-btn cn-btn-icon" data-act="cancel-rec" aria-label="Cancel" style="border:1px solid var(--line-strong)">${icon("close")}</button>
        </div>
        <div class="cn-dock-note">Your own debrief only, after the client has left.</div>
      </div>`;
    return screen({ top, body, bottom: dock });
  }

  function scrProcessing() {
    const pr = S.proc;
    if (!pr) return scrToday();
    const card = S.cards[pr.cardId];
    const c = S.contacts[card.contactId];
    const ap = card.apptId ? appt(card.apptId) : null;
    const top = appbar({ back: false, title: "Building your review card", sub: `${fullName(c)}${ap ? " · " + ap.type : ""}` });
    let body = "";
    if (pr.state === "offline") {
      body += `<div class="cn-banner cn-banner-waiting" role="status">${icon("cloud_off")}<div class="cn-banner-body"><strong>Saved on your phone, will sync.</strong>Your note and card upload when you have signal.</div></div>`;
    }
    if (pr.state === "error") {
      body += `<div class="cn-banner cn-banner-error" role="alert">${icon("error")}<div class="cn-banner-body"><strong>Couldn't pull out facts right now.</strong>Your note is safe in ${esc(c.first_name)}'s record. <button class="cn-link" data-act="retry" data-tour="retry">Try again</button></div></div>`;
    }
    const steps = [`Transcribed your ${mmss(pr.secs || card.seconds)} curbnote`, `Matching facts to ${c.first_name}'s fields`, "Turning next steps into scheduled tasks"];
    const st = pr.state === "offline" ? -1 : pr.step;
    const li = (t, i) => {
      if (pr.state === "error" && i >= 1) return `<li class="${i === 1 ? "is-active" : ""}">${icon(i === 1 ? "error" : "radio_button_unchecked")}${esc(t)}</li>`;
      if (i < st) return `<li class="is-done">${icon("check_circle", "is-filled")}${esc(t)}</li>`;
      if (i === st) return `<li class="is-active">${icon("pending")}${esc(t)}</li>`;
      return `<li>${icon("radio_button_unchecked")}${esc(t)}</li>`;
    };
    const pct = pr.state === "offline" ? 5 : Math.min(100, 12 + st * 30);
    body += `<div class="cn-card cn-card-pad cn-stack" style="gap:16px">
      <div class="cn-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Progress"><span style="width:${pct}%"></span></div>
      <ul class="cn-steps">${steps.map(li).join("")}</ul>
      <div class="cn-caption">${pr.state === "offline" ? "Waiting for signal." : pr.saved ? "Your note is already saved. Usually 4–8 seconds." : "Saving your note first."}</div>
    </div>`;
    if (pr.saved || pr.state === "offline") {
      body += `<div class="cn-field"><label>Your note</label><div>${esc(noteText(card) || card.transcript)}</div></div>
        <div class="cn-caption" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${pr.state === "offline" ? pill("cn-pill-waiting", "cloud_sync", "Will sync") + " Saved on your phone." : pill("cn-pill-waiting", "schedule", "Not yet reviewed") + ` Saved to ${esc(c.first_name)}'s notes.`}</div>`;
    }
    const dock = pr.state === "error"
      ? `<div class="cn-dock"><div class="cn-dock-row"><button class="cn-btn cn-btn-secondary" data-act="keep-plain" style="flex:1">Keep as a plain note</button><button class="cn-btn cn-btn-primary" data-act="retry">Try again</button></div></div>`
      : `<div class="cn-dock"><button class="cn-btn cn-btn-secondary cn-btn-block" data-act="cancel-proc">Cancel and keep note</button></div>`;
    return screen({ top, body, bottom: dock });
  }

  function quoteHTML(card, it) {
    if (!it.quote) return "";
    return `<div class="cn-quote"><span class="cn-quote-text">“<mark>${esc(it.quote)}</mark>”</span><button class="cn-play" data-act="play" data-card="${card.id}" data-key="${it.key}" aria-label="Play from ${mmss(it.at)}">${icon("play_arrow", "sm")}${mmss(it.at)}</button></div>`;
  }
  function checkBtn(card, it, label) {
    const on = it.state === "selected" || it.state === "approved";
    if (it.state === "approved" || card.status === "reviewed") return "";
    return `<button class="cn-check ${on ? "is-on" : ""}" role="checkbox" aria-checked="${on}" aria-label="Approve ${esc(label)}" data-act="toggle" data-card="${card.id}" data-key="${it.key}"><span class="cn-check-box">${on ? icon("check") : ""}</span></button>`;
  }
  function itemState(it) {
    if (it.state === "approved") return "is-approved";
    if (it.state === "skipped" || it.state === "never_said") return "is-skipped";
    return "";
  }
  function itemActions(card, it, editLabel, editIcon) {
    if (it.state === "approved") return `<div class="cn-item-actions" style="align-items:center"><span class="cn-caption" style="display:flex;gap:4px;align-items:center;flex:1">${icon("check_circle", "sm is-filled")}Saved after you approved${it.corrected ? " · updated by you" : ""}</span><button class="cn-btn cn-btn-quiet" data-act="edit" data-card="${card.id}" data-key="${it.key}" data-tour="update-${it.key}">${icon(editIcon, "sm")}Update</button></div>`;
    if (card.status === "reviewed") return `<div class="cn-caption">${it.state === "never_said" ? "Not saved: you marked that you never said it." : "Not saved: you skipped it."}</div>`;
    if (it.state === "never_said") return `<div class="cn-item-actions"><span class="cn-caption" style="align-self:center">Marked: you never said that</span><button class="cn-btn cn-btn-quiet" data-act="unskip" data-card="${card.id}" data-key="${it.key}">Undo</button></div>`;
    if (it.state === "skipped") return `<div class="cn-item-actions"><button class="cn-btn cn-btn-quiet" data-act="unskip" data-card="${card.id}" data-key="${it.key}">Undo skip</button></div>`;
    return `<div class="cn-item-actions"><button class="cn-btn cn-btn-secondary" data-act="edit" data-card="${card.id}" data-key="${it.key}">${icon(editIcon, "sm")}${editLabel}</button><button class="cn-btn cn-btn-quiet" data-act="skip" data-card="${card.id}" data-key="${it.key}">Skip</button></div>`;
  }
  function factHTML(card, it) {
    const tag = it.replaces != null ? pill("cn-pill-waiting", "swap_horiz", "Replaces") : it.list ? pill("cn-pill-neutral", "add", "Adds") : "";
    return `<div class="cn-item ${itemState(it)}"><div class="cn-item-head"><span class="cn-item-field">${esc(it.label)}</span>${tag}${checkBtn(card, it, it.label)}</div>
      ${it.replaces != null ? `<div class="cn-item-old"><span class="pt-sr">Old value: </span>${esc(fmtVal(it.field, it.replaces))}</div>` : ""}
      <div class="cn-item-value">${esc(fmtVal(it.field, it.value))}${it.edited ? ` <span class="cn-caption">· edited</span>` : ""}</div>
      ${quoteHTML(card, it)}${itemActions(card, it, "Edit", "edit")}</div>`;
  }
  function taskHTML(card, it) {
    const due = parseT(it.due);
    return `<div class="cn-item ${itemState(it)}"><div class="cn-item-head"><span class="cn-item-field">Task</span>${checkBtn(card, it, "task")}</div>
      <div class="cn-item-value">${esc(it.title)}</div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${icon("event", "sm")}<span class="cn-date">${fmtDay(due)}</span><span class="cn-caption">${it.time_phrase ? `from “${esc(it.time_phrase)}”` : it.added ? "added by you" : "no time mentioned: the next business day"}${it.edited ? " · changed by you" : ""}</span></div>
      ${quoteHTML(card, it)}${itemActions(card, it, "Change date", "edit_calendar")}
      ${it.state === "selected" ? `<div class="cn-caption" style="display:flex;gap:4px;align-items:center">${icon("calendar_add_on", "sm")}Adds to your calendar when approved</div>` : ""}</div>`;
  }
  function flagHTML(card, it) {
    const fh = it.kind === "fh";
    // One card per tag: the explanation of the tag sits behind its info button, not in a block above the card.
    const tipId = `flag:${card.id}:${it.key}`, kind = fh ? "fh" : "private";
    const head = `<div class="cn-item-head pt-tip-anchor">${pill(fh ? "cn-pill-fh" : "cn-pill-private", fh ? "balance" : "lock", flagLabel(it))}${it.wrong ? "" : tipBtn(tipId, fh ? "About fair housing tags" : "About private tags", `is-${kind}`) + tipHTML(tipId, TIPS[kind], `is-${kind}`)}</div>`;
    // Laura is the final gate: she can overrule a tag CurbNotes got wrong.
    if (it.wrong) return `<div class="cn-item" style="opacity:.75">${head}
      ${quoteHTML(card, it)}
      <div class="cn-caption">You marked this as tagged by mistake. The tag is off your note and the words stay in it. Nothing is filed.</div>
      <div class="cn-item-actions"><button class="cn-btn cn-btn-quiet" data-act="flag-wrong" data-card="${card.id}" data-key="${it.key}" data-tour="unwrong-${it.key}">${icon("undo", "sm")}Put the tag back</button></div></div>`;
    const opts = [["note", "Keep in note"], ["file", "File with tag"]];
    const done = it.applied;
    const doneText = { note: "Kept in your note. The tag stays on it.", file: "Filed to the client record with this tag, as you chose. The tag stays on the note too." }[it.decision];
    const hint = { note: "Stays in your saved note with this tag. Not filed to the record.", file: "Stays in your note and goes to the client record, both with this tag." }[it.decision];
    return `<div class="cn-item ${fh ? "is-fh" : "is-private"}">${head}
      ${quoteHTML(card, it)}
      <div class="cn-caption">${esc(done ? doneText + " You can change this any time." : hint)}</div>
      <div class="cn-choices" role="radiogroup" aria-label="What to do with this detail">${opts.map(([v, l]) => `<button class="cn-choice ${it.decision === v ? "is-selected" : ""}" role="radio" aria-checked="${it.decision === v}" data-act="decide" data-card="${card.id}" data-key="${it.key}" data-v="${v}" data-tour="decide-${it.key}-${v}">${l}</button>`).join("")}</div>
      <div class="cn-item-actions"><button class="cn-btn cn-btn-quiet" data-act="flag-wrong" data-card="${card.id}" data-key="${it.key}" data-tour="wrong-${it.key}">${icon("label_off", "sm")}Tagged by mistake</button></div></div>`;
  }
  function personHTML(card, it) {
    const client = S.contacts[card.contactId];
    let text;
    if (it.outcome === "existing contact" && it.contact_id) text = `${fullName(S.contacts[it.contact_id])} is already in your CRM. Nothing is filed to ${client.first_name}.`;
    else if (it.outcome === "household member") text = `Part of ${client.first_name}'s household. Nothing is filed separately.`;
    else text = `Possible new contact${it.referral_lead ? " and referral lead" : ""}. Not added: CurbNotes doesn't create contacts yet. It stays in your note.`;
    return `<div class="cn-item"><div class="cn-item-head">${pill("cn-pill-neutral", "person", `Other person · ${it.relation || it.mention}`)}</div>${quoteHTML(card, it)}<div class="cn-caption">${esc(text)}</div></div>`;
  }

  function scrReview(p) {
    const card = S.cards[p.cardId];
    const c = S.contacts[card.contactId];
    const ap = card.apptId ? appt(card.apptId) : null;
    const top = appbar({ title: card.status === "reviewed" ? "Curbnote" : "Review curbnote", sub: `${fullName(c)}${ap ? ` · ${ap.type} · ${fmtTime(ap.endD)}` : ` · ${fmtTime(parseT(card.createdAt))}`}` });
    if (S.sw.driving) {
      const body = `<div class="cn-banner cn-banner-info" role="status">${icon("directions_car")}<div class="cn-banner-body"><strong>Review when you've parked.</strong>CurbNotes holds the card while you drive. Your note is already saved.</div></div>`;
      return screen({ top, body, bottom: `<div class="cn-dock"><button class="cn-btn cn-btn-primary cn-btn-block" data-act="parked" data-tour="parked">I've parked</button></div>` });
    }
    const facts = card.items.filter(i => i.kind === "fact");
    const tasks = card.items.filter(i => i.kind === "task");
    const fl = flags(card);
    const people = card.items.filter(i => i.kind === "person");
    const reviewed = card.status === "reviewed";
    const editing = S.noteEdit === card.id;
    let body = "";
    if (card.source === "answer key") body += `<div class="cn-caption" style="display:flex;gap:4px;align-items:center">${icon("science", "sm")}Prototype: this card is ${esc(card.debriefId)}'s hand-labeled answer key, not model output.</div>`;
    body += `<section class="cn-stack" style="gap:8px"><div class="cn-section-head"><h3 class="cn-title">Your note</h3>${reviewed ? pill("cn-pill-reviewed", "task_alt", "Reviewed") : pill("cn-pill-waiting", "schedule", "Not yet reviewed")}</div>
      ${editing ? `<div class="cn-field"><label for="pt-note-edit">Your note</label><textarea id="pt-note-edit" rows="6">${esc(noteText(card))}</textarea></div><div class="cn-item-actions"><button class="cn-btn cn-btn-primary" data-act="save-note" data-card="${card.id}">Save note</button></div>`
      : `<div class="pt-note" id="pt-note">${noteHTML(card)}</div>
      <div class="cn-caption" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${S.play && S.play.cardId === card.id ? `${icon("graphic_eq", "sm")}Playing from ${mmss(S.play.at)} · no audio in this prototype` : `Saved to ${esc(c.first_name)}'s notes. Edits update it.`} <button class="cn-link" data-act="edit-note" data-card="${card.id}">Edit note</button></div>`}
    </section>`;
    const selF = facts.filter(i => i.state === "selected" || i.state === "approved").length;
    body += `<section class="cn-stack" style="gap:8px"><div class="cn-section-head"><h3 class="cn-title">Field updates</h3><span class="cn-count">${facts.length ? `${selF} of ${facts.length} selected` : ""}</span></div>
      ${facts.length ? facts.map(it => factHTML(card, it)).join("") : `<div class="cn-empty">${icon("inventory_2", "lg")}<div class="cn-title">Note saved. No new facts to file.</div><div class="cn-caption">Nothing in this curbnote changes ${esc(c.first_name)}'s record.</div></div>`}</section>`;
    body += `<section class="cn-stack" style="gap:8px"><div class="cn-section-head"><h3 class="cn-title">Tasks</h3><span class="cn-count">${tasks.length ? plural(tasks.length, "task") : ""}</span></div>
      ${tasks.length ? tasks.map(it => taskHTML(card, it)).join("") : `<div class="cn-empty">${icon("event_busy", "lg")}<div class="cn-title">No follow-up mentioned</div>${reviewed ? "" : `<button class="cn-btn cn-btn-quiet" data-act="add-task" data-card="${card.id}">${icon("add", "sm")}Add a task</button>`}</div>`}</section>`;
    if (fl.length) {
      body += `<section class="cn-stack" style="gap:8px"><div class="cn-section-head"><h3 class="cn-title">Sensitive details</h3><span class="cn-count">${fl.filter(f => !f.wrong).length} tagged</span></div>
        ${fl.map(it => flagHTML(card, it)).join("")}</section>`;
    }
    if (people.length) body += `<section class="cn-stack" style="gap:8px"><div class="cn-section-head"><h3 class="cn-title">Other people mentioned</h3><span class="cn-count">${people.length}</span></div>${people.map(it => personHTML(card, it)).join("")}</section>`;
    if (reviewed && !card.plain) body = `<div class="cn-banner cn-banner-info">${icon("edit_note")}<div class="cn-banner-body"><strong>You approved this curbnote.</strong>The note stays editable. Editing it doesn't change what was saved; update a saved field, task or tag choice below.</div></div>` + body;
    if (card.plain) body = `<div class="cn-banner cn-banner-info">${icon("description")}<div class="cn-banner-body"><strong>Saved as a plain note.</strong>No facts or tasks were read from it.</div></div>` + body;

    const sel = card.items.filter(i => (i.kind === "fact" || i.kind === "task") && i.state === "selected").length;
    let dock = "";
    if (!reviewed) {
      dock = `<div class="cn-dock"><div class="cn-dock-row"><button class="cn-btn cn-btn-secondary" data-act="review-later">Review later</button><button class="cn-btn cn-btn-primary" data-act="approve" data-card="${card.id}" data-tour="approve">${icon("check_circle")}${sel ? `Approve all · ${sel}` : "Mark reviewed"}</button></div></div>`;
    }
    return screen({ top, body, bottom: dock });
  }



  function cardCounts(card) {
    const f = card.items.filter(i => i.kind === "fact" && i.state === "approved").length;
    const t = card.items.filter(i => i.kind === "task" && i.state === "approved");
    return { f, t };
  }
  function waitingCounts(card) {
    return { f: card.items.filter(i => i.kind === "fact" && i.state === "selected").length, t: card.items.filter(i => i.kind === "task" && i.state === "selected").length, d: liveFlags(card).length };
  }
  function waitText(w) {
    const parts = [];
    if (w.f) parts.push(plural(w.f, "field"));
    if (w.t) parts.push(plural(w.t, "task"));
    let t = parts.length ? `${parts.join(" and ")} ${w.f + w.t === 1 ? "waits" : "wait"} for you` : "ready to mark reviewed";
    if (w.d) t += ` · ${plural(w.d, "tagged detail")}`;
    return t;
  }
  function summaryFor(ap, card) {
    if (ap && ap.summary) return ap.summary;
    const h = DAY.ad_hoc.find(a => card && a.debrief_id === card.debriefId);
    if (h) return h.summary;
    return card ? noteText(card, true).split(/(?<=\.)\s/)[0] : "";
  }

  // Curbnotes for meetings that weren't on the calendar. Today lists them once approved (S.adhoc);
  // the Recap also lists the ones still waiting for review, so a note left for later can be found and finished.
  const recapAdhoc = () => [...new Set([...S.adhoc, ...Object.values(S.cards).filter(k => !k.apptId && k.status === "not_reviewed").map(k => k.id)])].map(id => S.cards[id]);
  function recapEntries(day = recapDay()) {
    const appts = S.appts.filter(a => sameDay(a.startD, day)).sort((a, b) => a.startD - b.startD).map(ap => ({ ap, card: ap.cardId ? S.cards[ap.cardId] : null, at: ap.startD }));
    const adhoc = recapAdhoc().filter(k => sameDay(parseT(k.createdAt), day)).map(card => ({ ap: null, card, at: parseT(card.createdAt) }));
    return [...appts, ...adhoc].sort((a, b) => a.at - b.at);
  }
  // Earlier days that have a recap: any day before today with an appointment or a curbnote. Newest first.
  function recapArchive() {
    const today = isoDate(S.clock);
    const days = new Set([...S.appts.map(a => isoDate(a.startD)), ...recapAdhoc().map(k => k.createdAt.slice(0, 10))]);
    return [...days].filter(d => d < today).sort().reverse().map(d => {
      const entries = recapEntries(parseT(`${d}T12:00`));
      return { d, total: entries.length, debriefed: entries.filter(e => e.card).length,
        waiting: entries.filter(e => e.card && e.card.status === "not_reviewed").length,
        missing: entries.filter(e => !e.card && e.ap).length };
    });
  }

  function scrRecap() {
    const entries = recapEntries();
    const debriefed = entries.filter(e => e.card).length;
    const waitingN = entries.filter(e => e.card && e.card.status === "not_reviewed").length;
    const taggedN = entries.filter(e => e.card && liveFlags(e.card).length).length;
    const item = e => {
      const c = S.contacts[e.ap ? e.ap.contact_id : e.card.contactId];
      const name = e.ap ? apptName(e.ap) : fullName(c);
      const meta = e.ap ? `${e.ap.type} · ${fmtTime(e.ap.startD)}${e.ap.logged ? `–${fmtTime(e.ap.endD)}` : ""}` : `Curbnote · ${fmtTime(e.at)}`;
      // A curbnote made without an appointment is tagged, and the meeting can be added to the calendar afterwards.
      const noAppt = !e.ap, logged = !!(e.ap && e.ap.logged);
      const origin = noAppt ? pill("cn-pill-neutral", "event_busy", "No appointment") : logged ? pill("cn-pill-neutral", "event_available", "Added to your calendar") : "";
      const calBtn = noAppt && S.conn.calendar ? `<button class="cn-btn cn-btn-secondary" data-act="log-meeting" data-card="${e.card.id}" data-tour="log-${e.card.debriefId}">${icon("calendar_add_on")}Add to calendar</button>`
        : logged ? `<button class="cn-link" data-act="unlog-meeting" data-appt="${e.ap.id}">Remove from calendar</button>` : "";
      let inner = "", p = "";
      if (e.card && e.card.status === "reviewed") {
        const k = cardCounts(e.card);
        inner = `<span>${esc(summaryFor(e.ap, e.card))}</span><span class="cn-caption">${e.card.plain ? "Plain note · no facts read" : `${plural(k.f, "field")} · ${plural(k.t.length, "task")}${k.t.length ? ` on your calendar (${k.t.map(t => fmtShort(parseT(t.due))).join(", ")})` : ""}`}</span>`;
        if (liveFlags(e.card).length) inner += `<span class="cn-caption">Tagged in the note: ${liveFlags(e.card).map(tagHTML).join("")}</span>`;
        inner += `<span class="pt-recap-actions"><button class="cn-link" data-act="open-card" data-card="${e.card.id}">Open curbnote</button>${calBtn}</span>`;
        p = pill("cn-pill-saved", "check_circle", "Curbnoted", true);
      } else if (e.card && e.card.status === "not_reviewed") {
        const w = waitingCounts(e.card);
        inner = `<span class="cn-caption">Note saved · ${waitText(w)}</span><span class="pt-recap-actions"><button class="cn-btn cn-btn-secondary" data-act="open-card" data-card="${e.card.id}" data-tour="review-${e.card.debriefId}">Review now</button>${calBtn}</span>`;
        p = pill("cn-pill-waiting", "schedule", "Not yet reviewed");
      } else if (e.ap && e.ap.status === "upcoming" && !isPastAppt(e.ap)) {
        p = pill("cn-pill-neutral", "event", upLabel(e.ap));
      } else if (e.card && e.card.status === "processing") {
        inner = `<span class="cn-caption">Saved on your phone, will sync</span>`;
        p = pill("cn-pill-waiting", "cloud_sync", "Will sync");
      } else {
        inner = `<span><button class="cn-btn cn-btn-primary" data-act="record-appt" data-appt="${e.ap.id}" data-tour="add-${e.ap.debrief_id}">${icon("mic", "is-filled")}Add a curbnote</button></span>`;
        p = pill("cn-pill-waiting", "mic_off", "Not debriefed");
      }
      return `<div class="cn-row" style="align-items:flex-start;cursor:default">${avatar(c)}<span class="cn-row-main cn-stack" style="gap:4px"><span class="cn-row-name">${esc(name)}</span><span class="cn-row-meta">${esc(meta)}</span><span class="pt-recap-pills">${p}${origin}</span>${inner}</span></div>`;
    };
    const day = recapDay(), old = !!S.recapDay;
    const cal = S.cal.filter(t => { const k = S.cards[t.cardId]; return k && sameDay(parseT(k.reviewedAt || k.createdAt), day); });
    let body = old ? `<div class="cn-banner cn-banner-info" role="status">${icon("inventory_2")}<div class="cn-banner-body"><strong>From the archive.</strong>You can still review a waiting note or add a missing curbnote. <button class="cn-link" data-act="recap-today">Back to today's recap</button></div></div>` : "";
    body += `<div><h1 class="cn-display">${old ? fmtDay(day) : fmtLong(day)}</h1><hr class="cn-rule"></div>
      <div class="cn-caption">${debriefed} of ${entries.length} debriefed · ${plural(waitingN, "note")} waiting${taggedN ? ` · ${plural(taggedN, "note")} with a sensitive tag` : ""}.${old ? "" : ` <button class="cn-link" data-act="go" data-s="email" data-tour="email">See tonight's email</button>`}</div>
      ${entries.length ? `<div class="cn-list">${entries.map(item).join("")}</div>` : ""}`;
    if (cal.length) body += `<div class="cn-card cn-card-pad cn-stack" style="gap:8px"><h3 class="cn-title">Added to your calendar ${old ? "that day" : "today"}</h3>${cal.map(t => `<div style="display:flex;gap:8px">${icon("event_available", "sm")}<div><div>${esc(t.title)}</div><div class="cn-caption"><span class="cn-date" style="font-size:13px">${fmtDay(parseT(t.due))}</span> · ${esc(fullName(S.contacts[t.contactId]))}</div></div></div>`).join("")}</div>`;
    const archive = `<button class="cn-btn cn-btn-quiet pt-archive-btn" data-act="recap-archive" aria-label="Archive: earlier days' recaps">${icon("inventory_2", "sm")}Archive</button>`;
    return screen({ top: appbar({ photo: true, title: "Curb Recap", sub: old ? "From the archive" : `Today at ${fmtTime(S.clock)}`, right: archive }), body });
  }

  function scrEmail() {
    const entries = recapEntries();
    const taggedN = entries.filter(e => e.card && liveFlags(e.card).length).length;
    const items = entries.map(e => {
      const c = S.contacts[e.ap ? e.ap.contact_id : e.card.contactId];
      const name = e.ap ? apptName(e.ap) : fullName(c);
      const meta = e.ap ? `${e.ap.type} · ${fmtTime(e.ap.startD)}` : `Not on your calendar · ${fmtTime(e.at)}`;
      let line;
      if (e.card && e.card.status === "reviewed") {
        const k = cardCounts(e.card);
        line = `<div>${esc(summaryFor(e.ap, e.card))}</div><div class="cn-caption">Note saved when you finished talking. Saved after you approved: ${plural(k.f, "field")}, ${plural(k.t.length, "task")}${k.t.length ? ` (on your calendar ${k.t.map(t => fmtShort(parseT(t.due))).join(", ")})` : ""}.</div>`;
      } else if (e.card && e.card.status === "not_reviewed") {
        const w = waitingCounts(e.card);
        line = `<div class="cn-caption">Note saved · ${waitText(w)}.</div><div><button class="cn-link" data-act="open-card" data-card="${e.card.id}">Finish review in CurbNotes</button></div>`;
      } else if (e.ap && e.ap.status === "upcoming") {
        line = `<div class="cn-caption">${upLabel(e.ap)}.</div>`;
      } else {
        line = `<div class="cn-caption">No curbnote yet.</div><div><button class="cn-link" data-act="record-appt" data-appt="${e.ap.id}">Add a curbnote</button></div>`;
      }
      return `<div class="pt-email-item"><div class="cn-row-name" style="font-size:17px">${esc(name)}</div><div class="cn-caption">${esc(meta)}</div>${line}</div>`;
    }).join("");
    const body = `<div class="cn-caption" style="display:flex;gap:4px;align-items:center">${icon("science", "sm")}Prototype: a preview. No email is sent.</div>
      <div class="pt-email"><div class="pt-email-head"><span>From</span><span>CurbNotes</span><span>To</span><span>${esc(AGENT.name)}</span><span>Subject</span><span><b>Your Curb Recap · ${WD[S.clock.getDay()]}, ${fmtShort(S.clock)}</b></span><span>Sent</span><span>${fmtTime(parseT(isoDate(S.clock) + "T" + AGENT.recap_time))}</span></div>
      <div class="pt-email-body"><div>Here's what CurbNotes saved for you today. Every field and task below was saved after you approved it.</div>${items}
      <div class="cn-caption">${taggedN ? `${plural(taggedN, "note")} today ${taggedN === 1 ? "carries" : "carry"} a private or fair housing tag. ` : ""}Tagged details are never included in this email.</div>
      <div class="cn-caption">You get this email on days with appointments or curbnotes. Change the time or turn it off in Settings.</div></div></div>`;
    return screen({ top: appbar({ title: "Email preview", sub: "Curb Recap, as it lands in your inbox" }), body });
  }

  function scrSettings() {
    // Each connection has its own Connect button. On first run nothing is connected yet.
    const conn = (k, ic, name, meta) => `<div class="cn-row" style="cursor:default">${icon(ic)}<span class="cn-row-main"><span class="cn-row-name">${name}</span><span class="cn-row-meta" style="white-space:normal">${meta}</span></span>${S.conn[k] ? pill("cn-pill-saved", "check_circle", "Connected", true) : `<button class="cn-btn cn-btn-secondary" data-act="connect" data-k="${k}" data-tour="connect-${k}">Connect</button>`}</div>`;
    // When the nudge arrives: the agent picks 1 to 15 minutes after the appointment's end time.
    const ex = appt("A6");
    const delays = [1, 5, 10, 15];
    const setup = S.firstRun ? `<div class="cn-banner cn-banner-info" role="status">${icon("settings")}<div class="cn-banner-body"><strong>Set up CurbNotes.</strong>Connect your calendar and your CRM, then choose when the nudge arrives.</div></div>` : "";
    const body = `<div class="cn-card cn-card-pad" style="display:flex;gap:12px;align-items:center"><img class="pt-photo lg" src="${AGENT.photo}" alt="${esc(AGENT.name)}"><div><h2 class="cn-headline" style="font-size:22px;line-height:28px">${esc(AGENT.name)}</h2><hr class="cn-rule"><div class="cn-caption" style="margin-top:6px">${esc(AGENT.role)}</div></div></div>
      ${setup}
      <div class="cn-section-head"><h2 class="cn-title">Connections</h2></div>
      <div class="cn-list">${conn("calendar", "calendar_month", "Calendar", "Appointments linked to clients. A mock calendar in this prototype.")}${conn("crm", "contacts", "CRM", "Read clients; write notes, approved fields and tasks. A synthetic contact store in this prototype.")}</div>
      <div class="cn-section-head"><h2 class="cn-title">Nudges and recap</h2></div>
      <div class="cn-list">
        <div class="cn-row" style="cursor:default"><span class="cn-row-main"><span class="cn-row-name">Nudge after appointments</span><span class="cn-row-meta">Once per appointment, never repeated</span></span><button class="cn-switch is-on" role="switch" aria-checked="true" aria-label="Nudge after appointments"></button></div>
        <div class="cn-row" style="cursor:default;flex-direction:column;align-items:stretch"><span class="cn-row-main"><span class="cn-row-name">When to nudge</span><span class="cn-row-meta" style="white-space:normal">After the appointment's end time. One that ends at ${fmtTime(ex.endD)} nudges you at ${fmtTime(addMin(ex.endD, S.nudgeDelay))}.</span></span><div class="cn-chips" role="radiogroup" aria-label="Minutes after the appointment ends">${delays.map(m => `<button class="cn-chip ${S.nudgeDelay === m ? "is-selected" : ""}" role="radio" aria-checked="${S.nudgeDelay === m}" data-act="nudge-delay" data-min="${m}" data-tour="delay-${m}">${m} min</button>`).join("")}</div></div>
        <div class="cn-row" style="cursor:default"><span class="cn-row-main"><span class="cn-row-name">Curb Recap email</span><span class="cn-row-meta">Days with appointments only</span></span><span class="cn-value">7:00 PM</span></div>
        <div class="cn-row" style="cursor:default"><span class="cn-row-main"><span class="cn-row-name">Working hours</span><span class="cn-row-meta">No nudges outside them</span></span><span class="cn-value" style="font-size:13px">${esc(AGENT.working_hours)}</span></div>
      </div>
      <div class="cn-banner cn-banner-info pt-tip-anchor" style="align-items:center">${icon("mic")}<div class="cn-banner-body"><strong>Your own debrief only.</strong></div>${tipBtn("debrief", "About recording your debrief")}${tipHTML("debrief", TIPS.debrief)}</div>
      <button class="cn-btn cn-btn-secondary cn-btn-block" data-act="logout">${icon("logout", "sm")}Log out</button>`;
    return screen({ top: appbar({ title: "Settings", sub: "Profile, connections and nudges", back: false }), body });
  }

  // ---------- Login: a simulated sign-in, reached from Log out in Settings ----------
  // The fields are buttons, not inputs: a tap fills in Laura's made-up details. Nothing can be typed, and nothing is checked or sent.
  const LOGIN = { email: "laura.bennett@example.com", password: "••••••••••••" };
  function scrLogin() {
    const f = S.login.filled;
    const field = (label, val) => `<button class="cn-field pt-login-field" data-act="login-fill"><span class="pt-login-label">${label}</span><span class="pt-login-val${f ? "" : " is-empty"}">${f ? esc(val) : "Tap to fill in"}</span></button>`;
    return `<div class="pt-login">
      <img class="pt-onb-logo" src="assets/curbnotes-logo-light.svg" alt="CurbNotes">
      <div><h1 class="cn-display">Welcome back</h1><hr class="cn-rule"></div>
      <p class="pt-login-lede">Your notes are saved. Log in to pick up where you left off.</p>
      ${field("Email", LOGIN.email)}
      ${field("Password", LOGIN.password)}
      <button class="cn-btn cn-btn-primary cn-btn-block" data-act="login"${f ? "" : " disabled"}>Log in</button>
      <div class="cn-dock-note pt-login-foot">A simulated sign-in. Tap a field to fill in ${esc(AGENT.name)}'s made-up details. Nothing is checked or sent.</div>
    </div>${sheetHTML()}`;
  }

  function sheetHTML() {
    const sh = S.sheet;
    if (!sh) return "";
    let inner = "";
    if (sh.type === "edit") {
      const card = S.cards[sh.cardId];
      const it = item(card, sh.key);
      if (it.kind === "fact") {
        inner = `<h3 class="cn-title">Edit ${esc(it.label.toLowerCase())}</h3>${quoteHTML(card, it)}<div class="cn-field"><label for="pt-edit-value">${esc(it.label)}</label><input id="pt-edit-value" value="${esc(it.value)}"></div>
          <button class="cn-btn cn-btn-primary cn-btn-block" data-act="save-edit">Save change</button>${it.state === "approved" ? `<div class="cn-caption">This is already in the client record. Saving updates it there.</div>` : `<button class="cn-btn cn-btn-danger cn-btn-block" data-act="never-said">${icon("block", "sm")}I never said that</button>`}<button class="cn-btn cn-btn-quiet" data-act="close-sheet">Cancel</button>`;
      } else {
        inner = `<h3 class="cn-title">${it.added ? "Add a task" : "Edit task"}</h3><div class="cn-field"><label for="pt-edit-title">Task</label><input id="pt-edit-title" value="${esc(it.title)}"></div><div class="cn-field"><label for="pt-edit-date">Due date</label><input id="pt-edit-date" type="date" value="${esc(it.due)}"></div>
          ${it.time_phrase ? `<div class="cn-caption">You said “${esc(it.time_phrase)}”.</div>` : ""}<button class="cn-btn cn-btn-primary cn-btn-block" data-act="save-edit">Save task</button>${it.quote && it.state !== "approved" ? `<button class="cn-btn cn-btn-danger cn-btn-block" data-act="never-said">${icon("block", "sm")}I never said that</button>` : ""}<button class="cn-btn cn-btn-quiet" data-act="close-sheet">Cancel</button>`;
      }
    } else if (sh.type === "discard") {
      inner = `<h3 class="cn-title">${sh.to ? "Leave and discard this curbnote?" : "Discard this curbnote?"}</h3><div>Nothing is saved, and the recording is deleted.</div><button class="cn-btn cn-btn-danger cn-btn-block" data-act="discard">${icon("delete", "sm")}Discard curbnote</button><button class="cn-btn cn-btn-secondary cn-btn-block" data-act="keep-recording">Keep recording</button>`;
    } else if (sh.type === "say") {
      const names = ["Mario Lopez", "Maria Lopes", "Catherine Reese", "John Parks", "Nathan Brooks", "Sara Lopez"];
      inner = `<h3 class="cn-title">Listening…</h3><div class="cn-wave is-live" aria-hidden="true" style="align-self:center">${[12, 24, 34, 20, 38, 26, 16, 30, 22, 36, 18, 28].map(h => `<i style="height:${h}px"></i>`).join("")}</div><div class="cn-caption">Say a client's name.</div>
        <div class="cn-caption" style="display:flex;gap:4px;align-items:center">${icon("science", "sm")}Prototype: pick what you say.</div><div class="cn-chips">${names.map(n => `<button class="cn-chip" data-act="said" data-name="${esc(n)}" data-tour="say-${esc(n)}">${esc(n)}</button>`).join("")}</div><button class="cn-btn cn-btn-quiet" data-act="close-sheet">Cancel</button>`;
    } else if (sh.type === "help") {
      const note = NOTES[screenKey()] || ["", ""];
      inner = `<div class="cn-caption">About this screen</div><h3 class="cn-title">${esc(note[0])}</h3><div>${guideText(note[1])}</div>
        <hr class="cn-hr">
        <button class="cn-btn cn-btn-primary cn-btn-block" data-act="scenario" data-id="demo">${icon("play_arrow")}${S.tour ? "Restart the guided tour" : "Start the guided tour"}</button>
        <div class="cn-caption">About two minutes. It restarts the demo, and the next thing to tap has a gold ring.</div>
        <button class="cn-btn cn-btn-secondary cn-btn-block" data-act="setup">${icon("tune", "sm")}More scenarios and setup</button>
        <button class="cn-btn cn-btn-secondary cn-btn-block" data-act="about" data-tour="about">${icon("info", "sm")}About CurbNotes</button>
        <div class="pt-tour-row"><button class="cn-btn cn-btn-secondary pt-btn-sm" data-act="intro">Replay the intro</button><button class="cn-btn cn-btn-quiet pt-btn-sm" data-act="close-sheet">Close</button></div>`;
    } else if (sh.type === "logmeet") {
      // Put a meeting that had no appointment on the calendar: title and times, then save.
      const card = S.cards[sh.cardId], c = S.contacts[card.contactId];
      inner = `<h3 class="cn-title">Add to calendar</h3><div class="cn-caption">A calendar entry for your meeting with ${esc(fullName(c))} on ${fmtDay(parseT(card.createdAt))}, for the record. Your curbnote stays linked to it.</div>
        <div class="cn-field"><label for="pt-log-title">Title</label><input id="pt-log-title" value="${esc(sh.title)}" autocomplete="off"></div>
        <div class="pt-field-row"><div class="cn-field"><label for="pt-log-start">Started</label><input id="pt-log-start" type="time" value="${esc(sh.start)}"></div><div class="cn-field"><label for="pt-log-end">Ended</label><input id="pt-log-end" type="time" value="${esc(sh.end)}"></div></div>
        ${sh.error ? `<div class="cn-banner cn-banner-error" role="alert">${icon("error")}<div class="cn-banner-body"><strong>${esc(sh.error)}</strong></div></div>` : `<div class="cn-caption">CurbNotes suggests the half hour before you recorded the note. Change it if the meeting ran differently.</div>`}
        <button class="cn-btn cn-btn-primary cn-btn-block" data-act="log-save" data-tour="log-save">${icon("calendar_add_on")}Add to calendar</button><button class="cn-btn cn-btn-quiet" data-act="close-sheet">Cancel</button>`;
    } else if (sh.type === "notifs") {
      // The day's notifications, newest first. A check marks the ones that already have a curbnote.
      const day = viewedDay(), list = notifsFor(day), need = list.filter(n => !n.done).length;
      const row = n => {
        const ap = n.ap, card = ap.cardId ? S.cards[ap.cardId] : null;
        const status = !n.done ? pill("cn-pill-waiting", "mic_off", "No curbnote yet")
          : ap.status === "reviewed" ? pill("cn-pill-saved", "check_circle", "Curbnoted", true)
          : card && card.status === "processing" ? pill("cn-pill-waiting", "cloud_sync", "Note saved")
          : pill("cn-pill-waiting", "schedule", "Not yet reviewed");
        return `<button class="cn-row pt-notif ${n.done ? "is-done" : "is-new"}" data-act="open-notif" data-appt="${ap.id}" data-tour="notif-${ap.debrief_id}" aria-label="${n.done ? "Done" : "Needs a curbnote"}: ${esc(nudgeTitle(ap))}"><span class="pt-notif-mark" aria-hidden="true">${n.done ? icon("check_circle", "is-filled") : icon("notifications_active")}</span><span class="cn-row-main"><span class="pt-notif-title">${esc(nudgeTitle(ap))}</span><span class="cn-row-meta">${fmtTime(n.at)}${n.done ? "" : " · Add a curbnote."}</span><span class="pt-appt-pill">${status}</span></span>${icon("chevron_right")}</button>`;
      };
      inner = `<h3 class="cn-title">Notifications</h3><div class="cn-caption">${S.viewDay ? fmtDay(day) : "Today"} · ${list.length ? (need ? `${need} still ${need === 1 ? "needs" : "need"} a curbnote` : "all have a curbnote") : "nothing yet"}. The same nudges your phone shows when an appointment ends.</div>
        ${S.sw.driving ? `<div class="cn-banner cn-banner-info" role="status">${icon("directions_car")}<div class="cn-banner-body"><strong>Nudges are held while you drive.</strong>The ones below arrived earlier.</div></div>` : ""}
        ${list.length ? `<div class="cn-list">${list.map(row).join("")}</div>` : `<div class="cn-empty">${icon("notifications_none", "lg")}<div class="cn-title">No notifications ${S.viewDay ? "that day" : "yet today"}</div><div class="cn-muted">CurbNotes nudges you when an appointment ends.</div></div>`}
        <div class="pt-tour-row"><button class="cn-btn cn-btn-quiet" data-act="close-sheet">Close</button></div>`;
    } else if (sh.type === "archive") {
      // The recap archive: earlier days, newest first. Each opens that day's Curb Recap.
      const days = recapArchive();
      const row = a => {
        const todo = a.waiting + a.missing;
        const bits = [a.waiting ? `${plural(a.waiting, "note")} to review` : "", a.missing ? `${a.missing} not debriefed` : ""].filter(Boolean).join(" · ");
        return `<button class="cn-row pt-appt ${a.d === S.recapDay ? "is-current" : ""}" data-act="recap-day" data-d="${a.d}" ${a.d === S.recapDay ? 'aria-current="true"' : ""}><span class="cn-row-main"><span class="cn-row-name">${fmtDay(parseT(`${a.d}T12:00`))}</span><span class="cn-row-meta">${a.debriefed} of ${a.total} debriefed${bits ? ` · ${bits}` : ""}</span><span class="pt-appt-pill">${todo ? pill("cn-pill-waiting", "schedule", `${todo} to finish`) : pill("cn-pill-saved", "check_circle", "All done", true)}</span></span>${icon("chevron_right")}</button>`;
      };
      inner = `<h3 class="cn-title">Recap archive</h3><div class="cn-caption">Earlier days' recaps. Open one to review a waiting note or add a curbnote that's missing.</div>
        ${days.length ? `<div class="cn-list">${days.map(row).join("")}</div>` : `<div class="cn-empty">${icon("inventory_2", "lg")}<div class="cn-title">No earlier recaps yet</div><div class="cn-muted">Each day's recap is kept here once the day is over.</div></div>`}
        <div class="pt-tour-row">${S.recapDay ? `<button class="cn-btn cn-btn-secondary" data-act="recap-today">Today's recap</button>` : ""}<button class="cn-btn cn-btn-quiet" data-act="close-sheet">Close</button></div>`;
    } else if (sh.type === "day") {
      // The day picker: any day can be opened. A dot marks days with something on the calendar.
      const y = sh.y, m = sh.m, todayD = isoDate(S.clock), shown = S.viewDay || todayD;
      const lead = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate();
      const busy = new Set([...S.appts.map(a => isoDate(a.startD)), ...S.cal.map(t => t.due)]);
      const cells = Array(lead).fill(`<span></span>`).concat(Array.from({ length: days }, (_, k) => k + 1).map(n => {
        const d = `${y}-${pad(m + 1)}-${pad(n)}`, isT = d === todayD, sel = d === shown, dot = busy.has(d);
        return `<button class="pt-cal-day ${isT ? "is-today" : ""} ${sel ? "is-selected" : ""} ${dot ? "has-appts" : ""}" data-act="pick-date" data-d="${d}" ${sel ? 'aria-current="date"' : ""} aria-label="${fmtLong(parseT(`${d}T12:00`))}${isT ? ", today" : ""}${dot ? ", on your calendar" : ""}">${n}</button>`;
      }));
      inner = `<div class="pt-cal-head"><button class="cn-btn cn-btn-icon" data-act="cal-month" data-step="-1" aria-label="Previous month">${icon("chevron_left")}</button><h3 class="cn-title" aria-live="polite">${MONL[m]} ${y}</h3><button class="cn-btn cn-btn-icon" data-act="cal-month" data-step="1" aria-label="Next month">${icon("chevron_right")}</button></div>
        <div class="pt-cal" role="group" aria-label="${MONL[m]} ${y}">${["S", "M", "T", "W", "T", "F", "S"].map(w => `<span class="pt-cal-wd" aria-hidden="true">${w}</span>`).join("")}${cells.join("")}</div>
        <div class="cn-caption pt-cal-key"><span class="pt-cal-dot"></span>On your calendar<span class="pt-cal-ring"></span>Today</div>
        <div class="pt-tour-row"><button class="cn-btn cn-btn-secondary" data-act="view-today">Go to today</button><button class="cn-btn cn-btn-quiet" data-act="close-sheet">Close</button></div>`;
    } else if (sh.type === "setup") {
      inner = setupHTML();
    }
    return `<div class="pt-sheet-scrim" data-act="${sh.type === "discard" ? "keep-recording" : "close-sheet"}" data-scrim="1"><div class="pt-sheet${sh.type === "setup" ? " pt-sheet-tall" : ""}" role="dialog" aria-modal="true" data-sheet="1"><div class="pt-grab"></div>${inner}</div></div>`;
  }
  function toastHTML() {
    if (!S.toast) return "";
    return `<div class="pt-toast-wrap"><div class="cn-toast" role="status">${icon("check_circle", "is-filled")}<div class="cn-toast-body">${esc(S.toast.text)}</div>${S.toast.undo && S.undo ? `<button class="cn-btn cn-btn-quiet" data-act="undo">Undo</button>` : ""}<button class="cn-btn cn-btn-icon cn-toast-close" data-act="toast-close" aria-label="Close this message">${icon("close")}</button></div></div>`;
  }
  // Every screen ends with the nav. Screens that record add floating buttons above it.
  function screen(o) {
    const float = o.fabs ? `<div class="pt-float"><div class="pt-fabs">${o.fabs}</div>${toastHTML()}</div>` : toastHTML();
    return `${o.top || ""}<div class="pt-scroll${o.fabs ? " has-fabs" : ""}" id="pt-scroll">${o.body || ""}</div><div class="pt-bottom">${float}${o.bottom || ""}${o.nav === false ? "" : tabbar()}</div>${sheetHTML()}`;
  }

  // ---------- Intro: what used to be the guide panel's opening text, as the app's first screens ----------
  // The intro opens on the splash (page -1). t0 lets a redraw pick its entrance animation up where it was.
  const splashState = () => ({ i: -1, t0: performance.now() });
  function scrSplash() {
    const e = Math.max(0, Math.round(performance.now() - S.onboard.t0));
    return `<div class="pt-splash" style="--pt-e:-${e}ms">
      <div class="pt-splash-main">
        <img class="pt-splash-mark" src="assets/curbnotes-mark-light.svg" alt="">
        <h1 class="pt-splash-name">CurbNotes</h1>
        <hr class="pt-splash-rule">
        <p class="pt-splash-tag">No client detail lost between the curb and the CRM.</p>
        <p class="pt-splash-sub">Your words behind every fact.</p>
      </div>
      <div class="pt-splash-foot">
        <button class="cn-btn cn-btn-primary cn-btn-block" data-act="get-started">Get started${icon("arrow_forward")}</button>
        <div class="cn-dock-note">A click-through prototype. All data is synthetic. <button class="cn-link" data-act="onb-start">How it works</button></div>
      </div>
    </div>${sheetHTML()}`;
  }

  function scrWelcome() {
    const i = S.onboard.i;
    if (i < 0) return scrSplash();
    const dots = `<div class="pt-onb-dots" role="img" aria-label="Page ${i + 1} of 2">${[0, 1].map(k => `<i class="${k === i ? "is-on" : ""}"></i>`).join("")}</div>`;
    if (i === 0) {
      const body = `<div class="pt-onb">
        <img class="pt-onb-logo" src="assets/curbnotes-logo-light.svg" alt="CurbNotes">
        <div><h1 class="cn-display">A mobile debrief assistant for real estate agents</h1><hr class="cn-rule"></div>
        <p>An agent talks for about a minute at the curb after an appointment. CurbNotes saves the note, proposes CRM field updates and scheduled follow-ups with the words they came from, and saves nothing else until the agent approves.</p>
        <div class="cn-banner cn-banner-info"><img class="pt-photo" src="${AGENT.photo}" alt=""><div class="cn-banner-body"><strong>You're on ${esc(AGENT.name)}'s phone.</strong>She's a solo agent in Charlotte's south suburbs. All people, addresses and debriefs here are synthetic.</div></div>
      </div>`;
      const dock = `<div class="cn-dock">${dots}<div class="cn-dock-row"><button class="cn-btn cn-btn-quiet" data-act="onb-done">${S.onboard.about ? "Close" : "Skip intro"}</button><button class="cn-btn cn-btn-primary" data-act="onb-next">How it works${icon("arrow_forward")}</button></div></div>`;
      return screen({ body, bottom: dock, nav: false });
    }
    const step = (ic, title, text) => `<li><span class="pt-onb-ic">${icon(ic)}</span><span><b>${title}</b><span class="pt-onb-t">${text}</span></span></li>`;
    const body = `<div class="pt-onb pt-onb-how">
      <div><h1 class="cn-display">How a curbnote works</h1><hr class="cn-rule"></div>
      <ol class="pt-onb-steps">
        ${step("notifications", "A nudge when a meeting ends", "One notification that names the client. Not on your calendar? Start a curbnote yourself.")}
        ${step("mic", "Talk it through at the curb", "About a minute, in your own words, after the client has left. Your words show on screen as they're captured.")}
        ${step("fact_check", "Approve what gets saved", "Your note is saved right away. Each proposed field and task shows the words it came from. Nothing else is saved until you approve.")}
        ${step("lock", "Sensitive details stay tagged", "Private and fair housing details stay in your note with a tag. They're never filed unless you choose.")}
        ${step("summarize", "Recap tonight, Recall next time", "Curb Recap closes the day. Curb Recall brings back what a client told you, before you meet again.")}
      </ol>
    </div>`;
    const dock = `<div class="cn-dock">${dots}<button class="cn-btn cn-btn-primary cn-btn-block" data-act="scenario" data-id="demo">${icon("play_arrow")}Start the guided tour</button><div class="cn-dock-row"><button class="cn-btn cn-btn-quiet" data-act="onb-back">${icon("arrow_back", "sm")}Back</button><button class="cn-btn cn-btn-secondary" data-act="onb-done" style="flex:1">${S.onboard.about ? "Back to the app" : "Explore on my own"}</button></div><div class="cn-dock-note">About two minutes. Tap Help at the top any time.</div></div>`;
    return screen({ body, bottom: dock, nav: false });
  }

  const SCREENS = { today: scrToday, clients: scrClients, client: scrClient, record: scrRecord, processing: scrProcessing, review: scrReview, recap: scrRecap, email: scrEmail, settings: scrSettings };

  // ---------- Guide panel ----------
  // Guide text is escaped, then <strong> is let back in so a button name can be bold.
  const guideText = s => esc(s).replace(/&lt;(\/?)strong&gt;/g, "<$1strong>");
  const screenKey = () => S.onboard ? "welcome" : S.login ? "login" : S.lock ? "lock" : cur().s;
  const NOTES = {
    login: ["Log in", "A simulated sign-in, reached from Log out in Settings. Tapping a field fills in Laura's made-up details; nothing is typed, checked or sent. The day's notes and cards are kept while she's logged out."],
    welcome: ["Intro", "The splash opens the app. Get started goes straight to the notification on Laura's phone, with the guided tour offered in a bar at the top: Start tour runs it, Close preview puts the bar away. How it works opens two short screens first: what CurbNotes does and how a curbnote works. The splash opens on the first visit. Replay the intro brings it back. After the first visit, About CurbNotes under Help opens the same two screens again, and closing them returns to where you were.", ["US-16"]],
    lock: ["Nudge when a meeting ends", "CurbNotes reads the appointment's end time from the calendar and sends one notification naming the client. A mock calendar in the prototype.", ["US-01", "F2"]],
    today: ["Today", "The day's appointments from the calendar, each with its debrief status. Notes waiting for review queue up, oldest first; each note is already saved. The bell lists the day's notifications, the same nudges the lock screen shows: a check marks the ones that already have a curbnote, a number on the bell counts the ones that don't, and tapping one opens the client ready to record. The calendar button opens any other day, past or ahead. On a day ahead, recording is off: those meetings haven't happened.", ["US-03", "US-12", "F14"]],
    client: ["Client card", "One tap from the nudge: the appointment, Curb Recall (what the client told Laura last time, each fact with Laura's own words behind it), the last notes, and two buttons floating above the nav in thumb reach: the green mic to record, the keyboard to type. The page scrolls clear of them. The same two buttons sit on every row of the Clients list. After you approve, changed fields show in green. Private and fair housing tags stay on the notes.", ["US-02", "US-12", "US-13", "F3", "F15"]],
    record: ["Record the debrief", "Laura's own voice only, after the client has left. No time limit; a cue at about a minute. Pause, cancel, or type it instead. Her words show on the screen as they're captured: the highlight moves through the scripted debrief, which stands in for speech to text. No audio is recorded in the prototype.", ["US-05", "US-06", "F4"]],
    processing: ["Note first, card second", "The note is saved to the client's record as not yet reviewed before any facts are read. Live, this is speech to text, one LLM call with a strict schema, then code that resolves dates and drops any fact whose quote isn't in the transcript. Here the card comes from the golden answer key.", ["US-07", "US-12", "F5", "F6", "F10"]],
    review: ["Review card", "Every proposal shows the words it came from. Conflicts show old and new. Tasks show the resolved date beside the phrase as spoken. Private and fair housing details stay in the note, highlighted in the colour of their tag. The tags sit together after the note, so the sentence reads without a break. Each tag has an info button: tap it to read what the tag means, and tap anywhere else to close it. They're never filed unless Laura chooses, and then with the tag. When she approves, the underline goes; the highlight and the tag stay. An approved curbnote stays open to change: Laura can edit the note, update any saved field or task, and change a tag choice. Editing the note alone never changes what was saved. If CurbNotes tagged something that isn't sensitive, <strong>Tagged by mistake</strong> takes the tag off and keeps the words. Laura has the last word. Tap a time stamp to see the words in the note.", ["US-08", "US-09", "US-10", "US-11", "F6–F9"]],
    clients: ["Clients", "All 27 synthetic contacts in Laura's store. Type a name, or tap the mic in the search field and say it. When names look or sound alike, CurbNotes lists the close matches with details that tell them apart instead of guessing. Every row has a mic and a keyboard, so a note can start without opening the client. A meeting that isn't on the calendar starts here.", ["US-03", "US-04", "F12"]],
    recap: ["Curb Recap in the app", "What was saved today and what's still waiting, with a button to finish each one. Archive opens earlier days' recaps, where a waiting note can still be reviewed and a missing curbnote added. A curbnote made without an appointment carries a No appointment tag; Add to calendar asks for a title and the start and end time, then puts that meeting on the calendar, for the record.", ["US-15", "F14"]],
    email: ["Curb Recap email (preview)", "One line per client. Tagged details never appear, only a count. No email is sent in the prototype.", ["US-14", "F13"]],
    settings: ["Settings", "Laura's profile, the calendar and CRM connections (both mock), when the nudge arrives (1 to 15 minutes after an appointment ends) and the recap time. On first run, each connection has its own Connect button. Log out, at the bottom, opens a simulated login screen. The info button on Your own debrief only opens the recording rules.", ["US-16", "F1"]],
  };

  const SCENARIOS = [
    // The five-minute Demo Day run: scenario 2's debrief, then the end of scenario 9, in one go.
    { id: "demo", title: "Demo Day run", blurb: "The whole story in about two minutes: a debrief at the curb, the review card, the Curb Recap, then Curb Recall before the next meeting, in May.",
      setup() { initDay(DAY.opens_at); S.lock = { apptId: "A6" }; },
      steps: [
        { text: "It's 5:31 PM. Maria Lopez's listing appointment just ended, and CurbNotes nudges Laura. Tap the notification.", target: "nudge" },
        { text: "Her client card opens ready to record. Tap the green mic.", target: "record" },
        { text: "Laura talks it through at the curb. Her words light up on the screen as CurbNotes captures them. Tap the stop button whenever you like.", target: "done" },
        { text: "The note is saved first. The card follows in a few seconds.", until: () => cur().s === "review" },
        { text: "One card. Each fact shows the words it came from: Bedrooms goes from 4 to 5, and \"in early May\" became Mon, May 3, 2027. \"Once the kids finish school\" is tagged Fair housing · familial status. Laura has the last word on every tag: at the bottom of the card, tap Tagged by mistake.", target: "wrong-fh-0" },
        { text: "The tag is off and the words stay in the note. This tag was right, though: tap Put the tag back.", target: "unwrong-fh-0" },
        { text: "Tap Approve all · 4. It saves the fields and the task, and never files the tagged detail.", target: "approve" },
        { text: () => `Saved. The toast lists what changed, and the record shows it in green. In the note the tagged words keep their highlight and ${heroTagOff() ? "the tag is off, as you left it" : "the tag stays"}. Laura can still edit all of it. Now jump to the end of her day.`, action: { label: "Go to 7:00 PM", fn: () => goRecap() } },
        { text: () => `The Curb Recap: the day's curbnotes in one place, and what still waits. Maria's note shows its tag; the tagged words never go into the recap email. Now jump ahead to the listing prep meeting Laura just put on her calendar: ${fmtDay(parseT(prepDue()))}.`, action: { label: () => `Go to ${fmtShort(parseT(prepDue()))}, 8:45 AM`, fn: () => goPrepMeeting() } },
        { text: () => `Almost five months later, 15 minutes before the meeting. Curb Recall: what Maria told Laura on ${fmtShort(parseT(DAY.date))}, each fact with Laura's own words behind it. Five bedrooms and the June listing, with the fair housing tag still on her words.`, final: true },
      ] },
    { id: "hero", title: "The curb debrief", blurb: "Nudge, record, then one card with a replaced value, a scheduled task and a fair housing tag.",
      setup() { initDay(DAY.opens_at); S.lock = { apptId: "A6" }; },
      steps: [
        { text: "It's 5:31 PM. Maria Lopez's listing appointment just ended. Tap the notification.", target: "nudge" },
        { text: "Her client card opens ready to record, with Curb Recall and her last notes. Tap the green mic.", target: "record" },
        { text: "Laura talks it through. Her words light up on the screen as CurbNotes captures them. Tap the stop button whenever you like.", target: "done" },
        { text: "The note is saved first. The card follows in a few seconds.", until: () => cur().s === "review" },
        { text: "Each fact shows the words it came from. Bedrooms replaces 4 with 5, and \"in early May\" became Mon, May 3, 2027. \"Once the kids finish school\" is highlighted in the note and tagged Fair housing · familial status. It stays in the note, and Approve all never files it. Tap Approve all · 4.", target: "approve" },
        { text: "Saved. The toast lists what changed, and the record shows it in green. In the note the tagged words stay highlighted, and the fair housing tag stays under the note as a reminder. Tap More scenarios to try another.", final: true },
      ] },
    { id: "fast", title: "Approve in seconds", blurb: "A card from earlier in the queue. The tour times how long you take against the 8-second goal.",
      setup() { initDay(`${DAY.date}T17:35`); },
      steps: [
        { text: "Two notes wait for review. Tap John Parks's 3:35 PM coffee.", target: "appt-D12" },
        { text: "His timeline replaces 12–18 months with 3–6 months, and \"this week\" became Friday. Read it, then tap Approve all · 4. You're being timed.", target: "approve" },
        { text: () => S.lastApproval ? `Approved in ${S.lastApproval.secs.toFixed(1)} s. The goal is a median under 8 s (PRD H2).` : "Approved.", final: true },
      ] },
    { id: "search", title: "Find the right client", blurb: "A meeting that isn't on the calendar, and three names that sound alike.",
      setup() { initDay(`${DAY.date}T21:31`); },
      steps: [
        { text: "9:31 PM: Laura ran into Mario Lopez at a holiday party. It isn't on her calendar, so she starts from her client list. Tap Clients.", target: "tab-clients" },
        { text: "Tap the mic in the search field to say a name.", target: "say" },
        { text: "Say \"Mario Lopez\".", target: "say-Mario Lopez" },
        { text: "Mario Lopez, Maria Lopez and Maria Lopes all match. Each row shows a detail that tells them apart. Tap the mic on Mario Lopez's row.", target: "match-C004" },
        { text: "Tap the stop button when you like.", target: "done" },
        { text: "The card is on its way.", until: () => cur().s === "review" },
        { text: "\"Next year\" became 2027, and \"in January\" became Mon, Jan 4, 2027. Tap Approve all · 2.", target: "approve" },
        { text: "Saved to Mario, not Maria. Open Today to see it under \"Not on your calendar\".", final: true },
      ] },
    { id: "private", title: "Private details", blurb: "Money trouble stays in the note, highlighted and tagged. Laura files it, with the tag.",
      setup() { initDay(`${DAY.date}T14:01`, { target: "A3" }); S.lock = { apptId: "A3" }; },
      steps: [
        { text: "2:01 PM. Sam Okafor's follow-up just ended. Tap the notification.", target: "nudge" },
        { text: "Tap the green mic.", target: "record" },
        { text: "Tap the stop button when you like.", target: "done" },
        { text: "The card is on its way.", until: () => cur().s === "review" },
        { text: "Sam's mortgage arrears and card debt are highlighted in the note and tagged Private · money. They stay in the note with the tag and are never filed on their own. This time she wants them on his record: choose File with tag.", target: "decide-private-0-file" },
        { text: "Now tap Approve all · 3. The choice is saved with it.", target: "approve" },
        { text: () => samFiled()
          ? "Saved. In the note the words stay highlighted and the tag stays under it. The same words are in Sam's record under Tagged details, with the same tag. They never appear in a notification or the recap email."
          : "Saved. Keep in note was still selected, so Sam's money details stay in the note with their tag and are not on his record. They never appear in a notification or the recap email.", final: true },
      ] },
    { id: "fh", title: "A question you shouldn't answer", blurb: "A steering question: no facts to file, one fair housing flag, one task.",
      setup() { initDay(`${DAY.date}T12:01`, { target: "A2" }); S.lock = { apptId: "A2" }; },
      steps: [
        { text: "Noon. Kathryn Reese's showing just ended. Tap the notification.", target: "nudge" },
        { text: "Tap the green mic.", target: "record" },
        { text: "Tap the stop button when you like.", target: "done" },
        { text: "The card is on its way.", until: () => cur().s === "review" },
        { text: "\"Note saved. No new facts to file.\" Kathryn asked where the neighbors are from: highlighted in the note and tagged Fair housing · national origin. The info button beside the tag opens the fair housing reminder. It stays in Laura's note as her own words, and nothing about it goes on Kathryn's record. Tap Approve all · 1 to save the rent-estimate task.", target: "approve" },
        { text: "Saved. The question stays in the note with its fair housing tag, a reminder to handle it with care. Nothing about it is on Kathryn's record, and the task is on the calendar. If Laura wants the words gone, she edits the note.", final: true },
      ] },
    { id: "offline", title: "No signal at the curb", blurb: "Record in airplane mode; the card arrives once the phone is back online.",
      setup() { initDay(`${DAY.date}T15:31`, { target: "A4" }); S.lock = { apptId: "A4" }; S.sw.airplane = true; },
      steps: [
        { text: "3:31 PM, no signal. The listing walkthrough with Maria Lopez just ended. Tap the notification.", target: "nudge" },
        { text: "Tap the green mic.", target: "record" },
        { text: "Tap the stop button when you like.", target: "done" },
        { text: "\"Saved on your phone, will sync.\" Now Laura drives back into signal.", action: { label: "Turn off Airplane mode", fn: () => { S.sw.airplane = false; if (S.proc && S.proc.state === "offline") runPipeline(); } } },
        { text: "Back online: the note is saved and the card is built.", until: () => cur().s === "review" },
        { text: "No facts here, but a task for Friday, and Maria's brother as a possible new contact, which CurbNotes doesn't create. Tap Approve all · 1.", target: "approve" },
        { text: "Saved. Nothing was lost while offline.", final: true },
      ] },
    { id: "fail", title: "When reading fails", blurb: "Extraction fails, the note is still saved, and Try again recovers.",
      setup() { initDay(`${DAY.date}T19:16`, { target: "A7" }); S.lock = { apptId: "A7" }; S.sw.fail = true; },
      steps: [
        { text: "7:16 PM. The buyer consultation with Tyler Grant and Brianna Cole just ended. Tap the notification.", target: "nudge" },
        { text: "Tap the green mic.", target: "record" },
        { text: "Tap the stop button when you like.", target: "done" },
        { text: "The note is saved first. CurbNotes is reading it for facts.", until: () => !!S.proc && S.proc.state === "error" },
        { text: "Reading the facts failed, but the note is already in Tyler's record. Tap Try again.", target: "retry" },
        { text: "Trying again.", until: () => cur().s === "review" },
        { text: "Max price replaces $360k with $340k, and \"tonight\" means today. Tap Approve all · 3.", target: "approve" },
        { text: "Saved. Keep as a plain note was the other way out: the note stays, with no card.", final: true },
      ] },
    { id: "close", title: "Close the day, open the next meeting", blurb: "The Curb Recap at 7 PM, the email preview, then Curb Recall before Maria's next meeting, in May.",
      setup() {
        initDay(`${DAY.date}T19:00`);
        const ap = appt("A6");
        const card = makeCard(CNPipeline.scriptedResult("D51"), "C001", "A6", ap.endD);
        saveNote(card, ap.endD); card.status = "not_reviewed";
        approveCard(card, { silent: true, at: addMin(ap.endD, 3) });
        tab("recap");
      },
      steps: [
        { text: "7:00 PM: the Curb Recap. Maria's listing appointment was approved earlier, and its note carries a fair housing tag. Tap See tonight's email.", target: "email" },
        { text: "One line per client. The tagged detail appears only as a count. Tap back.", target: "back" },
        { text: "Maria's 2:45 PM listing walkthrough was never debriefed. Tap Add a curbnote.", target: "add-D39" },
        { text: "Tap the stop button when you like.", target: "done" },
        { text: "The card is on its way.", until: () => cur().s === "review" },
        { text: "Tap Approve all · 1.", target: "approve" },
        { text: () => `Maria's next meeting is the listing prep meeting from this afternoon's curbnote: ${fmtDay(parseT(prepDue()))}. Jump ahead to that morning.`, action: { label: () => `Go to ${fmtShort(parseT(prepDue()))}, 8:45 AM`, fn: () => goPrepMeeting() } },
        { text: () => `Almost five months later, 15 minutes before the meeting. Curb Recall shows what Maria said on ${fmtShort(parseT(DAY.date))}: five bedrooms and the June listing, with the fair housing tag still on her words. The walkthrough note you added is under Last notes.`, final: true },
      ] },
  ];

  // Did the driver approve Maria's card with the fair housing tag taken off? The tour's wording follows.
  const heroTagOff = () => Object.values(S.cards).some(k => k.debriefId === HERO && k.items.some(it => it.key === "fh-0" && it.wrong));
  // Did the driver choose File with tag for Sam's money details before approving?
  const samFiled = () => Object.values(S.cards).some(k => k.apptId === "A3" && k.items.some(it => it.key === "private-0" && it.decision === "file" && !it.wrong));
  function startScenario(id) {
    const sc = SCENARIOS.find(s => s.id === id);
    sc.setup();
    S.tour = { id, i: 0 };
  }
  function tourStep() {
    if (!S.tour) return null;
    const sc = SCENARIOS.find(s => s.id === S.tour.id);
    return sc.steps[S.tour.i];
  }
  function advanceTour() {
    const sc = SCENARIOS.find(s => s.id === S.tour.id);
    if (S.tour.i < sc.steps.length - 1) { S.tour.i++; S.coachMin = false; }
  }
  const scenarioRows = () => SCENARIOS.map((x, i) => `<button class="pt-scn ${S.tour && S.tour.id === x.id ? "is-current" : ""}" data-act="scenario" data-id="${x.id}"><span class="pt-scn-n">${i + 1}</span><span><span class="pt-scn-title" style="display:block">${esc(x.title)}</span><span class="pt-scn-blurb">${esc(x.blurb)}</span></span></button>`).join("");

  // A tour on offer after Get started: the coach bar in its collapsed look, with the tour one tap away.
  function offerHTML() {
    const sc = SCENARIOS.find(x => x.id === S.tourOffer);
    return `<div class="pt-coach-top"><span class="pt-coach-where"><b>${esc(sc.title)}</b></span><button class="cn-link pt-coach-btn" data-act="scenario" data-id="${sc.id}">Start tour</button><button class="cn-link pt-coach-btn" data-act="offer-close">Close preview</button></div>`;
  }
  // The tour's current step, shown inside the phone at every screen size.
  function coachHTML(sc, st) {
    const text = typeof st.text === "function" ? st.text() : st.text;
    const top = `<div class="pt-coach-top"><span class="pt-coach-where"><b>${S.tour.i + 1} of ${sc.steps.length}</b> · ${esc(sc.title)}</span><button class="cn-link pt-coach-btn" data-act="coach-min" aria-expanded="${!S.coachMin}">${S.coachMin ? "Show step" : "Hide"}</button><button class="cn-link pt-coach-btn" data-act="end-tour">${st.final ? "Close" : "End tour"}</button></div>`;
    if (S.coachMin) return top;
    // The gold-ring hint shows on a tour's first step only; after that the ring speaks for itself.
    const hint = st.until ? "Wait a moment." : st.target && S.tour.i === 0 ? "The next thing to tap has a gold ring." : "";
    const btns = st.action ? `<button class="cn-btn cn-btn-primary" data-act="tour-action">${esc(typeof st.action.label === "function" ? st.action.label() : st.action.label)}</button>` : st.final ? `<button class="cn-btn cn-btn-secondary" data-act="setup">More scenarios</button>` : "";
    // Filled in by syncFar() when the thing to tap is scrolled out of view.
    const far = st.target ? `<span class="pt-coach-hint pt-coach-far" id="pt-coach-far" hidden><span id="pt-coach-far-text"></span> <button class="cn-link" data-act="tour-show">Show me</button></span>` : "";
    return `${top}<div class="pt-coach-text">${guideText(text)}</div>${hint ? `<span class="pt-coach-hint">${hint}</span>` : ""}${far}${btns ? `<div class="pt-coach-row">${btns}</div>` : ""}`;
  }
  // Is the tour's target scrolled out of view? Then the coach offers to take you there.
  function tourTarget() {
    const st = tourStep();
    return st && st.target ? document.querySelector(`[data-tour="${CSS.escape(st.target)}"]`) : null;
  }
  function syncFar() {
    const far = document.getElementById("pt-coach-far");
    if (!far) return;
    const el = tourTarget(), box = document.getElementById("pt-scroll");
    let where = "";
    if (el && box && box.contains(el)) {
      const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
      if (r.top >= b.bottom - 8) where = "It's further down this screen.";
      else if (r.bottom <= b.top + 8) where = "It's further up this screen.";
    }
    far.hidden = !where;
    document.getElementById("pt-coach-far-text").textContent = where;
  }

  function loadDebrief(id) {
    const d = DEB[id];
    const t = parseT(d.recorded_at);
    const dayAppt = DAY.appointments.find(a => a.debrief_id === id);
    initDay(iso(addMin(t, 1)), dayAppt ? { target: dayAppt.id, earlier: false } : { earlier: false });
    S.libNote = `${id} · ${d.category} · ${d.subcase}. Recorded ${fmtDay(t)} at ${fmtTime(t)}: the clock moved there, and its dates count from that day.`;
    if (d.trigger.type === "calendar") {
      let ap = dayAppt ? appt(dayAppt.id) : null;
      if (!ap) {
        const [type, rest] = d.trigger.appointment.split(/:\s*/);
        const c = S.contacts[d.contact_id];
        const afterName = (rest || "").split(",").slice(1).join(",").trim();
        ap = { id: "L-" + id, debrief_id: id, contact_id: d.contact_id, type, place: afterName || `${c.home_address.street}, ${c.home_address.city}`, startD: addMin(t, -45), endD: t, status: "just_ended", cardId: null, summary: null };
        S.appts.push(ap);
      }
      S.lock = { apptId: ap.id };
    } else {
      S.forceDebrief = id;
      spokenSearch(d.trigger.spoken_name);
      S.forceDebrief = id;
    }
  }

  function prompterHTML() {
    const r = S.rec;
    if (!r || !r.debriefId) return "";
    const words = DEB[r.debriefId].transcript.split(" ");
    const n = Math.min(words.length, Math.floor(r.elapsed * D.meta.words_per_second));
    return `<b>${esc(words.slice(0, n).join(" "))}</b><span id="pt-caret"></span> ${esc(words.slice(n).join(" "))}`;
  }
  // A long debrief scrolls inside its box so the last captured word stays in view.
  function syncPrompter() {
    const box = document.getElementById("pt-prompter"), caret = document.getElementById("pt-caret");
    if (box && caret) box.scrollTop = Math.max(0, caret.offsetTop - box.clientHeight / 2);
  }
  function cueText(r) {
    if (r.elapsed >= 50) return "About a minute. Keep going if you need to.";
    const d = r.debriefId ? DEB[r.debriefId] : null;
    if (d && r.elapsed * D.meta.words_per_second >= d.transcript.split(" ").length) return "That's the whole debrief. Tap stop when you're done.";
    return "";
  }

  // Demo setup: a sheet inside the phone, reached from Help. Only what the person driving the demo needs.
  function setupHTML() {
    let h = `<div class="pt-setup-head"><div><h3 class="cn-title">Demo setup</h3><div class="cn-caption">For whoever is driving the demo. Not part of the app.</div></div><button class="cn-btn cn-btn-secondary pt-btn-sm" data-act="close-sheet">${icon("close", "sm")}Close</button></div><div class="pt-setup">`;
    h += `<div class="cn-card"><div class="cn-title">Scenarios</div><div class="cn-caption">Each one restarts the demo and walks you through it inside the phone.</div><div class="pt-scenarios">${scenarioRows()}</div></div>`;
    const sw = (k, label, sub) => `<div class="pt-switch-row"><span>${label}<small>${sub}</small></span><button class="cn-switch ${S.sw[k] ? "is-on" : ""}" role="switch" aria-checked="${S.sw[k]}" aria-label="${label}" data-act="sw" data-k="${k}" data-tour="sw-${k}"></button></div>`;
    h += `<div class="cn-card"><div class="cn-title">Simulate</div>${sw("airplane", "Airplane mode", "No signal at the curb")}${sw("fail", "Make extraction fail", "The next card fails to build")}${sw("driving", "Driving", "Nudges and cards wait until you park")}</div>`;
    const groups = ["happy path", "edge case", "red flag"].map(g => `<div class="pt-lib-group">${cap(g)}</div>${D.debriefs.filter(d => d.category === g).map(d => `<button class="pt-lib-item" data-act="library" data-id="${d.id}"><b>${d.id}</b><span>${esc(d.contact_name)}<span> · ${esc(d.subcase)}</span></span></button>`).join("")}`).join("");
    h += `<div class="cn-card"><details class="pt-lib" id="pt-lib" ${S.libOpen ? "open" : ""}><summary>Debrief library · all 60 golden debriefs</summary><div class="cn-caption">Opens any debrief from the eval set: its nudge, or its client search, then its card.</div>${groups}</details>${S.libNote ? `<div class="cn-caption">Now open: ${esc(S.libNote)}</div>` : ""}</div>`;
    h += `<div class="cn-card"><div class="pt-tour-row"><button class="cn-btn cn-btn-secondary" data-act="reset">${icon("restart_alt", "sm")}Reset demo</button><button class="cn-btn cn-btn-quiet" data-act="first-run">Start fresh (first run)</button></div>
      ${S.lastApproval ? `<div class="cn-caption">Last approval: ${esc(S.lastApproval.name)}, ${S.lastApproval.secs.toFixed(1)} s (goal: median under 8 s)</div>` : ""}
      <div class="pt-foot">All people, addresses and debriefs are synthetic. Review cards come from a hand-labeled answer key, not a model. No audio is recorded and nothing leaves this page. AI PM bootcamp capstone, Dec 2026.</div></div>`;
    return h + `</div>`;
  }

  // ---------- Render ----------
  let lastKey = null, lastSheet = null;
  // An open info popover floats over the screen, not inside the scrolling card, so it is never cut off:
  // under its button when there is room, above it when there isn't, and always whole inside the phone.
  function placeTip() {
    const tip = document.getElementById("pt-tip");
    if (!tip) return;
    const scr = document.getElementById("pt-screen");
    if (tip.parentNode !== scr) scr.appendChild(tip);
    const btn = scr.querySelector('.pt-tip-btn[aria-expanded="true"]');
    const s = scr.getBoundingClientRect(), k = s.height / scr.offsetHeight || 1, H = scr.offsetHeight, h = tip.offsetHeight;
    const b = btn ? btn.getBoundingClientRect() : null;
    let top = b ? (b.bottom - s.top) / k + 4 : 8;
    if (b && top + h > H - 8) top = (b.top - s.top) / k - 4 - h;
    tip.style.top = Math.max(8, Math.min(top, H - 8 - h)) + "px";
  }
  function render() {
    const s = S.login ? "login" : S.lock ? "lock" : cur().s;
    const key = S.onboard ? "welcome" + S.onboard.i : s + JSON.stringify(S.lock ? S.lock : cur().p) + (S.viewDay || "") + (S.recapDay || "");
    const scroller = document.getElementById("pt-scroll");
    const keep = scroller && key === lastKey ? scroller.scrollTop : 0;
    const active = document.activeElement && document.activeElement.id;
    const status = document.getElementById("pt-status");
    status.innerHTML = `<span>${fmtTime(S.clock).replace(/ [AP]M/, "")}</span><span class="pt-status-icons">${S.sw.airplane ? icon("airplanemode_active") : icon("signal_cellular_alt") + icon("wifi")}${icon("battery_full")}</span>`;
    const scr = document.getElementById("pt-screen");
    const sheetKey = S.sheet ? S.sheet.type : null;
    const oldSheet = scr.querySelector(".pt-sheet");
    const keepSheet = (sheetKey === "setup" || sheetKey === "day") && lastSheet === sheetKey && oldSheet ? oldSheet.scrollTop : null;
    lastSheet = sheetKey;
    scr.innerHTML = S.onboard ? scrWelcome() : S.login ? scrLogin() : S.lock ? scrLock() + `<div class="pt-bottom pt-bottom-float">${toastHTML()}</div>${sheetHTML()}` : SCREENS[s](cur().p);
    const ns = document.getElementById("pt-scroll");
    if (ns) ns.scrollTop = keep;
    placeTip();
    const newSheet = scr.querySelector(".pt-sheet");
    if (newSheet && keepSheet != null) { newSheet.classList.add("pt-still"); newSheet.scrollTop = keepSheet; }
    if (s === "review" && key !== lastKey) S.reviewShownAt = performance.now();
    // Recording: bring the live transcript into view once, on a short screen, then keep its last word in view.
    const live = document.getElementById("pt-prompter");
    if (live && ns) {
      if (key !== lastKey) ns.scrollTop = Math.max(0, live.getBoundingClientRect().bottom + 4 - ns.getBoundingClientRect().bottom);
      syncPrompter();
    }
    lastKey = key;
    const mt = document.getElementById("pt-mtour");
    const mst = S.onboard ? null : tourStep();
    if (mst) {
      mt.hidden = false;
      mt.innerHTML = coachHTML(SCENARIOS.find(x => x.id === S.tour.id), mst);
    } else if (S.tourOffer && !S.onboard && !S.login) {
      mt.hidden = false;
      mt.innerHTML = offerHTML();
    } else mt.hidden = true;
    if (active === "pt-q") { const q = document.getElementById("pt-q"); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }
    // Tour: run any "wait until" steps, then ring the next thing to tap.
    const st = tourStep();
    if (st && st.until && st.until()) { advanceTour(); render(); return; }
    document.querySelectorAll(".pt-pulse").forEach(e => e.classList.remove("pt-pulse"));
    if (st && st.target) {
      const el = tourTarget();
      if (el) el.classList.add("pt-pulse");
      // Show me: centre the target in the screen's own scroller. (scrollIntoView would also shift the phone frame.)
      const box = document.getElementById("pt-scroll");
      if (el && S.tourShow && box && box.contains(el)) { const r = el.getBoundingClientRect(), b = box.getBoundingClientRect(); box.scrollTop += r.top - b.top - (b.height - r.height) / 2; }
      S.tourShow = false;
      syncFar();
    } else if (st && st.action) {
      const el = mt.querySelector('[data-act="tour-action"]');
      if (el) el.classList.add("pt-pulse");
    }
  }

  document.addEventListener("click", e => {
    // An open info popover closes on the next tap anywhere outside it. That tap still does what it was for.
    const tipWas = S.tip;
    if (tipWas && !e.target.closest("#pt-tip")) S.tip = null;
    const el = e.target.closest("[data-act]");
    if (el && el.dataset.act === "tip" && !e.target.closest("#pt-tip")) { S.tip = el.dataset.id === tipWas ? null : el.dataset.id; render(); return; }
    if (!el || (el.dataset.scrim && e.target.closest("[data-sheet]")) || !ACT[el.dataset.act]) { if (S.tip !== tipWas) render(); return; } // clicks inside a sheet don't close it
    const act = el.dataset.act;
    const st = tourStep();
    const tourEl = e.target.closest("[data-tour]");
    const hit = st && st.target && tourEl && tourEl.dataset.tour === st.target;
    // Tapping a later step's target (say, Approve all before the tag steps) moves the tour there, so the coach never falls behind the screen.
    const tour = S.tour;
    const ahead = tour && !hit && tourEl ? SCENARIOS.find(x => x.id === tour.id).steps.findIndex((x, i) => i > tour.i && x.target === tourEl.dataset.tour) : -1;
    ACT[act](el);
    if (S.tour && S.tour === tour) {
      if (ahead > -1) S.tour.i = ahead;
      if (hit || ahead > -1) advanceTour();
    }
    render();
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && S.tip) { S.tip = null; render(); } });
  document.addEventListener("input", e => {
    if (e.target.id === "pt-q") {
      S.query = e.target.value; S.heard = null;
      const s = cur().s;
      const res = document.getElementById("pt-results");
      if (s === "clients") res.innerHTML = clientRows(Object.values(S.contacts).filter(c => !S.query || score(c, S.query) >= 0.6).sort((a, b) => S.query ? score(b, S.query) - score(a, S.query) : a.last_name.localeCompare(b.last_name)));
    }
    if (e.target.id === "pt-typed" && S.rec) S.rec.text = e.target.value;
  });
  document.addEventListener("toggle", e => { if (e.target.id === "pt-lib") S.libOpen = e.target.open; }, true);
  document.addEventListener("scroll", e => { if (e.target.id === "pt-scroll") { syncFar(); placeTip(); } }, true);

  // Open on Laura's Tuesday, 5:31 PM, as Maria Lopez's listing appointment ends.
  initDay(DAY.opens_at);
  S.lock = { apptId: "A6" };
  // First visit: the app opens on its own intro. It replaces the guide panel opening by itself on a phone.
  // Add ?intro=1 to the address to see it again.
  const INTRO_SEEN = "curbnotes-intro-seen";
  let seen = false;
  try { seen = localStorage.getItem(INTRO_SEEN) === "1"; localStorage.setItem(INTRO_SEEN, "1"); } catch (e) { /* private mode */ }
  if (!seen || /[?&]intro=1\b/.test(location.search)) S.onboard = splashState();
  render();
})();
