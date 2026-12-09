"""Validate a service listing against the real admin serializer. Nothing is saved.

Reads the listing as JSON on stdin, in the shape the admin editor sends to POST /admin/services/:
{"title", "category_name", "delivery_time", "description", "long_description",
 "tiers": {"basic": {"name", "price", "delivery_time", "revisions", "description", "features": []}, ...},
 "features": [], "faqs": [{"q", "a"}], "roadmap": [{"title", "desc"}],
 "badges": [], "is_published": true, "is_featured": false}

Run from the repo root against the local stack (never production):
  docker compose exec -T drpython_backend uv run python -c "$(cat .claude/skills/add-service/check_listing.py)" < listing.json
"""
import json
import os
import sys

sys.path.insert(0, "/app")
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

import django  # noqa: E402

django.setup()

from apps.services.serializers import ServiceWriteSerializer  # noqa: E402

data = json.load(sys.stdin)
data.pop("cover_image_url", None)  # images are uploaded in the editor, not checked here
data.pop("gallery", None)

serializer = ServiceWriteSerializer(data=data)
if serializer.is_valid():
    tiers = serializer.validated_data["tiers"]
    prices = ", ".join(f"{k} ${v['price']}" for k, v in tiers.items())
    print(f"OK: \"{serializer.validated_data['title']}\" passes. Packages: {prices}.")
    sys.exit(0)

print("Fix these before entering the listing:")
print(json.dumps(serializer.errors, indent=2, default=str))
sys.exit(1)
