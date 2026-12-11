"""
Django settings for config project.
Optimized for production deployments, Nginx reverse proxying, and Docker containers.
"""

import os
from datetime import timedelta
from pathlib import Path

import dj_database_url

# ==============================================================================
# 1. PATHS & ENVIRONMENT CONFIGURATION
# ==============================================================================
BASE_DIR = Path(__file__).resolve().parent.parent

# Load environment variables conditionally if python-dotenv is present
try:
    from dotenv import load_dotenv  # type: ignore
    load_dotenv(BASE_DIR.parent / ".env")
    load_dotenv(BASE_DIR / ".env")
except ImportError:
    pass

# ==============================================================================
# 2. SECURITY, CORS, & CSRF CONFIGURATION (CONSOLIDATED ENVIRONMENT BLOCK)
# ==============================================================================
# Never hardcode a real key. Local dev (DJANGO_DEBUG=True) may fall back to an
# obviously-fake key; any non-debug run without DJANGO_SECRET_KEY fails fast.
SECRET_KEY = os.getenv("DJANGO_SECRET_KEY", "")
if not SECRET_KEY:
    if os.getenv("DJANGO_DEBUG", "True").lower() in ("true", "1", "yes"):
        SECRET_KEY = "django-insecure-local-dev-only-not-a-secret"
    else:
        from django.core.exceptions import ImproperlyConfigured
        raise ImproperlyConfigured("DJANGO_SECRET_KEY must be set when DJANGO_DEBUG is False.")

# Strictly enforce False in production environments
DEBUG = os.getenv("DJANGO_DEBUG", "True").lower() in ("true", "1", "yes")

# Used by serializers to build absolute media URLs when no request context is available
BACKEND_BASE_URL = os.getenv(
    "BACKEND_BASE_URL",
    "http://localhost:8000" if DEBUG else "https://api.drpythonsolutions.com"
)

if DEBUG:
    ALLOWED_HOSTS = ["*"]
    
    CORS_ALLOW_ALL_ORIGINS = True
    CORS_ALLOW_CREDENTIALS = True

    CSRF_TRUSTED_ORIGINS = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
        "https://api.drpythonsolutions.com",  # Kept here for easy proxy testing
    ]
else:
    ALLOWED_HOSTS = [
        "api.drpythonsolutions.com",
        "drpythonsolutions.com",
        "localhost",
        "127.0.0.1",
        # Compose network alias: the Next.js server calls the API over the Docker
        # network (API_INTERNAL_URL), e.g. the /admin guard in frontend/proxy.js.
        # Not the service name: Django rejects host names with underscores.
        "drpython-api",
    ]
    
    CORS_ALLOW_ALL_ORIGINS = False
    CORS_ALLOWED_ORIGINS = [
        os.getenv("FRONTEND_BASE_URL", "https://drpythonsolutions.com"),
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]
    CORS_ALLOW_CREDENTIALS = True
    
    CSRF_TRUSTED_ORIGINS = [
        "https://api.drpythonsolutions.com",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]

    # Production Security Headers
    SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
    SECURE_SSL_REDIRECT = os.getenv("SECURE_SSL_REDIRECT", "False").lower() in ("true", "1", "yes")
    SESSION_COOKIE_SECURE = os.getenv("SESSION_COOKIE_SECURE", "False").lower() in ("true", "1", "yes")
    CSRF_COOKIE_SECURE = os.getenv("CSRF_COOKIE_SECURE", "False").lower() in ("true", "1", "yes")
    SECURE_HSTS_SECONDS = int(os.getenv("SECURE_HSTS_SECONDS", "0"))  # 0 for dev/docker without SSL termination
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_HSTS_PRELOAD = True

# ==============================================================================
# 3. APPLICATION DEFINITION
# ==============================================================================
INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    
    # Third-party packages
    "corsheaders",
    "rest_framework",
    "rest_framework_simplejwt",
    "django_filters",
    "drf_spectacular",
    
    # Custom apps
    "apps.users.apps.UsersConfig",
    "apps.leads.apps.LeadsConfig",
    "apps.projects.apps.ProjectsConfig",
    "apps.cms.apps.CmsConfig",
    "apps.billing.apps.BillingConfig",
    "apps.services.apps.ServicesConfig",
    "apps.chat.apps.ChatConfig",
    "apps.notifications.apps.NotificationsConfig",
    "channels",
]

ASGI_APPLICATION = "config.asgi.application"

if DEBUG:
    # Local development — no Redis required
    CHANNEL_LAYERS = {
        "default": {
            "BACKEND": "channels.layers.InMemoryChannelLayer",
        },
    }
else:
    # Production (Docker / VPS) — Redis-backed for multi-process support
    CHANNEL_LAYERS = {
        "default": {
            "BACKEND": "channels_redis.pubsub.RedisPubSubChannelLayer",
            "CONFIG": {
                "hosts": [os.environ.get("REDIS_URL", "redis://redis:6379/1")],
            },
        },
    }

# Cache: throttle counters, chat rate limits and chat presence live here, so with
# more than one worker they must be shared. Redis outside development.
if DEBUG:
    CACHES = {
        "default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"},
    }
else:
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.redis.RedisCache",
            "LOCATION": os.environ.get("REDIS_CACHE_URL", "redis://redis:6379/2"),
        },
    }

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",  # CORS must be placed at the top
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "apps.users.middleware.DemoGuardMiddleware",  # demo accounts: apps/users/demo.py
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"

# ==============================================================================
# 4. DATABASE CONFIGURATION
# ==============================================================================
# PostgreSQL (ADR-0009), picked in this order:
#   1. DATABASE_URL, if set (e.g. a managed Postgres later)
#   2. POSTGRES_HOST + POSTGRES_* (docker-compose.yml sets POSTGRES_HOST=db; the rest is in .env)
#   3. SQLite backend/db.sqlite3 (e.g. `uv run manage.py …` on the host)
# 0 = close connections after each request: the API runs under ASGI (uvicorn), where
# Django advises against persistent connections.
DB_CONN_MAX_AGE = int(os.getenv("DB_CONN_MAX_AGE", "0"))

if os.getenv("DATABASE_URL"):
    DATABASES = {
        "default": dj_database_url.config(conn_max_age=DB_CONN_MAX_AGE, conn_health_checks=True)
    }
elif os.getenv("POSTGRES_HOST"):
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "HOST": os.getenv("POSTGRES_HOST"),
            "PORT": os.getenv("POSTGRES_PORT", "5432"),
            "NAME": os.getenv("POSTGRES_DB", "drpython"),
            "USER": os.getenv("POSTGRES_USER", "drpython"),
            "PASSWORD": os.environ.get("POSTGRES_PASSWORD"),
            "CONN_MAX_AGE": DB_CONN_MAX_AGE,
            "CONN_HEALTH_CHECKS": True,
        }
    }
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
        }
    }

# ==============================================================================
# 5. AUTHENTICATION & PASSWORD VALIDATION
# ==============================================================================
AUTH_USER_MODEL = "users.CustomUser"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
    {"NAME": "apps.users.validators.PasswordCompositionValidator"},
]

# ==============================================================================
# 6. INTERNATIONALIZATION & LOCALIZATION
# ==============================================================================
LANGUAGE_CODE = "en-us"
TIME_ZONE = "UTC"
# The support team's IANA timezone, shown to clients and sellers as the team's local time in chat.
SUPPORT_TIMEZONE = os.getenv("SUPPORT_TIMEZONE", "UTC")
USE_I18N = True
USE_TZ = True

# ==============================================================================
# 7. STATIC AND MEDIA ASSET MANAGEMENT
# ==============================================================================
# Static files configuration for Nginx matching
STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

# Ensure directories exist for asset deployment fallback handling
STATIC_ROOT.mkdir(parents=True, exist_ok=True)

# Media (uploaded assets) setup
MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"
MEDIA_ROOT.mkdir(parents=True, exist_ok=True)

# Chat attachments are private (apps.chat.media). In production Nginx serves them:
# Django answers a signed /chat/files/ link with X-Accel-Redirect to this internal
# location (with Range support for video seeking). Off locally: Django streams them.
CHAT_MEDIA_ACCEL = os.getenv("CHAT_MEDIA_ACCEL", "False").lower() in ("true", "1", "yes")
CHAT_MEDIA_ACCEL_PREFIX = os.getenv("CHAT_MEDIA_ACCEL_PREFIX", "/protected-media/")

# Demo mode (pre-launch showcase). Each flag is off unless set to true; see docs/14-configuration.md.
#   ENABLE_DEMO_DATA          lets `seed_demo_data` run with DEBUG off (production).
#   ENABLE_DEMO_LOGIN         turns on POST /auth/demo-login/ (the 1-click demo buttons).
#   ENABLE_HOURLY_DEMO_RESET  lets the hourly cron (`seed_demo_data --reset --scheduled`) act.
# TODO: Remove before production launch (set all three to false).
ENABLE_DEMO_DATA = os.getenv("ENABLE_DEMO_DATA", "False").lower() in ("true", "1", "yes")
ENABLE_DEMO_LOGIN = os.getenv("ENABLE_DEMO_LOGIN", "False").lower() in ("true", "1", "yes")
ENABLE_HOURLY_DEMO_RESET = os.getenv("ENABLE_HOURLY_DEMO_RESET", "False").lower() in ("true", "1", "yes")

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# ==============================================================================
# 8. DJANGO REST FRAMEWORK & SIMPLEJWT
# ==============================================================================
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "apps.users.authentication.CookieJWTAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": (
        "rest_framework.permissions.IsAuthenticated",
    ),
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "DEFAULT_FILTER_BACKENDS": (
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ),
    # Rates for views that opt in with ScopedRateThrottle (no global throttle).
    # Anonymous requests are counted per client IP, signed-in ones per user.
    "DEFAULT_THROTTLE_RATES": {
        "chat_message": "30/minute",     # chat messages sent over REST, per user
        "chat_upload": "30/hour",        # chat messages with a file, per user
        "auth_login": "10/minute",       # /auth/token/, /auth/google/
        "auth_demo_login": "30/minute",  # /auth/demo-login/ (demo mode only)
        "auth_register": "10/hour",      # /auth/register/
        "username_check": "60/minute",   # /auth/check-username/
        "public_lead": "10/hour",        # POST /public/leads/
        "project_request": "10/hour",    # POST /client/projects/ (a signed-in client's start-project request)
        "blog_comment": "10/hour",       # POST /public/blog/<id>/comments/
        "timezone": "30/hour",           # POST /auth/timezone/
    },
    # Proxies in front of Django that append to X-Forwarded-For (nginx in production).
    # DRF then takes the client IP that the last proxy saw, so a spoofed header can't
    # dodge the throttles. Set DRF_NUM_PROXIES=0 when nothing sits in front of Django.
    "NUM_PROXIES": int(os.getenv("DRF_NUM_PROXIES", "1")),
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=60),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),
    "ROTATE_REFRESH_TOKENS": False,
    "BLACKLIST_AFTER_ROTATION": False,
    "UPDATE_LAST_LOGIN": True,
    "ALGORITHM": "HS256",
    "SIGNING_KEY": SECRET_KEY,
    "VERIFYING_KEY": None,
    "AUDIENCE": None,
    "ISSUER": None,
    "AUTH_HEADER_TYPES": ("Bearer",),
    "AUTH_HEADER_NAME": "HTTP_AUTHORIZATION",
    "USER_ID_FIELD": "id",
    "USER_ID_CLAIM": "user_id",
    "USER_AUTHENTICATION_RULE": "rest_framework_simplejwt.authentication.default_user_authentication_rule",
    "AUTH_TOKEN_CLASSES": ("rest_framework_simplejwt.tokens.AccessToken",),
    "TOKEN_TYPE_CLAIM": "token_type",
}

# ==============================================================================
# 9. DRF SPECTACULAR (OPENAPI) SETTINGS
# ==============================================================================
SPECTACULAR_SETTINGS = {
    "TITLE": "Dr Python Solutions API",
    "DESCRIPTION": (
        "Secure REST API backend for Dr Python Solutions (Dashboard, CRM, Blog, & Portfolio).\n\n"
        "---\n\n"
        "## 🔐 Authentication\n\n"
        "**[→ Click here to sign in](/docs/login/)** — enter your username & password and you will be "
        "redirected back here with all endpoints automatically authorized.\n\n"
        "Alternatively, call `POST /auth/token/` manually, copy the `access` value, "
        "then click the **Authorize 🔒** button at the top-right and paste it as `Bearer <token>`."
    ),
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "COMPONENT_SPLIT_REQUEST": True,
    # ── Server URLs ────────────────────────────────────────────────────────────
    # Use a relative root so Swagger UI always matches the page's own protocol
    # (http:// locally, https:// in production). Without this, drf-spectacular
    # infers the URL from Django's request object which sees http:// behind an
    # SSL-terminating Nginx proxy → browser blocks the mixed-content XHR silently.
    "SERVERS": [
        {"url": "/", "description": "Current server"},
    ],
    # ── Security: simple HTTP Bearer \u2014 Swagger UI shows a plain token-paste dialog.
    # The /docs/login/ page writes the token into localStorage so Swagger UI
    # picks it up automatically on load (persistAuthorization: true below).
    "SECURITY": [{"BearerAuth": []}],
    "SWAGGER_UI_SETTINGS": {
        "persistAuthorization": True,   # reads localStorage["authorized"] on startup
        "deepLinking": True,
        "displayRequestDuration": True,
        "filter": True,
    },
    "COMPONENTS": {
        "securitySchemes": {
            "BearerAuth": {
                "type": "http",
                "scheme": "bearer",
                "bearerFormat": "JWT",
            },
        },
    },
}

# ==============================================================================
# 10. STRIPE GATEWAY CONFIGURATION
# ==============================================================================
STRIPE_SECRET_KEY = os.getenv("STRIPE_SECRET_KEY", "")
STRIPE_WEBHOOK_SECRET = os.getenv("STRIPE_WEBHOOK_SECRET", "")
FRONTEND_BASE_URL = os.getenv("FRONTEND_BASE_URL", "http://localhost:3000")
STRIPE_PAYMENT_METHOD_TYPES = [
    s.strip()
    for s in os.getenv("STRIPE_PAYMENT_METHOD_TYPES", "card").split(",")
    if s.strip()
]

# ==============================================================================
# 11. GOOGLE OAUTH CONFIGURATION
# ==============================================================================
GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID", "")