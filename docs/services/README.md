# Services

A **service** is a listing in the public catalogue at `/services`: a fixed-scope offer with up to three packages (Basic, Standard, Premium) that a client can order and pay for. This folder explains how to add and maintain real services on the live site.

| Document | What it covers |
|---|---|
| [Adding a service](adding-a-service.md) | Step-by-step guide to the admin editor, every field and its limits, and the checks before and after publishing |
| [Listing template](listing-template.md) | A blank worksheet to draft a service before typing it into the editor |
| [listings/](listings/) | Drafts of the real services, one file per service, kept as the record of what is live |

## Who can add a service

| Who | Where | What happens |
|---|---|---|
| Staff (admin) | `/admin/services/new` | Approved on save. It goes live as soon as **Published** is on. The seller is shown as **Dr Python**. |
| Seller | Dashboard → **Services** tab (`/dashboard/services`) | Saved as **Pending review** and hidden. It goes live when staff approve it in `/admin/services`. Any later content edit sends it back to review. |

The marketplace only shows services that are **published and approved** (`Service.objects.live()` in [backend/apps/services/models.py](../../backend/apps/services/models.py)).

## How it fits together

```mermaid
flowchart LR
    A[Admin editor<br/>/admin/services/new] -->|POST /admin/services/| API[(Service)]
    S[Seller editor<br/>/dashboard/services] -->|POST /seller/services/<br/>pending review| API
    R[Staff review<br/>/admin/services] -->|POST /admin/services/ID/review/| API
    API -->|published + approved| P[/services catalogue<br/>/services/slug page/]
    P -->|order a package| C[Checkout: price read<br/>from the package on the server]
```

- Prices are entered in dollars per package. Checkout always reads the price from the saved package on the server, never from the browser ([11-payments.md](../11-payments.md)).
- Validation lives in [backend/apps/services/services.py](../../backend/apps/services/services.py) and is mirrored in [frontend/lib/schemas/services.js](../../frontend/lib/schemas/services.js).
- The data model is in [04-data-model.md](../04-data-model.md); the endpoints are in [09-api.md](../09-api.md).
