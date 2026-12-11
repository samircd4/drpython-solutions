"""Demo marketplace data: 41 accounts, services, case studies, posts, projects, invoices and chats.

    uv run manage.py seed_demo_data                     # first load (updates accounts if already loaded)
    uv run manage.py seed_demo_data --reset             # wipe demo data and restore the baseline
    uv run manage.py seed_demo_data --reset --scheduled # what the hourly cron runs: no-op unless
                                                        # ENABLE_HOURLY_DEMO_RESET=true
    uv run manage.py seed_demo_data --purge             # remove all demo data (launch day)

Runs with DEBUG on, or in production while ENABLE_DEMO_DATA=true.

Everything is fictional. Accounts carry ``is_demo=True`` and the reset only touches those
accounts and what they own; real users, services and projects are never read or changed. Demo
users are updated in place (never deleted by --reset), so a visitor's session survives the
hourly reset. Images and files live under MEDIA_ROOT/demo/ and are reused between runs.

TODO: Remove before production launch (see docs/15-deployment.md, "Launch: turn demo mode off").
"""

import random
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from apps.billing.models import Invoice, InvoiceItem, Payment
from apps.chat.models import ChatMessage, ChatThread
from apps.cms.models import BlogComment, BlogPost, PortfolioItem, TechTag
from apps.projects.models import ActivityLog, Milestone, Project, ProjectFile, ProjectReview, SellerReview
from apps.services.models import Service, ServiceCategory, UserServiceFavorite
from apps.users.models import ClientProfile, CustomUser, SellerProfile
from apps.users.services import recompute_rating_for_user

from . import _demo_media as media
from ._demo_content import ADMIN, CATALOG, CLIENTS, SELLERS
from ._demo_content.people import DEMO_DOMAIN
from ._demo_content.projects import ACTIVE_STAGES, CHATS, MILESTONES, REVIEWS, SELLER_REVIEWS

SEED = 20261211  # fixed: every reset rebuilds the same baseline

TIER_NAMES = {"basic": "Basic", "standard": "Standard", "premium": "Premium"}
TIER_COPY = {
    "basic": "The core deliverable for a well-defined scope.",
    "standard": "A larger scope with extra polish, tests and documentation.",
    "premium": "The full build, deployment and 30 days of support after delivery.",
}


def tiers_for(base, days, features):
    out = {}
    for key, mult, extra_days, revisions, n in (("basic", 1, 0, 1, 2), ("standard", 2, 3, 2, 3), ("premium", 3.5, 7, 3, 4)):
        out[key] = {
            "name": TIER_NAMES[key],
            "price": int(round(base * mult / 10) * 10),
            "description": TIER_COPY[key],
            "delivery": f"{days + extra_days} days",
            "revisions": f"{revisions} Revisions",
            "features": features[:n],
        }
    return out


def sentence_case(text):
    return text[:1].upper() + text[1:]


def demo_users():
    return CustomUser.objects.filter(is_demo=True)


def all_usernames():
    return [ADMIN["username"]] + [c[0] for c in CLIENTS] + [s[0] for s in SELLERS]


def email_for(username, first, last):
    if username.startswith("demo-"):
        return f"{username}@drpythonsolutions.com"
    return f"{first}.{last}@{DEMO_DOMAIN}".lower()


class Command(BaseCommand):
    help = "Seed (or reset) the demo marketplace data. Demo mode only; see the module docstring."

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true", help="Wipe demo data and restore the baseline")
        parser.add_argument("--scheduled", action="store_true",
                            help="Called by cron: do nothing unless ENABLE_HOURLY_DEMO_RESET=true")
        parser.add_argument("--purge", action="store_true", help="Delete all demo data and accounts, then stop")
        parser.add_argument("--regen-media", action="store_true", help="Redraw covers and re-download avatars")

    # ── entry ──────────────────────────────────────────────────────────────────────────────

    def handle(self, *args, **opts):
        if opts["scheduled"] and not settings.ENABLE_HOURLY_DEMO_RESET:
            self.stdout.write("Hourly demo reset is disabled (ENABLE_HOURLY_DEMO_RESET is off); nothing to do.")
            return
        if not (settings.DEBUG or settings.ENABLE_DEMO_DATA):
            raise CommandError("Demo data is disabled. Set ENABLE_DEMO_DATA=true (or run with DEBUG on).")
        self.force_media = opts["regen_media"]
        self.now = timezone.now()

        if opts["purge"]:
            with transaction.atomic():
                self._wipe_content()
                n = demo_users().count()
                demo_users().delete()
            self.stdout.write(self.style.SUCCESS(f"Removed all demo data and {n} demo accounts."))
            return

        self._check_collisions()
        already = Service.objects.filter(seller_user__is_demo=True).exists()
        if already and not opts["reset"]:
            with transaction.atomic():
                self._accounts()
            self.stdout.write("Demo accounts updated. Content already present; use --reset to restore the baseline.")
            return

        self._prepare_media()  # outside the transaction: may download avatars
        with transaction.atomic():
            if opts["reset"]:
                self._wipe_content()
            self.rng = random.Random(SEED)
            admin, clients, sellers = self._accounts()
            self._content(sellers, clients)
            self._projects(sellers, clients)
            for profile, _ in sellers:
                recompute_rating_for_user(profile.user_id)
        self._report()

    # ── safety ─────────────────────────────────────────────────────────────────────────────

    def _check_collisions(self):
        """Never take over a real account that happens to use a demo username or email."""
        people = [(ADMIN["username"], ADMIN["email"])]
        people += [(c[0], email_for(c[0], c[1], c[2])) for c in CLIENTS]
        people += [(s[0], email_for(s[0], s[1], s[2])) for s in SELLERS]
        q = Q()
        for username, email in people:
            q |= Q(username__iexact=username) | Q(email__iexact=email)
        clash = CustomUser.objects.filter(q, is_demo=False).values_list("username", flat=True)[:5]
        if clash:
            raise CommandError(
                f"Refusing to continue: real (non-demo) accounts use demo usernames or emails: {', '.join(clash)}."
            )

    def _wipe_content(self):
        """Delete everything demo users own. Order matters: several FKs are SET_NULL."""
        ids = list(demo_users().values_list("pk", flat=True))
        ChatThread.objects.filter(Q(client__in=ids) | Q(seller__in=ids)).delete()
        Project.objects.filter(Q(client__user__in=ids) | Q(assigned_to__in=ids)).delete()
        Service.objects.filter(Q(seller_user__in=ids) | Q(seller_profile__user__in=ids)).delete()
        PortfolioItem.objects.filter(author__in=ids).delete()
        BlogComment.objects.filter(author__in=ids).delete()
        BlogPost.objects.filter(author__in=ids).delete()
        UserServiceFavorite.objects.filter(user__in=ids).delete()
        # Demo accounts that are no longer in the lists (renamed in a later version).
        demo_users().exclude(username__in=all_usernames()).delete()

    def _prepare_media(self):
        people = [(ADMIN["username"], ADMIN["first_name"], ADMIN["last_name"])]
        people += [(c[0], c[1], c[2]) for c in CLIENTS] + [(s[0], s[1], s[2]) for s in SELLERS]
        for username, first, last in people:
            media.avatar(username, first, last, force=self.force_media, log=self.stderr.write)

    # ── accounts ───────────────────────────────────────────────────────────────────────────

    def _user(self, username, first, last, *, staff=False):
        user = CustomUser.objects.filter(username=username).first() or CustomUser(username=username)
        user.email = ADMIN["email"] if username == ADMIN["username"] else email_for(username, first, last)
        user.first_name, user.last_name = first, last
        user.is_demo = True
        user.is_active = True
        user.is_staff = staff
        user.is_superuser = False
        user.otp_enabled = user.otp_verified = False
        user.otp_secret = None
        user.set_unusable_password()  # the only way in is POST /auth/demo-login/
        user.avatar.name = media.avatar(username, first, last)
        user.save()
        return user

    def _accounts(self):
        admin = self._user(ADMIN["username"], ADMIN["first_name"], ADMIN["last_name"], staff=True)

        clients = []
        for username, first, last, company, industry, size, country, city, tz, notes in CLIENTS:
            user = self._user(username, first, last)
            profile = ClientProfile.objects.filter(user=user).first() or ClientProfile(user=user)
            profile.company_name, profile.industry, profile.company_size = company, industry, size
            profile.country, profile.city, profile.timezone = country, city, tz
            profile.notes, profile.source, profile.status = notes, "Referral", "active"
            profile.phone = profile.website = ""
            profile.save()
            SellerProfile.objects.filter(user=user).delete()
            CustomUser.objects.filter(pk=user.pk).update(active_role="buyer")
            # Spread "client since" over the last 18 months, like real sign-ups.
            ClientProfile.objects.filter(pk=profile.pk).update(
                joined_at=self.now - timedelta(days=30 + (len(clients) * 53) % 520))
            clients.append(profile)

        sellers = []
        for i, (username, first, last, specialty, headline, bio, skills, level, rate, tz, language) in enumerate(SELLERS):
            user = self._user(username, first, last)
            profile = SellerProfile.objects.filter(user=user).first() or SellerProfile(user=user)
            profile.display_name = f"{first} {last}"
            profile.title_headline, profile.bio, profile.skills = headline, bio, skills
            languages = [{"name": "English", "level": "fluent"}]
            if language and language != "English":
                languages.append({"name": language, "level": "native"})
            profile.languages = languages
            profile.seller_level, profile.hourly_rate, profile.timezone = level, rate, tz
            profile.status, profile.is_public, profile.hidden_by_staff = "active", True, False
            profile.save()
            ClientProfile.objects.filter(user=user).delete()
            CustomUser.objects.filter(pk=user.pk).update(active_role="seller")
            SellerProfile.objects.filter(pk=profile.pk).update(
                joined_at=self.now - timedelta(days=200 + (i * 37) % 600))
            sellers.append((profile, specialty))
        return admin, clients, sellers

    # ── services, case studies, posts ──────────────────────────────────────────────────────

    def _content(self, sellers, clients):
        categories = {}
        taken = {}  # specialty -> indexes already used by the other seller in it
        self.services_by_seller = {}
        for profile, specialty in sellers:
            spec = CATALOG[specialty]
            first_in_specialty = specialty not in taken
            used = taken.setdefault(specialty, {"services": set(), "cases": set(), "posts": set()})

            def pick(kind, low, high):
                pool = [i for i in range(len(spec[kind])) if i not in used[kind]]
                n = min(len(pool), self.rng.randint(low, high))
                chosen = sorted(self.rng.sample(pool, n))
                used[kind].update(chosen)
                return chosen

            # The first seller of a specialty leaves enough listings for the second.
            svc_idx = pick("services", 4, 5 if first_in_specialty and len(spec["services"]) >= 9 else 4)
            category = categories.get(spec["category"])
            if category is None:
                category, _ = ServiceCategory.objects.get_or_create(
                    name=spec["category"], defaults={"category_type": "service"})
                categories[spec["category"]] = category
            self.services_by_seller[profile.pk] = [
                self._service(profile, specialty, spec, category, spec["services"][i], i) for i in svc_idx
            ]
            for i in pick("cases", 3, 4):
                self._case_study(profile, specialty, spec, spec["cases"][i], i)
            for i in pick("posts", 3, 4):
                self._post(profile, specialty, spec, spec["posts"][i], i)

    def _service(self, profile, specialty, spec, category, row, idx):
        title, base, days, summary, features = row
        cover = media.cover("service", f"{specialty}-{idx}", sentence_case(title.removeprefix("I will ")),
                            spec["label"], specialty, force=self.force_media)
        name = profile.display_name.split()[0]
        service = Service(
            title=title,
            category=category,
            category_name=category.name,
            seller_profile=profile,
            delivery_time=f"Up to {days} days",
            description=summary,
            about_service=(
                f"{summary} {name} handles it end to end: a short scoping call, a written plan with "
                f"milestones, a staging demo and a documented handover."
            ),
            long_description="\n".join([
                "## What you get", "", *[f"- {f}" for f in features], "",
                "## How I work", "",
                "1. **Scope call (30 min).** We agree the output, the edge cases and how we'll test it.",
                "2. **Written plan.** Milestones and a fixed price before any work starts.",
                "3. **Staging demo.** You see it working on your data before handover.",
                "4. **Handover.** Source code, README, run book and a recorded walkthrough.",
            ]),
            features=features,
            roadmap=[
                {"step": 1, "title": "Scope", "desc": "A call and a written plan with milestones."},
                {"step": 2, "title": "Build", "desc": "Progress updates in the project chat."},
                {"step": 3, "title": "Staging demo", "desc": "You test it on your own data."},
                {"step": 4, "title": "Handover", "desc": "Code, docs and a recorded walkthrough."},
            ],
            faqs=[
                {"q": "Do I own the code?", "a": "Yes. Every package includes the full source code and the rights to it."},
                {"q": "Can you work with my existing codebase?",
                 "a": "Yes. Share read access and I'll review it before quoting so there are no surprises."},
                {"q": "What do you need from me to start?",
                 "a": "A short brief, access to the systems involved and a contact who can answer questions within a day."},
            ],
            tiers=tiers_for(base, days, features),
            is_new=self.rng.random() < 0.2,
            is_featured=self.rng.random() < 0.15,
            views_count=self.rng.randint(80, 2400),
            is_published=True,
            approval_status=Service.Approval.APPROVED,
            reviewed_at=self.now,
        )
        service.cover_image.name = cover
        service.save()
        Service.objects.filter(pk=service.pk).update(created_at=self.now - timedelta(days=self.rng.randint(30, 420)))
        return service

    def _case_study(self, profile, specialty, spec, row, idx):
        title, client, impact, tech, description, replaced, changed, results = row
        cover = media.cover("case", f"{specialty}-{idx}", title, "Case study", specialty, force=self.force_media)
        item = PortfolioItem(
            title=title,
            category=spec["portfolio_category"],
            client_name=client,
            author=profile.user,
            description=description,
            challenge=replaced,
            solution=changed,
            impact_metric=impact,
            technologies=tech,
            content_markdown="\n".join([
                f"**Client:** {client}  ", f"**Headline result:** {impact}", "",
                "## What it replaced", "", replaced, "",
                "## What changed", "", changed, "",
                "## Results", "", *[f"- {r}" for r in results], "",
                "## Stack", "", ", ".join(tech),
            ]),
            is_published=True,
        )
        item.image.name = cover
        item.save()
        item.tags.set([TechTag.objects.get_or_create(name=t)[0] for t in tech[:4]])
        PortfolioItem.objects.filter(pk=item.pk).update(created_at=self.now - timedelta(days=self.rng.randint(20, 500)))

    def _post(self, profile, specialty, spec, row, idx):
        title, tags, intro, sections = row
        cover = media.cover("post", f"{specialty}-{idx}", title, "Journal", specialty, force=self.force_media)
        body = [intro, ""]
        for heading, text in sections:
            body += [f"## {heading}", "", text, ""]
        body += ["## Key takeaways", "", *[f"- **{h}.**" for h, _ in sections], "",
                 f"*Questions about {spec['label'].lower()}? Message {profile.display_name.split()[0]} "
                 "from the profile page.*"]
        published_at = self.now - timedelta(days=self.rng.randint(3, 365), hours=self.rng.randint(0, 23))
        post = BlogPost(
            title=title,
            content_markdown="\n".join(body),
            author=profile.user,
            published=True,
            published_at=published_at,
            views_count=self.rng.randint(120, 4800),
            likes_count=self.rng.randint(3, 140),
        )
        post.featured_image.name = cover
        post.save()
        post.tags.set([TechTag.objects.get_or_create(name=t)[0] for t in tags])
        BlogPost.objects.filter(pk=post.pk).update(created_at=published_at)

    # ── projects, invoices, reviews, chats ─────────────────────────────────────────────────

    def _projects(self, sellers, clients):
        primary_client = clients[0]
        others = clients[1:]
        for s_idx, (profile, specialty) in enumerate(sellers):
            services = self.services_by_seller[profile.pk]
            count = self.rng.randint(4, 7)
            n_active = max(1, round(count * 0.3))
            plan = ["active"] * n_active + ["completed"] * (count - n_active)
            self.rng.shuffle(plan)
            picks = self.rng.sample(others, k=min(count, len(others)))
            # The primary demo client works with the first four sellers (two active, two done),
            # and the primary demo seller has two projects with them: both dashboards look busy.
            if s_idx < 4:
                picks[0] = primary_client
                plan[0] = "active" if s_idx in (0, 1) else "completed"
            if s_idx == 0:
                picks[1] = primary_client
                plan[1] = "completed"
                plan[2] = "active"
            # Phase 9 states: the primary seller has a paid order to approve, the next one a delivery
            # the primary client is asked to accept.
            if s_idx == 0 and len(plan) > 3:
                plan[3] = "needs_approval"
            if s_idx == 1:
                plan[0] = "delivered"
            for p_idx, (client, status) in enumerate(zip(picks, plan)):
                service = services[p_idx % len(services)]
                self._project(profile, client, service, status)

    def _project(self, seller, client, service, status):
        rng = self.rng
        tier_key = rng.choice(["basic", "standard", "standard", "premium"])
        tier = service.tiers[tier_key]
        price = int(tier["price"])
        days = int(tier["delivery"].split()[0])
        seller_first = seller.display_name.split()[0]
        client_first = client.user.first_name
        ctx = {"seller_first": seller_first, "client_first": client_first, "company": client.company_name,
               "service": service.title, "days": days}

        if status == "completed":
            done_at = self.now - timedelta(days=rng.randint(10, 330))
            start = done_at - timedelta(days=days + rng.randint(2, 10))
        else:
            start = self.now - timedelta(days=rng.randint(4, 18))
            done_at = None
        short = service.title.removeprefix("I will ").rstrip(".")
        project = Project.objects.create(
            client=client,
            assigned_to=seller.user,
            service=service,
            title=f"{short[:1].upper()}{short[1:]} for {client.company_name}"[:255],
            description=(
                f"{tier['name']} package. {service.description}\n\n"
                f"Scope agreed with {client_first} at {client.company_name}: "
                + "; ".join(tier["features"]).lower() + "."
            ),
            status=status,
            stage="Complete" if status == "completed" else "Analysis",
            priority=rng.choice(["Medium", "Medium", "High", "Low"]),
            value=Decimal(price),
            start_date=start.date(),
            deadline=(start + timedelta(days=days + 7)).date(),
            completed_at=done_at,
        )
        Project.objects.filter(pk=project.pk).update(created_at=start)

        # Milestones (progress recalculates on save).
        if status in ("completed", "delivered"):
            done_count = len(MILESTONES)
        elif status == "needs_approval":
            done_count = 0
        else:
            done_count = rng.randint(1, 4)
        for order, label in enumerate(MILESTONES):
            Milestone.objects.create(project=project, label=label, done=order < done_count, order_index=order)
        if status == "active":
            Project.objects.filter(pk=project.pk).update(stage=ACTIVE_STAGES.get(done_count, "Dev"))
        elif status == "delivered":
            Project.objects.filter(pk=project.pk).update(stage="QA")

        self._files(project, status, ctx)
        self._invoices(project, price, status, start, done_at)

        if status == "needs_approval":
            log = [("Project created from the service order", start), ("Order paid: waiting for the seller's approval", start)]
        else:
            log = [("Project created from the service order", start), ("Scope approved by the client", start + timedelta(days=1))]
        if status == "delivered":
            log.append(("Delivered by the seller", self.now - timedelta(days=1)))
        if done_count >= 3:
            log.append(("Staging demo shared with the client", start + timedelta(days=max(2, days // 2))))
        if status == "completed":
            log += [("Final QA passed", done_at - timedelta(days=1)), ("Project marked complete", done_at)]
        for text, when in log:
            when = min(when, self.now - timedelta(hours=3))  # never in the future
            entry = ActivityLog.objects.create(project=project, action_text=text)
            ActivityLog.objects.filter(pk=entry.pk).update(timestamp=when)

        if status == "completed":
            self._reviews(project, seller, client, ctx, done_at)
        else:
            self._chat(project, seller, client, ctx, start)
        return project

    def _files(self, project, status, ctx):
        files = [("scope-document.md", "Scope document.md",
                  f"# Scope document\n\nProject: {project.title}\n\nPrepared by {ctx['seller_first']} for "
                  f"{ctx['client_first']} at {ctx['company']}.\n\n## Deliverables\n\n{project.description}\n")]
        if status == "completed":
            files.append(("handover-notes.md", "Handover notes.md",
                          "# Handover notes\n\n- Source code delivered to your repository\n- README with setup "
                          "and run instructions\n- Run book: alerts, common failures and fixes\n- Recorded "
                          "walkthrough (link in the README)\n"))
        else:
            files.append(("architecture-notes.md", "Architecture notes.md",
                          "# Architecture notes\n\nComponents, data flow and the decisions agreed in the "
                          "scope call. Open questions are listed at the end.\n"))
        for disk_name, display, body in files:
            rel = media.text_file(f"{project.pk.lower()}-{disk_name}", body, force=True)
            pf = ProjectFile(project=project, name=display, size=media.size_label(rel))
            pf.file.name = rel
            pf.save()

    def _invoices(self, project, price, status, start, done_at):
        deposit = price // 2
        balance = price - deposit
        plans = [("Deposit (50%)", deposit, "paid", start + timedelta(days=1))]
        if status == "completed":
            plans.append(("Final payment (50%)", balance, "paid", done_at))
        elif status != "needs_approval":  # an order awaiting approval has only its deposit
            plans.append(("Balance on delivery (50%)", balance, "sent", None))
        for label, dollars, inv_status, paid_at in plans:
            invoice = Invoice(project=project, status="draft", currency="usd",
                              notes="Thank you for your business. Payment terms: 14 days.")
            invoice.ensure_number()
            invoice.save()
            InvoiceItem.objects.create(invoice=invoice, description=f"{label}: {project.title}"[:255],
                                       quantity=1, unit_amount_cents=dollars * 100)
            issued = (paid_at or self.now) - timedelta(days=2)
            invoice.status = inv_status
            invoice.issued_at = issued
            invoice.due_date = (issued + timedelta(days=14)).date()
            invoice.paid_at = paid_at
            invoice.provider = "manual" if inv_status == "paid" else ""
            invoice.save()
            if inv_status == "paid":
                Payment.objects.create(invoice=invoice, amount_cents=dollars * 100, currency="usd",
                                       status="succeeded", provider="manual")

    def _reviews(self, project, seller, client, ctx, done_at):
        rng = self.rng
        weights = [5, 5, 5, 5, 4] if rng.random() < 0.85 else [5, 4, 4, 4, 3]
        review = ProjectReview.objects.create(
            project=project,
            rating_communication=rng.choice(weights),
            rating_quality=rng.choice(weights),
            rating_timeliness=rng.choice(weights),
            comment=rng.choice(REVIEWS).format(**ctx),
            accept_portfolio_image=False,
        )
        ProjectReview.objects.filter(pk=review.pk).update(created_at=done_at + timedelta(days=rng.randint(0, 3)))
        sr = SellerReview.objects.create(
            project=project, seller=seller.user,
            rating_communication=5, rating_requirements=rng.choice([4, 5, 5]), rating_payment=5,
            comment=rng.choice(SELLER_REVIEWS).format(**ctx),
        )
        SellerReview.objects.filter(pk=sr.pk).update(created_at=done_at + timedelta(days=1))
        project.service.update_rating_and_reviews_count()

    def _chat(self, project, seller, client, ctx, start):
        thread, _ = ChatThread.objects.get_or_create(kind="direct", client=client.user, seller=seller.user)
        script = self.rng.choice(CHATS)
        when = max(start, self.now - timedelta(days=6))
        step = (self.now - timedelta(hours=2) - when) / max(1, len(script))
        for i, (who, text) in enumerate(script):
            sender = client.user if who == "client" else seller.user
            last = i == len(script) - 1
            msg = ChatMessage.objects.create(thread=thread, sender=sender, text=text.format(**ctx),
                                             is_read=not (last and who == "seller"))
            ChatMessage.objects.filter(pk=msg.pk).update(created_at=when + step * i)
        ChatThread.objects.filter(pk=thread.pk).update(updated_at=self.now - timedelta(hours=2))

    # ── summary ────────────────────────────────────────────────────────────────────────────

    def _report(self):
        users = demo_users()
        ids = list(users.values_list("pk", flat=True))
        projects = Project.objects.filter(assigned_to__in=ids)
        self.stdout.write(self.style.SUCCESS(
            "Demo data ready: "
            f"{users.count()} accounts ({users.filter(is_staff=True).count()} admin, "
            f"{ClientProfile.objects.filter(user__in=ids).count()} clients, "
            f"{SellerProfile.objects.filter(user__in=ids).count()} sellers); "
            f"{Service.objects.filter(seller_user__in=ids).count()} services, "
            f"{PortfolioItem.objects.filter(author__in=ids).count()} case studies, "
            f"{BlogPost.objects.filter(author__in=ids).count()} posts; "
            f"{projects.count()} projects ({projects.filter(status='active').count()} active, "
            f"{projects.filter(status='completed').count()} completed), "
            f"{ProjectReview.objects.filter(project__in=projects).count()} reviews, "
            f"{Invoice.objects.filter(project__in=projects).count()} invoices, "
            f"{ChatThread.objects.filter(seller__in=ids).count()} chats."
        ))
