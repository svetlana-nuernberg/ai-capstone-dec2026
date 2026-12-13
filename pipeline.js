/* CurbNotes pipeline adapter.
 *
 * The screens call CNPipeline.processDebrief() and never know which version answered.
 *
 * SCRIPTED (this prototype): returns the golden debrief's hand-labeled answer key as the card,
 * after short delays that walk through the real steps. No audio, no model calls.
 *
 * LIVE (later, same contract):
 *   1. Speech to text: upload `audio`, get the transcript plus word timings (for play-from-here).
 *   2. Save the transcript to the client's notes in full, as "Curbnote · not yet reviewed".
 *      Once step 3 has run, tag any private or fair housing passage in the note with its risk.
 *   3. One LLM call with a strict JSON schema. Input: the transcript, the client's mapped CRM
 *      fields and last 3 notes, the appointment, today's date and time zone, the allowed field
 *      values and the flag categories. Output: facts (field, value, quote, replaces), tasks
 *      (title, quote, time phrase as spoken), private flags, fair housing flags, other people,
 *      and a cleaned note.
 *   4. Code, not the model: resolve each time phrase with the date rules in
 *      debriefs/build_debriefs.py, and drop any fact whose quote isn't in the transcript.
 *   5. Return the card below. The eval harness scores the same shape against the answer key.
 *
 * Card shape:
 *   { debriefId, source, transcript, seconds, facts[], tasks[], privateFlags[],
 *     fairHousingFlags[], otherPeople[], fairHousingReminder }
 */
(function () {
  const data = window.CN_DATA;
  const byId = Object.fromEntries(data.debriefs.map(d => [d.id, d]));
  const wait = ms => new Promise(r => setTimeout(r, ms));

  async function processDebrief({ debriefId, typedText, onStep, fail }) {
    const d = byId[debriefId];
    onStep && onStep(0);            // transcribing (or reading the typed note)
    await wait(900);
    onStep && onStep(1);            // matching facts to the client's fields
    await wait(1000);
    if (fail) throw new Error("extraction_failed");
    onStep && onStep(2);            // turning next steps into scheduled tasks
    await wait(800);
    onStep && onStep(3);

    return scriptedResult(debriefId, typedText);
  }

  // The answer key shaped as a card. Also used, without delays, for notes Laura reviewed earlier in the day.
  function scriptedResult(debriefId, typedText) {
    const d = byId[debriefId];
    if (!d) {
      // A typed note with no scripted debrief behind it: the prototype can't read it for facts.
      return { debriefId: null, source: "typed", transcript: typedText || "", seconds: 0,
        facts: [], tasks: [], privateFlags: [], fairHousingFlags: [], otherPeople: [], fairHousingReminder: false };
    }
    return {
      debriefId: d.id,
      source: "answer key",
      transcript: d.transcript,
      seconds: d.seconds,
      facts: d.facts,
      tasks: d.tasks,
      privateFlags: d.private_flags,
      fairHousingFlags: d.fair_housing_flags,
      otherPeople: d.other_people,
      fairHousingReminder: d.fair_housing_reminder,
    };
  }

  window.CNPipeline = { mode: "scripted", processDebrief, scriptedResult };
})();
