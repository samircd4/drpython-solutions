"""
Give every existing message a sender_role. All existing threads are support threads
(the column defaults to "support"), so:

- staff senders → staff;
- a non-staff sender who isn't the thread's member → system. These are the "project
  complete" notices a seller's action used to post into the client's thread under the
  seller's name; they are notices, not the client's own words;
- the member → seller for a seller-only account, otherwise client.
"""
from django.db import migrations
from django.db.models import F


def backfill(apps, schema_editor):
    ChatMessage = apps.get_model("chat", "ChatMessage")
    blank = ChatMessage.objects.filter(sender_role="")
    blank.filter(sender__isnull=True).update(sender_role="system")
    blank.filter(sender__is_staff=True).update(sender_role="staff")
    blank.exclude(sender_id=F("thread__client_id")).update(sender_role="system")
    blank.filter(sender__seller_profile__isnull=False, sender__client_profile__isnull=True).update(
        sender_role="seller"
    )
    blank.update(sender_role="client")


def clear(apps, schema_editor):
    apps.get_model("chat", "ChatMessage").objects.update(sender_role="")


class Migration(migrations.Migration):
    dependencies = [
        ("chat", "0005_thread_kind_and_sender_role"),
        ("users", "0007_backfill_seller_slug_rating"),
    ]

    operations = [migrations.RunPython(backfill, clear)]
