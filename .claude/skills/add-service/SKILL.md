---
name: add-service
description: Draft, check and publish a real service listing on the live marketplace — gather the facts from the user, write the copy and packages into docs/services/listings/<slug>.md, validate it with the real serializer, walk the user through the admin editor, then verify it on the live site. Use for "add a service", "new service listing", "list my <X> service", "update/rewrite a service", or pricing and packaging a service.
---

# Add a service

Guide: [docs/services/adding-a-service.md](../../../docs/services/adding-a-service.md). Template: [docs/services/listing-template.md](../../../docs/services/listing-template.md).

**Claude drafts and checks. The user types it into the live admin editor.** Claude never signs in to production, never asks for production passwords or tokens, and never creates services through the production API.

## 1. Gather the facts (ask, don't invent)
Get these from the user. Ask in one short message for anything missing:
- What the service delivers, for whom, and the tech stack.
- One to three packages: name, real price in USD, delivery time, revisions, what each includes.
- What the user needs from the client to start (access, data, brief).
- Category. Pick from the live ones: `curl -s https://api.drpythonsolutions.com/public/services/categories/`. Use a service category, not the portfolio ones (Industrial Web Scraping, Premium E-commerce Architecture, High-Velocity API & Automation). A new category is added by the user in `/django-admin/` (see the guide §1).
- Images: what the user has for the cover (16:10) and gallery.

**Never invent:** ratings, review counts, testimonials, client names, results, stats ("500+ clients", "99% uptime") or guarantees the user didn't state. Rating and reviews come only from real client reviews.

## 2. Draft the listing
Copy the template to `docs/services/listings/<slug>.md` (slug = the title in kebab-case) and fill it in:
- **Title:** what the client gets, under ~70 characters, plain words (e.g. "Web scraping and data pipeline in Python").
- **Summary:** one or two sentences for the card.
- **Full description:** Markdown with short sections: what you get, how it works, the stack, what I need from you. No headings above `##`.
- **Packages:** clear steps up in scope; features are concrete deliverables, not adjectives. The card shows the lowest price as "From $…".
- **Highlights, FAQ, roadmap:** only what is true for this service. FAQs answer real buying questions (scope, revisions, handover, what happens if…).
Show the user the draft and get their OK on wording and prices before the next step.

## 3. Check it against the real rules
Write the listing as JSON in the scratchpad (the shape is in the checker's docstring) and run it through the admin serializer locally. This validates only; nothing is saved:
```bash
docker compose exec -T drpython_backend uv run python -c "$(cat .claude/skills/add-service/check_listing.py)" < <scratchpad>/listing.json
```
`OK: …` means the editor will accept it. Otherwise fix the draft and run it again. If the local stack isn't running, check the limits by hand against the tables in the guide §2.

## 4. Hand the user the entry steps
Give the user the listing in editor order, ready to copy field by field, with the steps from the guide §2: `https://drpythonsolutions.com/admin/login` → **Services → New service** → Overview, Packages, Details, Images (upload), Review → **Published** on → Save.

## 5. Verify it's live
When the user says it's saved, check it yourself (public, read-only):
```bash
curl -s https://api.drpythonsolutions.com/public/services/<slug>/
```
Compare title, category, delivery, every package's name, price and delivery, and the counts of highlights, FAQs and roadmap steps against the draft. Also check `https://drpythonsolutions.com/services/<slug>` returns 200. If the slug differs (a duplicate title gets `-1`), find it in `/public/services/?search=<title words>`. Report any mismatch. Ask the user to look at the page on a phone-width window.

## 6. Record it
Set `Status: live since YYYY-MM-DD` and the page URL in the listing file. Commit it (`git-workflow`, a `docs/` branch, message `docs(services): add <slug> listing`) only when the user asks.

## Never
- Never run `seed_services` or `seed` on production; they create made-up reviews.
- Never put real client data, secrets or a live Stripe link into a listing file.
- Never publish a price or promise the user didn't confirm.
