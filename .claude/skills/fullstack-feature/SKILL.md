---
name: fullstack-feature
description: Build a new feature or API endpoint end to end in this Django + Next.js project — model, services.py, serializer, view, URL, role-permission tests, TanStack Query hook, shadcn page, docs. Use for "add a feature", "add an endpoint", "new model", "let clients/sellers/admins do X", or any change spanning backend and frontend.
---

# Full-stack feature

Skeletons: [templates.md](templates.md). Context: [backend](../../../docs/08-backend.md), [API](../../../docs/09-api.md), [data model](../../../docs/04-data-model.md).

## 0. Scope it (write this down before coding)
- Which **audience**: public, client, seller or staff? This picks the URL namespace (`/public/`, `/client/`, `/seller/`, `/admin/`) and the permission.
- Which **app** owns it (`users`, `services`, `projects`, `billing`, `chat`, `cms`, `leads`)?
- Data changes? Endpoints (method + path, **no `/api/` prefix**)? UI route and area?

## 1. Model (if needed)
Edit `apps/<app>/models.py`. Custom string IDs use `generate_custom_id` in `save()`. Money is a `PositiveIntegerField` in cents. Then follow the `db-migrations` skill.

## 2. Business logic → `apps/<app>/services.py`
- Plain functions that take explicit arguments (`actor`, ids, validated data) and return model instances. Use `transaction.atomic` for multi-write operations.
- Prices and amounts are computed **here**, from database records, never from request data.
- Admin, seller and client views reuse the same service function. If `services.py` doesn't exist yet, create it.

## 3. Serializer → view → URL
- Serializers validate and shape data, and hold no business logic.
- Views are thin. They set `permission_classes` explicitly (`IsStaffUser`, `IsAuthenticated`, `AllowAny`/`IsPublic` from `apps/permissions.py`), use an owner-filtered `get_queryset()` (`client__user=request.user`, `assigned_to=request.user`), and call the service.
- Register the view in `apps/<app>/urls.py` with a `name=`. Check that it shows up at `/docs/`.

## 4. Tests → `write-tests` skill
Role matrix (anonymous, client A, client B, seller, staff) plus the happy path plus one validation error. Mock Stripe and Google.

## 5. Frontend data → `data-fetching` skill
Add a named method to the `api` object in `lib/api.js`, a query key in `lib/query-keys.js`, and a `useQuery`/`useMutation` hook in `frontend/hooks/` that calls the `api` method.

## 6. UI → `shadcn-redesign` rules (+ `forms` skill for inputs)
The page or component goes in the correct area with its theme class, and has loading, empty and error states.

## 7. Finish (Definition of Done in CLAUDE.md)
1. `security-check` skill.
2. Backend tests + `makemigrations --check`. Frontend `lint`, `test` and `build`.
3. `ui-review` for UI changes.
4. `docs-sync`: 04 (model), 09 (endpoint), 05/07 (page), 14 (env), CHANGELOG.
