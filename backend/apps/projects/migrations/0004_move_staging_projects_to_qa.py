"""The Staging stage is removed (pipeline is now Analysis → Architecture → Dev → QA → Complete).

Projects that were in Staging move back to QA, the column before it.
"""

from django.db import migrations


def staging_to_qa(apps, schema_editor):
    Project = apps.get_model("projects", "Project")
    Project.objects.filter(stage="Staging").update(stage="QA")


class Migration(migrations.Migration):
    dependencies = [
        ("projects", "0003_alter_project_assigned_to"),
    ]

    operations = [
        # Reverse is a no-op: we can't tell which QA projects used to be in Staging.
        migrations.RunPython(staging_to_qa, migrations.RunPython.noop),
    ]
