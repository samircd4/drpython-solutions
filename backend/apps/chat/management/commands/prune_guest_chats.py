from django.core.management.base import BaseCommand
from django.utils import timezone
from datetime import timedelta
from apps.chat.models import GuestChatSession

class Command(BaseCommand):
    help = "Prune abandoned guest chat sessions older than specified days."

    def add_arguments(self, parser):
        parser.add_argument(
            '--days',
            type=int,
            default=30,
            help='Age threshold in days for inactive guest sessions (default: 30)'
        )

    def handle(self, *args, **options):
        days = options['days']
        cutoff = timezone.now() - timedelta(days=days)
        queryset = GuestChatSession.objects.filter(updated_at__lt=cutoff)
        count, _ = queryset.delete()
        self.stdout.write(self.style.SUCCESS(f"Successfully pruned {count} guest chat records older than {days} days."))
