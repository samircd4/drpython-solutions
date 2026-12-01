"""Security fix R1: lock guest-checkout accounts created with the shared password "clientpass".

Guest checkout used to create users with the hardcoded password "clientpass". This
migration replaces that password with an unusable one for every non-staff account
that still has it. Those buyers set a new password from their dashboard (or via
Google sign-in). Staff accounts are never touched.
"""

from django.contrib.auth.hashers import check_password, is_password_usable, make_password
from django.db import migrations

LEAKED_DEFAULT_PASSWORD = "clientpass"


def lock_default_passwords(apps, schema_editor):
    User = apps.get_model("users", "CustomUser")
    for user in User.objects.filter(is_staff=False, is_superuser=False).only("id", "password").iterator():
        if is_password_usable(user.password) and check_password(LEAKED_DEFAULT_PASSWORD, user.password):
            User.objects.filter(pk=user.pk).update(password=make_password(None))


class Migration(migrations.Migration):
    dependencies = [
        ("users", "0002_customuser_active_role_customuser_user_role_and_more"),
    ]

    operations = [
        migrations.RunPython(lock_default_passwords, migrations.RunPython.noop),
    ]
