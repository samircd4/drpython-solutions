"""Local demo data for the public marketplace: sellers, clients, services and reviews.

    uv run manage.py seed_demo_marketplace            # create (or top up) the demo data
    uv run manage.py seed_demo_marketplace --clear    # remove everything this command made

Everything it creates is fictional. People get realistic names and usernames (``amina.rahman``)
and an illustrated avatar (DiceBear "notionists", CC0; a local initials image when offline).
Emails use the reserved ``example.org`` domain, so no real mailbox is ever contacted, and
``--clear`` removes exactly the accounts in the lists below. Reviews come from real completed projects between demo clients and demo
sellers, so seller ratings, service ratings and completed-project counts are computed the normal
way (signals, ``update_rating_and_reviews_count``).

It refuses to run with DEBUG off: made-up reviews must never reach the production site.
"""

import io
import random
import urllib.parse
import urllib.request
from datetime import timedelta

from django.conf import settings
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.cms.models import BlogPost, PortfolioItem, TechTag
from apps.projects.models import Project, ProjectReview
from apps.services.models import Service, ServiceCategory
from apps.users.models import ClientProfile, CustomUser, SellerProfile
from apps.users.services import recompute_rating_for_user

from ._seed_content import CASE_STUDIES, IMAGES, POSTS

PNG_SIGNATURE = bytes([0x89]) + b"PNG"
EMAIL_DOMAIN = "example.org"  # reserved (RFC 2606): never a real mailbox
AVATAR_URL = "https://api.dicebear.com/9.x/notionists/png?size=256&backgroundType=solid&backgroundColor={bg}&seed={seed}"
AVATAR_BACKGROUNDS = ["b6e3f4", "c0aede",
                      "d1d4f9", "ffd5dc", "ffdfbf", "d9f2e6"]

COVERS = ["/images/service-code.png",
          "/images/service-data.png", "/images/service-web.png"]

# ── Specialties: profile copy and the services a seller in it offers ─────────────────────────
# Each service: (title, category, cover index, base price, delivery days, summary, features)
SPECIALTIES = {
    "scraping": {
        "headline": "Web scraping engineer: Scrapy, Playwright and clean CSV/JSON output",
        "bio": "I build scrapers that keep running: rotating proxies, retries, schema checks and alerts when a site changes. Most of my work is price and stock monitoring for retailers, lead lists for agencies and research datasets.",
        "skills": ["Web scraping", "Scrapy", "Playwright", "Python", "Proxies", "PostgreSQL"],
        "services": [
            ("I will build a Python web scraper for any website", "Data & Automation", 1, 60, 3,
             "A scraper for one website that exports clean CSV, JSON or Excel.",
             ["Source code", "CSV / JSON / Excel export", "Pagination handled", "Run instructions"]),
            ("I will scrape ecommerce product data and prices", "Data & Automation", 1, 90, 4,
             "Products, prices, stock and images from online stores, ready for analysis.",
             ["Product details", "Price and stock", "Image URLs", "De-duplicated rows"]),
            ("I will build a scheduled price monitoring scraper", "Data & Automation", 1, 150, 5,
             "Daily price checks across competitors with change alerts by email or Slack.",
             ["Daily schedule", "Change alerts", "History table", "Dashboard-ready output"]),
            ("I will scrape JavaScript-heavy sites with Playwright", "Data & Automation", 0, 120, 4,
             "Login walls, infinite scroll and single-page apps handled with a real browser.",
             ["Headless browser", "Login support", "Infinite scroll", "Screenshots on error"]),
            ("I will build a lead list from directories and maps", "Data & Automation", 1, 70, 3,
             "Business names, phones, websites and categories from public directories.",
             ["Up to 5,000 rows", "Phone and website", "Category filter", "Duplicate removal"]),
            ("I will fix or speed up your existing scraper", "Data & Automation", 0, 50, 2,
             "Broken selectors, blocks and slow runs diagnosed and fixed.",
             ["Code review", "Selector fixes", "Retry logic", "Speed report"]),
        ],
    },
    "django": {
        "headline": "Django and DRF developer for APIs, admin tools and SaaS backends",
        "bio": "Backend developer focused on Django REST Framework. I design data models that survive growth, write tests first, and leave a README your next developer will thank you for.",
        "skills": ["Django", "Django REST Framework", "PostgreSQL", "Celery", "Docker", "Python"],
        "services": [
            ("I will build a REST API with Django REST Framework", "Backend & APIs", 0, 150, 5,
             "A documented REST API with auth, permissions and tests.",
             ["JWT auth", "OpenAPI docs", "Unit tests", "Docker setup"]),
            ("I will fix bugs in your Django project", "Backend & APIs", 0, 40, 2,
             "Errors, slow pages or broken migrations found and fixed.",
             ["Root-cause notes", "Fix with tests", "Migration help", "Code review"]),
            ("I will build a custom Django admin dashboard", "Development", 2, 120, 5,
             "Admin screens your team will actually use: filters, exports and bulk actions.",
             ["Custom filters", "CSV export", "Bulk actions", "Role permissions"]),
            ("I will add Celery background jobs to your Django app", "Backend & APIs", 0, 90, 3,
             "Emails, imports and reports moved off the request cycle.",
             ["Celery + Redis", "Scheduled tasks", "Retries", "Monitoring notes"]),
            ("I will optimize slow Django queries", "Backend & APIs", 0, 80, 3,
             "N+1 queries, missing indexes and heavy views found and fixed.",
             ["Query profiling", "Index plan", "Before/after timings", "Report"]),
        ],
    },
    "fastapi": {
        "headline": "FastAPI developer: async APIs, integrations and microservices",
        "bio": "I build fast, typed APIs with FastAPI and Pydantic, and connect them to the tools you already use: Stripe, HubSpot, Google Sheets, Slack and more.",
        "skills": ["FastAPI", "Pydantic", "Async Python", "PostgreSQL", "Redis", "Docker"],
        "services": [
            ("I will build a FastAPI backend for your app", "Backend & APIs", 0, 140, 5,
             "Async API with typed models, auth and auto-generated docs.",
             ["Typed endpoints", "Auth", "OpenAPI docs", "Tests"]),
            ("I will integrate third-party APIs into your system", "Backend & APIs", 0, 80, 3,
             "Stripe, HubSpot, Sheets, Slack or any REST API connected and synced.",
             ["Webhook handling", "Retries", "Logging", "Docs"]),
            ("I will build a webhook receiver and processor", "Backend & APIs", 0, 70, 3,
             "Verified webhooks queued and processed reliably.",
             ["Signature checks", "Queueing", "Idempotency", "Alerts"]),
            ("I will dockerize and deploy your Python API", "Backend & APIs", 0, 90, 3,
             "Docker, Compose and a VPS deploy with HTTPS.",
             ["Dockerfile", "Compose file", "HTTPS", "Deploy guide"]),
        ],
    },
    "automation": {
        "headline": "Automation developer: bots, scripts and spreadsheet workflows",
        "bio": "I take the repetitive parts of your week and turn them into scripts: reports that build themselves, files that sort themselves and data that syncs between tools.",
        "skills": ["Automation", "Python", "Selenium", "Google Sheets API", "Excel", "Zapier"],
        "services": [
            ("I will automate repetitive tasks with Python", "Data & Automation", 0, 50, 3,
             "A script that does the boring part of your job for you.",
             ["Source code", "Run guide", "Error handling", "One revision"]),
            ("I will automate Excel and Google Sheets reports", "Data & Automation", 2, 60, 3,
             "Reports built from your data automatically, on a schedule.",
             ["Formulas to code", "Charts", "Scheduled runs", "Email delivery"]),
            ("I will build a Selenium bot for web form tasks", "Data & Automation", 0, 70, 4,
             "Form filling, uploads and downloads done by a browser bot.",
             ["Browser bot", "CSV input", "Logs", "Screenshots"]),
            ("I will sync data between your apps", "Data & Automation", 0, 90, 4,
             "Keep CRM, sheets and store data in step without copy and paste.",
             ["Two-way sync", "Conflict rules", "Schedule", "Alerts"]),
            ("I will build a Telegram or Discord bot in Python", "Development", 0, 80, 4,
             "A bot for alerts, commands or community tasks.",
             ["Commands", "Database", "Hosting guide", "Admin tools"]),
        ],
    },
    "data": {
        "headline": "Data analyst and engineer: pandas, ETL and dashboards",
        "bio": "I clean messy data and turn it into answers. ETL pipelines, pandas analysis and dashboards in Streamlit or Metabase, with notebooks you can re-run.",
        "skills": ["pandas", "ETL", "SQL", "Streamlit", "Data cleaning", "Python"],
        "services": [
            ("I will clean and analyze your data with pandas", "Data & Automation", 1, 60, 3,
             "Messy CSVs and spreadsheets cleaned, merged and summarised.",
             ["Cleaned dataset", "Notebook", "Summary charts", "Findings note"]),
            ("I will build an ETL pipeline into PostgreSQL", "Data & Automation", 1, 150, 5,
             "Scheduled extract, transform and load with validation.",
             ["Scheduled jobs", "Validation", "Logging", "Docs"]),
            ("I will build a Streamlit dashboard for your data", "Development", 2, 120, 5,
             "An interactive dashboard your team can open in a browser.",
             ["Filters", "Charts", "CSV upload", "Deploy guide"]),
            ("I will write SQL reports and views", "Data & Automation", 1, 50, 2,
             "Complex questions answered with tidy SQL.",
             ["Views", "Indexes", "Docs", "One revision"]),
        ],
    },
    "shopify": {
        "headline": "Shopify developer: theme fixes, product imports and store automation",
        "bio": "I help small stores run smoother: bulk product imports, theme tweaks, inventory sync with suppliers and the small fixes that pile up.",
        "skills": ["Shopify", "Liquid", "Python", "Product import", "Inventory sync", "JavaScript"],
        "services": [
            ("I will customize your Shopify theme", "Shopify", 2, 80, 4,
             "Sections, layouts and small features added to your theme.",
             ["Theme edits", "Mobile check", "Speed check", "Backup"]),
            ("I will bulk import products into Shopify", "Shopify", 2, 60, 3,
             "Products, variants and images imported from a sheet or supplier.",
             ["Variants", "Images", "SEO fields", "Error report"]),
            ("I will sync supplier inventory with your Shopify store", "Shopify", 1, 140, 5,
             "Stock and prices kept up to date from supplier feeds.",
             ["Feed parsing", "Scheduled sync", "Price rules", "Alerts"]),
            ("I will fix Shopify store issues", "Shopify", 2, 40, 2,
             "Broken sections, layout bugs and app conflicts fixed.",
             ["Diagnosis", "Fix", "Notes", "One revision"]),
        ],
    },
    "fullstack": {
        "headline": "Full-stack developer: Next.js front ends on Python back ends",
        "bio": "I build complete web apps: Next.js and Tailwind on the front, Django or FastAPI on the back, deployed with Docker. Clear milestones and weekly demos.",
        "skills": ["Next.js", "React", "Tailwind CSS", "Django", "FastAPI", "Docker"],
        "services": [
            ("I will build a Next.js landing page", "Development", 2, 120, 4,
             "A fast, responsive landing page with a contact form.",
             ["Responsive", "SEO basics", "Contact form", "Deploy"]),
            ("I will build a full-stack web app MVP", "Development", 2, 400, 14,
             "An MVP with auth, a database and a dashboard.",
             ["Auth", "Database", "Dashboard", "Deploy"]),
            ("I will build an admin dashboard with Next.js", "Development", 2, 200, 7,
             "Tables, charts and forms on top of your API.",
             ["Data tables", "Charts", "Forms", "Auth"]),
            ("I will connect your React front end to a Python API", "Development", 0, 90, 3,
             "Data fetching, auth and error states wired up properly.",
             ["API client", "Auth flow", "Loading states", "Error handling"]),
            ("I will convert your design into a Next.js site", "Development", 2, 180, 6,
             "Figma or image designs turned into a working site.",
             ["Pixel-close build", "Responsive", "Accessibility pass", "Deploy"]),
        ],
    },
    "ml": {
        "headline": "Machine learning engineer: NLP, classification and LLM integrations",
        "bio": "I ship practical ML: text classification, document extraction and LLM features wired into your product, with evaluation numbers you can trust.",
        "skills": ["Machine learning", "scikit-learn", "NLP", "LLM APIs", "Python", "FastAPI"],
        "services": [
            ("I will build a text classification model", "Data & Automation", 1, 150, 6,
             "A trained model with evaluation and an API to call it.",
             ["Training", "Evaluation report", "API endpoint", "Docs"]),
            ("I will extract data from PDFs and documents", "Data & Automation", 1, 90, 4,
             "Tables and fields pulled from PDFs into structured data.",
             ["PDF parsing", "Field mapping", "CSV / JSON", "Accuracy check"]),
            ("I will add an LLM chatbot to your website", "Development", 0, 200, 7,
             "A chatbot that answers from your own content.",
             ["Content indexing", "Chat widget", "Guardrails", "Usage limits"]),
            ("I will build a recommendation engine prototype", "Data & Automation", 1, 180, 7,
             "Product or content recommendations from your data.",
             ["Data prep", "Model", "Offline metrics", "API"]),
        ],
    },
}

FIRST_NAMES = [
    "Amina", "Rafael", "Priya", "Tomasz", "Lena", "Kofi", "Mei", "Daniel", "Sofia", "Arjun",
    "Hana", "Lucas", "Fatima", "Mateo", "Ingrid", "Yusuf", "Chloe", "Kenji", "Nadia", "Oliver",
    "Zara", "Diego", "Elif", "Sam",
]
LAST_NAMES = [
    "Rahman", "Costa", "Nair", "Kowalski", "Fischer", "Mensah", "Lin", "Okafor", "Romero", "Mehta",
    "Sato", "Silva", "Haddad", "Garcia", "Larsen", "Demir", "Martin", "Tanaka", "Karimi", "Byrne",
    "Hussain", "Morales", "Aydin", "Walsh",
]
SELLER_PLACES = [
    ("Asia/Dhaka", "Bangla"), ("Europe/Lisbon",
                               "Portuguese"), ("Asia/Kolkata", "Hindi"),
    ("Europe/Warsaw", "Polish"), ("Europe/Berlin",
                                  "German"), ("Africa/Accra", "Twi"),
    ("Asia/Taipei", "Mandarin"), ("Africa/Lagos",
                                  "Yoruba"), ("Europe/Madrid", "Spanish"),
    ("Asia/Kolkata", "Gujarati"), ("Asia/Tokyo",
                                   "Japanese"), ("America/Sao_Paulo", "Portuguese"),
    ("Asia/Dubai", "Arabic"), ("America/Mexico_City",
                               "Spanish"), ("Europe/Oslo", "Norwegian"),
    ("Europe/Istanbul", "Turkish"), ("Europe/Paris",
                                     "French"), ("Asia/Tokyo", "Japanese"),
    ("Asia/Tehran", "Persian"), ("Europe/Dublin", "Irish"),
]
LEVELS = ["Level 1 Seller", "Level 1 Seller",
          "Level 2 Seller", "Level 2 Seller", "Top Rated"]

CLIENT_FIRST = [
    "Emma", "Liam", "Olivia", "Noah", "Ava", "Ethan", "Mia", "James", "Isabella", "Benjamin",
    "Grace", "Henry", "Ella", "Jack", "Ruby", "Leo", "Alice", "Oscar", "Maya", "Felix",
    "Nora", "Hugo",
]
CLIENT_LAST = [
    "Turner", "Brooks", "Patel", "Nguyen", "Schmidt", "Dubois", "Rossi", "Jensen", "Novak", "Clarke",
    "Kim", "Murphy", "Bauer", "Ahmed", "Evans", "Moreau", "Lopez", "Berg", "Price", "Wright",
    "Young", "Ward",
]
CLIENT_COMPANIES = [
    ("Northwind Outdoor", "Retail", "United States", "Denver", "America/Denver"),
    ("Harbor Analytics", "Consulting", "United Kingdom", "Bristol", "Europe/London"),
    ("Cedar & Co", "E-commerce", "Canada", "Toronto", "America/Toronto"),
    ("Brightline Realty", "Real estate",
     "Australia", "Brisbane", "Australia/Brisbane"),
    ("Lumen Labs", "Software", "Germany", "Hamburg", "Europe/Berlin"),
    ("Pinecrest Supply", "Wholesale", "United States",
     "Portland", "America/Los_Angeles"),
    ("Atlas Travel Group", "Travel", "Spain", "Valencia", "Europe/Madrid"),
    ("Kettle Coffee Roasters", "Food & drink",
     "New Zealand", "Wellington", "Pacific/Auckland"),
    ("Meridian Health", "Healthcare", "Ireland", "Cork", "Europe/Dublin"),
    ("Fjord Furniture", "E-commerce", "Norway", "Bergen", "Europe/Oslo"),
    ("Stackwise", "Software", "Netherlands", "Utrecht", "Europe/Amsterdam"),
    ("Blue Heron Media", "Marketing", "United States", "Austin", "America/Chicago"),
    ("Orchard Learning", "Education", "United Kingdom", "Leeds", "Europe/London"),
    ("Granite Logistics", "Logistics", "Canada", "Calgary", "America/Edmonton"),
    ("Saltmarsh Apparel", "Fashion", "France", "Nantes", "Europe/Paris"),
    ("Quarry Capital", "Finance", "Singapore", "Singapore", "Asia/Singapore"),
    ("Willow Pet Supplies", "E-commerce",
     "United States", "Columbus", "America/New_York"),
    ("Tidewater Events", "Events", "Australia", "Perth", "Australia/Perth"),
    ("Copperleaf Studio", "Design", "Sweden", "Malmo", "Europe/Stockholm"),
    ("Summit Recruiting", "Recruiting",
     "United States", "Seattle", "America/Los_Angeles"),
    ("Riverbend Books", "Publishing", "United Kingdom", "York", "Europe/London"),
    ("Polar Data Co", "Software", "Finland", "Tampere", "Europe/Helsinki"),
]

REVIEW_COMMENTS = [
    "Delivered exactly what we scoped, a day early. The handover notes were clear enough that our intern could run it.",
    "Great communication throughout. Asked the right questions up front, which saved us a round of changes.",
    "Solid work. One small fix needed after delivery and it was turned around the same day.",
    "Clean code and a proper README. We've already booked a second project.",
    "Understood the brief quickly and suggested a simpler approach that cost us less. Recommended.",
    "Good result overall. Timeline slipped by a couple of days but we were kept informed the whole way.",
    "Very responsive and patient with our changing requirements. The final result works well.",
    "Exactly the kind of developer you want: careful, honest about trade-offs and quick to reply.",
    "The output was accurate and well structured. Saved our team hours every week.",
    "Professional from start to finish. Daily updates and a tidy delivery.",
    "Knew the tools well and explained things without jargon. Would hire again.",
    "Fixed an issue two other freelancers couldn't. Fast and thorough.",
]


def username_for(first, last):
    return f"{first}.{last}".lower()


def all_seed_usernames():
    sellers = [username_for(f, l) for f, l in zip(FIRST_NAMES, LAST_NAMES)]
    clients = [username_for(f, l) for f, l in zip(CLIENT_FIRST, CLIENT_LAST)]
    return sellers + clients


def _initials_png(first, last, color):
    """Offline fallback: initials on a coloured square."""
    from PIL import Image, ImageDraw, ImageFont

    img = Image.new("RGB", (256, 256), f"#{color}")
    draw = ImageDraw.Draw(img)
    try:
        font = ImageFont.load_default(size=110)
    except TypeError:  # Pillow < 10.1
        font = ImageFont.load_default()
    text = f"{first[0]}{last[0]}".upper()
    box = draw.textbbox((0, 0), text, font=font)
    draw.text(((256 - box[2] - box[0]) / 2, (256 - box[3] -
              box[1]) / 2), text, fill="#0f172a", font=font)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


TIER_NAMES = {"basic": "Basic", "standard": "Standard", "premium": "Premium"}


def _tiers(base, days):
    out = {}
    for key, mult, extra_days, revisions in (("basic", 1, 0, 1), ("standard", 2, 2, 2), ("premium", 4, 5, 3)):
        out[key] = {
            "name": TIER_NAMES[key],
            "price": int(round(base * mult / 5) * 5),
            "description": {
                "basic": "The core deliverable for a small scope.",
                "standard": "A larger scope with extra polish and documentation.",
                "premium": "The full build with support after delivery.",
            }[key],
            "delivery": f"{days + extra_days} days",
            "revisions": f"{revisions} Revisions",
            "features": [],
        }
    return out


class Command(BaseCommand):
    help = "Seed fictional demo sellers, clients, services and reviews (local development only)."

    def add_arguments(self, parser):
        parser.add_argument("--sellers", type=int, default=20)
        parser.add_argument("--clients", type=int, default=20)
        parser.add_argument("--seed", type=int, default=42,
                            help="Random seed, for repeatable data")
        parser.add_argument("--password", default="",
                            help="Password for every demo user (default: no login)")
        parser.add_argument("--clear", action="store_true",
                            help="Delete the demo data and stop")

    def handle(self, *args, **opts):
        if not settings.DEBUG:
            raise CommandError(
                "Refusing to run with DEBUG off: demo reviews must never reach production.")
        if opts["clear"]:
            self._clear()
            return
        if not 1 <= opts["sellers"] <= len(SELLER_PLACES) or not 1 <= opts["clients"] <= len(CLIENT_COMPANIES):
            raise CommandError(
                f"--sellers 1..{len(SELLER_PLACES)}, --clients 1..{len(CLIENT_COMPANIES)}")

        rng = random.Random(opts["seed"])
        with transaction.atomic():
            categories = self._categories()
            clients = self._clients(rng, opts["clients"], opts["password"])
            sellers = self._sellers(rng, opts["sellers"], opts["password"])
            n_services = n_reviews = n_cases = n_posts = 0
            seen = {}
            for profile, specialty in sellers:
                # Nth seller in this specialty: picks different case studies and posts.
                nth = seen.get(specialty, 0)
                seen[specialty] = nth + 1
                services = self._services(rng, profile, specialty, categories)
                n_services += len(services)
                n_reviews += self._reviews(rng, profile, services, clients)
                n_cases += self._case_studies(rng, profile, specialty, nth, clients)
                n_posts += self._posts(rng, profile, specialty, nth)
            for profile, _ in sellers:
                recompute_rating_for_user(profile.user_id)
        self.stdout.write(self.style.SUCCESS(
            f"Demo data ready: {len(sellers)} public sellers, {len(clients)} clients, "
            f"{n_services} services, {n_reviews} reviews, {n_cases} case studies, {n_posts} posts "
            "(counts are what this run added, except services)."
        ))

    # ── pieces ─────────────────────────────────────────────────────────────────────────────

    def _categories(self):
        names = {svc[1] for spec in SPECIALTIES.values()
                 for svc in spec["services"]}
        return {name: ServiceCategory.objects.get_or_create(name=name)[0] for name in names}

    def _user(self, first, last, password, rng):
        username = username_for(first, last)
        user, created = CustomUser.objects.get_or_create(
            username=username,
            defaults={"email": f"{username}@{EMAIL_DOMAIN}",
                      "first_name": first, "last_name": last},
        )
        if created:
            if password:
                user.set_password(password)
            else:
                user.set_unusable_password()
            user.save()
        if not user.avatar:
            self._avatar(user, first, last, rng)
        return user

    def _avatar(self, user, first, last, rng):
        color = rng.choice(AVATAR_BACKGROUNDS)
        url = AVATAR_URL.format(
            bg=color, seed=urllib.parse.quote(f"{first} {last}"))
        try:
            req = urllib.request.Request(
                url, headers={"User-Agent": "seed-demo-marketplace"})
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = resp.read()
            if not data.startswith(PNG_SIGNATURE):
                raise ValueError("not a PNG")
        except Exception as exc:  # offline or blocked: draw one locally
            self.stderr.write(
                f"Avatar download failed for {user.username} ({exc}); using initials.")
            data = _initials_png(first, last, color)
        user.avatar.save(f"{user.username}.png", ContentFile(data), save=True)

    def _clients(self, rng, count, password):
        out = []
        for i in range(count):
            first, last = CLIENT_FIRST[i], CLIENT_LAST[i]
            company, industry, country, city, tz = CLIENT_COMPANIES[i]
            user = self._user(first, last, password, rng)
            profile = getattr(user, "client_profile",
                              None) or ClientProfile(user=user)
            profile.company_name, profile.industry = company, industry
            profile.country, profile.city, profile.timezone = country, city, tz
            profile.source = "Seed data"
            profile.save()
            out.append(profile)
        return out

    def _sellers(self, rng, count, password):
        specialties = list(SPECIALTIES)
        now = timezone.now()
        out = []
        for i in range(count):
            first, last = FIRST_NAMES[i], LAST_NAMES[i]
            tz, language = SELLER_PLACES[i]
            specialty = specialties[i % len(specialties)]
            spec = SPECIALTIES[specialty]
            user = self._user(first, last, password, rng)
            profile = getattr(user, "seller_profile", None)
            if profile is None:
                profile = SellerProfile(
                    user=user, display_name=f"{first} {last}")
            profile.title_headline = spec["headline"]
            profile.bio = spec["bio"]
            profile.skills = rng.sample(
                spec["skills"], k=rng.randint(4, len(spec["skills"])))
            languages = [{"name": "English", "level": rng.choice(
                ["fluent", "conversational", "native"])}]
            if language != "English":
                languages.append({"name": language, "level": "native"})
            profile.languages = languages
            profile.seller_level = rng.choice(LEVELS)
            profile.hourly_rate = rng.choice([20, 25, 30, 35, 45, 60])
            profile.timezone = tz
            profile.status = "active"
            profile.is_public = True
            profile.hidden_by_staff = False
            profile.save()
            # Spread "member since" over the last two years.
            SellerProfile.objects.filter(pk=profile.pk).update(
                joined_at=now - timedelta(days=rng.randint(60, 730)))
            out.append((profile, specialty))
        return out

    def _services(self, rng, profile, specialty, categories):
        existing = list(Service.objects.filter(seller_profile=profile))
        if existing:
            return existing  # already seeded: keep the same listings
        templates = rng.sample(SPECIALTIES[specialty]["services"], k=min(
            rng.randint(3, 5), len(SPECIALTIES[specialty]["services"])))
        services = []
        for title, category, cover, base, days, summary, features in templates:
            tiers = _tiers(base, days)
            for key, tier in tiers.items():
                n = {"basic": 2, "standard": 3, "premium": 4}[key]
                tier["features"] = features[:n]
            service = Service(
                title=title,
                category=categories[category],
                category_name=category,
                seller_profile=profile,
                cover_image_url=COVERS[cover],
                gallery=[COVERS[cover]],
                delivery_time=f"Up to {days} days",
                description=summary,
                about_service=f"{summary} You get the source code and a short guide to run it yourself.",
                features=features,
                roadmap=[
                    {"step": 1, "title": "Brief",
                        "desc": "We agree the scope and the output format."},
                    {"step": 2, "title": "Build",
                        "desc": "I build it and share progress."},
                    {"step": 3, "title": "Review",
                        "desc": "You test it; I make the agreed changes."},
                    {"step": 4, "title": "Handover",
                        "desc": "Code, docs and a walkthrough."},
                ],
                faqs=[
                    {"q": "Do I get the source code?",
                        "a": "Yes, every package includes the full source code."},
                    {"q": "Can you work with my existing code?",
                        "a": "Yes. Share access and I'll review it before we start."},
                ],
                tiers=tiers,
                is_new=rng.random() < 0.25,
                views_count=rng.randint(20, 900),
                is_published=True,
                approval_status=Service.Approval.APPROVED,
            )
            service.save()
            services.append(service)
        return services

    def _reviews(self, rng, profile, services, clients):
        """3–6 completed, reviewed projects per seller, at least one per service when possible."""
        have = ProjectReview.objects.filter(
            project__assigned_to=profile.user).count()
        target = rng.randint(3, 6)
        if have >= 3:
            return 0
        now = timezone.now()
        order = list(services) + [rng.choice(services)
                                  for _ in range(max(0, target - len(services)))]
        created = 0
        for service in order[: target - have]:
            client = rng.choice(clients)
            tier = rng.choice(list(service.tiers.values()))
            done_at = now - timedelta(days=rng.randint(3, 330))
            project = Project.objects.create(
                client=client,
                assigned_to=profile.user,
                service=service,
                title=f"{service.title.removeprefix('I will ').capitalize()} for {client.company_name}",
                description=f"{tier['name']} package. {service.description}",
                status="completed",
                stage="Complete",
                progress=100,
                value=tier["price"],
                paid_amount=tier["price"],
                completed_at=done_at,
            )
            Project.objects.filter(pk=project.pk).update(
                created_at=done_at - timedelta(days=rng.randint(3, 15)))
            weights = [5, 5, 5, 5, 4] if rng.random() < 0.85 else [5, 4, 4, 3]
            review = ProjectReview.objects.create(
                project=project,
                rating_communication=rng.choice(weights),
                rating_quality=rng.choice(weights),
                rating_timeliness=rng.choice(weights),
                comment=rng.choice(REVIEW_COMMENTS),
                accept_portfolio_image=False,
            )
            ProjectReview.objects.filter(pk=review.pk).update(
                created_at=done_at + timedelta(days=rng.randint(0, 3)))
            created += 1
        for service in services:
            service.update_rating_and_reviews_count()
        return created

    def _case_studies(self, rng, profile, specialty, nth, clients):
        """2–3 published case studies, each for a different (fictional) client company."""
        if PortfolioItem.objects.filter(author=profile.user).exists():
            return 0
        templates = CASE_STUDIES[specialty]
        count = rng.randint(2, len(templates))
        # Rotate so sellers who share a specialty lead with different work.
        order = templates[nth % len(templates):] + templates[: nth % len(templates)]
        companies = rng.sample([c.company_name for c in clients], k=count)
        now = timezone.now()
        for (title, category, image, impact, tech, description, challenge, solution), company in zip(order[:count], companies):
            item = PortfolioItem.objects.create(
                title=title.format(client=company),
                category=category,
                client_name=company,
                author=profile.user,
                description=description,
                challenge=challenge,
                solution=solution,
                content_markdown=(
                    f"## The problem\n\n{challenge}\n\n## What we built\n\n{solution}\n\n"
                    f"## Result\n\n{impact}."
                ),
                cover_image_url=IMAGES[image],
                technologies=tech,
                impact_metric=impact,
                is_published=True,
            )
            PortfolioItem.objects.filter(pk=item.pk).update(created_at=now - timedelta(days=rng.randint(20, 400)))
        return count

    def _posts(self, rng, profile, specialty, nth):
        """1–2 published posts; sellers sharing a specialty get different ones."""
        if BlogPost.objects.filter(author=profile.user).exists():
            return 0
        templates = POSTS[specialty]
        picks = [templates[nth % len(templates)]]
        if nth == 0:
            picks.append(templates[-1])  # the first seller in each specialty writes a second post
        now = timezone.now()
        for title, image, tags, body in picks:
            published_at = now - timedelta(days=rng.randint(5, 300))
            post = BlogPost.objects.create(
                title=title,
                content_markdown=body,
                cover_image_url=IMAGES[image] if image else "",
                author=profile.user,
                published=True,
                published_at=published_at,
                views_count=rng.randint(40, 1800),
                likes_count=rng.randint(0, 60),
            )
            post.tags.set([TechTag.objects.get_or_create(name=name)[0] for name in tags])
            BlogPost.objects.filter(pk=post.pk).update(created_at=published_at)
        return len(picks)

    def _clear(self):
        demo_users = CustomUser.objects.filter(
            username__in=all_seed_usernames(), email__endswith=f"@{EMAIL_DOMAIN}")
        for user in demo_users:
            if user.avatar:
                user.avatar.delete(save=False)
        with transaction.atomic():
            seller_ids = list(demo_users.filter(
                seller_profile__isnull=False).values_list("pk", flat=True))
            services = Service.objects.filter(
                seller_profile__user__in=seller_ids)
            n_services = services.count()
            services.delete()
            # Case studies keep their row on user delete (SET_NULL), so remove them first.
            n_cases = PortfolioItem.objects.filter(author__in=seller_ids).delete()[1].get("cms.PortfolioItem", 0)
            n_posts = BlogPost.objects.filter(author__in=seller_ids).delete()[1].get("cms.BlogPost", 0)
            # Projects cascade from client profiles; reviews cascade from projects.
            n_projects = Project.objects.filter(
                assigned_to__in=seller_ids).count()
            Project.objects.filter(assigned_to__in=seller_ids).delete()
            n_users = demo_users.count()
            demo_users.delete()
        self.stdout.write(self.style.SUCCESS(
            f"Removed {n_users} seed users, {n_services} services, {n_projects} projects, "
            f"{n_cases} case studies and {n_posts} posts."
        ))
