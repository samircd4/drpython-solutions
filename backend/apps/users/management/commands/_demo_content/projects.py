"""Milestones, reviews and chat scripts for seeded projects. All fictional.

Placeholders filled at seed time: {client_first}, {seller_first}, {company}, {service}, {days}.
"""

# The milestone plan every seeded project follows. Active projects have the first 1–3 done.
MILESTONES = [
    "Scope approved",
    "Data model and architecture signed off",
    "Staging demo ready",
    "Client feedback round",
    "Final QA",
    "Handover and documentation",
]

ACTIVE_STAGES = {1: "Architecture", 2: "Dev", 3: "Dev", 4: "QA"}

# Detailed client reviews: turnaround, code quality and business impact.
REVIEWS = [
    "{seller_first} delivered in {days} days, two days ahead of the plan we agreed. The code came with a README, tests and a short Loom walkthrough, so our team ran it on day one. It has already saved our ops team about six hours a week.",
    "Scoping was sharp: {seller_first} asked three questions in the first call that we hadn't thought about, and each one would have cost us a revision later. Clean, well-structured code and a handover doc our junior developer could follow without help.",
    "We'd tried two other freelancers for this. {seller_first} understood the problem in one call, shipped a staging demo in the first week and finished on schedule. The result is noticeably faster than what we had, and it hasn't failed once since launch.",
    "Excellent communication. Daily updates in the project chat, a clear demo at each milestone and honest about one trade-off we needed to decide on. Code quality is high: typed, tested and easy to read. It paid for itself within the first month.",
    "Turnaround was quick ({days} days end to end) without cutting corners. {seller_first} added monitoring and alerts we hadn't asked for but definitely needed. Our numbers are finally trustworthy, and the leadership team noticed.",
    "Very professional. The architecture write-up at the start made it easy to get sign-off internally. Delivered clean code with sensible structure and good tests. Business impact was immediate: the manual work this replaced is simply gone.",
    "{seller_first} took a messy brief and turned it into a clear plan with milestones we could track. Delivery was on time, documentation is excellent and the one small bug we found after launch was fixed the same afternoon.",
    "Great value. The solution is simpler than we expected, which is a compliment: fewer moving parts, easier to maintain. {seller_first} explained the reasoning so our team understands it. We've already booked the next phase.",
    "Strong engineer and easy to work with. Kept the scope tight, flagged a risk early and suggested a cheaper approach that worked. The code passed our internal review with no changes requested, which is rare.",
    "Fast, careful and thorough. The staging demo matched the brief closely and the feedback round was quick. Since launch we've cut the time this process takes by more than half. Highly recommended for anyone at {company}'s stage.",
    "{seller_first} was responsive across time zones and never left us waiting. The deliverable was production-ready, not a prototype: logging, error handling and a deploy guide included. Our team adopted it immediately.",
    "We came in with an urgent deadline and {seller_first} met it without drama. Clear milestones, honest estimates and tidy code. The impact on our weekly reporting has been huge; nobody wants to go back.",
    "Solid work overall. One milestone slipped by two days because of an access issue on our side, and {seller_first} used the time to add tests. Final quality is excellent and the documentation is the best we've received from a contractor.",
    "Exactly what we needed. The handover session was recorded and the README answers every question we've had since. Measurable impact in the first two weeks: fewer errors and much faster turnaround for our customers.",
]

# Seller's review of the client (SellerReview).
SELLER_REVIEWS = [
    "{client_first} gave a clear brief, answered questions the same day and paid on time. A pleasure to work with.",
    "Well-organised client with realistic expectations. Feedback was specific and quick, which kept the project on schedule.",
    "Great collaboration. {client_first} made access and test data available on day one, which made a big difference.",
    "Clear decisions, prompt payment and good communication throughout. Would happily work with {company} again.",
]

# Chat scripts for active projects: (sender, text). "client" or "seller".
CHATS = [
    [
        ("client", "Hi {seller_first}, thanks for the scope document. Looks good to us. We approved it in the dashboard this morning."),
        ("seller", "Great, thanks {client_first}. I'll start on the data model today and share the architecture notes by Thursday."),
        ("seller", "Architecture notes are uploaded to the project files. Two decisions need your input: retention period for raw data, and who should get failure alerts."),
        ("client", "Let's keep raw data for 90 days. Alerts to me and our ops channel please."),
        ("seller", "Perfect. Staging demo is on track for next week. I'll post the link here when it's ready."),
    ],
    [
        ("seller", "Hi {client_first}, the staging demo is ready. Link and test login are in the project files."),
        ("client", "Just went through it with the team. Really impressed. Two small things: can the export include the SKU column, and can dates use day-month-year?"),
        ("seller", "Both easy. I'll have them in staging by tomorrow afternoon."),
        ("seller", "Done. SKU column added and dates switched to DD-MM-YYYY. Moving on to final QA next."),
        ("client", "Checked, perfect. Thanks for the quick turnaround!"),
        ("seller", "You're welcome. I'll send the QA checklist and the handover plan by Friday."),
    ],
    [
        ("client", "Quick question {seller_first}: could we add Slack alerts as part of this phase, or should that be a separate milestone?"),
        ("seller", "It's small. I can include it in the current milestone without changing the timeline. I'll add a line item so it's documented."),
        ("client", "Great. Also, the deposit invoice has been paid. Let me know if you need anything else from us."),
        ("seller", "Received, thank you. Final QA starts Monday; I'll share test results here."),
    ],
    [
        ("seller", "Morning {client_first}. Progress update: data model is done, the main workflow works end to end in staging. Remaining: edge cases and the reporting view."),
        ("client", "Thanks for the update. Any risks to the deadline?"),
        ("seller", "One: the supplier API rate-limits at 60 requests a minute, so the first full sync will take about 3 hours. Daily syncs after that are a few minutes. No impact on the deadline."),
        ("client", "That's fine. Good to know, thanks for flagging it."),
        ("seller", "I'll document it in the run book. Next update Thursday."),
    ],
]
