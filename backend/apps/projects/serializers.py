from django.contrib.auth import get_user_model
from django.db.models import Q
from rest_framework import serializers
from .models import Project, Milestone, ProjectFile, ActivityLog
from apps.users.serializers import ClientProfileSerializer
from apps.users.serializers import SellerProfileSerializer


class MilestoneSerializer(serializers.ModelSerializer):
    class Meta:
        model = Milestone
        fields = ["id", "label", "done", "order_index"]
        read_only_fields = ["id"]


class ProjectFileSerializer(serializers.ModelSerializer):
    name = serializers.CharField(required=False, allow_blank=True)
    size = serializers.CharField(required=False, allow_blank=True)
    file = serializers.FileField(write_only=True, required=True)
    file_url = serializers.SerializerMethodField()

    class Meta:
        model = ProjectFile
        fields = ["id", "name", "file", "file_url", "size", "uploaded_at"]
        read_only_fields = ["id", "uploaded_at"]

    def get_file_url(self, obj):
        try:
            if not obj.file:
                return ""
            request = self.context.get("request")
            if request is not None:
                return request.build_absolute_uri(obj.file.url)
            return obj.file.url
        except Exception:
            return ""

    def create(self, validated_data):
        uploaded = validated_data.pop("file", None)
        if uploaded is not None:
            if not validated_data.get("name"):
                validated_data["name"] = uploaded.name
            if not validated_data.get("size"):
                validated_data["size"] = str(
                    getattr(uploaded, "size", "") or "")
            validated_data["file"] = uploaded
        return super().create(validated_data)


class ActivityLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = ActivityLog
        fields = ["id", "action_text", "timestamp"]
        read_only_fields = ["id", "timestamp"]


class ProjectListSerializer(serializers.ModelSerializer):
    """Compact representation for listing projects (select_related client__user, assigned_to, service)."""
    client_name = serializers.SerializerMethodField()
    seller_name = serializers.SerializerMethodField()
    service_title = serializers.SerializerMethodField()

    class Meta:
        model = Project
        fields = [
            "id", "title", "client_name", "stage", "priority", "status",
            "progress", "deadline", "value", "paid_amount", "created_at",
            "assigned_to", "seller_name", "service_id", "service_title",
        ]

    def get_client_name(self, obj):
        if obj.client and obj.client.user:
            return obj.client.user.get_full_name() or obj.client.user.username
        return obj.client.company_name if obj.client else ""

    def get_seller_name(self, obj):
        user = obj.assigned_to
        return (user.get_full_name() or user.username) if user else None

    def get_service_title(self, obj):
        return obj.service.title if obj.service_id and obj.service else None


class AdminProjectListSerializer(ProjectListSerializer):
    """Admin board/list rows: adds status and milestone counts.

    The counts come from queryset annotations (see AdminProjectListCreateView),
    so the whole list is one query instead of one detail request per project.
    """
    milestones_total = serializers.IntegerField(read_only=True, default=0)
    milestones_done = serializers.IntegerField(read_only=True, default=0)

    class Meta(ProjectListSerializer.Meta):
        fields = ProjectListSerializer.Meta.fields + ["milestones_total", "milestones_done"]


class ProjectDetailSerializer(serializers.ModelSerializer):
    """Full detail representation including milestones, files, activities."""
    milestones = MilestoneSerializer(many=True, read_only=True)
    files = ProjectFileSerializer(many=True, read_only=True)
    activities = serializers.SerializerMethodField()
    tags = serializers.SlugRelatedField(
        many=True, read_only=True, slug_field="name")
    client = ClientProfileSerializer(read_only=True)
    client_profile = serializers.SerializerMethodField()
    seller_profile = serializers.SerializerMethodField()
    assigned_to_name = serializers.SerializerMethodField()
    assigned_to_avatar = serializers.SerializerMethodField()
    client_name = serializers.SerializerMethodField()
    name = serializers.CharField(source="title", read_only=True)
    service_id = serializers.PrimaryKeyRelatedField(
        source="service",
        queryset=__import__("apps.services.models", fromlist=[
                            "Service"]).Service.objects.all(),
        required=False,
        allow_null=True
    )
    service_title = serializers.SerializerMethodField()
    portfolio_image = serializers.SerializerMethodField()
    invoices = serializers.SerializerMethodField()
    proposals = serializers.SerializerMethodField()
    client_review = serializers.SerializerMethodField()
    seller_review = serializers.SerializerMethodField()

    class Meta:
        model = Project
        fields = [
            "id", "title", "name", "description", "client", "client_profile", "client_name", "service", "service_id", "service_title",
            "value", "deadline", "progress", "stage", "status", "priority",
            "tags", "milestones", "files", "activities", "created_at",
            "portfolio_image", "completion_image_url",
            "invoices", "proposals", "seller_profile", "assigned_to", "assigned_to_name", "assigned_to_avatar",
            "client_review", "seller_review", "paid_amount",
        ]
        read_only_fields = ["id", "created_at", "assigned_to", "paid_amount"]

    def get_client_name(self, obj):
        if obj.client and obj.client.user:
            return obj.client.user.get_full_name() or obj.client.user.username
        return obj.client.company_name if obj.client else ""

    def get_client_profile(self, obj):
        if obj.client:
            return ClientProfileSerializer(obj.client, context=self.context).data
        return None

    def get_service_title(self, obj):
        return obj.service.title if obj.service else None

    def get_invoices(self, obj):
        # Import here to avoid circular import at module load
        from apps.billing.serializers import InvoiceSerializer
        from apps.billing.models import Invoice
        request = self.context.get('request') if self.context else None
        qs = Invoice.objects.filter(project=obj).order_by('-created_at')
        # view-level permissions should already restrict access; serialize whatever is present
        return InvoiceSerializer(qs, many=True, context=self.context).data

    def get_proposals(self, obj):
        from apps.billing.serializers import ProposalSerializer
        from apps.billing.models import Proposal
        qs = Proposal.objects.filter(project=obj).order_by('-created_at')
        return ProposalSerializer(qs, many=True, context=self.context).data

    def _viewer(self):
        request = self.context.get("request") if self.context else None
        return getattr(request, "user", None)

    def get_activities(self, obj):
        # Staff notes are internal (R19): only staff see them. Filtered in Python to keep the prefetch.
        logs = obj.activities.all()
        viewer = self._viewer()
        if not (viewer and viewer.is_staff):
            logs = [a for a in logs if not a.action_text.startswith(ActivityLog.NOTE_PREFIX)]
        return ActivityLogSerializer(logs, many=True).data

    def get_client_review(self, obj):
        review = getattr(obj, "review", None) if hasattr(obj, "review") else None
        return ProjectReviewSerializer(review).data if review else None

    def get_seller_review(self, obj):
        # The seller's review of the client is for staff and the seller who wrote it (R19), never the client.
        viewer = self._viewer()
        if not viewer or not (viewer.is_staff or (obj.assigned_to_id and obj.assigned_to_id == viewer.id)):
            return None
        review = getattr(obj, "seller_review", None) if hasattr(obj, "seller_review") else None
        return SellerReviewSerializer(review).data if review else None

    def get_seller_profile(self, obj):
        try:
            user = getattr(obj, 'assigned_to', None)
            if user and hasattr(user, 'seller_profile') and user.seller_profile:
                return SellerProfileSerializer(user.seller_profile, context=self.context).data
        except Exception:
            pass
        return None

    def get_assigned_to_name(self, obj):
        try:
            user = getattr(obj, 'assigned_to', None)
            if not user:
                return None
            # try to use full name if available
            name = (getattr(user, 'first_name', '') or '').strip()
            last = (getattr(user, 'last_name', '') or '').strip()
            if name or last:
                return f"{name} {last}".strip()
            return getattr(user, 'username', None) or None
        except Exception:
            return None

    def get_assigned_to_avatar(self, obj):
        try:
            user = getattr(obj, 'assigned_to', None)
            if user and getattr(user, 'avatar', None):
                request = self.context.get('request')
                if request is not None:
                    return request.build_absolute_uri(user.avatar.url)
                return user.avatar.url
        except Exception:
            pass
        return None

    def get_portfolio_image(self, obj):
        request = self.context.get("request")
        is_staff = request.user.is_staff if (request and hasattr(
            request, "user") and request.user.is_authenticated) else False
        status_lower = str(obj.status).lower()
        is_completed = (status_lower == "completed")

        # Show portfolio image to client ONLY when project is completed (or if staff/admin)
        if is_staff or is_completed:
            if obj.portfolio_image:
                return request.build_absolute_uri(obj.portfolio_image.url) if request else obj.portfolio_image.url
            if obj.completion_image_url:
                return obj.completion_image_url
        return None


class ProjectAdminWriteSerializer(serializers.ModelSerializer):
    """Write serializer for admin to create/update projects."""
    tags = serializers.SlugRelatedField(
        many=True,
        slug_field="name",
        queryset=__import__("apps.cms.models", fromlist=[
                            "TechTag"]).TechTag.objects.all(),
        required=False,
    )
    portfolio_image = serializers.ImageField(required=False, allow_null=True)
    completion_image_url = serializers.CharField(
        required=False, allow_blank=True)
    # Staff (re)assign or unassign the seller. Only sellers and staff qualify, as in Project.assigned_to.
    assigned_to = serializers.PrimaryKeyRelatedField(
        queryset=get_user_model().objects.filter(
            Q(is_staff=True) | Q(seller_profile__isnull=False)
        ),
        required=False,
        allow_null=True,
    )

    class Meta:
        model = Project
        fields = [
            "title", "description", "client", "service", "value",
            "deadline", "progress", "stage", "status", "priority", "tags",
            "portfolio_image", "completion_image_url", "assigned_to",
        ]
        # Milestones drive progress (Project.recalculate_progress); a typed value would be overwritten.
        read_only_fields = ["progress"]

    def validate_portfolio_image(self, file):
        """Same rules as service and CMS images (R13/R17): JPEG, PNG, WebP or GIF by its bytes, 5 MB at most,
        stored as portfolio_images/<uuid>.<ext> instead of the client's filename."""
        if file is None:
            return file
        import uuid
        from rest_framework.exceptions import ValidationError
        from apps.cms.services import validate_cms_image

        try:
            ext = validate_cms_image(file)
        except ValidationError as err:
            detail = err.detail.get("file") if isinstance(err.detail, dict) else err.detail
            raise ValidationError(detail)
        file.name = f"{uuid.uuid4().hex}.{ext}"
        return file

    def to_representation(self, instance):
        """Return portfolio_image as an absolute URL in the response."""
        data = super().to_representation(instance)
        request = self.context.get("request")
        if instance.portfolio_image:
            url = request.build_absolute_uri(
                instance.portfolio_image.url) if request else instance.portfolio_image.url
            data["portfolio_image"] = url
            data["completion_image_url"] = data.get(
                "completion_image_url") or url
        return data


class SellerProjectWriteSerializer(ProjectAdminWriteSerializer):
    """PATCH /seller/projects/<id>/ — the assigned seller moves stage/status and sets the deliverable image.

    Value, client, title and the rest stay staff-only; unknown keys are ignored.
    """

    class Meta(ProjectAdminWriteSerializer.Meta):
        fields = ["stage", "status", "portfolio_image", "completion_image_url"]


class ClientProjectUpdateSerializer(serializers.Serializer):
    """PATCH /client/projects/<id>/ — a client can cancel ({"status": "cancelled"}, alone), or, while
    the project needs approval, write the brief ({"description", "deadline"}). Everything else is staff-only."""
    BRIEF_FIELDS = {"description", "deadline"}

    status = serializers.ChoiceField(choices=["cancelled"], required=False)
    description = serializers.CharField(required=False, allow_blank=True, max_length=10000, trim_whitespace=True)
    deadline = serializers.DateField(required=False, allow_null=True)

    def validate(self, attrs):
        keys = set(self.initial_data)
        extra = keys - {"status"} - self.BRIEF_FIELDS
        if extra:
            raise serializers.ValidationError({f: ["Clients cannot change this field."] for f in sorted(extra)})
        if "status" in keys and keys & self.BRIEF_FIELDS:
            raise serializers.ValidationError({"detail": "Cancel the project or change its brief, not both at once."})
        if not keys:
            raise serializers.ValidationError({"detail": "Nothing to change."})
        return attrs


# Mirrors PROJECT_TYPES / BUDGET_RANGES / TIMELINES in frontend/lib/schemas/project.js.
PROJECT_REQUEST_KINDS = ["Web Scraping", "E-commerce", "Automation", "Security", "AI Agent", "Cloud / DevOps"]
PROJECT_REQUEST_BUDGETS = ["< $1k", "$1k - $5k", "$5k - $15k", "$15k+"]
PROJECT_REQUEST_TIMELINES = ["ASAP", "1-2 months", "Flexible"]


class ClientProjectRequestSerializer(serializers.Serializer):
    """POST /client/projects/ — a signed-in client's /start-project request (staff approve it)."""
    kind = serializers.ChoiceField(choices=PROJECT_REQUEST_KINDS)
    description = serializers.CharField(min_length=15, max_length=5000, trim_whitespace=True)
    budget = serializers.ChoiceField(choices=PROJECT_REQUEST_BUDGETS, required=False, allow_blank=True)
    timeline = serializers.ChoiceField(choices=PROJECT_REQUEST_TIMELINES, required=False, allow_blank=True)


class AdminProjectApproveSerializer(serializers.Serializer):
    """POST /admin/projects/<id>/approve/ — optional seller to assign in the same step."""
    assigned_to = serializers.PrimaryKeyRelatedField(
        queryset=get_user_model().objects.filter(Q(is_staff=True) | Q(seller_profile__isnull=False)),
        required=False,
        allow_null=True,
    )


class ProjectDeclineSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=1000, trim_whitespace=True)


_RATING = {"min_value": 1, "max_value": 5}


class ProjectReviewSerializer(serializers.ModelSerializer):
    """The client's review of a completed project."""
    rating_communication = serializers.IntegerField(**_RATING)
    rating_quality = serializers.IntegerField(**_RATING)
    rating_timeliness = serializers.IntegerField(**_RATING)
    comment = serializers.CharField(required=False, allow_blank=True, max_length=2000)
    average_rating = serializers.FloatField(read_only=True)

    class Meta:
        model = __import__("apps.projects.models", fromlist=[
                           "ProjectReview"]).ProjectReview
        fields = [
            "id", "project", "rating_communication", "rating_quality",
            "rating_timeliness", "comment", "accept_portfolio_image", "average_rating", "created_at",
        ]
        read_only_fields = ["id", "project", "created_at"]


class SellerReviewSerializer(serializers.ModelSerializer):
    """The assigned seller's review of the client."""
    rating_communication = serializers.IntegerField(**_RATING)
    rating_requirements = serializers.IntegerField(**_RATING)
    rating_payment = serializers.IntegerField(**_RATING)
    comment = serializers.CharField(required=False, allow_blank=True, max_length=2000)
    average_rating = serializers.FloatField(read_only=True)
    seller_name = serializers.SerializerMethodField()

    class Meta:
        model = __import__("apps.projects.models", fromlist=["SellerReview"]).SellerReview
        fields = [
            "id", "project", "seller", "seller_name", "rating_communication", "rating_requirements",
            "rating_payment", "comment", "average_rating", "created_at",
        ]
        read_only_fields = ["id", "project", "seller", "created_at"]

    def get_seller_name(self, obj):
        u = obj.seller
        return (u.get_full_name() or u.username) if u else None
