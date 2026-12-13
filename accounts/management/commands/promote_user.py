from django.core.management.base import BaseCommand
from accounts.models import User

class Command(BaseCommand):
    help = "Promote a user to admin or staff by email or username."

    def add_arguments(self, parser):
        parser.add_argument("identifier", help="Username or email")
        parser.add_argument("--role", default="admin", choices=["admin", "staff"])

    def handle(self, *args, **options):
        ident = options["identifier"]
        user = User.objects.filter(username=ident).first() or User.objects.filter(email=ident).first()
        if not user:
            self.stderr.write(f"User not found: {ident}")
            return
        user.role = options["role"]
        user.is_staff = options["role"] in ("admin", "staff")
        user.is_superuser = options["role"] == "admin"
        user.save()
        self.stdout.write(f"Promoted {user.username} ({user.email}) to {options['role']}")
