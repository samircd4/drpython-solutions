# Adding a service

How to put a real service on the live site from the admin editor. Plan about 20–30 minutes per service if the text and images are ready. Draft the text first with the [listing template](listing-template.md).

## 1. Before you start

- **Sign in as staff** at `https://drpythonsolutions.com/admin/login`.
- **Have the images ready.** JPEG, PNG, WebP or GIF, 5 MB at most each. The catalogue card crops the cover to **16:10**, so a 1600×1000 image works well. Keep text and logos away from the edges. You can add up to 12 gallery images.
- **Pick the category.** The editor's dropdown lists every category in the database. On a fresh install those are: Cloud, Content, Data & Automation, Design, Development, Infrastructure, Security, plus three portfolio categories (Industrial Web Scraping, Premium E-commerce Architecture, High-Velocity API & Automation). Use one of the first seven for a service. The catalogue's category filter matches on this name.
- **Need a new category?** Add it in the Django admin at `https://api.drpythonsolutions.com/django-admin/` → **Service categories** → **Add**. Set **Category type** to `Service` or `All / General`. The editor caches the list for 10 minutes, so reload the editor page after adding one.

## 2. Fill in the editor

Go to **Admin → Services → New service** (`/admin/services/new`). The editor has five steps. **Next** checks the current step before moving on, and the step list at the top shows where you are.

### Step 1: Overview

| Field | Required | Limit | Where it shows |
|---|---|---|---|
| Title | Yes | 255 characters | Card and service page heading. Keep it under about 70 characters so it fits the card and search results. |
| Category | Yes | 100 characters | Card label and the catalogue filter |
| Usual delivery time | Yes | 100 characters | Card, e.g. `Up to 5 days` |
| Summary | No | 500 characters | Card text. One or two sentences. |
| Full description | No | 20,000 characters, Markdown | Service page. Use the **Preview** tab to check the formatting. |

The page address (slug) is made from the title on the first save, e.g. `/services/web-scraping-and-data-pipeline`. Changing the title later doesn't change the slug, so links keep working.

### Step 2: Packages

Turn on one to three packages. Each package that is on needs:

| Field | Required | Limit |
|---|---|---|
| Name | Yes | 60 characters (e.g. Starter, Growth, Enterprise) |
| Price (USD) | Yes | More than $0, at most $1,000,000, at most 2 decimals |
| Delivery time | Yes | 100 characters |
| Revisions | No | Whole number, 0–100 |
| Description | No | 500 characters |
| Features | No | Up to 20, 150 characters each |

The catalogue card shows the lowest package price as **From $…**. Checkout charges exactly the price saved here.

### Step 3: Details

| Field | Limit | Notes |
|---|---|---|
| Highlights | Up to 20, 150 characters each | The bullet list on the service page. Packages can reuse them as features. |
| FAQ | Up to 20 questions; question 300, answer 3,000 characters | Optional |
| Delivery roadmap | Up to 12 steps; title 150, description 1,000 characters | Optional. Steps are numbered in the order you list them. |

### Step 4: Images

- **Cover image:** uploaded from your computer. Without one, the catalogue shows a placeholder.
- **Gallery:** up to 12 uploaded images, shown on the service page.

The server checks the real file type (not just the extension) and stores each upload under `media/services/YYYY/MM/` with a random name.

### Step 5: Review and publish

The summary shows every step with an **Edit** link. Then:

| Setting | What it does |
|---|---|
| **Published** | On: live in the catalogue as soon as you save. Off: saved as a draft that only staff can see. |
| **Featured** | Stored on the service and available to the API (`?featured=true`). No public page filters on it yet. |
| **Badges** | Up to 6 short labels, 40 characters each, e.g. `Best value`. |

Save. A staff service is approved on save, so with **Published** on it's live immediately.

## 3. Check it on the live site

1. Open `https://drpythonsolutions.com/services` signed out (a private window) and find the card: title, category, cover, **From $** price and delivery time.
2. Open the service page and read it through: description formatting, packages, highlights, FAQ, roadmap and gallery.
3. Pick a package and check the price on its **Continue · $…** button and on the order step. Don't complete a live payment.
4. Check it on a phone-width window.

To fix something, edit it from **Admin → Services**. Changes are live as soon as you save.

## Rules for real listings

- **Only real facts.** Don't type made-up ratings, review counts, client names, testimonials, view counts or results. A new service starts with no reviews, and its rating and review count come only from real client reviews.
- **Only what you can deliver.** Every package feature, delivery time and revision count is a promise the client pays for.
- **Never run `manage.py seed_services` or `manage.py seed` on production.** They create demo listings and reviews with made-up clients. Real services are added only through the editor.

## Seller services

Sellers use the same editor from their dashboard. Their listing waits in **Admin → Services** as **Pending review**. Open it and either **Approve and publish**, or **Request changes** with a note the seller will see. A seller's later content edit sends the listing back to review.

## Taking a service down

- **Hide it:** click its **Published** badge in **Admin → Services** (it turns to **Draft**), or turn off **Published** in the editor. The page and card disappear; projects and invoices are untouched.
- **Delete it:** only for a listing nobody has ordered. Projects that came from it are kept but lose their link to the service, so hiding is safer.

## Troubleshooting

| Problem | Cause and fix |
|---|---|
| "Offer at least one package." | Turn on at least one package and fill in its name, price and delivery time. |
| "Use at most 2 decimal places." | Prices are dollars and cents, e.g. `499` or `499.50`. |
| Upload refused | The file isn't a real JPEG, PNG, WebP or GIF, or it's over 5 MB. Re-export it. |
| A new category isn't in the dropdown | The list is cached for 10 minutes. Reload the editor page. |
| "Approve this service before publishing it." | It's a seller's listing still pending review. Approve it first. |
| The service doesn't appear in the catalogue | **Published** is off, or it's a seller listing that isn't approved yet. |
