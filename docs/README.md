# DrPython Solutions — Documentation

This folder holds the full documentation for the DrPython Solutions agency platform: a Django REST + Channels backend and a Next.js 16 frontend. Clients can buy services, track projects, pay invoices and chat in real time. Sellers and admins manage delivery from their own dashboards.

The docs describe the system **as built**. Where something is planned but not yet built (for example the shadcn/ui migration), the doc says so and links to the roadmap in the [PRD](01-prd.md#8-gaps--roadmap).

## Which document comes first?

For a new feature or a new project, write the documents in this order. Each one feeds the next:

1. **PRD**: *what* to build and *why*: the problem, users, scope and how success is measured.
2. **TRD**: *how well* it must work: functional and non-functional requirements, constraints and tech choices.
3. **Architecture + data model**: the shape of the system that meets the TRD.
4. **Design**: the design system and UI components.
5. **Features, frontend, backend, API**: the detailed build specs.
6. **Setup, configuration, deployment, testing, operations**: how to run and ship it.

## Index

| # | Document | What it covers |
|---|---|---|
| 01 | [Product Requirements (PRD)](01-prd.md) | Problem, goals, personas, user stories, scope, roadmap |
| 02 | [Technical Requirements (TRD)](02-trd.md) | Functional and non-functional requirements, constraints, stack decisions |
| 03 | [Architecture](03-architecture.md) | System context, containers, request, auth and WebSocket flows |
| 04 | [Data Model](04-data-model.md) | Models, relations, ER diagram, ID conventions, signals |
| 05 | [Features](05-features.md) | Feature catalogue for the public site and the client, seller and admin dashboards |
| 06 | [Design System](06-design.md) | Colors, typography, tokens, shadcn/ui, motion, responsiveness |
| 07 | [Frontend](07-frontend.md) | Next.js App Router structure, routes, components, data fetching, shadcn conventions |
| 08 | [Backend](08-backend.md) | Django layout, settings, permissions, management commands |
| 09 | [API Reference](09-api.md) | Every REST endpoint and the WebSocket protocol |
| 10 | [Auth & Security](10-auth-security.md) | JWT, 2FA, Google OAuth, roles, CORS, known risks |
| 11 | [Payments](11-payments.md) | Stripe proposals → invoices → checkout → webhook |
| 12 | [Real-time Chat](12-realtime-chat.md) | Channels, Redis, client threads, guest sessions |
| 12a | [Chat overview](chat-overview.md) | Plain-language tour: stack, message flow, features, how to see the sockets |
| 13 | [Setup](13-setup.md) | Local and Docker setup, seeding, troubleshooting |
| 14 | [Configuration](14-configuration.md) | Every environment variable |
| 15 | [Deployment](15-deployment.md) | Production topology, release steps, rollback |
| 16 | [Testing](16-testing.md) | Existing tests, strategy, CI |
| 17 | [Operations Runbook](17-operations.md) | Logs, health checks, incidents, backups |
| 18 | [Contributing](18-contributing.md) | Conventions, agent rules, PR checklist |
| 19 | [User Flows](19-user-flows.md) | End-to-end flows with sequence diagrams |
| — | [Services](services/) | Adding real services to the live catalogue: guide, listing template, the record of live listings |
| — | [Glossary](glossary.md) | Domain terms |
| — | [Changelog](CHANGELOG.md) | Notable changes |
| — | [Architecture Decision Records](adr/) | Why key technical choices were made |

## Conventions

- Diagrams use [Mermaid](https://mermaid.js.org/). They render on GitHub and in the VS Code Markdown preview.
- Paths are relative to the repository root.
- Never paste real secrets into these docs. Use placeholders such as `sk_test_...`.
- When code and docs disagree, the code is correct: fix the doc in the same PR.
