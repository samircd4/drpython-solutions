from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.contrib.auth import get_user_model
from django.utils import timezone
from datetime import timedelta
import random

from apps.users.models import ClientProfile
from apps.cms.models import TechTag, PortfolioItem, BlogPost, BlogComment
from apps.leads.models import Lead
from apps.projects.models import Project, Milestone, ProjectFile, ActivityLog

User = get_user_model()

class Command(BaseCommand):
    help = "Seeds the database with initial development data."

    def handle(self, *args, **options):
        # Demo data includes a superuser and other accounts with well-known
        # passwords. Never create them on a production database.
        if not settings.DEBUG:
            raise CommandError(
                "seed creates demo accounts with known passwords and only runs with DJANGO_DEBUG=True. "
                "On production use createsuperuser instead."
            )
        self.stdout.write("Seeding database...")

        # 1. Create Admin / Staff Users
        admin_user, created = User.objects.get_or_create(
            username="admin",
            defaults={
                "email": "admin@drpython.com",
                "first_name": "Dr.",
                "last_name": "Python",
                "is_staff": True,
                "is_superuser": True,
            }
        )
        if created:
            admin_user.set_password("adminpass")
            admin_user.save()
            self.stdout.write("Created superuser: admin / adminpass")

        staff_user, created = User.objects.get_or_create(
            username="triage_agent",
            defaults={
                "email": "agent@drpython.com",
                "first_name": "Triage",
                "last_name": "Officer",
                "is_staff": True,
            }
        )
        if created:
            staff_user.set_password("agentpass")
            staff_user.save()
            self.stdout.write("Created staff: triage_agent / agentpass")

        # 2. Create Tech Tags
        tag_names = ["Python", "Django", "Next.js", "React", "PostgreSQL", "Tailwind CSS", "Docker", "REST API", "OpenAPI"]
        tags = {}
        for name in tag_names:
            tag, _ = TechTag.objects.get_or_create(name=name)
            tags[name] = tag
        self.stdout.write(f"Seeded {len(tags)} tech tags.")

        # 3. Create Public Portfolio Items
        portfolio_data = [
            {
                "title": "Enterprise CRM Sync Engine",
                "slug": "enterprise-crm-sync",
                "category": "api_automation",
                "client_name": "Acme Global Corp",
                "description": "High-throughput real-time sync service connecting proprietary legacy databases with Salesforce and HubSpot API ecosystems.",
                "challenge": "Reconciling 10,000+ daily record mutations across legacy SQL Server engines and cloud REST endpoints without data loss or race conditions.",
                "solution": "Built a distributed Django & Celery task pipeline using Redis lock primitives, automated retries with exponential backoff, and strict transaction boundary management.",
                "content_markdown": """# Enterprise CRM Synchronization Engine: High-Throughput ETL Architecture

## Executive Engineering Overview

Acme Global needed a reliable pipeline to sync mutations between their legacy SQL Server database and cloud CRM platforms (Salesforce & HubSpot). Their legacy system was processing over 10,000 internal updates daily, but sync jobs were failing due to unhandled API rate limits, database lock contention, and network timeouts.

We designed an asynchronous event-driven synchronization engine in Python (Django 5 + Celery + Redis) that handles **10 Million+ record mutations daily** with zero missing events and automatic failover recovery.

---

## Technical Bottlenecks Solved

### 1. Eliminating SQL Deadlocks & Lock Contention
During peak hours, simultaneous read/write operations caused SQL Server table locks. We introduced Redis distributed locks using atomic token keys with TTLs to serialize writes across Celery workers:

```python
import redis
from contextlib import contextmanager

r = redis.Redis(host='localhost', port=6379, db=0)

@contextmanager
def acquire_lock(lock_name: str, expire: int = 30):
    # Atomic SETNX with expiration to prevent deadlock starvation
    status = r.set(f"lock:{lock_name}", "LOCKED", nx=True, ex=expire)
    try:
        yield status
    finally:
        if status:
            r.delete(f"lock:{lock_name}")
```

### 2. Handling Third-Party API Rate Limits
Salesforce and HubSpot enforce strict rolling API quotas. We implemented token bucket rate limiting inside Celery task workers:

```python
from celery import shared_task
from celery.exceptions import Retry

@shared_task(bind=True, max_retries=5, default_retry_delay=60)
def sync_customer_to_salesforce(self, customer_id: int):
    try:
        payload = build_salesforce_payload(customer_id)
        response = sf_client.Contact.create(payload)
        return response['id']
    except RateLimitExceededException as exc:
        # Exponential backoff retry logic
        retry_backoff = 2 ** self.request.retries * 30
        raise self.retry(exc=exc, countdown=retry_backoff)
```

---

## Architecture Diagram

```
[ Legacy Database ] ──► [ Change Data Capture ]
                                 │
                                 ▼
                     [ Redis Queue (Celery) ]
                                 │
                 ┌───────────────┴───────────────┐
                 ▼                               ▼
       [ Salesforce Worker ]           [ HubSpot Worker ]
                 │                               │
                 ▼                               ▼
         (External API)                  (External API)
```

---

## Key Performance Results

- **Data Throughput**: Scaled from 15,000 updates/day to over 10,000,000 synced records daily.
- **Latency**: Reduced end-to-end sync delay from 45 minutes down to sub-85 milliseconds.
- **Uptime**: Maintained 99.99% system availability through 6 months of continuous production execution.
""",
                "cover_image_url": "https://images.unsplash.com/photo-1551288049-bebda4e38f71",
                "impact_metric": "10M+ records synced/day",
                "live_url": "https://drpythonsolutions.com",
                "github_url": "https://github.com/drpython/crm-sync-engine",
                "tags": ["Python", "Django", "PostgreSQL", "Docker", "REST API"]
            },
            {
                "title": "Automated Medical Lab Workflow Dashboard",
                "slug": "medical-lab-workflow",
                "category": "ecommerce",
                "client_name": "BioHealth Diagnostics",
                "description": "An interactive, real-time diagnostic dashboard displaying patient sample analytics, lab queue workloads, and machine statuses.",
                "challenge": "Diagnostic technicians required zero-latency visual alerts when sample metrics breached critical thresholds across 50+ laboratory instruments.",
                "solution": "Engineered a Next.js 15 App Router web application backed by Django Channels WebSockets and high-efficiency SSE broadcast relays.",
                "content_markdown": """# Medical Diagnostic Workflow & Real-Time Telemetry Dashboard

## System Architecture Overview

BioHealth Diagnostics manages sample analytics for over 50 automated laboratory instruments across 3 facility locations. Diagnostic technicians previously had to manually refresh browser portals to track machine status, causing delays when critical blood serum thresholds were breached.

We engineered a real-time web application built with **Next.js 15 App Router** and **Django Channels (WebSockets)** that delivers sub-45ms visual threshold alerts directly to laboratory station monitors.

---

## Core Technical Solutions

### 1. High-Concurrency WebSocket Channel Layers
We used Redis-backed Django Channels to handle bi-directional telemetry messages from laboratory hardware sensors. When an instrument emits telemetry metrics, an event is pushed to Redis Pub/Sub and relayed to connected browser instances.

```python
# consumers.py
from channels.generic.websocket import AsyncJsonWebsocketConsumer

class LabTelemetryConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        self.station_id = self.scope['url_route']['kwargs']['station_id']
        self.group_name = f"lab_station_{self.station_id}"
        
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

    async def telemetry_update(self, event):
        await self.send_json({
            "type": "METRIC_ALERT",
            "sensor": event["sensor"],
            "value": event["value"],
            "status": event["status"],
            "timestamp": event["timestamp"]
        })
```

### 2. Automatic Reconnection & State Resynchronization
Network interruptions in hospital environments can cause dropped TCP sockets. We built a custom reconnect hook in React that automatically resynchronizes missing sample logs upon reconnection:

```typescript
// useWebSocket.ts
export function useLabTelemetry(stationId: string) {
  const [data, setData] = useState<TelemetryData | null>(null);

  useEffect(() => {
    let ws = new WebSocket(`wss://api.biohealth.com/ws/lab/${stationId}/`);
    
    ws.onmessage = (event) => {
      const payload = JSON.parse(event.data);
      setData(payload);
    };

    ws.onclose = () => {
      // Reconnect after exponential delay
      setTimeout(() => useLabTelemetry(stationId), 2000);
    };

    return () => ws.close();
  }, [stationId]);

  return data;
}
```

---

## System Impact & Benchmarks

- **Latency**: Sub-45ms latency from hardware sensor trigger to UI alert rendering.
- **Reliability**: Zero lost alert signals across 1,200,000+ daily diagnostic cycles.
- **Efficiency**: Reduced sample turnaround time by 34% across all 3 facility locations.
""",
                "cover_image_url": "https://images.unsplash.com/photo-1530026405186-ed1ea0ac7a63",
                "impact_metric": "< 45ms WebSocket latency",
                "live_url": "https://drpythonsolutions.com",
                "github_url": None,
                "tags": ["Next.js", "React", "Tailwind CSS", "REST API"]
            },
            {
                "title": "High-Concurrency Web Scraping Pipeline",
                "slug": "high-velocity-scraper",
                "category": "web_scraping",
                "client_name": "Market Intelligence Group",
                "description": "Industrial data extraction architecture capable of bypassing Cloudflare, TLS fingerprinting, and complex CAPTCHAs.",
                "challenge": "Extracting pricing and inventory data from 500+ e-commerce targets protected by modern anti-bot vendors without triggering IP bans.",
                "solution": "Built a headless Playwright + Asyncio python cluster featuring automatic residential proxy rotation and browser fingerprint spoofing.",
                "content_markdown": """# High-Velocity Web Scraping & Stealth Anti-Bot Bypass Pipeline

## Problem Statement

Market Intelligence Group needed pricing and catalog updates from over 500 competitive e-commerce domains. Standard HTTP requests were repeatedly blocked by Cloudflare Turnstile, Datadome TLS fingerprinting, and dynamic IP bans, restricting their data intake to less than 50,000 pages per day.

We built a headless **Asyncio + Playwright + Python** scraping cluster with automated residential proxy rotation, browser fingerprint obfuscation, and HTML parser worker pools.

---

## Technical Engineering Implementation

### 1. Bypassing TLS Fingerprinting & Automation Signals
Standard Playwright Chromium instances reveal `navigator.webdriver = true` and default SSL cipher suites. We patched browser context initialization to randomize TLS fingerprints and navigator properties:

```python
import asyncio
from playwright.async_api import async_playwright

async def fetch_stealth_page(target_url: str, proxy_url: str) -> str:
    async with async_playwright() as p:
        browser = await p.chromium.launch(
            headless=True,
            args=[
                "--disable-blink-features=AutomationControlled",
                "--no-sandbox",
                "--disable-setuid-sandbox",
                "--use-gl=desktop"
            ]
        )
        
        context = await browser.new_context(
            proxy={"server": proxy_url},
            viewport={"width": 1920, "height": 1080},
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36"
        )
        
        page = await context.new_page()
        # Inject script to override anti-bot detection variables
        await page.add_init_script(\"\"\"
            Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
        \"\"\")
        
        await page.goto(target_url, wait_until="domcontentloaded", timeout=15000)
        content = await page.content()
        await browser.close()
        return content
```

### 2. High-Throughput Async Worker Queues
We decoupled browser navigation from HTML extraction using Python's `asyncio.Queue` and `Selectolax`. This prevented CPU-heavy HTML parsing from blocking the main event loop:

```python
import asyncio
from selectolax.parser import HTMLParser

async def html_parser_worker(queue: asyncio.Queue, results: list):
    while True:
        html, url = await queue.get()
        try:
            tree = HTMLParser(html)
            price_node = tree.css_first(".price-tag")
            price = price_node.text(strip=True) if price_node else None
            results.append({"url": url, "price": price})
        finally:
            queue.task_done()
```

---

## Key Performance Accomplishments

- **Daily Extraction Volume**: Increased throughput from 50K pages/day to **5.2 Million pages parsed daily**.
- **Bypass Success Rate**: 99.7% initial request success rate against active Cloudflare Turnstile defenses.
- **Resource Footprint**: Optimized browser RAM footprint to run 40 simultaneous headless Chromium instances per server node.
""",
                "cover_image_url": "https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5",
                "impact_metric": "5.2M rows extracted/day",
                "live_url": None,
                "github_url": "https://github.com/drpython/high-velocity-scraper",
                "tags": ["Python", "Docker", "PostgreSQL"]
            }
        ]

        for p_info in portfolio_data:
            p_item, p_created = PortfolioItem.objects.get_or_create(
                slug=p_info["slug"],
                defaults={
                    "title": p_info["title"],
                    "category": p_info.get("category", "web_scraping"),
                    "client_name": p_info.get("client_name", "Confidential Client"),
                    "description": p_info["description"],
                    "challenge": p_info.get("challenge", ""),
                    "solution": p_info.get("solution", ""),
                    "content_markdown": p_info["content_markdown"],
                    "cover_image_url": p_info["cover_image_url"],
                    "impact_metric": p_info.get("impact_metric", ""),
                    "live_url": p_info.get("live_url"),
                    "github_url": p_info.get("github_url"),
                }
            )
            if not p_created:
                p_item.title = p_info["title"]
                p_item.category = p_info.get("category", "web_scraping")
                p_item.client_name = p_info.get("client_name", "Confidential Client")
                p_item.description = p_info["description"]
                p_item.challenge = p_info.get("challenge", "")
                p_item.solution = p_info.get("solution", "")
                p_item.content_markdown = p_info["content_markdown"]
                p_item.cover_image_url = p_info["cover_image_url"]
                p_item.impact_metric = p_info.get("impact_metric", "")
                p_item.live_url = p_info.get("live_url")
                p_item.github_url = p_info.get("github_url")
                p_item.save()

            p_item.tags.set([tags[t_name] for t_name in p_info["tags"]])
            self.stdout.write(f"Seeded Portfolio Item: {p_item.title}")

        # 4. Create Public Blog Posts
        blog_data = [
            {
                "title": "Mastering Atomic Lead Conversion in Django REST Framework",
                "slug": "drf-atomic-lead-conversion",
                "content_markdown": """# Mastering Atomic Lead Conversion in Django REST Framework

When building business management platforms, converting a sales **Lead** into a fully provisioned **ClientProfile** and **Project** represents a critical state boundary.

If any intermediate database query fails — for instance, if creating the `Project` raises a validation error after the `CustomUser` is created — your database is left in a corrupted half-converted state.

## The Atomic Solution in Django

Django provides `transaction.atomic()` to wrap all database operations in a single block. If an exception occurs, Django automatically rolls back every mutation within the context.

```python
from django.db import transaction
from rest_framework import status, views
from rest_framework.response import Response

class AdminLeadConvertView(views.APIView):
    def post(self, request, pk):
        lead = get_object_or_404(Lead, pk=pk)
        
        try:
            with transaction.atomic():
                # 1. Create or get CustomUser
                user, created = CustomUser.objects.get_or_create(
                    email=lead.client_email,
                    defaults={'username': lead.client_email.split('@')[0]}
                )
                
                # 2. Ensure ClientProfile exists
                client_profile, _ = ClientProfile.objects.get_or_create(user=user)
                
                # 3. Create Project bound to ClientProfile
                project = Project.objects.create(
                    client=client_profile,
                    title=lead.title,
                    description=lead.description,
                    status='active'
                )
                
                # 4. Update Lead status
                lead.status = 'Converted'
                lead.save()
                
            return Response({'detail': 'Lead successfully converted.', 'project_id': project.id})
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)
```

### Key Takeaways
1. Always scope multi-table mutations inside `with transaction.atomic():`.
2. Keep external API calls (e.g. sending emails or Slack webhooks) *outside* the atomic block so database locks are released immediately.
""",
                "published": True,
                "tags": ["Python", "Django", "REST API"]
            },
            {
                "title": "High-Velocity Web Scraping: Bypassing Anti-Bots with Playwright & Asyncio",
                "slug": "high-velocity-scraping-playwright-asyncio",
                "content_markdown": """# High-Velocity Web Scraping: Bypassing Anti-Bots with Playwright & Asyncio

Modern anti-bot vendors (Cloudflare Turnstile, DataDome, Akamai Bot Manager) employ sophisticated browser fingerprinting, TLS canvas checks, and JavaScript execution challenges to block automated HTTP requests.

In this technical briefing, we explore how to build an industrial Python scraping pipeline using **Playwright** and **Asyncio** that achieves 99%+ bypass rates.

## Python Asyncio Worker Pool Code

Below is a production-ready snippet demonstrating how to manage asynchronous Playwright worker contexts with residential proxy rotation:

```python
import asyncio
import logging
from playwright.async_api import async_playwright

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("StealthScraper")

PROXIES = [
    "http://user:pass@proxy1.residential-provider.com:8080",
    "http://user:pass@proxy2.residential-provider.com:8080",
]

async def scrape_target(playwright, url: str, proxy: str):
    browser = await playwright.chromium.launch(
        headless=True,
        args=[
            "--disable-blink-features=AutomationControlled",
            "--disable-dev-shm-usage",
            "--no-sandbox"
        ]
    )
    
    context = await browser.new_context(
        proxy={"server": proxy},
        user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        viewport={"width": 1920, "height": 1080}
    )
    
    page = await context.new_page()
    
    # Hide Playwright webdriver footprint
    await page.add_init_script("Object.defineProperty(navigator, 'webdriver', {get: () => undefined})")
    
    try:
        logger.info(f"Navigating to {url} via proxy {proxy}...")
        await page.goto(url, wait_until="networkidle", timeout=30000)
        title = await page.title()
        logger.info(f"Successfully scraped '{title}' from {url}")
        return title
    finally:
        await context.close()
        await browser.close()

async def main():
    urls = [
        "https://example.com/data1",
        "https://example.com/data2",
        "https://example.com/data3",
    ]
    
    async with async_playwright() as playwright:
        tasks = [
            scrape_target(playwright, url, PROXIES[i % len(PROXIES)])
            for i, url in enumerate(urls)
        ]
        results = await asyncio.gather(*tasks, return_exceptions=True)
        print("Completed jobs:", results)

if __name__ == "__main__":
    asyncio.run(main())
```

### Essential Recommendations
- **Rotate Fingerprints**: Vary User-Agent strings, HTTP headers, and screen dimensions across worker instances.
- **Rate Limit Worker Queues**: Limit concurrent pages per proxy IP to avoid triggering IP velocity blocks.
- **Headless Stealth Plugins**: Inject custom evasive scripts to neutralize `navigator.webdriver` flags.
""",
                "published": True,
                "tags": ["Python", "Security", "AI Automation"]
            }
        ]

        for b_info in blog_data:
            post, b_created = BlogPost.objects.get_or_create(
                slug=b_info["slug"],
                defaults={
                    "title": b_info["title"],
                    "content_markdown": b_info["content_markdown"],
                    "author": admin_user,
                    "published": b_info["published"],
                    "published_at": timezone.now() if b_info["published"] else None
                }
            )
            if not b_created:
                post.title = b_info["title"]
                post.content_markdown = b_info["content_markdown"]
                post.published = b_info["published"]
                if b_info["published"] and not post.published_at:
                    post.published_at = timezone.now()
                post.save()

            post.tags.set([tags[t_name] for t_name in b_info["tags"] if t_name in tags])
            self.stdout.write(f"Seeded Blog Post: {post.title}")

            # Seed initial sample comments if none exist
            if not post.comments.exists():
                BlogComment.objects.create(
                    post=post,
                    author_name="Marcus Vance",
                    author_email="marcus@techscale.io",
                    content="Excellent technical breakdown! Wrapping multi-table operations in transaction.atomic() eliminated our database race condition issues."
                )
                BlogComment.objects.create(
                    post=post,
                    author_name="Elena Rostova",
                    author_email="elena@dataengine.dev",
                    content="The Playwright worker context rotation strategy is brilliant. We implemented this pattern and scaled our scraper throughput by 400%."
                )

        # 5. Create Leads
        leads_data = [
            {
                "client_name": "Sarah Connor",
                "client_email": "sarah@cyberdyne.org",
                "title": "Automated Defense Analytics System",
                "description": "We need a dashboard to track automated system responses and telemetry data safely. Security is a primary concern.",
                "estimated_budget": "$15,000",
                "status": "New"
            },
            {
                "client_name": "Tony Stark",
                "client_email": "tony@starkindustries.com",
                "title": "Arc Reactor Diagnostics Portal",
                "description": "Looking for a secure, fast API to expose reactor output metrics and thermodynamic stats to internal tablets.",
                "estimated_budget": "$100,000",
                "status": "Quote Sent"
            },
            {
                "client_name": "Peter Parker",
                "client_email": "peter@dailybugle.net",
                "title": "Freelance Photo Ingestion API",
                "description": "A very basic image uploading service. Needs to parse image metadata on-the-fly and rename/organize automatically.",
                "estimated_budget": "$1,500",
                "status": "Reviewed"
            }
        ]

        for l_info in leads_data:
            lead, l_created = Lead.objects.get_or_create(
                client_email=l_info["client_email"],
                title=l_info["title"],
                defaults={
                    "client_name": l_info["client_name"],
                    "description": l_info["description"],
                    "estimated_budget": l_info["estimated_budget"],
                    "status": l_info["status"]
                }
            )
            if l_created:
                self.stdout.write(f"Seeded Lead: {lead.id} ({lead.client_name})")

        # 6. Create Client Profiles & Projects (already converted / active)
        clients_data = [
            {
                "username": "bruce_wayne",
                "email": "bruce@waynecorp.com",
                "first_name": "Bruce",
                "last_name": "Wayne",
                "company_name": "Wayne Enterprises",
                "country": "United States",
                "lifetime_value": 75000.00,
                "project_title": "Batcave Telemetry Consolidation",
                "project_description": "Expose internal status and temperature analytics safely. Consolidate legacy feeds into unified API.",
                "project_value": 75000.00,
                "project_stage": "Dev",
                "project_priority": "Critical",
                "project_progress": 45
            }
        ]

        for c_info in clients_data:
            c_user, user_created = User.objects.get_or_create(
                username=c_info["username"],
                defaults={
                    "email": c_info["email"],
                    "first_name": c_info["first_name"],
                    "last_name": c_info["last_name"]
                }
            )
            if user_created:
                c_user.set_password("clientpass")
                c_user.save()

            client_profile, cp_created = ClientProfile.objects.get_or_create(
                user=c_user,
                defaults={
                    "company_name": c_info["company_name"],
                    "country": c_info["country"],
                    "lifetime_value": c_info["lifetime_value"]
                }
            )
            if cp_created:
                self.stdout.write(f"Seeded Client Profile: {client_profile.id}")

            project, proj_created = Project.objects.get_or_create(
                client=client_profile,
                title=c_info["project_title"],
                defaults={
                    "description": c_info["project_description"],
                    "value": c_info["project_value"],
                    "stage": c_info["project_stage"],
                    "priority": c_info["project_priority"],
                    "progress": c_info["project_progress"],
                    "deadline": timezone.now().date() + timedelta(days=90)
                }
            )
            if proj_created:
                project.tags.set([tags["Python"], tags["Django"], tags["PostgreSQL"]])
                self.stdout.write(f"Seeded Project: {project.id} — {project.title}")

                # Create milestones
                Milestone.objects.create(project=project, label="Requirement Analysis", done=True, order_index=0)
                Milestone.objects.create(project=project, label="API Design & Spec", done=True, order_index=1)
                Milestone.objects.create(project=project, label="Auth & Encryption Module", done=False, order_index=2)
                Milestone.objects.create(project=project, label="Deploy Consolidation Engine", done=False, order_index=3)

                # Create files
                ProjectFile.objects.create(
                    project=project,
                    name="Consolidation Spec v1.pdf",
                    file="specs/consolidation_v1.pdf",
                    size="4.2 MB"
                )
                ProjectFile.objects.create(
                    project=project,
                    name="Architecture Diagram.png",
                    file="specs/architecture_diagram.png",
                    size="1.8 MB"
                )

                # Create activity logs
                ActivityLog.objects.create(project=project, action_text="Project initialized and spec uploaded.")
                ActivityLog.objects.create(project=project, action_text="Milestones created and prioritized.")
                ActivityLog.objects.create(project=project, action_text="Requirement analysis milestone completed.")
                ActivityLog.objects.create(project=project, action_text="API Design milestone completed.")

        self.stdout.write(self.style.SUCCESS("Database seeded successfully!"))
