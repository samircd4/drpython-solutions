"""Content for `seed_demo_data`. Every person, company and project in here is fictional.

people.py      the demo admin, 20 clients and 20 sellers
catalog_*.py   per specialty: 9 services, 9 case studies and 9 posts (two sellers share them 5/4)
projects.py    milestone sets, review texts and chat scripts for seeded projects
"""

from .catalog_a import CATALOG as _A
from .catalog_b import CATALOG as _B
from .people import ADMIN, CLIENTS, SELLERS

CATALOG = {**_A, **_B}

__all__ = ["ADMIN", "CLIENTS", "SELLERS", "CATALOG"]
