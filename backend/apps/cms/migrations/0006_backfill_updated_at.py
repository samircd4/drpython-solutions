"""Backfill updated_at so existing rows don't all claim they changed on migration day.

The sitemap's <lastmod> reads updated_at, so a fake "now" would tell crawlers every
page changed at once. Portfolio items get created_at; blog posts get published_at,
falling back to created_at. queryset.update() skips auto_now, so the values stick.
"""
from django.db import migrations
from django.db.models import F
from django.db.models.functions import Coalesce


def backfill(apps, schema_editor):
    PortfolioItem = apps.get_model("cms", "PortfolioItem")
    BlogPost = apps.get_model("cms", "BlogPost")
    PortfolioItem.objects.update(updated_at=F("created_at"))
    BlogPost.objects.update(updated_at=Coalesce(F("published_at"), F("created_at")))


class Migration(migrations.Migration):

    dependencies = [
        ("cms", "0005_portfolioitem_blogpost_updated_at"),
    ]

    operations = [
        migrations.RunPython(backfill, migrations.RunPython.noop),
    ]
