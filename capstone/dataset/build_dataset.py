"""Build the CurbNotes synthetic contact store.

All people, phone numbers, emails, street addresses, lenders and notes are
invented. Phone numbers use the 555-01xx range reserved for fiction; emails use
the reserved example.com / example.net / example.org domains. Neighborhood,
town and ZIP names are public Charlotte-area geography; street names are made up.

Run:  python3 build_dataset.py
Writes curbnotes-contacts.json plus flat CSVs next to this file, then validates.
"""

import csv
import json
import re
from datetime import date
from pathlib import Path

OUT = Path(__file__).parent
AS_OF = date(2026, 12, 8)
AGENT = "Laura Bennett"

TIMELINES = ["0-3 months", "3-6 months", "6-12 months", "12-18 months", "18+ months"]
# A timeline can also be a year stamp ("2027"): "next year" / "sometime next year" is stamped with the upcoming year
# (the recording year + 1), not mapped to a month bucket. Set 2026-12-08.
TIMELINE_YEAR_STAMP = r"^\d{4}$"
TIMELINE_YEAR_STAMP_RULE = "YYYY: a year stamp for next-year phrases ('sometime next year' said in 2026 → 2027)"
FINANCING = ["pre-approved", "pre-qualified", "cash buyer", "not started", "not applicable"]
CONTACT_TYPES = ["buyer", "seller", "buyer + seller", "past client", "sphere", "referral partner", "investor"]
STAGES = ["new lead", "active", "nurture", "past client", "partner"]
SENSITIVITY = ["none", "private", "protected"]

LENDER_COMPANY = "Catawba Ridge Mortgage"  # invented


def addr(street, city, zip_code, neighborhood, state="NC"):
    return {"street": street, "city": city, "state": state, "zip": zip_code, "neighborhood": neighborhood}


def prefs(neighborhoods=None, property_types=None, price_min=None, price_max=None, beds_min=None,
          baths_min=None, must_haves=None, deal_breakers=None, motivation=None, budget_signals=None):
    return {
        "neighborhoods": neighborhoods or [],
        "property_types": property_types or [],
        "price_min": price_min,
        "price_max": price_max,
        "beds_min": beds_min,
        "baths_min": baths_min,
        "must_haves": must_haves or [],
        "deal_breakers": deal_breakers or [],
        "motivation": motivation,
        "budget_signals": budget_signals or [],
    }


def prop(property_type, year_built, beds, baths, sqft, lot_acres, purchase_price, estimated_value,
         mortgage_balance, interest_rate, roof_age_years, hvac_age_years, renovations=None, condition_notes=None):
    equity = estimated_value - (mortgage_balance or 0)
    return {
        "property_type": property_type,
        "year_built": year_built,
        "beds": beds,
        "baths": baths,
        "sqft": sqft,
        "lot_acres": lot_acres,
        "purchase_price": purchase_price,
        "estimated_value": estimated_value,
        "mortgage_balance": mortgage_balance,
        "interest_rate": interest_rate,
        "estimated_equity": equity,
        "roof_age_years": roof_age_years,
        "hvac_age_years": hvac_age_years,
        "renovations": renovations or [],
        "condition_notes": condition_notes,
    }


def fin(status, lender_id=None, amount=None, expires=None, note=None):
    return {"status": status, "lender_contact_id": lender_id, "amount": amount, "expires": expires, "note": note}


def ev(d, event, category, sensitivity="none"):
    return {"date": d, "event": event, "category": category, "sensitivity": sensitivity}


def note(d, text):
    return {"date": d, "author": AGENT, "text": text}


def task(title, ttype, due, status="open"):
    return {"title": title, "type": ttype, "due": due, "status": status}


# ---------------------------------------------------------------------------
# Contacts
# ---------------------------------------------------------------------------

CONTACTS = [
    # --- Lopez household + name-collision trio (Maria Lopez / Maria Lopes / Mario Lopez) ---
    dict(
        id="C001", first_name="Maria", last_name="Lopez",
        phones={"primary": "704-555-0112", "home": "704-555-0148"},
        email="maria.lopez@example.com",
        home_address=addr("2218 Hollow Pine Ct", "Matthews", "28105", "Sardis Woods"),
        birthday="1984-12-14", home_anniversary="2016-06-24",
        tags=["seller", "listing appointment", "spring 2027", "move-up", "warm"],
        lead_source="Past client referral",
        contact_type="buyer + seller", stage="active", timeline="3-6 months",
        description="Selling her Matthews two-story in spring 2027 and buying a larger home nearby. Wants to list after the school year ends; husband Daniel is on board.",
        financing=fin("pre-qualified", "C025", 640000, "2027-03-01", "Pre-qual only; full approval once the listing is signed."),
        preferences=prefs(["Matthews", "Weddington", "Marvin"], ["single-family"], 600000, 680000, 4, 3,
                          ["first-floor office", "fenced yard", "3-car garage"],
                          ["HOA over $1,200/yr", "backs to a main road"],
                          "Needs more space; wants to stay near Matthews.",
                          ["Wants to keep the monthly payment under $4,200"]),
        life_events=[ev("2026-09-15", "Promoted to regional director; hybrid schedule", "career")],
        property=prop("single-family", 2004, 3, 2.5, 2150, 0.24, 312000, 515000, 198000, 3.125, 21, 9,
                      [{"year": 2019, "work": "kitchen refresh (quartz, painted cabinets)"},
                       {"year": 2023, "work": "LVP flooring downstairs"}],
                      "Original 2004 roof; seller may need to credit or replace."),
        current_housing="owns",
        notes=[
            note("2026-10-02", "Coffee at Stacks. Wants to list late spring, not before. Asked for a rough CMA."),
            note("2026-11-12", "Sent CMA range $500-525k. She thinks $530k. Daniel worried about the roof."),
            note("2026-12-01", "Quick call: still spring. Wants names for a roof inspector."),
        ],
        tasks=[
            task("Send roof inspector names to Maria", "email", "2026-12-03", "open"),
            task("Text Maria happy birthday", "text", "2026-12-14"),
            task("Listing prep walkthrough", "meeting", "2027-02-15"),
        ],
        last_contacted="2026-12-01",
    ),
    dict(
        id="C002", first_name="Daniel", last_name="Lopez",
        phones={"primary": "704-555-0113", "home": "704-555-0148"},
        email="dan.lopez@example.net",
        home_address=addr("2218 Hollow Pine Ct", "Matthews", "28105", "Sardis Woods"),
        birthday="1982-04-03", home_anniversary="2016-06-24",
        tags=["seller", "co-owner", "detail-oriented", "move-up"],
        lead_source="Past client referral",
        contact_type="buyer + seller", stage="active", timeline="3-6 months",
        description="Maria's husband and co-owner. Engineer; asks about numbers and inspection risk.",
        financing=fin("pre-qualified", "C025", 640000, "2027-03-01", "Joint pre-qual with Maria."),
        preferences=prefs(["Matthews", "Weddington"], ["single-family"], 600000, 660000, 4, 3,
                          ["workshop space in garage", "newer roof"], ["major foundation work"],
                          "More space without a longer commute.", ["Wants a quote before deciding on a roof credit"]),
        life_events=[],
        property=None,  # same home as C001; see C001.property
        current_housing="owns (see C001)",
        notes=[note("2026-11-12", "Joined the CMA call. Most concerned about the roof and inspection.")],
        tasks=[task("Send Daniel a roof replacement cost range", "email", "2026-12-12")],
        last_contacted="2026-11-12",
    ),
    dict(
        id="C003", first_name="Maria", last_name="Lopes",
        phones={"primary": "980-555-0121", "home": "980-555-0122"},
        email="mlopes.home@example.org",
        home_address=addr("1540 Camden Loft Way, Apt 412", "Charlotte", "28203", "South End"),
        birthday="1995-03-27", home_anniversary=None,
        tags=["buyer", "first-time buyer", "renter", "open house", "condo/townhome"],
        lead_source="Open house",
        contact_type="buyer", stage="active", timeline="6-12 months",
        description="First-time buyer renting in South End; met at an open house. Wants a townhome close to the light rail.",
        financing=fin("pre-qualified", None, 340000, "2027-01-15", "Pre-qualified online with her bank; no full approval yet."),
        preferences=prefs(["South End", "LoSo", "Sedgefield", "Pineville"], ["townhome", "condo"], 280000, 340000, 2, 2,
                          ["walk to light rail", "in-unit laundry", "garage or assigned parking"],
                          ["ground-floor units", "HOA over $350/mo"],
                          "Tired of rent increases; wants to build equity.",
                          ["Has about $18k saved for down payment", "Rent is $1,950/mo"]),
        life_events=[],
        property=None, current_housing="renting; lease ends 2027-07-31; rent $1,950/mo",
        notes=[
            note("2026-10-19", "Open house on Clanton Rd. Renting, lease up end of July. Light rail is a must."),
            note("2026-11-20", "Sent 4 townhomes near Scaleybark; liked two, HOA too high on one."),
        ],
        tasks=[
            task("Intro Maria Lopes to a lender for full pre-approval", "email", "2026-11-25", "open"),
            task("Send new LoSo townhome listings", "email", "2026-12-10"),
        ],
        last_contacted="2026-11-20",
    ),
    dict(
        id="C004", first_name="Mario", last_name="Lopez",
        phones={"primary": "704-555-0131", "home": "704-555-0132"},
        email="mario.lopez@example.com",
        home_address=addr("905 Ashcombe Dr", "Pineville", "28134", "Lake Park"),
        birthday="1979-08-19", home_anniversary="2021-03-12",
        tags=["past client", "sphere", "referral source", "homeowner"],
        lead_source="Sign call",
        contact_type="past client", stage="past client", timeline="18+ months",
        description="Daniel's brother. Bought in Pineville in 2021 with Laura; sends referrals and isn't planning to move.",
        financing=fin("not applicable"),
        preferences=prefs(motivation="Happy where he is; might downsize when he retires."),
        life_events=[],
        property=prop("single-family", 1998, 3, 2, 1620, 0.21, 265000, 385000, 205000, 2.875, 6, 12,
                      [{"year": 2020, "work": "roof replaced (prior owner)"}, {"year": 2024, "work": "deck rebuilt"}],
                      "Well kept. HVAC is due for replacement in a few years."),
        current_housing="owns",
        notes=[note("2026-06-02", "Home anniversary call in March went well. Mentioned his brother may sell next year.")],
        tasks=[task("Mail Mario a home anniversary card", "mail", "2027-03-05")],
        last_contacted="2026-06-02",
    ),

    # --- Reyes household + sound-alike (Catherine Reyes / Kathryn Reese) ---
    dict(
        id="C005", first_name="Catherine", last_name="Reyes",
        phones={"primary": "704-555-0141", "home": "704-555-0145"},
        email="catherine.reyes@example.com",
        home_address=addr("7710 Marlow Bend Rd", "Weddington", "28104", "Weddington Chase"),
        birthday="1961-05-09", home_anniversary="2002-08-30",
        tags=["seller", "downsizing", "listing appointment", "high equity", "hot"],
        lead_source="Farming mailer",
        contact_type="buyer + seller", stage="active", timeline="0-3 months",
        description="Downsizing from a large Weddington home to a one-story with less upkeep. Listing appointment held; decision expected after the holidays.",
        financing=fin("cash buyer", None, None, None, "Plans to buy with sale proceeds; no mortgage."),
        preferences=prefs(["Ballantyne", "Waxhaw", "Indian Land"], ["single-family", "patio home"], 450000, 600000, 3, 2,
                          ["primary bedroom on main", "low-maintenance yard", "near Blakeney shops"],
                          ["stairs to the primary", "big lawn"],
                          "Less house to keep up; wants to travel.",
                          ["Wants to buy without a mortgage", "Will not list under $1.05M"]),
        life_events=[ev("2026-08-20", "Youngest child moved out (empty nest)", "household", "protected"),
                     ev("2026-06-30", "Retired from teaching", "career")],
        property=prop("single-family", 2001, 5, 4.5, 4380, 1.1, 489000, 1095000, 0, None, 9, 4,
                      [{"year": 2017, "work": "roof replaced"}, {"year": 2021, "work": "primary bath remodel"},
                       {"year": 2022, "work": "HVAC (2 units) replaced"}],
                      "Paid off. Pool needs resurfacing; basement carpet is dated."),
        current_housing="owns",
        notes=[
            note("2026-11-05", "Listing appointment. Wants $1.1M; comps support $1.05-1.08M. Pool resurfacing quote pending."),
            note("2026-11-21", "Robert wants to wait until after the holidays to decide."),
        ],
        tasks=[
            task("Follow up on listing decision", "call", "2027-01-06"),
            task("Send Catherine a pool resurfacing contact", "email", "2026-11-28", "done"),
        ],
        last_contacted="2026-11-21",
    ),
    dict(
        id="C006", first_name="Kathryn", last_name="Reese",
        phones={"primary": "803-555-0151", "home": "803-555-0152"},
        email="k.reese.properties@example.net",
        home_address=addr("318 Tega Shoals Ln", "Fort Mill", "29715", "Baxter Village", state="SC"),
        birthday="1975-11-30", home_anniversary="2012-04-16",
        tags=["investor", "cash buyer", "rentals", "repeat client", "fast decisions"],
        lead_source="Website",
        contact_type="investor", stage="active", timeline="0-3 months",
        description="Investor with three rentals in Pineville and Fort Mill. Looking for one more small house that needs little work and rents easily.",
        financing=fin("cash buyer", None, 300000, None, "Proof of funds on file (expires with her bank statement, Jan 2027)."),
        preferences=prefs(["Pineville", "Fort Mill", "Rock Hill"], ["single-family", "townhome"], 220000, 300000, 3, 2,
                          ["rent at least $1,900/mo", "roof under 10 years", "no HOA rental cap"],
                          ["septic", "flood zone", "HOA that bans rentals"],
                          "Building a rental portfolio for retirement income.",
                          ["Cash up to $300k", "Wants a 7% cap rate"]),
        life_events=[],
        property=prop("single-family", 2008, 4, 3, 2640, 0.18, 268000, 540000, 121000, 2.75, 3, 7,
                      [{"year": 2023, "work": "roof replaced"}], "Primary home; well kept."),
        current_housing="owns (plus 3 rentals)",
        notes=[
            note("2026-09-14", "Closed on the Parks house in 2024 as a rental; it's performing well. Wants one more."),
            note("2026-11-30", "Passed on Gable St: HOA caps rentals. Send only no-HOA or rental-friendly HOAs."),
        ],
        tasks=[task("Run rental comps for 3-bed Pineville listings", "analysis", "2026-12-09")],
        last_contacted="2026-11-30",
    ),
    dict(
        id="C007", first_name="Robert", last_name="Reyes",
        phones={"primary": "704-555-0142", "home": "704-555-0145"},
        email="bob.reyes@example.org",
        home_address=addr("7710 Marlow Bend Rd", "Weddington", "28104", "Weddington Chase"),
        birthday="1959-01-22", home_anniversary="2002-08-30",
        tags=["seller", "downsizing", "cautious", "high equity"],
        lead_source="Farming mailer",
        contact_type="buyer + seller", stage="active", timeline="0-3 months",
        description="Catherine's husband. More hesitant to sell; wants to time it after the holidays.",
        financing=fin("cash buyer", None, None, None, "Joint with Catherine."),
        preferences=prefs(["Ballantyne", "Waxhaw"], ["single-family", "patio home"], 450000, 575000, 3, 2,
                          ["two-car garage", "room for a workshop"], ["busy road"],
                          "Agrees on downsizing but in no rush.", []),
        life_events=[],
        property=None, current_housing="owns (see C005)",
        notes=[note("2026-11-21", "Asked to hold off until January. Wants to see what patio homes are available first.")],
        tasks=[task("Send Robert a patio home market snapshot", "email", "2026-12-15")],
        last_contacted="2026-11-21",
    ),
    dict(
        id="C008", first_name="Ethan", last_name="Reyes",
        phones={"primary": "980-555-0161", "home": "980-555-0162"},
        email="ethan.reyes@example.com",
        home_address=addr("611 Briar Gate Ln, Unit 3", "Charlotte", "28209", "Madison Park"),
        birthday="1999-07-11", home_anniversary=None,
        tags=["buyer", "first-time buyer", "pre-approved", "family referral", "condo/townhome"],
        lead_source="Family referral",
        contact_type="buyer", stage="active", timeline="3-6 months",
        description="Catherine and Robert's son. First-time buyer with a full pre-approval, looking for a townhome near his office in SouthPark.",
        financing=fin("pre-approved", "C025", 375000, "2027-02-20", "Full approval; 5% down."),
        preferences=prefs(["SouthPark", "Madison Park", "Montclaire"], ["townhome", "condo"], 300000, 375000, 2, 2,
                          ["under 15 minutes to SouthPark", "garage", "outdoor space"],
                          ["shared walls on both sides", "no parking"],
                          "Wants to stop renting and be near work.",
                          ["Payment target about $2,600/mo"]),
        life_events=[ev("2026-10-01", "Started new job in SouthPark", "career")],
        property=None, current_housing="renting; lease ends 2027-04-30",
        notes=[note("2026-11-08", "Pre-approved with Olivia at $375k. Wants to tour on Saturdays only.")],
        tasks=[task("Set up Saturday tour of 3 Madison Park townhomes", "showing", "2026-12-12")],
        last_contacted="2026-11-08",
    ),

    # --- Park household (relocation) + sound-alike John Parks ---
    dict(
        id="C009", first_name="Jon", last_name="Park",
        phones={"primary": "614-555-0171", "home": "614-555-0173"},
        email="jon.park@example.net",
        home_address=addr("44 Linden Arch Dr", "Dublin", "43017", "Muirfield", state="OH"),
        birthday="1988-02-17", home_anniversary="2018-09-07",
        tags=["buyer", "relocation", "pre-approved", "hot", "out of state"],
        lead_source="Relocation company",
        contact_type="buyer + seller", stage="active", timeline="0-3 months",
        description="Relocating from Columbus, Ohio for a new job in Ballantyne starting February. Touring by video, then one in-person weekend in January.",
        financing=fin("pre-approved", "C025", 720000, "2027-03-10", "Approval assumes the Ohio home sells or is under contract."),
        preferences=prefs(["Ballantyne", "Waxhaw", "Marvin"], ["single-family"], 600000, 720000, 4, 3,
                          ["under 20 min to Ballantyne Corporate Park", "home office", "move-in ready"],
                          ["needs major work", "flood zone"],
                          "Job relocation; needs to be settled by March.",
                          ["Relocation package covers closing costs", "Home in Ohio has about $160k equity"]),
        life_events=[ev("2026-11-01", "Accepted job transfer to Charlotte (start 2027-02-01)", "career")],
        property=prop("single-family", 2010, 4, 2.5, 2480, 0.3, 335000, 455000, 278000, 3.5, 16, 16, [],
                      "Ohio home; listing with an Ohio agent. Original roof and HVAC."),
        current_housing="owns (Ohio, selling)",
        notes=[
            note("2026-11-14", "Intro call via the relocation company. Start date Feb 1. Grace leads on neighborhoods."),
            note("2026-12-02", "Video tour of 2 Ballantyne homes. Liked Ardrey Kell Rd area; too much traffic on one."),
        ],
        tasks=[
            task("Book in-person tour weekend with the Parks", "showing", "2027-01-09"),
            task("Send Ballantyne area guide and commute map", "email", "2026-12-04", "done"),
        ],
        last_contacted="2026-12-02",
    ),
    dict(
        id="C010", first_name="Grace", last_name="Park",
        phones={"primary": "614-555-0172", "home": "614-555-0173"},
        email="grace.park@example.net",
        home_address=addr("44 Linden Arch Dr", "Dublin", "43017", "Muirfield", state="OH"),
        birthday="1989-12-21", home_anniversary="2018-09-07",
        tags=["buyer", "relocation", "decision maker", "out of state"],
        lead_source="Relocation company",
        contact_type="buyer + seller", stage="active", timeline="0-3 months",
        description="Jon's spouse. Works remotely; leads the neighborhood search and wants walkable amenities.",
        financing=fin("pre-approved", "C025", 720000, "2027-03-10", "Joint with Jon."),
        preferences=prefs(["Ballantyne", "Waxhaw"], ["single-family"], 600000, 700000, 4, 3,
                          ["walk to a park or greenway", "dedicated office", "screened porch"],
                          ["cul-de-sac with no sidewalks", "busy road"],
                          "Wants a neighborhood with sidewalks and trails.", []),
        life_events=[],
        property=None, current_housing="owns (see C009)",
        notes=[note("2026-12-02", "Asked about greenway access near Ballantyne; loves screened porches.")],
        tasks=[task("Send Grace greenway map for Ballantyne/Waxhaw", "email", "2026-12-09")],
        last_contacted="2026-12-02",
    ),
    dict(
        id="C011", first_name="John", last_name="Parks",
        phones={"primary": "704-555-0181", "home": "704-555-0182"},
        email="jparks@example.com",
        home_address=addr("2905 Kenley Mill Ct, Apt 2B", "Charlotte", "28226", "Carmel"),
        birthday="1970-10-04", home_anniversary=None,
        tags=["past client", "renter", "nurture", "may buy again"],
        lead_source="Past client",
        contact_type="past client", stage="nurture", timeline="12-18 months",
        description="Sold his Pineville house through Laura in 2024 and has been renting since. May buy a condo once his job settles.",
        financing=fin("not started"),
        preferences=prefs(["Carmel", "SouthPark", "Quail Hollow"], ["condo"], 250000, 350000, 2, 2,
                          ["elevator building", "pool"], ["HOA special assessments"],
                          "Renting to stay flexible; may buy once settled.", ["Has proceeds from the 2024 sale in savings"]),
        life_events=[ev("2024-05-20", "Sold Pineville home", "housing")],
        property=None, current_housing="renting; month-to-month",
        notes=[note("2026-08-11", "Check-in: still renting. Revisit spring/summer 2027.")],
        tasks=[task("Quarterly check-in with John Parks", "call", "2026-11-15", "open")],
        last_contacted="2026-08-11",
    ),

    # --- Raman sisters ---
    dict(
        id="C012", first_name="Priya", last_name="Raman",
        phones={"primary": "980-555-0191", "home": "980-555-0192"},
        email="priya.raman@example.org",
        home_address=addr("4120 Fairhaven Commons Dr, Apt 210", "Charlotte", "28211", "Cotswold"),
        birthday="1992-09-02", home_anniversary=None,
        tags=["buyer", "townhome", "pre-qualified", "referral", "SouthPark"],
        lead_source="Client referral",
        contact_type="buyer", stage="active", timeline="3-6 months",
        description="Buyer referred by coworker Elena Vasquez. Wants a SouthPark-area townhome before her lease ends in spring.",
        financing=fin("pre-qualified", "C025", 425000, "2027-02-01", "Upgrading to full approval in December."),
        preferences=prefs(["SouthPark", "Cotswold", "Myers Park"], ["townhome"], 350000, 425000, 3, 2.5,
                          ["end unit", "2-car garage", "natural light"], ["needs a full kitchen redo", "steep driveway"],
                          "Lease ending; wants to own close to work.", ["Will put 10% down"]),
        life_events=[],
        property=None, current_housing="renting; lease ends 2027-04-30",
        notes=[note("2026-11-24", "Consult at the office. End unit is a must. Sister Anjali may sell in a year or two.")],
        tasks=[task("Send Priya 3 end-unit townhomes", "email", "2026-12-08")],
        last_contacted="2026-11-24",
    ),
    dict(
        id="C013", first_name="Anjali", last_name="Raman",
        phones={"primary": "704-555-0193", "home": "704-555-0194"},
        email="anjali.r@example.com",
        home_address=addr("13306 Bramble Ridge Dr", "Huntersville", "28078", "Birkdale Village"),
        birthday="1987-06-15", home_anniversary="2017-10-27",
        tags=["homeowner", "possible seller", "sphere", "nurture"],
        lead_source="Family referral",
        contact_type="sphere", stage="nurture", timeline="18+ months",
        description="Priya's sister. Owns in Huntersville; might sell to move closer to Charlotte in a year or two.",
        financing=fin("not applicable"),
        preferences=prefs(["Plaza Midwood", "NoDa"], ["single-family"], None, None, None, None,
                          ["walkable"], [], "Long commute; would like to live closer in.", []),
        life_events=[],
        property=prop("single-family", 2006, 3, 2.5, 1980, 0.2, 248000, 465000, 151000, 3.25, 20, 11,
                      [{"year": 2022, "work": "bathroom update"}], "Roof is original (2006)."),
        current_housing="owns",
        notes=[note("2026-11-24", "Heard about her from Priya; no direct contact yet.")],
        tasks=[task("Ask Priya for a warm intro to Anjali", "text", "2026-12-15")],
        last_contacted=None,
    ),

    # --- Whitfield (divorce) ---
    dict(
        id="C014", first_name="Marcus", last_name="Whitfield",
        phones={"primary": "704-555-0103", "home": "704-555-0104"},
        email="marcus.whitfield@example.net",
        home_address=addr("1009 Stonecroft Hollow Rd", "Weddington", "28173", "Providence Downs South"),
        birthday="1977-03-30", home_anniversary="2013-05-17",
        tags=["seller", "must sell", "hot", "sensitive", "referral"],
        lead_source="Sphere referral",
        contact_type="seller", stage="active", timeline="0-3 months",
        description="Selling the Weddington home he co-owns with Tanya as part of their separation. Wants a quick, quiet sale.",
        financing=fin("not applicable", note="Will rent short term after the sale."),
        preferences=prefs(motivation="Must sell; both owners need to sign.", budget_signals=["Wants net proceeds split cleanly; no seller concessions over 2%"]),
        life_events=[ev("2026-09-01", "Separation; house must be sold", "household", "private")],
        property=prop("single-family", 2012, 5, 4, 3650, 0.5, 455000, 865000, 312000, 3.375, 14, 14,
                      [{"year": 2020, "work": "finished bonus room"}],
                      "Good shape; needs paint touch-ups and a deep clean before photos."),
        current_housing="owns (co-owned with C015)",
        notes=[
            note("2026-11-03", "Met at the house. Wants to list in January. Both owners must sign; keep comms to both."),
            note("2026-11-28", "Painter scheduled the week of Jan 4."),
        ],
        tasks=[
            task("Send listing agreement to Marcus and Tanya for e-signature", "email", "2026-12-05", "open"),
            task("Book photographer after painting", "admin", "2027-01-11"),
        ],
        last_contacted="2026-11-28",
    ),
    dict(
        id="C015", first_name="Tanya", last_name="Whitfield",
        phones={"primary": "704-555-0105", "home": "704-555-0106"},
        email="tanya.whitfield@example.com",
        home_address=addr("1622 Rowan Glade Ct, Apt 5", "Matthews", "28105", "Downtown Matthews"),
        birthday="1980-12-27", home_anniversary="2013-05-17",
        tags=["seller", "buyer", "pre-approved", "sensitive"],
        lead_source="Sphere referral",
        contact_type="buyer + seller", stage="active", timeline="3-6 months",
        description="Co-owner of the Weddington home. Renting in Matthews now; buying a smaller home after the sale closes.",
        financing=fin("pre-approved", "C025", 410000, "2027-03-31", "Approval counts her share of sale proceeds as down payment."),
        preferences=prefs(["Matthews", "Mint Hill", "Stallings"], ["single-family", "townhome"], 340000, 410000, 3, 2,
                          ["one story or primary on main", "small yard", "walk to downtown Matthews"],
                          ["big yard to maintain", "long commute"],
                          "Fresh start in a smaller home.", ["Down payment depends on the Weddington sale"]),
        life_events=[ev("2026-09-01", "Separation; moved to a rental", "household", "private")],
        property=None, current_housing="renting; lease ends 2027-05-31",
        notes=[note("2026-11-03", "Separate call. Wants to buy after closing on Weddington. Prefers email.")],
        tasks=[task("Set up Tanya's Matthews/Mint Hill search", "admin", "2026-12-10")],
        last_contacted="2026-11-03",
    ),

    # --- Jennings / Monroe (widowed father + daughter) ---
    dict(
        id="C016", first_name="Harold", last_name="Jennings",
        phones={"primary": "704-555-0115", "home": "704-555-0116"},
        email="hjennings48@example.org",
        home_address=addr("3412 Old Sardis Ridge Rd", "Charlotte", "28270", "Sardis Forest"),
        birthday="1948-12-22", home_anniversary="1985-07-19",
        tags=["seller", "downsizing", "needs family input", "long-time owner", "warm"],
        lead_source="Family referral",
        contact_type="buyer + seller", stage="nurture", timeline="6-12 months",
        description="Long-time owner thinking about selling the family home and moving closer to his daughter Lisa in Cornelius.",
        financing=fin("cash buyer", None, None, None, "Home is paid off; would buy with sale proceeds."),
        preferences=prefs(["Cornelius", "Davidson", "Huntersville"], ["patio home", "condo", "55+ community"], 300000, 450000, 2, 2,
                          ["single level", "near Lisa", "low maintenance"], ["stairs", "large yard"],
                          "House is too big to maintain alone.", ["Wants to keep some proceeds in savings"]),
        life_events=[ev("2025-11-10", "Spouse passed away", "household", "private")],
        property=prop("single-family", 1978, 4, 2.5, 2600, 0.6, 89000, 610000, 0, None, 18, 22,
                      [{"year": 1999, "work": "sunroom addition"}, {"year": 2008, "work": "roof replaced"}],
                      "Dated kitchen and baths; HVAC from 2004; likely an as-is or light-prep sale."),
        current_housing="owns",
        notes=[
            note("2026-09-25", "Lisa set up the meeting. Harold isn't ready yet; maybe late spring or summer."),
            note("2026-11-18", "Toured a Cornelius patio home with Lisa just to look. He liked the one-level plan."),
        ],
        tasks=[
            task("Send Harold a holiday card", "mail", "2026-12-15"),
            task("Call Harold for his birthday", "call", "2026-12-22"),
        ],
        last_contacted="2026-11-18",
    ),
    dict(
        id="C017", first_name="Lisa", last_name="Monroe",
        phones={"primary": "980-555-0117", "home": "980-555-0118"},
        email="lisa.monroe@example.com",
        home_address=addr("19815 Harbor Wren Dr", "Cornelius", "28031", "The Peninsula"),
        birthday="1976-04-25", home_anniversary="2015-08-14",
        tags=["past client", "referral source", "family decision maker", "sphere"],
        lead_source="Past client",
        contact_type="past client", stage="past client", timeline="18+ months",
        description="Past client (bought in Cornelius in 2015) and Harold's daughter. Helps him plan the move.",
        financing=fin("not applicable"),
        preferences=prefs(motivation="Not moving; helping her father."),
        life_events=[],
        property=prop("single-family", 2003, 4, 3.5, 3300, 0.35, 410000, 845000, 238000, 2.99, 11, 5,
                      [{"year": 2021, "work": "kitchen remodel"}, {"year": 2021, "work": "HVAC replaced"}], "Excellent condition."),
        current_housing="owns",
        notes=[note("2026-11-18", "Thinks her dad will be ready by summer. Prefers texts over calls.")],
        tasks=[task("Text Lisa a recap of the Cornelius patio home tour", "text", "2026-11-19", "done")],
        last_contacted="2026-11-18",
    ),

    # --- Derek Sullivan (contractor, referral source) and his referrals ---
    dict(
        id="C018", first_name="Derek", last_name="Sullivan",
        phones={"primary": "704-555-0124", "home": "704-555-0125"},
        email="derek@sullivanbuilds.example.com",
        home_address=addr("8807 Copper Kettle Ln", "Mint Hill", "28227", "Brighton Park"),
        birthday="1981-12-11", home_anniversary="2011-02-25",
        tags=["referral partner", "contractor", "sphere", "VIP"],
        lead_source="Sphere",
        contact_type="referral partner", stage="partner", timeline=None,
        description="General contractor and Laura's top referral partner. Gives repair estimates for sellers.",
        financing=fin("not applicable"),
        preferences=prefs(),
        life_events=[ev("2026-04-01", "Opened his own contracting company", "career")],
        property=prop("single-family", 1995, 4, 3, 2700, 0.9, 210000, 520000, 96000, 3.0, 4, 4,
                      [{"year": 2022, "work": "full gut renovation by owner"}], "Owner is a contractor; immaculate."),
        current_housing="owns",
        notes=[note("2026-11-10", "Sent Marcus and Brianna this fall. Send him a thank-you gift.")],
        tasks=[task("Send Derek a referral thank-you gift", "mail", "2026-11-20", "open"),
               task("Text Derek happy birthday", "text", "2026-12-11")],
        last_contacted="2026-11-10",
    ),
    dict(
        id="C019", first_name="Brianna", last_name="Cole",
        phones={"primary": "980-555-0127", "home": "980-555-0128"},
        email="bri.cole@example.net",
        home_address=addr("2701 Mallard Point Ln, Apt 1108", "Charlotte", "28217", "Steele Creek"),
        birthday="1996-01-08", home_anniversary=None,
        tags=["buyer", "first-time buyer", "renter", "financing not started", "referral"],
        lead_source="Sphere referral",
        contact_type="buyer", stage="new lead", timeline="6-12 months",
        description="First-time buyer, renting in Steele Creek. Engaged to Tyler; planning to buy together once her lease is up.",
        financing=fin("not started", note="Asked whether an FHA loan makes sense with 3.5% down."),
        preferences=prefs(["Steele Creek", "Fort Mill", "Pineville"], ["single-family", "townhome"], 280000, 360000, 3, 2,
                          ["fenced yard", "short drive to Atrium Health Pineville", "garage"],
                          ["HOA over $100/mo", "busy road"],
                          "Wants to own before the wedding.",
                          ["Considering an FHA loan with 3.5% down", "Combined income with Tyler"]),
        life_events=[ev("2026-10-12", "Engaged to Tyler Grant", "household")],
        property=None, current_housing="renting; lease ends 2027-08-31",
        notes=[note("2026-10-28", "Intro call from Derek's referral. Lease ends end of August. Hasn't talked to a lender.")],
        tasks=[task("Connect Brianna and Tyler with Olivia Hart (lender)", "email", "2026-11-04", "open")],
        last_contacted="2026-10-28",
    ),
    dict(
        id="C020", first_name="Tyler", last_name="Grant",
        phones={"primary": "980-555-0129", "home": "980-555-0128"},
        email="tyler.grant@example.org",
        home_address=addr("2701 Mallard Point Ln, Apt 1108", "Charlotte", "28217", "Steele Creek"),
        birthday="1994-09-23", home_anniversary=None,
        tags=["buyer", "first-time buyer", "renter", "co-buyer"],
        lead_source="Sphere referral",
        contact_type="buyer", stage="new lead", timeline="6-12 months",
        description="Brianna's fiancé and co-buyer. Wants a garage and room for a home gym.",
        financing=fin("not started"),
        preferences=prefs(["Steele Creek", "Fort Mill"], ["single-family"], 280000, 360000, 3, 2,
                          ["2-car garage", "bonus room"], ["no garage"],
                          "Buy together before the wedding.", []),
        life_events=[ev("2026-10-12", "Engaged to Brianna Cole", "household")],
        property=None, current_housing="renting (with C019)",
        notes=[],
        tasks=[],
        last_contacted=None,
    ),

    # --- Sam Okafor (FSBO -> prospect) ---
    dict(
        id="C021", first_name="Sam", last_name="Okafor",
        phones={"primary": "704-555-0133", "home": "704-555-0134"},
        email="sam.okafor@example.com",
        home_address=addr("6115 Thistle Run Rd", "Mint Hill", "28227", "Bainbridge"),
        birthday="1968-02-06", home_anniversary="2004-11-12",
        tags=["seller", "FSBO", "needs repairs", "price-sensitive", "warm"],
        lead_source="FSBO prospecting",
        contact_type="seller", stage="active", timeline="3-6 months",
        description="Tried selling on his own in the fall and pulled it. Open to listing in spring if repairs pencil out.",
        financing=fin("not applicable", note="Moving in with family out of state after the sale."),
        preferences=prefs(motivation="Relocating out of state to be closer to family.",
                          budget_signals=["Won't spend more than $15k on repairs", "Wants at least $360k net"]),
        life_events=[ev("2026-08-15", "Plans to move out of state after selling", "housing")],
        property=prop("single-family", 1996, 3, 2, 1750, 0.45, 142000, 425000, 38000, 4.25, 22, 15,
                      [{"year": 2015, "work": "windows replaced"}],
                      "Roof is 22 years old with visible granule loss; crawlspace moisture; carpets worn. Derek quoted $14-18k for roof + crawlspace."),
        current_housing="owns",
        notes=[
            note("2026-10-07", "FSBO sign came down. Called; he got lowball offers. Open to talking in spring."),
            note("2026-11-16", "Derek walked the house: roof and crawlspace are the big items. Sam wants the quote in writing."),
        ],
        tasks=[task("Get Derek's written repair quote to Sam", "email", "2026-11-23", "open"),
               task("Prepare a net sheet at $415k and $435k", "analysis", "2026-12-12")],
        last_contacted="2026-11-16",
    ),

    # --- Vasquez household (past clients, move-up) ---
    dict(
        id="C022", first_name="Elena", last_name="Vasquez",
        phones={"primary": "704-555-0137", "home": "704-555-0139"},
        email="elena.vasquez@example.org",
        home_address=addr("11027 Juniper Shoal Ln", "Charlotte", "28278", "Steele Creek"),
        birthday="1990-03-14", home_anniversary="2019-12-18",
        tags=["past client", "move-up", "referral source", "high equity", "nurture"],
        lead_source="Past client",
        contact_type="past client", stage="nurture", timeline="12-18 months",
        description="Bought in Steele Creek with Laura in 2019. Thinking about a bigger home in a year or so; referred coworker Priya Raman.",
        financing=fin("not started"),
        preferences=prefs(["Fort Mill", "Tega Cay", "Steele Creek"], ["single-family"], 500000, 600000, 4, 3,
                          ["bonus room", "bigger yard", "guest suite"], ["long commute to uptown"],
                          "Needs more space.", ["Would like to keep her rate below 4% if possible"]),
        life_events=[ev("2026-07-04", "Baby born", "household", "protected")],
        property=prop("single-family", 2017, 3, 2.5, 1890, 0.15, 268000, 425000, 221000, 3.625, 9, 9,
                      [{"year": 2024, "work": "patio and fence added"}], "Builder-grade, well kept."),
        current_housing="owns",
        notes=[note("2026-09-30", "Catch-up call. Not ready yet; maybe early 2028. Sent Priya my way.")],
        tasks=[task("Send Elena a home anniversary note with a value update", "email", "2026-12-18")],
        last_contacted="2026-09-30",
    ),
    dict(
        id="C023", first_name="Chris", last_name="Vasquez",
        phones={"primary": "704-555-0138", "home": "704-555-0139"},
        email="chris.vasquez@example.com",
        home_address=addr("11027 Juniper Shoal Ln", "Charlotte", "28278", "Steele Creek"),
        birthday="1988-10-28", home_anniversary="2019-12-18",
        tags=["past client", "move-up", "nurture"],
        lead_source="Past client",
        contact_type="past client", stage="nurture", timeline="12-18 months",
        description="Elena's spouse. Works from home and wants a dedicated office in the next house.",
        financing=fin("not started"),
        preferences=prefs(["Fort Mill", "Tega Cay"], ["single-family"], 500000, 600000, 4, 3,
                          ["home office with a door"], ["HOA that bans sheds"], "Needs a real office.", []),
        life_events=[],
        property=None, current_housing="owns (see C022)",
        notes=[],
        tasks=[],
        last_contacted="2026-09-30",
    ),

    # --- Sparse, cold online lead ---
    dict(
        id="C024", first_name="Nathan", last_name="Brooks",
        phones={"primary": "980-555-0143", "home": "980-555-0144"},
        email="nbrooks@example.net",
        home_address=addr("5530 Wexley Pond Dr", "Charlotte", "28226", "Olde Providence"),
        birthday="1985-05-31", home_anniversary=None,
        tags=["online lead", "cold", "unresponsive"],
        lead_source="Zillow",
        contact_type="buyer", stage="new lead", timeline="18+ months",
        description="Zillow inquiry on a Ballantyne listing in August. Two replies, then nothing.",
        financing=fin("not started"),
        preferences=prefs(["Ballantyne"], ["single-family"], None, 550000, 3, None, [], [], None, []),
        life_events=[],
        property=None, current_housing="unknown",
        notes=[note("2026-08-22", "Asked about one listing, said he's 'just looking.' No reply since.")],
        tasks=[task("Re-engagement email to Nathan", "email", "2026-10-15", "open")],
        last_contacted="2026-08-22",
    ),

    # --- Lender (business contact) ---
    dict(
        id="C025", first_name="Olivia", last_name="Hart",
        phones={"primary": "704-555-0155", "home": "704-555-0156"},
        email="olivia.hart@catawbaridge.example.com",
        home_address=addr("2330 Whitcombe Hall Ct", "Charlotte", "28277", "Ballantyne"),
        birthday="1983-08-08", home_anniversary="2014-03-21",
        tags=["lender", "referral partner", "fast pre-approvals", "VIP"],
        lead_source="Business network",
        contact_type="referral partner", stage="partner", timeline=None,
        description=f"Loan officer at {LENDER_COMPANY}. Laura's go-to lender for pre-approvals.",
        financing=fin("not applicable"),
        preferences=prefs(),
        life_events=[],
        property=prop("single-family", 2015, 4, 3.5, 3100, 0.25, 465000, 720000, 330000, 3.25, 11, 11, [], None),
        current_housing="owns",
        notes=[note("2026-11-08", "Ethan's approval done in 48 hours. Ask her to co-host a first-time buyer seminar.")],
        tasks=[task("Plan first-time buyer seminar with Olivia", "meeting", "2027-01-20")],
        last_contacted="2026-11-08",
    ),

    # --- Carter siblings (inherited home) ---
    dict(
        id="C026", first_name="Denise", last_name="Carter",
        phones={"primary": "704-555-0163", "home": "704-555-0164"},
        email="denise.carter@example.com",
        home_address=addr("427 Fernhill Dale Rd", "Pineville", "28134", "Cone Mills"),
        birthday="1966-09-17", home_anniversary=None,
        tags=["seller", "estate sale", "as-is", "sensitive", "hot"],
        lead_source="Attorney referral",
        contact_type="seller", stage="active", timeline="0-3 months",
        description="Executor selling her late mother's Pineville home with her brother Kevin. Wants to sell as-is.",
        financing=fin("not applicable"),
        preferences=prefs(motivation="Settle the estate.",
                          budget_signals=["Open to cash offers", "Prefers as-is over repairs"]),
        life_events=[ev("2026-08-03", "Mother passed away; Denise is executor", "household", "private")],
        property=prop("single-family", 1972, 3, 1.5, 1380, 0.28, 31500, 315000, 0, None, 25, 19, [],
                      "Inherited. Original kitchen and baths; 25-year-old roof; probate paperwork in progress."),
        current_housing="owns (lives elsewhere; this is the estate property)",
        notes=[
            note("2026-11-19", "Met at the house with the estate attorney's referral. Wants to list in January as-is."),
            note("2026-12-03", "Kevin (in Atlanta) needs to sign too. Clean-out crew booked for Dec 20."),
        ],
        tasks=[task("Send Denise and Kevin an as-is pricing range", "email", "2026-12-10"),
               task("Confirm letters of testamentary are issued", "call", "2026-12-05", "done")],
        last_contacted="2026-12-03",
    ),
    dict(
        id="C027", first_name="Kevin", last_name="Carter",
        phones={"primary": "404-555-0165", "home": "404-555-0166"},
        email="kcarter@example.org",
        home_address=addr("880 Peachleaf Row NE", "Atlanta", "30306", "Virginia-Highland", state="GA"),
        birthday="1970-02-28", home_anniversary="2009-06-05",
        tags=["seller", "estate sale", "out of state", "co-heir"],
        lead_source="Attorney referral",
        contact_type="seller", stage="active", timeline="0-3 months",
        description="Denise's brother and co-heir, in Atlanta. Signs remotely; wants weekly email updates.",
        financing=fin("not applicable"),
        preferences=prefs(motivation="Settle the estate quickly.", budget_signals=["Wants to avoid repair costs"]),
        life_events=[ev("2026-08-03", "Mother passed away; co-heir", "household", "private")],
        property=None, current_housing="owns (Atlanta)",
        notes=[note("2026-12-03", "Intro email. Prefers email; will sign by DocuSign.")],
        tasks=[task("Weekly estate sale update email to Kevin", "email", "2026-12-11")],
        last_contacted="2026-12-03",
    ),
]

# ---------------------------------------------------------------------------
# Relationships: (a, b, what b is to a, what a is to b, group)
# ---------------------------------------------------------------------------

EDGES = [
    ("C001", "C002", "spouse", "spouse", "family"),
    ("C002", "C004", "brother", "brother", "family"),
    ("C001", "C004", "brother-in-law", "sister-in-law", "family"),
    ("C005", "C007", "spouse", "spouse", "family"),
    ("C005", "C008", "son", "mother", "family"),
    ("C007", "C008", "son", "father", "family"),
    ("C009", "C010", "spouse", "spouse", "family"),
    ("C012", "C013", "sister", "sister", "family"),
    ("C014", "C015", "ex-spouse", "ex-spouse", "family"),
    ("C016", "C017", "daughter", "father", "family"),
    ("C019", "C020", "fiancé", "fiancée", "family"),
    ("C022", "C023", "spouse", "spouse", "family"),
    ("C026", "C027", "brother", "sister", "family"),
    # referrals
    ("C014", "C018", "referred by", "referral", "referral"),
    ("C019", "C018", "referred by", "referral", "referral"),
    ("C012", "C022", "referred by (coworker)", "referral (coworker)", "referral"),
    # business
    ("C021", "C018", "contractor (repair quote)", "client", "business"),
    ("C006", "C011", "seller (2024 sale to her)", "buyer (2024 purchase)", "transaction"),
    ("C009", "C025", "lender", "borrower", "business"),
    ("C010", "C025", "lender", "borrower", "business"),
    ("C008", "C025", "lender", "borrower", "business"),
    ("C015", "C025", "lender", "borrower", "business"),
    ("C012", "C025", "lender", "borrower", "business"),
    ("C001", "C025", "lender", "borrower", "business"),
    ("C002", "C025", "lender", "borrower", "business"),
]


def build():
    by_id = {c["id"]: c for c in CONTACTS}
    for c in CONTACTS:
        c["relationships"] = []
    for a, b, b_to_a, a_to_b, group in EDGES:
        by_id[a]["relationships"].append({"contact_id": b, "name": f'{by_id[b]["first_name"]} {by_id[b]["last_name"]}',
                                          "relationship": b_to_a, "group": group})
        by_id[b]["relationships"].append({"contact_id": a, "name": f'{by_id[a]["first_name"]} {by_id[a]["last_name"]}',
                                          "relationship": a_to_b, "group": group})
    # stable task ids
    n = 1
    for c in CONTACTS:
        for t in c["tasks"]:
            t["id"] = f"T{n:03d}"
            n += 1
            if t["status"] == "open" and t["due"] < AS_OF.isoformat():
                t["status"] = "overdue"
    ordered_keys = ["id", "first_name", "last_name", "phones", "email", "home_address", "birthday", "home_anniversary",
                    "tags", "lead_source", "contact_type", "stage", "timeline", "financing", "description",
                    "preferences", "life_events", "property", "current_housing", "relationships", "notes", "tasks",
                    "last_contacted"]
    return [{k: c[k] for k in ordered_keys} for c in CONTACTS]


def validate(contacts):
    errs = []
    ids = {c["id"] for c in contacts}
    phones = {}
    for c in contacts:
        cid = c["id"]
        if not 3 <= len(c["tags"]) <= 6:
            errs.append(f"{cid}: {len(c['tags'])} tags")
        if c["timeline"] not in TIMELINES + [None] and not re.match(TIMELINE_YEAR_STAMP, c["timeline"]):
            errs.append(f"{cid}: bad timeline {c['timeline']}")
        if c["financing"]["status"] not in FINANCING:
            errs.append(f"{cid}: bad financing {c['financing']['status']}")
        if c["contact_type"] not in CONTACT_TYPES:
            errs.append(f"{cid}: bad contact_type")
        if c["stage"] not in STAGES:
            errs.append(f"{cid}: bad stage")
        lender = c["financing"]["lender_contact_id"]
        if lender and lender not in ids:
            errs.append(f"{cid}: unknown lender {lender}")
        for e in c["life_events"]:
            if e["sensitivity"] not in SENSITIVITY:
                errs.append(f"{cid}: bad sensitivity")
        for r in c["relationships"]:
            if r["contact_id"] not in ids:
                errs.append(f"{cid}: dangling relationship {r['contact_id']}")
            back = [x for x in contacts if x["id"] == r["contact_id"]][0]["relationships"]
            if not any(x["contact_id"] == cid for x in back):
                errs.append(f"{cid}: relationship to {r['contact_id']} not reciprocal")
        for kind, num in c["phones"].items():
            if not num[4:8] == "555-" or not num[8:10] == "01":
                errs.append(f"{cid}: phone {num} outside 555-01xx")
            phones.setdefault(num, set()).add(c["home_address"]["street"] if kind == "home" else cid)
        if not c["email"].split("@")[1].split(".")[-2] == "example":
            errs.append(f"{cid}: email not on an example domain")
        # privacy rule: no protected characteristic in tags/notes/preferences
        blob = json.dumps([c["tags"], c["notes"], c["preferences"], c["description"]]).lower()
        for word in ["kids", "children", "church", "religio", "disab", "pregnan", "baby", "race", "ethnic"]:
            if re.search(rf"\b{word}", blob):
                errs.append(f"{cid}: protected-characteristic word '{word}' outside life_events")
    for num, owners in phones.items():
        if len(owners) > 1:
            errs.append(f"phone {num} shared across different households/contacts: {owners}")
    return errs


def write(contacts):
    meta = {
        "dataset": "CurbNotes synthetic contact store",
        "version": "1.0",
        "as_of": AS_OF.isoformat(),
        "agent": AGENT,
        "market": "Charlotte, NC south suburbs (plus 3 out-of-state contacts)",
        "synthetic": True,
        "allowed_values": {"timeline": TIMELINES + [TIMELINE_YEAR_STAMP_RULE], "financing_status": FINANCING, "contact_type": CONTACT_TYPES,
                           "stage": STAGES, "life_event_sensitivity": SENSITIVITY},
    }
    (OUT / "curbnotes-contacts.json").write_text(json.dumps({"meta": meta, "contacts": contacts}, indent=2, ensure_ascii=False) + "\n")

    j = "; ".join

    with open(OUT / "curbnotes-contacts.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["id", "first_name", "last_name", "phone_primary", "phone_home", "email", "street", "city", "state", "zip",
                    "neighborhood", "birthday", "home_anniversary", "tags", "lead_source", "contact_type", "stage",
                    "timeline", "financing_status", "financing_amount", "financing_expires", "lender_contact_id",
                    "description", "pref_neighborhoods", "pref_property_types", "pref_price_min", "pref_price_max",
                    "pref_beds_min", "pref_baths_min", "must_haves", "deal_breakers", "motivation", "budget_signals",
                    "current_housing", "property_type", "year_built", "beds", "baths", "sqft", "estimated_value",
                    "mortgage_balance", "interest_rate", "estimated_equity", "roof_age_years", "hvac_age_years",
                    "renovations", "condition_notes", "last_contacted"])
        for c in contacts:
            p, pr, a, fi = c["preferences"], c["property"] or {}, c["home_address"], c["financing"]
            w.writerow([c["id"], c["first_name"], c["last_name"], c["phones"]["primary"], c["phones"]["home"], c["email"],
                        a["street"], a["city"], a["state"], a["zip"], a["neighborhood"], c["birthday"], c["home_anniversary"],
                        j(c["tags"]), c["lead_source"], c["contact_type"], c["stage"], c["timeline"], fi["status"],
                        fi["amount"], fi["expires"], fi["lender_contact_id"], c["description"], j(p["neighborhoods"]),
                        j(p["property_types"]), p["price_min"], p["price_max"], p["beds_min"], p["baths_min"],
                        j(p["must_haves"]), j(p["deal_breakers"]), p["motivation"], j(p["budget_signals"]),
                        c["current_housing"], pr.get("property_type"), pr.get("year_built"), pr.get("beds"), pr.get("baths"),
                        pr.get("sqft"), pr.get("estimated_value"), pr.get("mortgage_balance"), pr.get("interest_rate"),
                        pr.get("estimated_equity"), pr.get("roof_age_years"), pr.get("hvac_age_years"),
                        j(f'{r["year"]}: {r["work"]}' for r in pr.get("renovations", [])), pr.get("condition_notes"),
                        c["last_contacted"]])

    def side(name, header, rows):
        with open(OUT / name, "w", newline="") as f:
            w = csv.writer(f)
            w.writerow(header)
            w.writerows(rows)

    side("curbnotes-tasks.csv", ["task_id", "contact_id", "contact_name", "title", "type", "due", "status"],
         [[t["id"], c["id"], f'{c["first_name"]} {c["last_name"]}', t["title"], t["type"], t["due"], t["status"]]
          for c in contacts for t in c["tasks"]])
    side("curbnotes-notes.csv", ["contact_id", "contact_name", "date", "author", "text"],
         [[c["id"], f'{c["first_name"]} {c["last_name"]}', n["date"], n["author"], n["text"]]
          for c in contacts for n in c["notes"]])
    side("curbnotes-relationships.csv", ["contact_id", "contact_name", "related_contact_id", "related_name", "relationship", "group"],
         [[c["id"], f'{c["first_name"]} {c["last_name"]}', r["contact_id"], r["name"], r["relationship"], r["group"]]
          for c in contacts for r in c["relationships"]])
    side("curbnotes-life-events.csv", ["contact_id", "contact_name", "date", "event", "category", "sensitivity"],
         [[c["id"], f'{c["first_name"]} {c["last_name"]}', e["date"], e["event"], e["category"], e["sensitivity"]]
          for c in contacts for e in c["life_events"]])


if __name__ == "__main__":
    contacts = build()
    problems = validate(contacts)
    write(contacts)
    print(f"{len(contacts)} contacts, {sum(len(c['tasks']) for c in contacts)} tasks, "
          f"{sum(len(c['notes']) for c in contacts)} notes, {sum(len(c['relationships']) for c in contacts)} relationship links")
    print("validation:", "OK" if not problems else "\n  " + "\n  ".join(problems))
