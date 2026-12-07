"""Give every existing seller a slug and replace the static 5.0 rating with real review data."""

from django.db import migrations
from django.utils.text import slugify

RESERVED = {
    "new", "edit", "me", "admin", "api", "search", "skills", "facets", "sellers", "seller",
    "dashboard", "settings", "login", "logout", "staff", "support", "drpython", "dr-python",
}


def forwards(apps, schema_editor):
    SellerProfile = apps.get_model("users", "SellerProfile")
    ProjectReview = apps.get_model("projects", "ProjectReview")

    taken = set(SellerProfile.objects.exclude(slug__isnull=True).exclude(slug="").values_list("slug", flat=True))
    for profile in SellerProfile.objects.select_related("user").order_by("joined_at", "pk"):
        fields = []
        if not profile.slug:
            user = profile.user
            full = f"{user.first_name} {user.last_name}".strip()
            root = slugify(profile.display_name or full or user.username)[:56].strip("-") or "seller"
            if root in RESERVED:
                root = f"{root}-seller"
            candidate, n = root, 2
            while candidate in taken:
                candidate = f"{root}-{n}"
                n += 1
            taken.add(candidate)
            profile.slug = candidate
            fields.append("slug")

        reviews = list(ProjectReview.objects.filter(project__assigned_to=profile.user_id))
        scores = [(r.rating_communication + r.rating_quality + r.rating_timeliness) / 3.0 for r in reviews]
        profile.reviews_count = len(scores)
        profile.rating = round(sum(scores) / len(scores), 1) if scores else 0
        fields += ["rating", "reviews_count"]
        SellerProfile.objects.filter(pk=profile.pk).update(**{f: getattr(profile, f) for f in fields})


class Migration(migrations.Migration):
    dependencies = [
        ("users", "0006_seller_public_profile"),
        ("projects", "0006_seller_review"),
    ]

    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
