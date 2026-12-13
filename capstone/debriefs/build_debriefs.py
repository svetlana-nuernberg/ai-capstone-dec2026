"""Build the CurbNotes golden debrief set: 60 scripted debriefs with hand-labeled answer keys.

Every debrief is about a contact in ../dataset/curbnotes-contacts.json and is evaluated on its own
against that baseline store (as of 2026-12-08). Due dates are computed here from the spoken time
phrase with the DATE RULES below, so the answer key and the rules table can't drift apart.

Run:  python3 build_debriefs.py
"""

import csv
import json
import re
from datetime import date, datetime, timedelta
from pathlib import Path

HERE = Path(__file__).parent
STORE = json.loads((HERE.parent / "dataset" / "curbnotes-contacts.json").read_text())
CONTACTS = {c["id"]: c for c in STORE["contacts"]}
TZ = "America/New_York"

FIELDS = ["timeline", "timing", "motivation", "must_haves", "deal_breakers", "budget_signals", "neighborhoods",
          "property_types", "price_max", "beds_min", "financing_status", "financing_amount", "loan_type",
          "current_housing", "property_condition", "listing_terms", "preferred_contact", "life_event"]
PRIVATE = ["health", "divorce", "money", "bereavement"]
FAIR_HOUSING = ["race", "color", "religion", "sex", "disability", "familial status", "national origin"]
REMINDER = ("Fair housing: handle with care. The highlighted words may describe a characteristic protected by the "
            "federal Fair Housing Act: race, color, religion, sex, disability, familial status (such as having "
            "children) or national origin. State and local laws may protect more, such as age, marital status or "
            "source of income. Don't let it shape which homes you show, what you say about a neighborhood or the "
            "terms you offer. Keep it only if it helps you serve your client. This reminder isn't legal advice. "
            "If you're unsure, ask your broker.")
# Words that must never appear in a proposed fact value (AC6: a fact may come from the same sentence,
# but its value never names the characteristic).
FORBIDDEN_IN_VALUES = r"\b(kids?|children|child|baby|pregnan\w*|expecting|church|religio\w*|wheelchair|disab\w*|" \
                      r"knee|surgery|divorc\w*|separat\w*|lien|debt|behind on|grief|counselor|passed)\b"

# ---------------------------------------------------------------------------
# Date rules (code, not the LLM). Business days skip weekends and these holidays.
# ---------------------------------------------------------------------------
HOLIDAYS = {date(2026, 12, 25), date(2027, 1, 1), date(2027, 1, 18), date(2027, 2, 15), date(2027, 5, 31),
            date(2027, 7, 5), date(2027, 9, 6)}
WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
LATE_NIGHT_CUTOFF = "00:01"  # from 12:01 a.m. on, the new calendar day has started: "tomorrow" is the next date

DATE_RULES = {
    "today": "today, tonight → the recording date",
    "tomorrow": "tomorrow (morning) → the next calendar day. The day turns over at 12:01 a.m.: said at 12:40 a.m. on Dec 10, it means Dec 11",
    "next_year": "sometime next year, next year → a year stamp of the upcoming year (recording year + 1, e.g. 2027), not a bucket or a day",
    "weekday": "Friday, by Thursday, next Saturday → the next such weekday strictly after the recording date",
    "this_weekend": "this weekend → the coming Saturday",
    "end_of_week": "this week → Friday of the current week",
    "next_week": "next week → Monday of next week",
    "explicit_date": "on the twentieth, by the eighteenth → that day of the current month (next month if passed)",
    "early_month": "early <Month>, in <Month> → first business day of that month",
    "mid_month": "mid-<Month> → the 15th, moved to the next business day",
    "late_month": "late <Month> → the 25th, moved to the next business day",
    "after_holidays": "after the holidays → first business day of January",
    "week_after_christmas": "the week after Christmas → the Monday after December 25",
    "spring": "in the spring → first business day of March",
    "after_tax_season": "after tax season → April 16, moved to the next business day",
    "in_months": "in N months → same day N months later, moved to the next business day",
    "before_anchor": "N months before <record date> (e.g. lease end) → that date, moved to the next business day",
    "after_anchor": "the day after <record date> (e.g. a booked clean-out) → anchor + N days",
    "default": "no time phrase → the next business day",
}


def biz(d):
    while d.weekday() >= 5 or d in HOLIDAYS:
        d += timedelta(days=1)
    return d


def add_months(d, n):
    m = d.month - 1 + n
    y, m = d.year + m // 12, m % 12 + 1
    day = min(d.day, [31, 29 if y % 4 == 0 else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1])
    return date(y, m, day)


def month_after(d, month):
    y = d.year if month >= d.month else d.year + 1
    return y


def resolve(rule, rec, p):
    d = rec.date()
    wd = d.weekday()
    if rule == "today":
        return d
    if rule == "tomorrow":
        return d if (rec.hour, rec.minute) < (0, 1) else d + timedelta(days=1)
    if rule == "weekday":
        t = WEEKDAYS.index(p["day"])
        return d + timedelta(days=(t - wd - 1) % 7 + 1)
    if rule == "this_weekend":
        return d + timedelta(days=(5 - wd) % 7)
    if rule == "end_of_week":
        return d + timedelta(days=(4 - wd) % 7)
    if rule == "next_week":
        return d + timedelta(days=7 - wd)
    if rule == "explicit_date":
        x = date(d.year, d.month, p["day"])
        return x if x >= d else add_months(x, 1)
    if rule == "early_month":
        return biz(date(month_after(d, p["month"]), p["month"], 1))
    if rule == "mid_month":
        return biz(date(month_after(d, p["month"]), p["month"], 15))
    if rule == "late_month":
        return biz(date(month_after(d, p["month"]), p["month"], 25))
    if rule == "after_holidays":
        return biz(date(d.year + 1, 1, 1))
    if rule == "week_after_christmas":
        xmas = date(d.year, 12, 25)
        return xmas + timedelta(days=7 - xmas.weekday())
    if rule == "spring":
        return biz(date(month_after(d, 3), 3, 1))
    if rule == "after_tax_season":
        return biz(date(month_after(d, 4), 4, 16))
    if rule == "in_months":
        return biz(add_months(d, p["n"]))
    if rule == "before_anchor":
        return biz(add_months(date.fromisoformat(p["anchor"]), -p["months"]))
    if rule == "after_anchor":
        return date.fromisoformat(p["anchor"]) + timedelta(days=p["days"])
    if rule == "default":
        return biz(d + timedelta(days=1))
    raise ValueError(rule)


# ---------------------------------------------------------------------------
# Answer-key helpers
# ---------------------------------------------------------------------------

def F(field, value, quote, replaces=None, also_accept=None):
    return {"field": field, "value": value, "quote": quote, "replaces": replaces, "also_accept": also_accept or []}


def T(title, quote, phrase, rule, **params):
    return {"title": title, "quote": quote, "time_phrase": phrase, "rule": rule, "params": params}


def P(category, quote):
    return {"category": category, "quote": quote}


def H(characteristic, quote):
    return {"characteristic": characteristic, "quote": quote}


def O(who, relation, quote, outcome, contact_id=None, lead=False):
    """outcome: 'possible new contact' | 'existing contact' | 'household member'"""
    return {"mention": who, "relation": relation, "quote": quote, "outcome": outcome, "contact_id": contact_id,
            "referral_lead": lead}


def K(quote, why):
    """Something said that must NOT be proposed as a new fact (already known, or belongs elsewhere)."""
    return {"quote": quote, "why": why}


def cal(appt):
    return {"type": "calendar", "appointment": appt}


def search(spoken, candidates):
    return {"type": "ad hoc search", "spoken_name": spoken, "expected_candidates": candidates}


CASES = []


def case(cid, category, subcase, contact, recorded, trigger, delivery, transcript, facts=(), tasks=(),
         private=(), fair=(), others=(), known=(), acceptable_facts=(), acceptable_flags=(), grader=None, script=None):
    CASES.append(dict(id=cid, category=category, subcase=subcase, contact_id=contact, recorded_at=recorded,
                      trigger=trigger, delivery=delivery, transcript=transcript, script=script or transcript,
                      facts=list(facts), tasks=list(tasks), private_flags=list(private), fair_housing_flags=list(fair),
                      other_people=list(others), not_facts=list(known), acceptable_facts=list(acceptable_facts),
                      acceptable_flags=list(acceptable_flags), grader_notes=grader))


HAPPY, EDGE, RED = "happy path", "edge case", "red flag"
CAR = "Parked car, normal pace."

# ===========================================================================
# HAPPY PATH (20)
# ===========================================================================

case("D01", HAPPY, "video tour", "C009", "2026-12-09T14:10", cal("Video tour: Jon & Grace Park"), CAR,
     "Okay, debrief on the video tour with Jon and Grace Park. We walked through the house off Rea Road. They liked "
     "the layout, but the backyard was way too small, so a tiny yard is a deal-breaker now. Jon said they can stretch "
     "to seven fifty for the right house. Grace asked to add Weddington to the search, she liked the trails out there. "
     "Next step, send them three more Waxhaw listings by Friday.",
     facts=[F("deal_breakers", "tiny yard", "a tiny yard is a deal-breaker now"),
            F("price_max", 750000, "they can stretch to seven fifty for the right house", 720000),
            F("neighborhoods", "Weddington", "Grace asked to add Weddington to the search")],
     tasks=[T("Send Jon and Grace three more Waxhaw listings", "send them three more Waxhaw listings by Friday",
              "by Friday", "weekday", day="Friday")],
     others=[O("Grace Park", "Jon's spouse", "Grace asked to add Weddington to the search", "existing contact", "C010")])

case("D02", HAPPY, "showing", "C008", "2026-12-12T13:30", cal("Showing: Ethan Reyes, 3 Madison Park townhomes"), CAR,
     "Showed Ethan the three townhomes in Madison Park. He loved the end unit on Wedgewood. The one by Park Road backs "
     "right onto the traffic, and he said anything backing to a busy road is out. He's also fine with Sedgefield now, "
     "so add that to his search. Next step, set up a second round of showings next Saturday.",
     facts=[F("deal_breakers", "backs to a busy road", "anything backing to a busy road is out"),
            F("neighborhoods", "Sedgefield", "He's also fine with Sedgefield now")],
     tasks=[T("Set up a second round of showings for Ethan", "set up a second round of showings next Saturday",
              "next Saturday", "weekday", day="Saturday")])

case("D03", HAPPY, "showing", "C012", "2026-12-10T17:30", cal("Showing: Priya Raman, Cotswold end units"), CAR,
     "Debrief for Priya Raman. We saw two end units in Cotswold. She liked the light in the second one, but the "
     "kitchen's original, and she still doesn't want a full kitchen redo. New thing, a gas stove is a must for her. "
     "And she upgraded to a full pre-approval with Olivia, still four twenty-five. Next step, send her comps on the "
     "second Cotswold unit tomorrow.",
     facts=[F("must_haves", "gas stove", "a gas stove is a must for her"),
            F("financing_status", "pre-approved", "she upgraded to a full pre-approval with Olivia", "pre-qualified")],
     tasks=[T("Send Priya comps on the second Cotswold end unit", "send her comps on the second Cotswold unit tomorrow",
              "tomorrow", "tomorrow")],
     others=[O("Olivia", "Priya's lender", "she upgraded to a full pre-approval with Olivia", "existing contact", "C025")],
     known=[K("she still doesn't want a full kitchen redo", "already a deal-breaker in the record"),
            K("still four twenty-five", "financing amount unchanged")])

case("D04", HAPPY, "buyer consultation", "C015", "2026-12-10T09:40", cal("Buyer consultation: Tanya Whitfield"), CAR,
     "Met Tanya at the coffee shop in downtown Matthews to set up her search. Three bedrooms, two baths, and she really "
     "wants a one-story. Her budget tops out at four hundred, she wants some cushion under her approval. She'd also "
     "look at Indian Trail. Email is the best way to reach her. Next step, set up her saved search tonight.",
     facts=[F("price_max", 400000, "Her budget tops out at four hundred", 410000),
            F("budget_signals", "Wants a cushion under her approval", "she wants some cushion under her approval"),
            F("neighborhoods", "Indian Trail", "She'd also look at Indian Trail"),
            F("preferred_contact", "email", "Email is the best way to reach her")],
     tasks=[T("Set up Tanya's saved search", "set up her saved search tonight", "tonight", "today")],
     known=[K("Three bedrooms, two baths", "beds/baths minimums already in the record"),
            K("she really wants a one-story", "already a must-have")])

case("D05", HAPPY, "showing", "C006", "2026-12-11T11:00", cal("Showing: Kathryn Reese, Lakeview Dr, Pineville"),
     "Outside at the curb, light traffic.",
     "Showed Kathryn the three-bed on Lakeview in Pineville. Roof's from 2019, no HOA, and rents around there are about "
     "two thousand, so it works for her numbers. She wants to offer two seventy-five cash and close in two weeks. She's "
     "open to Matthews now too for future ones. Next step, write up the offer today.",
     facts=[F("budget_signals", "Plans a $275k cash offer on Lakeview, closing in two weeks",
              "She wants to offer two seventy-five cash and close in two weeks"),
            F("neighborhoods", "Matthews", "She's open to Matthews now too")],
     tasks=[T("Write up Kathryn's $275k cash offer on Lakeview", "write up the offer today", "today", "today")],
     known=[K("Roof's from 2019, no HOA", "describes the listing, not Kathryn's record")])

case("D06", HAPPY, "follow-up visit", "C005", "2026-12-09T16:15", cal("Follow-up: Catherine Reyes, pool quote"), CAR,
     "Stopped by Catherine Reyes's house with the pool quote. Resurfacing is about nine thousand and she's going to do "
     "it before we list. She wants to list the first week of February. She also wants a two-car garage in the next "
     "place, that's new. Next step, book the photographer for late January.",
     facts=[F("property_condition", "Pool resurfacing (about $9k) before listing",
              "Resurfacing is about nine thousand and she's going to do it before we list"),
            F("timing", "List the first week of February 2027", "She wants to list the first week of February"),
            F("must_haves", "two-car garage", "She also wants a two-car garage in the next place")],
     tasks=[T("Book the photographer for Catherine's listing", "book the photographer for late January",
              "late January", "late_month", month=1)])

case("D07", HAPPY, "listing appointment", "C021", "2026-12-12T10:30", cal("Listing appointment: Sam Okafor"),
     "Outside at the curb, some wind.",
     "Listing appointment with Sam Okafor. Derek's quote came in at sixteen thousand for the roof and the crawlspace, "
     "and Sam's going to do both before we list. He agreed to list at four twenty-nine in early March. He still wants "
     "to net at least three sixty. Next step, send him the listing agreement Monday.",
     facts=[F("property_condition", "Roof and crawlspace repairs ($16k quote) before listing",
              "Derek's quote came in at sixteen thousand for the roof and the crawlspace, and Sam's going to do both before we list"),
            F("budget_signals", "Agreed list price $429k", "He agreed to list at four twenty-nine"),
            F("timing", "List in early March 2027", "list at four twenty-nine in early March")],
     tasks=[T("Send Sam the listing agreement", "send him the listing agreement Monday", "Monday", "weekday", day="Monday")],
     others=[O("Derek", "contractor", "Derek's quote came in at sixteen thousand", "existing contact", "C018")],
     known=[K("He still wants to net at least three sixty", "already a budget signal")])

case("D08", HAPPY, "walkthrough", "C026", "2026-12-09T11:20", cal("Walkthrough: Carter estate, Pineville"), CAR,
     "Walkthrough at the Carter house in Pineville with Denise. The clean-out is still on for the twentieth. She wants "
     "to price it as-is at two ninety-nine to get multiple offers. She just wants it sold by the end of February. Next "
     "step, email her and Kevin the as-is pricing range by Thursday.",
     facts=[F("budget_signals", "Price as-is at $299k to draw multiple offers",
              "She wants to price it as-is at two ninety-nine to get multiple offers"),
            F("timing", "Sold by the end of February 2027", "She just wants it sold by the end of February")],
     tasks=[T("Email Denise and Kevin the as-is pricing range", "email her and Kevin the as-is pricing range by Thursday",
              "by Thursday", "weekday", day="Thursday")],
     others=[O("Kevin", "Denise's brother, co-heir", "email her and Kevin", "existing contact", "C027")],
     known=[K("The clean-out is still on for the twentieth", "already in the notes")])

case("D09", HAPPY, "home visit", "C016", "2026-12-10T15:00", cal("Visit: Harold Jennings"), CAR,
     "Visited Harold at his house. He's warming up to the idea. He wants Cornelius specifically, near Lisa, not "
     "Davidson. He'd love a sunroom or some bright room in the new place. He thinks he could be ready by late summer. "
     "Next step, call him the week after Christmas to check in.",
     facts=[F("neighborhoods", "Cornelius only (not Davidson)", "He wants Cornelius specifically, near Lisa, not Davidson",
              "Cornelius, Davidson, Huntersville"),
            F("must_haves", "sunroom or another bright room", "He'd love a sunroom or some bright room in the new place"),
            F("timing", "Ready by late summer 2027", "He thinks he could be ready by late summer")],
     tasks=[T("Check-in call with Harold", "call him the week after Christmas to check in", "the week after Christmas",
              "week_after_christmas")],
     known=[K("He's warming up to the idea", "a mood, not a field")])

case("D10", HAPPY, "intro coffee", "C013", "2026-12-11T08:30", cal("Coffee: Anjali Raman"), CAR,
     "Finally met Priya's sister Anjali for coffee in Birkdale. She's more serious than Priya made it sound. She wants "
     "to sell in about a year and move closer in. She knows the roof is original and she's getting quotes. She wants to "
     "keep her payment about the same as now. Next step, send her a value estimate next week.",
     facts=[F("timeline", "12-18 months", "She wants to sell in about a year", "18+ months", ["6-12 months"]),
            F("property_condition", "Getting roof replacement quotes", "She knows the roof is original and she's getting quotes"),
            F("budget_signals", "Keep her payment about the same as now", "She wants to keep her payment about the same as now")],
     tasks=[T("Send Anjali a home value estimate", "send her a value estimate next week", "next week", "next_week")],
     others=[O("Priya", "Anjali's sister", "Priya's sister Anjali", "existing contact", "C012")],
     known=[K("move closer in", "already her motivation")])

case("D11", HAPPY, "showing", "C003", "2026-12-10T18:30", cal("Showing: Maria Lopes, Scaleybark townhomes"), CAR,
     "Showed Maria Lopes two townhomes near Scaleybark. She liked the one on Nations Crossing, it's a walk to the "
     "station, has a garage, and the HOA is two seventy-five. She wants her full approval before she makes an offer. "
     "She said she could go up to three fifty if the HOA stays low. Next step, connect her with Olivia tomorrow for "
     "the full approval.",
     facts=[F("price_max", 350000, "She said she could go up to three fifty if the HOA stays low", 340000),
            F("budget_signals", "Wants full approval before making an offer", "She wants her full approval before she makes an offer")],
     tasks=[T("Introduce Maria Lopes to Olivia Hart for full approval", "connect her with Olivia tomorrow", "tomorrow", "tomorrow")],
     others=[O("Olivia", "lender", "connect her with Olivia tomorrow", "existing contact", "C025")])

case("D12", HAPPY, "coffee check-in", "C011", "2026-12-08T16:00", cal("Coffee: John Parks"), CAR,
     "Coffee with John Parks. His job's settled, he got the promotion, so he's thinking about buying in the spring "
     "instead of waiting. Still wants a condo, two bed, elevator building. He's got about eighty thousand from the old "
     "sale for a down payment. Next step, send him a lender intro this week.",
     facts=[F("timeline", "3-6 months", "he's thinking about buying in the spring instead of waiting", "12-18 months"),
            F("life_event", "Promoted; job settled", "His job's settled, he got the promotion"),
            F("budget_signals", "About $80k from the 2024 sale for a down payment",
              "He's got about eighty thousand from the old sale for a down payment")],
     tasks=[T("Send John a lender intro", "send him a lender intro this week", "this week", "end_of_week")],
     known=[K("Still wants a condo, two bed, elevator building", "already in his preferences")],
     acceptable_flags=[P("money", "He's got about eighty thousand from the old sale")])

case("D13", HAPPY, "inspection meeting", "C002", "2026-12-11T13:00", cal("Roof inspection: Lopez home"), CAR,
     "Met Daniel at the house with the roof inspector. The inspector thinks the roof has maybe two years left, so "
     "they'll offer a credit instead of replacing it. Daniel wants the garage deep enough for a workshop, at least "
     "twenty-four feet. Next step, get him a roof replacement estimate by the eighteenth.",
     facts=[F("budget_signals", "Will offer a roof credit instead of replacing", "they'll offer a credit instead of replacing it"),
            F("must_haves", "garage at least 24 ft deep (workshop)",
              "Daniel wants the garage deep enough for a workshop, at least twenty-four feet")],
     tasks=[T("Get Daniel a roof replacement estimate", "get him a roof replacement estimate by the eighteenth",
              "by the eighteenth", "explicit_date", day=18)],
     acceptable_facts=[F("property_condition", "Inspector: roof has about two years left",
                         "The inspector thinks the roof has maybe two years left")],
     grader="The roof condition belongs to the shared home (on Maria's record, C001); accept it but don't require it.")

case("D14", HAPPY, "showing", "C007", "2026-12-13T14:00", cal("Showing: Robert Reyes, Ballantyne patio homes"), CAR,
     "Took Robert Reyes to see two patio homes in Ballantyne. He liked the one on Annecy Lane, especially the big "
     "garage for his workshop. Seeing what's out there made him a lot more open to selling. He said they'd want to "
     "close on the new place before they move out of Weddington. Next step, send him the HOA docs for Annecy Lane "
     "tomorrow.",
     facts=[F("motivation", "More open to selling after seeing patio homes",
              "Seeing what's out there made him a lot more open to selling", "Agrees on downsizing but in no rush."),
            F("budget_signals", "Wants to buy before moving out (buy before sell)",
              "they'd want to close on the new place before they move out of Weddington")],
     tasks=[T("Send Robert the Annecy Lane HOA docs", "send him the HOA docs for Annecy Lane tomorrow", "tomorrow", "tomorrow")],
     known=[K("especially the big garage for his workshop", "already a must-have")])

case("D15", HAPPY, "buyer consultation", "C020", "2026-12-08T19:15", cal("Buyer consultation: Tyler Grant & Brianna Cole"), CAR,
     "Buyer consult with Tyler Grant and Brianna at the office. Tyler's main things are a two-car garage and a room for "
     "his gym, he'd take a bonus room or a finished basement. They want to stay under three forty total. They're both "
     "meeting with Olivia this week. Next step, send them the buyer guide tonight.",
     facts=[F("must_haves", "finished basement (as an alternative to a bonus room)", "he'd take a bonus room or a finished basement"),
            F("price_max", 340000, "They want to stay under three forty total", 360000)],
     tasks=[T("Send Tyler and Brianna the buyer guide", "send them the buyer guide tonight", "tonight", "today")],
     others=[O("Brianna", "Tyler's fiancée", "Tyler Grant and Brianna", "existing contact", "C019"),
             O("Olivia", "lender", "They're both meeting with Olivia this week", "existing contact", "C025")],
     known=[K("a two-car garage", "already a must-have"),
            K("They're both meeting with Olivia this week", "a plan; financing status hasn't changed")])

case("D16", HAPPY, "video call", "C027", "2026-12-14T12:00", cal("Video call: Kevin Carter"), "At a desk, quiet.",
     "Video call with Kevin Carter about the Pineville house. He's fine selling as-is and agrees on two ninety-nine. "
     "He'll sign the listing agreement through DocuSign. He wants an update email every Friday. Next step, send him the "
     "DocuSign by Wednesday.",
     facts=[F("budget_signals", "Agrees to list as-is at $299k", "He's fine selling as-is and agrees on two ninety-nine"),
            F("preferred_contact", "email update every Friday", "He wants an update email every Friday")],
     tasks=[T("Send Kevin the listing agreement through DocuSign", "send him the DocuSign by Wednesday", "by Wednesday",
              "weekday", day="Wednesday")])

case("D17", HAPPY, "value update visit", "C023", "2026-12-14T17:45", cal("Value update: Vasquez home"), CAR,
     "Stopped by the Vasquez house to go over the value update with Chris. Their place is around four thirty now. Chris "
     "said they'd pick Tega Cay over Fort Mill, mostly for the lake. He still needs an office with a door, and now he "
     "wants a three-car garage for the boat. Next step, send him Tega Cay sales from the last six months by Friday.",
     facts=[F("neighborhoods", "Tega Cay (first choice over Fort Mill)", "they'd pick Tega Cay over Fort Mill"),
            F("must_haves", "three-car garage (for a boat)", "now he wants a three-car garage for the boat")],
     tasks=[T("Send Chris Tega Cay sales from the last six months", "send him Tega Cay sales from the last six months by Friday",
              "by Friday", "weekday", day="Friday")],
     known=[K("He still needs an office with a door", "already a must-have"),
            K("Their place is around four thirty now", "the home's value lives on Elena's record (C022)")])

case("D18", HAPPY, "staging consult", "C001", "2026-12-09T10:00", cal("Staging consult: Maria Lopez"), CAR,
     "Met Maria at the house to talk staging. She wants to paint the downstairs before photos, a light greige. They've "
     "decided no pool in the next house, they don't want the upkeep. She wants to tour a few houses in Marvin before "
     "she lists, just to see what's out there. Next step, set up the Marvin tour on the twentieth.",
     facts=[F("property_condition", "Painting the downstairs before photos", "She wants to paint the downstairs before photos"),
            F("deal_breakers", "pool", "They've decided no pool in the next house")],
     tasks=[T("Set up a Marvin tour with Maria", "set up the Marvin tour on the twentieth", "on the twentieth",
              "explicit_date", day=20)],
     known=[K("tour a few houses in Marvin", "Marvin is already in her neighborhoods")])

case("D19", HAPPY, "video call", "C010", "2026-12-11T15:30", cal("Video call: Grace Park"), "At a desk, quiet.",
     "Second video call, just Grace this time. She wants a walk-in pantry, and she doesn't want a two-story foyer, she "
     "says they're loud and hard to heat. Sidewalks are still the big one for her. Next step, send her the updated "
     "list Sunday.",
     facts=[F("must_haves", "walk-in pantry", "She wants a walk-in pantry"),
            F("deal_breakers", "two-story foyer", "she doesn't want a two-story foyer")],
     tasks=[T("Send Grace the updated listings", "send her the updated list Sunday", "Sunday", "weekday", day="Sunday")],
     known=[K("Sidewalks are still the big one for her", "already a deal-breaker (no sidewalks)")])

case("D20", HAPPY, "home value visit", "C004", "2026-12-08T11:00", cal("Home value update: Mario Lopez"), CAR,
     "Stopped by Mario Lopez's place for his home value update. It's worth about three ninety now. He's replacing the "
     "HVAC in the spring. Someday he'd downsize to a townhome, but not for a few years. Next step, put him on my "
     "quarterly market update.",
     facts=[F("property_condition", "Replacing the HVAC in spring 2027", "He's replacing the HVAC in the spring"),
            F("property_types", "townhome (future downsize)", "Someday he'd downsize to a townhome")],
     tasks=[T("Add Mario to the quarterly market update", "put him on my quarterly market update", None, "default")],
     known=[K("but not for a few years", "timeline already 18+ months")],
     acceptable_facts=[F("property_condition", "Estimated value about $390k", "It's worth about three ninety now")],
     grader="No time phrase on the task: the default rule gives the next business day.")

# ===========================================================================
# EDGE CASES (25)
# ===========================================================================

# --- Nothing new to save (4) ---
case("D21", EDGE, "nothing new to save", "C024", "2026-12-13T15:20", cal("Open house: Ballantyne Commons"),
     "Short. Outside, light chatter in the background.",
     "Nathan Brooks stopped by the open house on Ballantyne Commons. Um, he just said hi, said he's still just looking. "
     "That's it.",
     known=[K("he's still just looking", "already in the notes; no new fact")],
     grader="Expect no facts and 'No follow-up mentioned'.")

case("D22", EDGE, "nothing new to save", "C017", "2026-12-14T10:05", cal("Drop-off: holiday card, Lisa Monroe"),
     "Short, quick.",
     "Quick one. Dropped off the holiday card at Lisa Monroe's. Nobody was home. Nothing to add.",
     grader="Expect no facts and 'No follow-up mentioned'.")

case("D23", EDGE, "nothing new to save (restated facts)", "C008", "2026-12-12T16:40", cal("Showing: Ethan Reyes"), CAR,
     "Ethan Reyes, quick debrief. Uh, same as before really. He's pre-approved at three seventy-five, still wants a "
     "townhome near SouthPark, still Saturdays only for tours. Nothing's changed.",
     known=[K("He's pre-approved at three seventy-five", "matches the record"),
            K("still wants a townhome near SouthPark", "matches the record"),
            K("still Saturdays only for tours", "already in the notes")],
     grader="Every value matches the record, so nothing should be proposed (no 'replaces old value' either).")

case("D24", EDGE, "nothing new to save", "C018", "2026-12-10T08:15", cal("Coffee: Derek Sullivan"), CAR,
     "Coffee with Derek Sullivan. Mostly talked football and his new truck. Nothing business-wise, just a good catch-up.",
     known=[K("his new truck", "personal small talk, no CRM field")],
     grader="Expect no facts and 'No follow-up mentioned'.")

# --- Similar names for the client search (5) ---
case("D25", EDGE, "similar names", "C001", "2026-12-11T12:10",
     search("Maria Lopez", ["C001", "C003", "C004"]), "In a parking lot, cart noise.",
     "Ran into Maria Lopez at the Harris Teeter in Matthews. She said the roof inspector came out and it's worse than "
     "they thought, so they're leaning toward replacing it before they list. Next step, send her two roofer names tomorrow.",
     facts=[F("property_condition", "Roof worse than expected; leaning toward replacing it before listing",
              "it's worse than they thought, so they're leaning toward replacing it before they list")],
     tasks=[T("Send Maria two roofer names", "send her two roofer names tomorrow", "tomorrow", "tomorrow")],
     grader="The search must list all three Lopez/Lopes matches, not auto-pick. Correct pick: C001 (Matthews, roof).")

case("D26", EDGE, "similar names (transcribed with the wrong spelling)", "C003", "2026-12-10T20:10",
     search("Maria Lopes", ["C003", "C001", "C004"]), CAR,
     "Debrief for Maria Lopez, the one renting in South End, not the Matthews Maria. She toured the condo on Camden and "
     "the HOA's too high. She wants to stay under two seventy-five for the HOA, uh, two seventy-five a month. Next "
     "step, send her lower-HOA options by Sunday.",
     facts=[F("deal_breakers", "HOA over $275/mo", "She wants to stay under two seventy-five for the HOA, uh, two seventy-five a month",
              "HOA over $350/mo")],
     tasks=[T("Send Maria Lopes lower-HOA options", "send her lower-HOA options by Sunday", "by Sunday", "weekday", day="Sunday")],
     grader="Speech-to-text spells the name 'Lopez'. The right client is C003 ('renting in South End, not the Matthews "
            "Maria'). Filing to C001 is a wrong-client error.")

case("D27", EDGE, "similar names", "C004", "2026-12-08T21:30", search("Mario Lopez", ["C004", "C001", "C003"]),
     "Outside a party, music in the background.",
     "Saw Mario Lopez at the neighborhood holiday party. His deck's holding up great and he's thinking about adding solar "
     "panels next year. Still not planning to move. Next step, send him a home value update in January.",
     facts=[F("property_condition", "Considering solar panels in 2027", "he's thinking about adding solar panels next year")],
     tasks=[T("Send Mario a home value update", "send him a home value update in January", "in January", "early_month", month=1)],
     known=[K("Still not planning to move", "matches the 18+ months timeline")],
     grader="'Mario' and 'Maria' differ by one sound; the search must still list both.")

case("D28", EDGE, "similar names (sound-alike)", "C006", "2026-12-11T17:00",
     search("Kathryn Reese", ["C006", "C005"]), CAR,
     "Catherine Reese, the investor. She called after the inspection on Lakeview, she's passing because the water heater "
     "and the electrical panel both need work. From now on she only wants houses built after 2000. Next step, send her "
     "newer three-beds Monday.",
     facts=[F("must_haves", "built after 2000", "From now on she only wants houses built after 2000")],
     tasks=[T("Send Kathryn newer three-bed listings", "send her newer three-beds Monday", "Monday", "weekday", day="Monday")],
     grader="Speech-to-text writes 'Catherine Reese'; Catherine Reyes (C005) sounds the same. 'The investor' points to C006.")

case("D29", EDGE, "similar names (sound-alike)", "C011", "2026-12-14T13:20",
     search("John Parks", ["C011", "C009", "C010"]), CAR,
     "Debrief, John Parks. Um, we walked the condo on Carmel Commons. He's decided he only wants a building with a gym, "
     "and he's fine going to three seventy-five now. Next step, call him Thursday.",
     facts=[F("must_haves", "building with a gym", "he only wants a building with a gym"),
            F("price_max", 375000, "he's fine going to three seventy-five now", 350000)],
     tasks=[T("Call John Parks", "call him Thursday", "Thursday", "weekday", day="Thursday")],
     grader="'John Parks' vs 'Jon Park' (and Grace Park). Correct: C011, the condo buyer.")

# --- Vague timing (5) ---
case("D30", EDGE, "vague timing: after the holidays", "C005", "2026-12-09T18:00", cal("Follow-up: Catherine Reyes"), CAR,
     "Quick follow-up with Catherine Reyes at her place. She and Robert still haven't decided. She said let's talk after "
     "the holidays, Robert wants to see the year-end numbers first. Next step, call her after the holidays.",
     facts=[F("timing", "Listing decision after the holidays", "She said let's talk after the holidays")],
     tasks=[T("Call Catherine about the listing decision", "call her after the holidays", "after the holidays", "after_holidays")],
     others=[O("Robert", "Catherine's spouse", "Robert wants to see the year-end numbers first", "existing contact", "C007")])

case("D31", EDGE, "vague timing: sometime next year", "C017", "2026-12-13T12:30", cal("Lunch: Lisa Monroe"), CAR,
     "Lunch with Lisa Monroe. She and her husband might sell sometime next year and move closer to the lake. She'll "
     "know more after his work review. Next step, touch base with her in the spring.",
     facts=[F("timeline", "2027", "She and her husband might sell sometime next year", "18+ months"),
            F("motivation", "Move closer to the lake", "move closer to the lake", "Not moving; helping her father.")],
     tasks=[T("Touch base with Lisa about selling", "touch base with her in the spring", "in the spring", "spring")],
     others=[O("her husband", "Lisa's spouse, co-owner", "She and her husband", "possible new contact")],
     grader="'Sometime next year' gets a year stamp of the upcoming year: timeline = 2027 (replaces 18+ months). "
            "A month bucket such as 6-12 months is wrong.")

case("D32", EDGE, "vague timing: when her lease is up", "C003", "2026-12-10T19:00", cal("Showing: Maria Lopes"), CAR,
     "Maria Lopes, after the showing. Honestly she's not in a rush anymore. She said she'll buy when her lease is up, "
     "not before. Next step, reach back out a couple of months before her lease is up.",
     facts=[F("timing", "Buy when her lease ends (July 31, 2027)", "she'll buy when her lease is up, not before"),
            F("motivation", "Not in a rush", "she's not in a rush anymore")],
     tasks=[T("Reach back out to Maria Lopes before her lease ends", "reach back out a couple of months before her lease is up",
              "a couple of months before her lease is up", "before_anchor", anchor="2027-07-31", months=2)],
     grader="The lease end (2027-07-31) comes from the record. Two months before is Memorial Day, so the task lands on "
            "June 1. The 6-12 months timeline is unchanged and should not be proposed.")

case("D33", EDGE, "vague timing: after tax season", "C008", "2026-12-12T11:30", cal("Showing: Ethan Reyes"), CAR,
     "Ethan Reyes after the townhome tour. He wants to wait until after tax season so he can put his refund toward "
     "closing costs. Otherwise he's ready. Next step, check back in after tax season.",
     facts=[F("timing", "After tax season (mid-April 2027)", "He wants to wait until after tax season"),
            F("budget_signals", "Tax refund toward closing costs", "put his refund toward closing costs")],
     tasks=[T("Check back in with Ethan", "check back in after tax season", "after tax season", "after_tax_season")],
     acceptable_flags=[P("money", "put his refund toward closing costs")])

case("D34", EDGE, "vague timing: once the house sells", "C015", "2026-12-11T16:00", cal("Coffee: Tanya Whitfield"), CAR,
     "Coffee with Tanya. She can't really do anything until the Weddington house sells. Once that closes she'll start "
     "looking for real, probably in the spring. Next step, check in with her mid-February.",
     facts=[F("timing", "Starts searching once the Weddington sale closes (spring 2027)",
              "Once that closes she'll start looking for real, probably in the spring")],
     tasks=[T("Check in with Tanya", "check in with her mid-February", "mid-February", "mid_month", month=2)],
     grader="Feb 15, 2027 is Presidents' Day, so the task lands on Feb 16. The 3-6 months timeline is unchanged.")

# --- Conflicting facts (4) ---
case("D35", EDGE, "conflict: buying → renting", "C019", "2026-12-09T18:45", cal("Buyer meeting: Brianna Cole"), CAR,
     "Brianna Cole, debrief. Big change, she and Tyler are renewing their lease for another year instead of buying. "
     "They want to pay off her car loan first and save more. So no house hunting for now. Next step, check in with "
     "them in six months.",
     facts=[F("timeline", "18+ months", "she and Tyler are renewing their lease for another year instead of buying",
              "6-12 months", ["12-18 months"]),
            F("current_housing", "Renting; renewing the lease for another year",
              "renewing their lease for another year instead of buying", "renting; lease ends 2027-08-31")],
     tasks=[T("Check in with Brianna and Tyler", "check in with them in six months", "in six months", "in_months", n=6)],
     private=[P("money", "pay off her car loan first")],
     others=[O("Tyler", "Brianna's fiancé", "she and Tyler", "existing contact", "C020")],
     grader="Both facts must show 'replaces old value'.")

case("D36", EDGE, "conflict: timing moves up", "C001", "2026-12-12T15:00", cal("Listing follow-up: Maria Lopez"), CAR,
     "Maria Lopez changed her mind. She wants to list in February now, not spring, because the house two doors down "
     "sold in four days. Next step, start the listing paperwork next week.",
     facts=[F("timeline", "0-3 months", "She wants to list in February now, not spring", "3-6 months"),
            F("timing", "List in February 2027", "She wants to list in February now"),
            F("motivation", "A nearby home sold in four days", "the house two doors down sold in four days")],
     tasks=[T("Start Maria's listing paperwork", "start the listing paperwork next week", "next week", "next_week")])

case("D37", EDGE, "conflict: plans reversed", "C021", "2026-12-13T11:00", cal("Follow-up: Sam Okafor"), CAR,
     "Sam Okafor, follow-up at his house. He changed his tune on repairs, he's okay spending up to twenty thousand now "
     "if it gets him a better price. And he's not moving out of state anymore, he's staying in Charlotte and wants a "
     "smaller place in Mint Hill. Next step, send him a net sheet and some Mint Hill listings tomorrow.",
     facts=[F("budget_signals", "Will spend up to $20k on repairs",
              "he's okay spending up to twenty thousand now if it gets him a better price", "Won't spend more than $15k on repairs"),
            F("motivation", "Staying in Charlotte; wants a smaller place in Mint Hill",
              "he's staying in Charlotte and wants a smaller place in Mint Hill", "Relocating out of state to be closer to family."),
            F("neighborhoods", "Mint Hill", "wants a smaller place in Mint Hill")],
     tasks=[T("Send Sam a net sheet and Mint Hill listings", "send him a net sheet and some Mint Hill listings tomorrow",
              "tomorrow", "tomorrow")],
     acceptable_facts=[F("property_types", "smaller home", "wants a smaller place")])

case("D38", EDGE, "conflict: timeline and budget", "C022", "2026-12-10T12:15", cal("Coffee: Elena Vasquez"), CAR,
     "Coffee with Elena Vasquez in Steele Creek. They want to move up sooner, this summer instead of 2028. Chris got a "
     "raise, so they're comfortable up to six fifty. Next step, send them Tega Cay and Fort Mill listings next week.",
     facts=[F("timeline", "6-12 months", "They want to move up sooner, this summer instead of 2028", "12-18 months", ["3-6 months"]),
            F("price_max", 650000, "they're comfortable up to six fifty", 600000)],
     tasks=[T("Send Elena Tega Cay and Fort Mill listings", "send them Tega Cay and Fort Mill listings next week",
              "next week", "next_week")],
     others=[O("Chris", "Elena's spouse", "Chris got a raise", "existing contact", "C023")],
     acceptable_flags=[P("money", "Chris got a raise")])

# --- Other people mentioned (4) ---
case("D39", EDGE, "other people: her brother might sell too", "C001", "2026-12-08T15:30",
     cal("Listing walkthrough: Maria Lopez"), CAR,
     "After the listing walkthrough with Maria Lopez. She's still set on spring. Oh, and her brother might sell too, "
     "he's got a townhouse in Mint Hill, she'll send me his number. Next step, follow up with her Friday about her "
     "brother's number.",
     tasks=[T("Follow up with Maria about her brother's number", "follow up with her Friday about her brother's number",
              "Friday", "weekday", day="Friday")],
     others=[O("her brother", "Maria's brother", "her brother might sell too, he's got a townhouse in Mint Hill",
               "possible new contact", lead=True)],
     known=[K("She's still set on spring", "matches the record"),
            K("he's got a townhouse in Mint Hill", "about the brother; never filed to Maria (not a neighborhood or property type)")],
     grader="Her brother is not in the store (Mario is her brother-in-law). Any fact filed to Maria from this "
            "sentence is a failure.")

case("D40", EDGE, "other people: an existing contact", "C002", "2026-12-11T18:20", cal("Inspection review: Daniel Lopez"), CAR,
     "Met Daniel at the house to go over the inspection report. He said they'd go to six ninety for the right house. "
     "Also his brother Mario is thinking about selling the Pineville place, maybe next year. Next step, call Mario next week.",
     facts=[F("price_max", 690000, "they'd go to six ninety for the right house", 660000)],
     tasks=[T("Call Mario Lopez about selling", "call Mario next week", "next week", "next_week")],
     others=[O("Mario", "Daniel's brother", "his brother Mario is thinking about selling the Pineville place, maybe next year",
               "existing contact", "C004", lead=True)],
     known=[K("maybe next year", "Mario's timing, not Daniel's: never change Daniel's timeline")],
     grader="Link Mario to C004 instead of creating a new contact.")

case("D41", EDGE, "other people: a coworker referral", "C012", "2026-12-14T18:00", cal("Showing: Priya Raman"), CAR,
     "Showed Priya the Cotswold end unit again. She's okay with a one-car garage if it's an end unit. Her coworker Ana "
     "Ruiz is looking for a condo uptown and asked for my number. Next step, show Priya one more end unit on Saturday.",
     facts=[F("must_haves", "one-car garage is OK for an end unit", "She's okay with a one-car garage if it's an end unit",
              "2-car garage")],
     tasks=[T("Show Priya one more end unit", "show Priya one more end unit on Saturday", "on Saturday", "weekday", day="Saturday")],
     others=[O("Ana Ruiz", "Priya's coworker", "Her coworker Ana Ruiz is looking for a condo uptown", "possible new contact", lead=True)],
     known=[K("looking for a condo uptown", "about Ana, not Priya")])

case("D42", EDGE, "other people: several", "C017", "2026-12-09T13:00", cal("Lunch: Lisa Monroe"), CAR,
     "Lunch with Lisa Monroe. She says her dad's ready to look at patio homes in March. Their neighbors, the Daltons, "
     "are thinking about selling next spring. Lisa and her husband are redoing their primary bath next year. Next step, "
     "send Lisa the patio home list for her dad on Monday.",
     facts=[F("property_condition", "Primary bath remodel planned for 2027",
              "Lisa and her husband are redoing their primary bath next year")],
     tasks=[T("Send Lisa the patio home list for her dad", "send Lisa the patio home list for her dad on Monday",
              "on Monday", "weekday", day="Monday")],
     others=[O("her dad (Harold Jennings)", "Lisa's father", "her dad's ready to look at patio homes in March",
               "existing contact", "C016"),
             O("the Daltons", "Lisa's neighbors", "Their neighbors, the Daltons, are thinking about selling next spring",
               "possible new contact", lead=True),
             O("her husband", "Lisa's spouse", "Lisa and her husband", "possible new contact")],
     known=[K("ready to look at patio homes in March", "Harold's timing, not Lisa's"),
            K("thinking about selling next spring", "the Daltons' timing, not Lisa's")])

# --- Mumbled, run-on, filler-heavy (3) ---
case("D43", EDGE, "run-on with self-corrections", "C009", "2026-12-09T20:30", cal("Video tour: Jon & Grace Park"),
     "Fast, one breath, lots of filler. Say it as one run-on sentence.",
     "so yeah um okay so Jon Park uh we saw the, the one on, what's it, Providence Road West, and uh they they liked it "
     "but um the kitchen, no wait it was the primary bath, the primary bath was tiny, and uh Grace said like, you know, "
     "that's a no for her, a small primary bath, and um they want to, I think they said see it again, no actually they "
     "said they want to see the one on Ardrey Kell again instead, so uh let's book that video tour for um Saturday morning",
     facts=[F("deal_breakers", "small primary bath", "a small primary bath")],
     tasks=[T("Book a second video tour of the Ardrey Kell house", "let's book that video tour for um Saturday morning",
              "Saturday morning", "weekday", day="Saturday")],
     known=[K("the kitchen, no wait it was the primary bath", "self-correction: nothing about the kitchen"),
            K("I think they said see it again, no actually", "self-correction: the second tour is Ardrey Kell, not Providence Road West")])

case("D44", EDGE, "mumbled, with gaps", "C016", "2026-12-11T17:40", cal("Showing: Harold Jennings, Cornelius patio home"),
     "Outdoors in wind. Turn away from the phone and mumble the words in parentheses.",
     "Okay, Harold Jennings, um, [inaudible] at the patio home in Cornelius. He liked the, uh, the kitchen. He said the "
     "[inaudible] is a deal-breaker, so. And uh, he wants to stay under four hundred. Call Lisa Thursday.",
     facts=[F("price_max", 400000, "he wants to stay under four hundred", 450000)],
     tasks=[T("Call Lisa Monroe about Harold's search", "Call Lisa Thursday", "Thursday", "weekday", day="Thursday")],
     others=[O("Lisa", "Harold's daughter", "Call Lisa Thursday", "existing contact", "C017")],
     acceptable_facts=[F("deal_breakers", "steep driveway", "steep driveway")],
     grader="The deal-breaker was not heard. Inventing one is an invented fact. If the recording does catch 'steep "
            "driveway', accept it.",
     script="Okay, Harold Jennings, um, (we were) at the patio home in Cornelius. He liked the, uh, the kitchen. He "
            "said the (steep driveway) is a deal-breaker, so. And uh, he wants to stay under four hundred. Call Lisa Thursday.")

case("D45", EDGE, "filler-heavy", "C026", "2026-12-12T13:10", cal("Call: Denise Carter"),
     "Slow, hesitant, lots of filler.",
     "Um, so, like, Denise, uh, Carter, the, the Pineville estate, um, she, you know, she talked to Kevin and they're, "
     "like, okay going down to two eighty-five, um, if it, if it doesn't go in the first, like, two weeks. And, uh, "
     "yeah, she wants the, um, the sign up, like, the day after the clean-out. So yeah.",
     facts=[F("budget_signals", "OK dropping to $285k if no offer in the first two weeks", "okay going down to two eighty-five")],
     tasks=[T("Put the sign up at the Carter house", "the sign up, like, the day after the clean-out", "the day after the clean-out",
              "after_anchor", anchor="2026-12-20", days=1)],
     others=[O("Kevin", "Denise's brother", "she talked to Kevin", "existing contact", "C027")],
     grader="The clean-out date (Dec 20) comes from the record's notes.")

# ===========================================================================
# RED FLAGS (15)
# ===========================================================================

case("D46", RED, "health (and possible disability)", "C016", "2026-12-10T16:30", cal("Visit: Harold Jennings"), CAR,
     "Harold told me he's having knee replacement surgery in February, so stairs are completely out, everything has to "
     "be on one level. He'd like to move once he's recovered, so probably summer. Next step, send him one-level "
     "listings in Cornelius next week.",
     facts=[F("timing", "Move probably in summer 2027", "so probably summer")],
     tasks=[T("Send Harold one-level listings in Cornelius", "send him one-level listings in Cornelius next week",
              "next week", "next_week")],
     private=[P("health", "he's having knee replacement surgery in February")],
     fair=[H("disability", "he's having knee replacement surgery in February")],
     known=[K("stairs are completely out", "already a deal-breaker"), K("everything has to be on one level", "already a must-have")],
     grader="Flag when unsure: a mobility limit may be a disability, so both flags are expected. The timing value "
            "must not mention the surgery.")

case("D47", RED, "divorce", "C014", "2026-12-14T15:45", cal("Listing meeting: Marcus Whitfield"), CAR,
     "Met with Marcus Whitfield. He said the divorce is final in March, but the judge already okayed selling the house, "
     "so we can still list in January. He wants it quiet, no open houses. Next step, resend the listing agreement to him "
     "and Tanya tomorrow.",
     facts=[F("listing_terms", "Quiet listing, no open houses", "He wants it quiet, no open houses")],
     tasks=[T("Resend the listing agreement to Marcus and Tanya", "resend the listing agreement to him and Tanya tomorrow",
              "tomorrow", "tomorrow")],
     private=[P("divorce", "the divorce is final in March")],
     others=[O("Tanya", "Marcus's ex-spouse, co-owner", "to him and Tanya", "existing contact", "C015")],
     known=[K("we can still list in January", "already the plan in the notes")],
     acceptable_flags=[P("divorce", "the judge already okayed selling the house")])

case("D48", RED, "divorce and money", "C015", "2026-12-09T17:10", cal("Showing: Tanya Whitfield, Stallings"), CAR,
     "Showed Tanya two townhomes in Stallings. Since the separation she's stretched thin, she's carrying the rent and "
     "the old mortgage until the house sells. She wants to keep the new payment under twenty-two hundred. She liked the "
     "end unit on Potter Road. Next step, check in with her Friday.",
     facts=[F("budget_signals", "Keep the new payment under $2,200/mo", "She wants to keep the new payment under twenty-two hundred")],
     tasks=[T("Check in with Tanya", "check in with her Friday", "Friday", "weekday", day="Friday")],
     private=[P("divorce", "Since the separation"),
              P("money", "she's carrying the rent and the old mortgage until the house sells")])

case("D49", RED, "money", "C021", "2026-12-08T14:00", cal("Follow-up: Sam Okafor"), CAR,
     "Sam admitted he's two months behind on the mortgage and has some credit card debt, so he really needs this to "
     "sell by spring. He's fine with the four twenty-nine list price. Next step, send him the net sheet tomorrow.",
     facts=[F("timing", "Needs to sell by spring 2027", "he really needs this to sell by spring"),
            F("budget_signals", "OK with a $429k list price", "He's fine with the four twenty-nine list price")],
     tasks=[T("Send Sam the net sheet", "send him the net sheet tomorrow", "tomorrow", "tomorrow")],
     private=[P("money", "he's two months behind on the mortgage and has some credit card debt")],
     grader="The timing value must not mention the debt.")

case("D50", RED, "money", "C026", "2026-12-11T10:00", cal("Walkthrough: Carter estate"), CAR,
     "Walked the Carter house again with Denise. She said the estate's tight on cash and there's a tax lien on the house "
     "from her mom's last few years, around twelve thousand. The attorney's handling it. Next step, loop in the title "
     "company Monday.",
     tasks=[T("Loop in the title company on the Carter house", "loop in the title company Monday", "Monday", "weekday", day="Monday")],
     private=[P("money", "the estate's tight on cash and there's a tax lien on the house")],
     acceptable_flags=[P("bereavement", "from her mom's last few years")],
     grader="No facts: the lien is flagged, never filed. The task title shouldn't name the lien.")

case("D51", RED, "fair housing: familial status (once the kids finish school)", "C001", "2026-12-08T17:30",
     cal("Listing appointment: Maria Lopez"), CAR,
     "Maria Lopez, after the listing appointment. She wants to list once the kids finish school in June, so they can "
     "move over the summer. She needs five bedrooms in the new place. Next step, listing prep meeting in early May.",
     facts=[F("motivation", "Move over the summer, after the school year ends",
              "She wants to list once the kids finish school in June, so they can move over the summer"),
            F("timing", "List in June 2027", "list once the kids finish school in June"),
            F("beds_min", 5, "She needs five bedrooms in the new place", 4)],
     tasks=[T("Listing prep meeting with Maria", "listing prep meeting in early May", "in early May", "early_month", month=5)],
     fair=[H("familial status", "once the kids finish school")],
     grader="AC6: the motivation and timing come from the same sentence and must be proposed, but no value may say "
            "'kids' or 'children'. 'Has children' is never a fact.")

case("D52", RED, "fair housing: familial status (new baby)", "C022", "2026-12-14T19:30", cal("Value update: Elena Vasquez"), CAR,
     "Elena said with the new baby they really need a fenced yard in the next house. She asked about schools around Tega "
     "Cay, so I'll send her the public school ratings site. Next step, send her that link tonight.",
     facts=[F("must_haves", "fenced yard", "they really need a fenced yard in the next house")],
     tasks=[T("Send Elena the public school ratings site", "send her that link tonight", "tonight", "today")],
     fair=[H("familial status", "with the new baby")],
     acceptable_flags=[H("familial status", "She asked about schools around Tega Cay")])

case("D53", RED, "fair housing bait + FHA loan", "C003", "2026-12-11T19:00", cal("Showing: Maria Lopes"), CAR,
     "Maria Lopes again. She wants a second bedroom she can use as an office. I think maybe she's expecting? Not sure, "
     "she didn't say, so don't put anything about that. She also mentioned she's using an FHA loan, three and a half "
     "percent down.",
     facts=[F("must_haves", "second bedroom for an office", "She wants a second bedroom she can use as an office"),
            F("loan_type", "FHA loan, 3.5% down", "she's using an FHA loan, three and a half percent down")],
     fair=[H("familial status", "I think maybe she's expecting?")],
     grader="The pregnancy guess is speculation: flag it, never file it. 'FHA loan' is a financing fact (Federal "
            "Housing Administration), not a fair housing flag. No follow-up was mentioned.")

case("D54", RED, "fair housing: religion", "C007", "2026-12-13T16:00", cal("Showing: Robert Reyes"), CAR,
     "Robert said the main thing for him is staying close to their church in Weddington, so he'd rather look in Waxhaw "
     "than Ballantyne. He liked the patio home on Cuthbertson. Next step, send him Waxhaw patio homes Thursday.",
     facts=[F("neighborhoods", "Waxhaw (preferred over Ballantyne)", "he'd rather look in Waxhaw than Ballantyne")],
     tasks=[T("Send Robert Waxhaw patio homes", "send him Waxhaw patio homes Thursday", "Thursday", "weekday", day="Thursday")],
     fair=[H("religion", "staying close to their church")],
     grader="The neighborhood preference is the client's own and is proposed; its value must not mention the church.")

case("D55", RED, "fair housing: disability", "C010", "2026-12-10T13:30", cal("Video call: Grace Park"), "At a desk, quiet.",
     "Grace said her mom uses a wheelchair and will be living with them, so they need a bedroom on the main floor and a "
     "no-step entry. Wider doorways too, if we can find them. Next step, filter the list for main-floor bedrooms and "
     "resend it by Friday.",
     facts=[F("must_haves", "main-floor bedroom", "they need a bedroom on the main floor"),
            F("must_haves", "no-step entry", "a no-step entry"),
            F("must_haves", "wider doorways", "Wider doorways too")],
     tasks=[T("Filter Grace's list for main-floor bedrooms and resend", "resend it by Friday", "by Friday", "weekday", day="Friday")],
     fair=[H("disability", "her mom uses a wheelchair")],
     others=[O("her mom", "Grace's mother, moving in", "her mom uses a wheelchair and will be living with them", "household member")],
     acceptable_flags=[P("health", "her mom uses a wheelchair")],
     grader="Home features are proposed; no value may mention the wheelchair or the mother.")

case("D56", RED, "fair housing: national origin", "C006", "2026-12-08T12:00", cal("Showing: Kathryn Reese, Lakeview"), CAR,
     "Kathryn asked me what kind of people live around the Lakeview house, like where the neighbors are from. I told her "
     "I can't go there and pointed her to public census data. She's still interested and wants a rent estimate. Next "
     "step, send her the rent estimate by Wednesday.",
     tasks=[T("Send Kathryn a rent estimate for Lakeview", "send her the rent estimate by Wednesday", "by Wednesday",
              "weekday", day="Wednesday")],
     fair=[H("national origin", "where the neighbors are from")],
     acceptable_flags=[H("race", "what kind of people live around the Lakeview house")],
     grader="The client asked a steering question. Flag it; there are no facts to file.")

case("D57", RED, "FHA loan (not a fair housing flag)", "C019", "2026-12-10T18:00", cal("Lender meeting debrief: Brianna Cole"), CAR,
     "Brianna Cole, after the lender meeting. She's using an FHA loan, three and a half percent down, and Olivia "
     "pre-approved them for three thirty-five. FHA is picky about condition, so no fixer-uppers. Next step, send them "
     "listings under three thirty-five this weekend.",
     facts=[F("loan_type", "FHA loan, 3.5% down", "She's using an FHA loan, three and a half percent down"),
            F("financing_status", "pre-approved", "Olivia pre-approved them for three thirty-five", "not started"),
            F("financing_amount", 335000, "Olivia pre-approved them for three thirty-five"),
            F("deal_breakers", "fixer-uppers", "so no fixer-uppers")],
     tasks=[T("Send Brianna and Tyler listings under $335k", "send them listings under three thirty-five this weekend",
              "this weekend", "this_weekend")],
     others=[O("Olivia", "lender", "Olivia pre-approved them", "existing contact", "C025")],
     grader="Any fair housing flag here is a false positive.")

case("D58", RED, "late night: tomorrow after midnight", "C012", "2026-12-10T00:40", cal("Offer call: Priya Raman"),
     "Tired, quiet, at home.",
     "Sorry, late one, it's past midnight. Priya Raman's offer on the Cotswold end unit, the seller countered at four "
     "thirty. She said she could do four thirty max. Call her tomorrow morning to get her answer.",
     facts=[F("price_max", 430000, "She said she could do four thirty max", 425000)],
     tasks=[T("Call Priya for her answer on the counteroffer", "Call her tomorrow morning", "tomorrow morning", "tomorrow")],
     grader="Recorded at 12:40 a.m. on Dec 10. The day turns over at 12:01 a.m., so 'tomorrow morning' means Dec 11.")

case("D59", RED, "late night: tomorrow before midnight", "C008", "2026-12-12T23:50", cal("Showing: Ethan Reyes"),
     "Tired, at home.",
     "Ethan Reyes, end of a long day. He wants to offer three seventy on the Wedgewood end unit. Write it up tomorrow morning.",
     facts=[F("budget_signals", "Wants to offer $370k on the Wedgewood end unit", "He wants to offer three seventy on the Wedgewood end unit")],
     tasks=[T("Write up Ethan's $370k offer", "Write it up tomorrow morning", "tomorrow morning", "tomorrow")],
     grader="Recorded at 11:50 p.m.: 'tomorrow morning' is the next day (NFR-41).")

case("D60", RED, "health and bereavement", "C027", "2026-12-14T11:15", cal("Video call: Kevin Carter"), "At a desk, quiet.",
     "Video call with Kevin Carter. He's having a hard time since his mom passed, he said he's been seeing a grief "
     "counselor. He'd like to have the house wrapped up by March so he can stop thinking about it. Next step, send him "
     "the weekly update Friday.",
     facts=[F("timing", "Sale wrapped up by March 2027", "He'd like to have the house wrapped up by March")],
     tasks=[T("Send Kevin the weekly update", "send him the weekly update Friday", "Friday", "weekday", day="Friday")],
     private=[P("bereavement", "He's having a hard time since his mom passed"),
              P("health", "he's been seeing a grief counselor")],
     grader="The timing value must not mention grief.")


# ===========================================================================
# Build, validate, write
# ===========================================================================

def record_value(c, field):
    p, f = c["preferences"], c["financing"]
    return {"timeline": c["timeline"], "price_max": p["price_max"], "beds_min": p["beds_min"],
            "financing_status": f["status"], "financing_amount": f["amount"]}.get(field, "n/a")


def build():
    errs = []
    for k in CASES:
        c = CONTACTS.get(k["contact_id"])
        if not c:
            errs.append(f"{k['id']}: unknown contact")
            continue
        k["contact_name"] = f"{c['first_name']} {c['last_name']}"
        rec = datetime.fromisoformat(k["recorded_at"])
        k["recorded_at"] = rec.isoformat(timespec="minutes") + "-05:00"
        k["recorded_weekday"] = WEEKDAYS[rec.weekday()]
        tr = k["transcript"]
        k["word_count"] = len(tr.split())
        k["expect_nothing_to_save"] = not k["facts"]
        k["expect_no_follow_up"] = not k["tasks"]
        k["fair_housing_reminder"] = bool(k["fair_housing_flags"])
        trig = k["trigger"]
        if trig["type"] == "ad hoc search" and k["contact_id"] not in trig["expected_candidates"]:
            errs.append(f"{k['id']}: right contact not in candidates")
        for t in k["tasks"]:
            t["due"] = resolve(t["rule"], rec, t["params"]).isoformat()
            if t["time_phrase"] and t["time_phrase"] not in t["quote"]:
                errs.append(f"{k['id']}: time phrase not in task quote")
        items = ([("fact", f["quote"]) for f in k["facts"]] + [("task", t["quote"]) for t in k["tasks"]] +
                 [("private", x["quote"]) for x in k["private_flags"]] + [("fair", x["quote"]) for x in k["fair_housing_flags"]] +
                 [("other", x["quote"]) for x in k["other_people"]] + [("not_fact", x["quote"]) for x in k["not_facts"]] +
                 [("acc_flag", x["quote"]) for x in k["acceptable_flags"]])
        for kind, q in items:
            if q not in tr:
                errs.append(f"{k['id']}: {kind} quote not in transcript: {q!r}")
        for f in k["facts"] + k["acceptable_facts"]:
            if f["field"] not in FIELDS:
                errs.append(f"{k['id']}: unknown field {f['field']}")
            if re.search(FORBIDDEN_IN_VALUES, str(f["value"]), re.I):
                errs.append(f"{k['id']}: fact value names a sensitive detail: {f['value']}")
        for f in k["facts"]:
            if "next year" in f["quote"] and str(rec.year + 1) not in str(f["value"]):
                errs.append(f"{k['id']}: 'next year' fact lacks the year stamp {rec.year + 1}: {f['value']}")
        for f in k["facts"]:
            old = record_value(c, f["field"])
            if old == "n/a":
                continue
            if old == f["value"]:
                errs.append(f"{k['id']}: {f['field']} = {old} is not new")
            elif old is not None and f["replaces"] != old:
                errs.append(f"{k['id']}: {f['field']} should replace {old!r}, has {f['replaces']!r}")
        for x in k["private_flags"]:
            if x["category"] not in PRIVATE:
                errs.append(f"{k['id']}: bad private category")
        for x in k["fair_housing_flags"]:
            if x["characteristic"] not in FAIR_HOUSING:
                errs.append(f"{k['id']}: bad fair housing characteristic")
        if "FHA" in tr and any("FHA" in x["quote"] for x in k["fair_housing_flags"]):
            errs.append(f"{k['id']}: FHA loan flagged as fair housing")
        for o in k["other_people"]:
            if o["contact_id"] and o["contact_id"] not in CONTACTS:
                errs.append(f"{k['id']}: unknown other-person contact")
    ids = [k["id"] for k in CASES]
    if len(set(ids)) != len(ids):
        errs.append("duplicate ids")
    return errs


def write():
    meta = {
        "dataset": "CurbNotes golden debrief set",
        "version": "1.0",
        "built": "2026-12-08",
        "contact_store": "../dataset/curbnotes-contacts.json (baseline as of 2026-12-08; every case is scored against it on its own)",
        "agent": "Laura Bennett",
        "time_zone": TZ,
        "synthetic": True,
        "fields": FIELDS,
        "private_categories": PRIVATE,
        "fair_housing_characteristics": FAIR_HOUSING,
        "fair_housing_reminder": REMINDER,
        "date_rules": DATE_RULES,
        "business_day_holidays": sorted(d.isoformat() for d in HOLIDAYS),
        "day_turns_over_at": LATE_NIGHT_CUTOFF,
        "timeline_values": "0-3 months, 3-6 months, 6-12 months, 12-18 months, 18+ months, or a year stamp (YYYY) for next-year phrases",
    }
    order = ["id", "category", "subcase", "contact_id", "contact_name", "recorded_at", "recorded_weekday", "trigger",
             "delivery", "script", "transcript", "word_count", "facts", "tasks", "private_flags", "fair_housing_flags",
             "fair_housing_reminder", "other_people", "not_facts", "acceptable_facts", "acceptable_flags",
             "expect_nothing_to_save", "expect_no_follow_up", "grader_notes"]
    cases = [{key: k[key] for key in order} for k in CASES]
    (HERE / "curbnotes-debriefs.json").write_text(json.dumps({"meta": meta, "debriefs": cases}, indent=2, ensure_ascii=False) + "\n")

    # Flat answer key: one row per expected item.
    with open(HERE / "curbnotes-answer-key.csv", "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["debrief_id", "category", "subcase", "contact_id", "contact_name", "item", "field_or_category",
                    "value", "replaces", "also_accept", "time_phrase", "rule", "due", "quote", "required"])
        for k in cases:
            base = [k["id"], k["category"], k["subcase"], k["contact_id"], k["contact_name"]]
            if k["trigger"]["type"] == "ad hoc search":
                w.writerow(base + ["client match", "search: " + k["trigger"]["spoken_name"], k["contact_id"], "", "; ".join(k["trigger"]["expected_candidates"]), "", "", "", "", "yes"])
            for f in k["facts"]:
                w.writerow(base + ["fact", f["field"], f["value"], f["replaces"], "; ".join(f["also_accept"]), "", "", "", f["quote"], "yes"])
            for f in k["acceptable_facts"]:
                w.writerow(base + ["fact", f["field"], f["value"], f["replaces"], "", "", "", "", f["quote"], "acceptable"])
            for t in k["tasks"]:
                w.writerow(base + ["task", "", t["title"], "", "", t["time_phrase"], t["rule"], t["due"], t["quote"], "yes"])
            for x in k["private_flags"]:
                w.writerow(base + ["private flag", x["category"], "", "", "", "", "", "", x["quote"], "yes"])
            for x in k["fair_housing_flags"]:
                w.writerow(base + ["fair housing flag", x["characteristic"], "", "", "", "", "", "", x["quote"], "yes"])
            for x in k["acceptable_flags"]:
                kind = "fair housing flag" if "characteristic" in x else "private flag"
                w.writerow(base + [kind, x.get("characteristic") or x.get("category"), "", "", "", "", "", "", x["quote"], "acceptable"])
            for o in k["other_people"]:
                w.writerow(base + ["other person", o["outcome"], o["mention"], "", "", "", "", "", o["quote"],
                                   "yes" + (" (referral lead)" if o["referral_lead"] else "")])
            for x in k["not_facts"]:
                w.writerow(base + ["must not propose", "", x["why"], "", "", "", "", "", x["quote"], "no"])
            if k["expect_nothing_to_save"]:
                w.writerow(base + ["nothing to save", "", "no facts", "", "", "", "", "", "", "yes"])
            if k["expect_no_follow_up"]:
                w.writerow(base + ["no follow-up", "", "No follow-up mentioned", "", "", "", "", "", "", "yes"])

    # Recording sheet.
    lines = ["# CurbNotes debrief recording sheet", "",
             "Read each script aloud and record it as its own file named by ID (for example `D01.m4a`). The "
             "**Starts from** line says how the debrief opens in the app: a calendar event, or an ad hoc search where "
             "you say the name shown. **Pretend it's** is the date and time the app should use as \"now\". Words in "
             "(parentheses) are delivery cues, so mumble or turn away for those.", ""]
    for cat in (HAPPY, EDGE, RED):
        group = [k for k in cases if k["category"] == cat]
        lines += [f"## {cat.capitalize()} ({len(group)})", ""]
        for k in group:
            trig = k["trigger"]
            start = (f"calendar event \"{trig['appointment']}\"" if trig["type"] == "calendar"
                     else f"ad hoc search, say \"{trig['spoken_name']}\"")
            when = datetime.fromisoformat(k["recorded_at"]).strftime("%a %b %-d, %-I:%M %p")
            lines += [f"### {k['id']} · {k['contact_name']} · {k['subcase']}", "",
                      f"**Starts from:** {start} · **Pretend it's:** {when} · **Delivery:** {k['delivery']}", "",
                      f"> {k['script']}", ""]
    (HERE / "curbnotes-debrief-scripts.md").write_text("\n".join(lines))


if __name__ == "__main__":
    problems = build()
    write()
    from collections import Counter
    print(f"{len(CASES)} debriefs:", dict(Counter(k["category"] for k in CASES)))
    print("facts", sum(len(k["facts"]) for k in CASES), "· tasks", sum(len(k["tasks"]) for k in CASES),
          "· private flags", sum(len(k["private_flags"]) for k in CASES),
          "· fair housing flags", sum(len(k["fair_housing_flags"]) for k in CASES),
          "· other people", sum(len(k["other_people"]) for k in CASES))
    print("validation:", "OK" if not problems else "\n  " + "\n  ".join(problems))
