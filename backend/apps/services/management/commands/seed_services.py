from django.core.management.base import BaseCommand
from apps.services.models import ServiceCategory, Service, ServiceReview

class Command(BaseCommand):
    help = "Seeds initial services and categories matching the frontend capabilities."

    def handle(self, *args, **options):
        self.stdout.write("Seeding Services data...")

        # Categories
        cat_dev, _ = ServiceCategory.objects.get_or_create(
            name="Development",
            defaults={"description": "High-performance web, frontend, and full-stack software engineering."}
        )
        cat_data, _ = ServiceCategory.objects.get_or_create(
            name="Data & Automation",
            defaults={"description": "Distributed web scraping, data extraction pipelines, and automated bots."}
        )
        cat_backend, _ = ServiceCategory.objects.get_or_create(
            name="Backend & APIs",
            defaults={"description": "Scalable REST/GraphQL APIs, microservices, and database architecture."}
        )

        services_data = [
            {
                "id": "SVC-001",
                "title": "I will build a responsive landing page with Next.js",
                "slug": "responsive-landing-page",
                "category": cat_dev,
                "category_name": "Development",
                "seller_name": "Dr Python",
                "seller_level": "Top Rated",
                "rating": 5.0,
                "reviews_count": 31,
                "cover_image_url": "/images/service-code.png",
                "gallery": [
                    "/images/service-code.png",
                    "https://images.unsplash.com/photo-1461749280684-dccba630e2f6?w=1200&q=80&fit=crop",
                    "https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=1200&q=80&fit=crop"
                ],
                "badges": ["Premium", "Pro", "Level 1"],
                "is_new": False,
                "delivery_time": "Up to 3 days",
                "views_count": 1240,
                "description": "Get a high-performance, SEO-optimized landing page built with the latest Next.js and Tailwind CSS technologies.",
                "long_description": "High-Velocity Next.js Landing Page Engineering with sub-second load times, SEO optimization, and responsive design.",
                "about_service": "This service includes a fully responsive design, custom animations, and a lightning-fast user experience.",
                "features": [
                    "Responsive Layout", "Custom Animations", "SEO Optimization", 
                    "Fast Loading Speed", "Source Code", "Deployment Assistance"
                ],
                "roadmap": [
                    {"step": 1, "title": "Discovery", "desc": "Briefing session to understand your brand and goals."},
                    {"step": 2, "title": "Wireframing", "desc": "Low-fidelity layouts to map out user journey."},
                    {"step": 3, "title": "Development", "desc": "High-performance coding with Next.js & Tailwind."},
                    {"step": 4, "title": "Optimization", "desc": "Speed and SEO audits before final delivery."}
                ],
                "faqs": [
                    {"q": "Is the design unique?", "a": "Yes, every landing page is custom-built from scratch. No templates."},
                    {"q": "Can I manage content later?", "a": "Yes, we can integrate a headless CMS."}
                ],
                "tiers": {
                    "basic": {
                        "name": "Basic Landing",
                        "price": 180,
                        "description": "Single-page responsive design with core sections and contact form.",
                        "delivery": "3 days",
                        "revisions": "2 Revisions",
                        "features": ["1 Page", "Responsive Design", "Contact Form", "Basic SEO"]
                    },
                    "standard": {
                        "name": "Standard Business",
                        "price": 350,
                        "description": "Multi-section landing page with advanced animations, dynamic components, and CMS integration.",
                        "delivery": "5 days",
                        "revisions": "5 Revisions",
                        "features": ["Up to 3 Pages", "Custom Animations", "CMS Integration", "Speed Optimization", "Analytics Setup"]
                    },
                    "premium": {
                        "name": "Full Conversion Suite",
                        "price": 600,
                        "description": "Complete marketing & conversion engine with Stripe payments, A/B test setup, and custom API integrations.",
                        "delivery": "7 days",
                        "revisions": "Unlimited",
                        "features": ["Full Funnel (5+ Pages)", "Stripe Integration", "Custom API Connections", "A/B Testing Setup", "Priority Support"]
                    }
                },
                "is_featured": True,
                "is_published": True,
                "reviews": [
                    {
                        "client_name": "John M.",
                        "text": "Exceptional quality. The animations are so smooth and the code is extremely clean.",
                        "rating": 5,
                        "date_text": "2 days ago",
                        "budget": "$180 - $250",
                        "duration": "3 days"
                    },
                    {
                        "client_name": "Sarah L.",
                        "text": "Fast delivery and great communication. Highly recommended for startups.",
                        "rating": 5,
                        "date_text": "1 week ago",
                        "budget": "$350 - $500",
                        "duration": "5 days"
                    }
                ]
            },
            {
                "id": "SVC-002",
                "title": "I will engineer a high-concurrency Python web scraper",
                "slug": "python-web-scraper",
                "category": cat_data,
                "category_name": "Data & Automation",
                "seller_name": "Dr Python",
                "seller_level": "Top Rated",
                "rating": 5.0,
                "reviews_count": 48,
                "cover_image_url": "/images/service-data.png",
                "gallery": ["/images/service-data.png"],
                "badges": ["Enterprise", "High Velocity"],
                "is_new": False,
                "delivery_time": "Up to 2 days",
                "views_count": 2150,
                "description": "Robust data extraction pipelines capable of bypassing Anti-Bot systems, Cloudflare, and complex CAPTCHAs.",
                "long_description": "Industrial-grade Python web scrapers built with Scrapy, Playwright, and Asyncio.",
                "about_service": "Scale data extraction pipelines reliably with automated proxy rotation and stealth techniques.",
                "features": ["Cloudflare Bypass", "Proxy Rotation", "Async Execution", "PostgreSQL Export"],
                "roadmap": [
                    {"step": 1, "title": "Target Audit", "desc": "Analyzing anti-bot protection & site structure."},
                    {"step": 2, "title": "Scraper Build", "desc": "Developing Playwright/Scrapy pipeline."},
                    {"step": 3, "title": "Delivery", "desc": "Providing clean dataset and runnable script."}
                ],
                "faqs": [
                    {"q": "Can you handle Cloudflare Turnstile?", "a": "Yes, we use stealth browser automation and solver integration."}
                ],
                "tiers": {
                    "basic": {
                        "name": "Single Site Scraper",
                        "price": 150,
                        "description": "Scrape 1 target website into CSV/JSON format.",
                        "delivery": "2 days",
                        "revisions": "2 Revisions",
                        "features": ["1 Target Site", "CSV/JSON Export", "Clean Data Formatting"]
                    },
                    "standard": {
                        "name": "Stealth Automation",
                        "price": 320,
                        "description": "Scraper equipped with proxy rotation and anti-bot bypass capabilities.",
                        "delivery": "4 days",
                        "revisions": "4 Revisions",
                        "features": ["Cloudflare Bypass", "Proxy Integration", "Database Export"]
                    },
                    "premium": {
                        "name": "Enterprise Pipeline",
                        "price": 750,
                        "description": "Distributed scraping system deployed to Docker / AWS with scheduled Cron jobs.",
                        "delivery": "7 days",
                        "revisions": "Unlimited",
                        "features": ["Distributed Infrastructure", "Docker Deployment", "API & Webhook Notifications"]
                    }
                },
                "is_featured": True,
                "is_published": True,
                "reviews": [
                    {
                        "client_name": "Marcus V.",
                        "text": "Bypassed Cloudflare effortlessly and delivered 500k rows of clean data.",
                        "rating": 5,
                        "date_text": "3 days ago",
                        "budget": "$320",
                        "duration": "4 days"
                    }
                ]
            },
            {
                "id": "SVC-003",
                "title": "I will integrate a custom AI Chatbot for your business",
                "slug": "ai-chatbot-integration",
                "category": cat_dev,
                "category_name": "Development",
                "seller_name": "Dr Python",
                "seller_level": "AI Specialist",
                "rating": 5.0,
                "reviews_count": 120,
                "cover_image_url": "/images/service-code.png",
                "gallery": ["/images/service-code.png"],
                "badges": ["AI Powered", "New"],
                "is_new": True,
                "delivery_time": "Up to 5 days",
                "views_count": 4500,
                "description": "Automate your customer support and sales with an intelligent AI chatbot powered by GPT-4.",
                "long_description": "Enterprise-Grade AI Agent Integration with Retrieval-Augmented Generation (RAG).",
                "about_service": "Automate your customer support and sales with custom AI chatbots.",
                "features": ["GPT-4 Integration", "Custom Knowledge Base", "Multilingual Support", "CRM Integration"],
                "roadmap": [
                    {"step": 1, "title": "Data Collection", "desc": "Gathering business documentation."},
                    {"step": 2, "title": "Training", "desc": "Fine-tuning model for specific needs."},
                    {"step": 3, "title": "Deployment", "desc": "Integrating with web widget or messaging apps."}
                ],
                "faqs": [
                    {"q": "Is our data private?", "a": "Yes, data is kept in a private vector store."}
                ],
                "tiers": {
                    "basic": {
                        "name": "Basic Bot",
                        "price": 450,
                        "description": "Simple FAQ bot with standard GPT-4.",
                        "delivery": "3 days",
                        "revisions": "2 Revisions",
                        "features": ["GPT-4o API", "50 FAQ training", "Web Widget"]
                    },
                    "standard": {
                        "name": "Knowledge Bot",
                        "price": 950,
                        "description": "Bot trained on custom business documents.",
                        "delivery": "7 days",
                        "revisions": "5 Revisions",
                        "features": ["Full RAG Setup", "Unlimited Docs", "WhatsApp API"]
                    },
                    "premium": {
                        "name": "Agentic AI",
                        "price": 1800,
                        "description": "Autonomous agent taking automated API actions.",
                        "delivery": "14 days",
                        "revisions": "Unlimited",
                        "features": ["Action Agents", "Live API Ops", "ERP Sync"]
                    }
                },
                "is_featured": True,
                "is_published": True,
                "reviews": [
                    {
                        "client_name": "Alex R.",
                        "text": "The RAG implementation is flawless. Bot knows our business inside out!",
                        "rating": 5,
                        "date_text": "3 days ago",
                        "budget": "$950",
                        "duration": "7 days"
                    }
                ]
            },
            {
                "id": "SVC-004",
                "title": "I will perform a professional security penetration test",
                "slug": "security-penetration-test",
                "category": cat_backend,
                "category_name": "Security",
                "seller_name": "Dr Python",
                "seller_level": "Security Expert",
                "rating": 4.9,
                "reviews_count": 85,
                "cover_image_url": "/images/service-data.png",
                "gallery": ["/images/service-data.png"],
                "badges": ["Certified", "Pro"],
                "is_new": False,
                "delivery_time": "Up to 10 days",
                "views_count": 1100,
                "description": "Identify vulnerabilities in your web application before hackers do with manual & automated pentesting.",
                "long_description": "Offensive Security & Risk Mitigation for web applications and backend infrastructure.",
                "about_service": "Comprehensive vulnerability audit and penetration testing.",
                "features": ["OWASP Top 10 Audit", "API Pentest", "Remediation Report"],
                "roadmap": [
                    {"step": 1, "title": "Reconnaissance", "desc": "Gathering public intelligence on target."},
                    {"step": 2, "title": "Exploitation", "desc": "Manual & automated security scanning."},
                    {"step": 3, "title": "Reporting", "desc": "Comprehensive vulnerability remediation report."}
                ],
                "faqs": [
                    {"q": "Do you provide a re-test?", "a": "Yes, standard and premium tiers include 1 free re-test."}
                ],
                "tiers": {
                    "basic": {
                        "name": "Basic Pentest",
                        "price": 600,
                        "description": "Automated security scan + OWASP Top 10 check.",
                        "delivery": "4 days",
                        "revisions": "1 Revision",
                        "features": ["OWASP Scan", "Summary Report"]
                    },
                    "standard": {
                        "name": "Full App Pentest",
                        "price": 1200,
                        "description": "Deep manual inspection of web application & APIs.",
                        "delivery": "7 days",
                        "revisions": "2 Revisions",
                        "features": ["Manual Testing", "API Security Audit", "Remediation Code Fixes"]
                    },
                    "premium": {
                        "name": "Enterprise Audit",
                        "price": 2500,
                        "description": "Full red-team assessment including infrastructure and cloud configs.",
                        "delivery": "14 days",
                        "revisions": "Unlimited",
                        "features": ["Red Team Attack", "Cloud Audit", "Retest Included", "Executive Briefing"]
                    }
                },
                "is_featured": True,
                "is_published": True,
                "reviews": [
                    {
                        "client_name": "David K.",
                        "text": "Found critical SQLi and auth bypass before product launch. Essential audit!",
                        "rating": 5,
                        "date_text": "5 days ago",
                        "budget": "$1,200",
                        "duration": "7 days"
                    }
                ]
            }
        ]

        for item in services_data:
            reviews_data = item.pop("reviews", [])
            service, created = Service.objects.update_or_create(
                id=item["id"],
                defaults=item
            )
            action = "Created" if created else "Updated"
            self.stdout.write(f"{action} service: {service.title} [{service.id}]")

            for rev in reviews_data:
                ServiceReview.objects.get_or_create(
                    service=service,
                    client_name=rev["client_name"],
                    defaults=rev
                )

        self.stdout.write(self.style.SUCCESS("Successfully seeded Services data!"))
