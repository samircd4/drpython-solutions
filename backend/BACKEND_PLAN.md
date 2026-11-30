# Django REST Framework (DRF) Backend Plan

This document details the architectural plan, database schema, API design, and security model for the **Dr. Python Solutions** backend system. The backend will expose a secure REST API for both the customer-facing site (`/dashboard`, `/portfolio`, `/blog`, `/start-project`) and the administrator command center (`/admin`).

---

## 1. System Architecture Overview

The system uses a decoupled architecture:
- **Frontend**: Next.js App Router (Client-side fetches using React Query + SSR rendering where applicable).
- **Backend**: Django REST Framework (DRF) serving JSON payloads.
- **Database**: PostgreSQL (Production) / SQLite (Local Development).
- **Auth**: Token-based security using **SimpleJWT (JSON Web Tokens)**.

```mermaid
graph TD
    UserClient[Next.js Client Site] -->|JWT Auth / Client APIs| DRF[Django REST Framework]
    AdminDash[Next.js Admin Dashboard] -->|JWT Auth / Admin APIs| DRF
    DRF -->|ORM Queries| DB[(PostgreSQL Database)]
    DRF -->|File Uploads| CloudStorage[AWS S3 / Cloud Storage]
```

---

## 2. Database Schema Design

The schema divides the system into three main domains: **Identity/CRM**, **Project/Lead Tracking**, and **Content Management (CMS)**.

```mermaid
erDiagram
    USER ||--o| CLIENT_PROFILE : "has"
    CLIENT_PROFILE ||--o{ PROJECT : "orders"
    PROJECT ||--|{ MILESTONE : "contains"
    PROJECT ||--o{ PROJECT_FILE : "attaches"
    PROJECT ||--o{ ACTIVITY_LOG : "records"
    
    LEAD ||--o| PROJECT : "converts_to"
    
    USER ||--o{ JOURNAL_POST : "authors"
    JOURNAL_POST }o--o{ TECH_TAG : "tagged_with"
    PORTFOLIO_ITEM }o--o{ TECH_TAG : "tagged_with"
    PROJECT }o--o{ TECH_TAG : "built_with"
    
    USER {
        int id PK
        string username
        string email
        string first_name
        string last_name
        boolean is_staff
        boolean is_active
    }
    
    CLIENT_PROFILE {
        int id PK
        int user_id FK
        string company_name
        string country
        decimal lifetime_value
        datetime joined_at
    }

    LEAD {
        int id PK
        string client_name
        string client_email
        string title
        string description
        string estimated_budget
        string status "New, Reviewed, Contacted, Converted, Declined"
        datetime created_at
    }

    PROJECT {
        int id PK
        string project_id UK "MSN-XXXX unique identifier"
        int client_id FK
        string title
        string description
        decimal value
        date deadline
        int progress "0 to 100"
        string stage "Analysis, Dev, QA, Deployment, Active, Complete"
        string priority "Low, Medium, High, Critical"
        datetime created_at
    }

    MILESTONE {
        int id PK
        int project_id FK
        string label
        boolean done
        int order_index
    }

    PROJECT_FILE {
        int id PK
        int project_id FK
        string name
        string file_url
        string size
        datetime uploaded_at
    }

    ACTIVITY_LOG {
        int id PK
        int project_id FK
        string action_text
        datetime timestamp
    }

    TECH_TAG {
        int id PK
        string name UK "e.g., Python, Django, Next.js"
    }

    PORTFOLIO_ITEM {
        int id PK
        string title
        string slug UK
        string description
        string content_markdown
        string cover_image_url
        datetime created_at
    }

    JOURNAL_POST {
        int id PK
        string title
        string slug UK
        string content_markdown
        int author_id FK
        boolean published
        datetime published_at
    }
```

---

## 3. Core Django Applications

We will organize the code into four clean apps to maintain modularity:

- **`apps.users`**: Manages custom user models, client profiles, and authentication logs.
- **`apps.leads`**: Manages the incoming "Mission Briefings" and triage states.
- **`apps.projects`**: Core system handling projects, milestone completions, activity logging, and deliverable file uploads.
- **`apps.cms`**: Journal blog posts, Portfolio case studies, and reusable tech tags.

---

## 4. API Endpoints Plan

### Authentication Endpoints (`/api/auth/`)
- `POST /api/auth/token/` - Obtain JWT Token Pair (Access & Refresh tokens).
- `POST /api/auth/token/refresh/` - Refresh Access Token.
- `GET /api/auth/me/` - Retrieve authenticated user info and permissions.

### Admin-Only Endpoints (`/api/admin/`)
*All require `is_staff=True` permission validation.*

- **Dashboard Statistics**:
  - `GET /api/admin/stats/` - Aggregated stats (MRR, active projects, leads count, clients).
  - `GET /api/admin/activity/` - Global activity log feed.

- **Leads management**:
  - `GET /api/admin/leads/` - List all leads (Mission Briefings).
  - `GET /api/admin/leads/<id>/` - Retrieve lead details.
  - `PATCH /api/admin/leads/<id>/` - Update lead status or details.
  - `POST /api/admin/leads/<id>/convert/` - Convert lead into a Project.

- **Projects management**:
  - `GET/POST /api/admin/projects/` - List or create project items.
  - `GET/PATCH/DELETE /api/admin/projects/<id>/` - Read, edit details, or remove a project.
  - `POST /api/admin/projects/<id>/milestones/` - Add a project milestone.
  - `PATCH /api/admin/projects/<id>/milestones/<ms_id>/` - Set milestone status (`done=True/False`).
  - `POST /api/admin/projects/<id>/files/` - Upload technical deliverables.

- **Clients management**:
  - `GET/POST /api/admin/clients/` - View directory of CRM records.
  - `GET/PATCH /api/admin/clients/<id>/` - View client statistics and details.

### Client-Facing Endpoints (`/api/client/`)
*Filtered by user relationship. Clients can only see their own projects.*

- `GET /api/client/projects/` - List active projects for current user.
- `GET /api/client/projects/<id>/` - Detailed project stage, milestones, and shared files.
- `GET /api/client/projects/<id>/files/<file_id>/` - Download authorized deliverable link.

### Public Endpoints (`/api/public/`)
*Open endpoints for general website traffic.*

- `POST /api/public/leads/` - Submit a new "Mission Briefing" form.
- `GET /api/public/portfolio/` - Retrieve published case studies.
- `GET /api/public/portfolio/<slug>/` - Individual case study details.
- `GET /api/public/journal/` - Retrieve published engineering blog posts.
- `GET /api/public/journal/<slug>/` - Blog post details.

---

## 5. Security & Authentication Flow

1. **Authentication Mechanism**: JWT authentication via `djangorestframework-simplejwt`.
2. **Access Flow**:
   - Client sends username and password to `/api/auth/token/`.
   - Backend validates and returns access (15 min expiry) & refresh (1 day expiry) tokens.
   - Next.js client stores the tokens securely (preferably inside `HttpOnly` cookies to mitigate XSS risks).
   - Subsequent calls pass the JWT token in the `Authorization: Bearer <token>` header.
3. **Authorization Check**:
   - Staff-level paths strictly validate using custom permission class `IsAdminUserOrReadOnly` or standard `permissions.IsAdminUser`.

---

## 6. Directory Structure

```text
backend/
│
├── config/                  # Core Django configuration
│   ├── __init__.py
│   ├── settings.py          # CORS policies, JWT, DB settings
│   ├── urls.py              # Main URL routing routing to api/ v1
│   └── wsgi.py / asgi.py
│
├── apps/                    # Custom application modules
│   ├── __init__.py
│   ├── users/               # Authentication & profiles (Client CRM)
│   ├── leads/               # Mission Briefing forms & inbox logic
│   ├── projects/            # Active project progress, milestone checks
│   └── cms/                 # Engineering blog posts & Portfolio items
│
├── requirements.txt         # Project pip dependencies
├── manage.py
└── README.md                # Quickstart instructions
```

---

## 7. Recommended Python Package Requirements

```text
django>=5.0
djangorestframework>=3.15
djangorestframework-simplejwt>=5.3
django-cors-headers>=4.3
django-filter>=24.2
psycopg2-binary>=2.9
python-dotenv>=1.0
markdown>=3.6
```
