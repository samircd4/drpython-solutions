from rest_framework import generics, viewsets, status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import AllowAny
from rest_framework.authentication import SessionAuthentication
from rest_framework_simplejwt.authentication import JWTAuthentication
from django.db.models import Q

from apps.permissions import IsStaffUser
from apps.leads.models import Lead
from .models import ServiceCategory, Service, ServiceReview, UserServiceFavorite
from .serializers import (
    ServiceCategorySerializer,
    ServiceSerializer,
    ServiceWriteSerializer,
    ServiceReviewSerializer
)


class PublicCategoryListView(generics.ListAPIView):
    """GET /api/public/services/categories/ and /api/public/categories/"""
    permission_classes = [AllowAny]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = ServiceCategorySerializer

    def get_queryset(self):
        # Auto-seed default categories if empty
        if not ServiceCategory.objects.exists():
            default_categories = [
                ("Development", "development", "all"),
                ("Data & Automation", "data-automation", "all"),
                ("Design", "design", "all"),
                ("Infrastructure", "infrastructure", "all"),
                ("Content", "content", "all"),
                ("Security", "security", "all"),
                ("Cloud", "cloud", "all"),
                ("Industrial Web Scraping", "industrial-web-scraping", "portfolio"),
                ("Premium E-commerce Architecture", "ecommerce-architecture", "portfolio"),
                ("High-Velocity API & Automation", "api-automation", "portfolio"),
            ]
            for name, slug, cat_type in default_categories:
                ServiceCategory.objects.get_or_create(
                    name=name,
                    defaults={"slug": slug, "category_type": cat_type}
                )

        queryset = ServiceCategory.objects.all()
        cat_type = self.request.query_params.get('type')
        if cat_type and cat_type != 'all':
            queryset = queryset.filter(Q(category_type=cat_type) | Q(category_type='all'))
        return queryset.order_by('name')


class PublicServiceListView(generics.ListAPIView):
    """GET /api/public/services/"""
    permission_classes = [AllowAny]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    serializer_class = ServiceSerializer

    def get_queryset(self):
        queryset = Service.objects.filter(is_published=True).prefetch_related('client_reviews')
        
        category = self.request.query_params.get('category')
        if category and category != 'All':
            queryset = queryset.filter(
                Q(category_name__iexact=category) | Q(category__name__iexact=category)
            )

        search = self.request.query_params.get('search')
        if search:
            queryset = queryset.filter(
                Q(title__icontains=search) | 
                Q(description__icontains=search) | 
                Q(about_service__icontains=search)
            )
            
        featured = self.request.query_params.get('featured')
        if featured == 'true':
            queryset = queryset.filter(is_featured=True)

        return queryset.order_by('-created_at')


class PublicServiceDetailView(APIView):
    """GET /api/public/services/<slug_or_id>/"""
    permission_classes = [AllowAny]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def get(self, request, identifier):
        service = Service.objects.filter(
            Q(slug=identifier) | Q(id=identifier),
            is_published=True
        ).first()

        if not service:
            return Response(
                {"detail": "Service not found."}, 
                status=status.HTTP_404_NOT_FOUND
            )

        # Recalculate rating, review count, and approved deliverable gallery images
        try:
            service.update_rating_and_reviews_count()
        except Exception:
            pass

        # Increment view count
        service.views_count += 1
        service.save(update_fields=['views_count'])

        serializer = ServiceSerializer(service, context={'request': request})
        return Response(serializer.data)


class PublicServiceOrderView(APIView):
    """POST /api/public/services/<slug_or_id>/order/"""
    permission_classes = [AllowAny]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def post(self, request, identifier):
        service = Service.objects.filter(
            Q(slug=identifier) | Q(id=identifier),
            is_published=True
        ).first()

        if not service:
            return Response(
                {"detail": "Service not found."}, 
                status=status.HTTP_404_NOT_FOUND
            )

        from apps.billing.services import resolve_tier_price

        client_name = request.data.get("client_name") or request.data.get("name")
        client_email = request.data.get("client_email") or request.data.get("email")
        custom_notes = request.data.get("notes", "")

        if not client_name or not client_email:
            return Response(
                {"detail": "Both client_name and client_email are required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Tier title and price come from the service, never from the request (R2).
        tier = resolve_tier_price(service, request.data.get("tier"))
        tier_price = f"${tier.amount_cents / 100:,.2f}"

        title = f"Service Order: {service.title} ({tier.title})"
        description = (
            f"Service: {service.title} [{service.id}]\n"
            f"Selected Tier: {tier.title} ({tier_price})\n\n"
            f"Client Notes:\n{custom_notes}"
        )

        lead = Lead.objects.create(
            client_name=client_name,
            client_email=client_email,
            title=title,
            description=description,
            estimated_budget=str(tier_price),
            status="New"
        )

        return Response(
            {
                "message": "Order submitted successfully! Our engineering team will contact you shortly.",
                "lead_id": lead.id
            },
            status=status.HTTP_201_CREATED
        )


class PublicServiceFavoriteToggleView(APIView):
    """POST /api/public/services/<slug_or_id>/favorite/"""
    permission_classes = [AllowAny]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def post(self, request, identifier):
        service = Service.objects.filter(
            Q(slug=identifier) | Q(id=identifier),
            is_published=True
        ).first()

        if not service:
            return Response(
                {"detail": "Service not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        if request.user and request.user.is_authenticated:
            fav, created = UserServiceFavorite.objects.get_or_create(
                user=request.user,
                service=service
            )
            if not created:
                fav.delete()
                is_favorite = False
            else:
                is_favorite = True
            
            user_favorites = list(
                UserServiceFavorite.objects.filter(user=request.user).values_list('service_id', flat=True)
            )
            return Response({
                "is_favorite": is_favorite,
                "service_id": service.id,
                "favorites": user_favorites
            })

        return Response({
            "message": "Anonymous toggle acknowledged.",
            "service_id": service.id
        })


class UserFavoriteServicesListView(APIView):
    """GET /api/client/services/favorites/"""
    permission_classes = [AllowAny]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def get(self, request):
        if request.user and request.user.is_authenticated:
            favorites = list(
                UserServiceFavorite.objects.filter(user=request.user).values_list('service_id', flat=True)
            )
            return Response({"favorites": favorites})
        return Response({"favorites": []})


class AdminServiceViewSet(viewsets.ModelViewSet):
    """GET/POST/PUT/PATCH/DELETE /api/admin/services/"""
    permission_classes = [IsStaffUser]
    authentication_classes = [JWTAuthentication, SessionAuthentication]
    queryset = Service.objects.all().order_by('-created_at')

    def get_serializer_class(self):
        if self.action in ['create', 'update', 'partial_update']:
            return ServiceWriteSerializer
        return ServiceSerializer


class PublicServiceReviewListView(APIView):
    """GET /public/reviews/?service_id=SVC-003&limit=5"""
    permission_classes = [AllowAny]
    authentication_classes = [SessionAuthentication, JWTAuthentication]

    def get(self, request):
        service_id = request.query_params.get('service_id')
        limit = request.query_params.get('limit')
        limit_num = int(limit) if (limit and limit.isdigit()) else 12

        results = []

        # 1. Project Reviews (Client submitted reviews on completed projects)
        try:
            from apps.projects.models import ProjectReview
            proj_reviews = ProjectReview.objects.select_related(
                'project', 'project__client', 'project__client__user', 'project__service'
            ).order_by('-created_at')

            if service_id:
                svc_obj = Service.objects.filter(Q(id=service_id) | Q(slug=service_id)).first()
                if svc_obj:
                    proj_reviews = proj_reviews.filter(
                        Q(project__service=svc_obj) | Q(project__service__id=service_id) | Q(project__service__slug=service_id) | Q(project__title__icontains=svc_obj.title)
                    )
                else:
                    proj_reviews = proj_reviews.filter(
                        Q(project__service__id=service_id) | Q(project__service__slug=service_id)
                    )

            for r in proj_reviews:
                c_name = "Client"
                c_avatar = None
                if r.project and r.project.client:
                    client_obj = r.project.client
                    if client_obj.user:
                        c_name = client_obj.user.get_full_name() or client_obj.user.username or "Client"
                        if hasattr(client_obj.user, 'avatar') and client_obj.user.avatar:
                            c_avatar = request.build_absolute_uri(client_obj.user.avatar.url)
                    if not c_avatar and hasattr(client_obj, 'avatar') and client_obj.avatar:
                        c_avatar = request.build_absolute_uri(client_obj.avatar.url)

                rev_img = None
                if r.project:
                    if r.project.completion_image_url:
                        img_url = r.project.completion_image_url
                        if img_url.startswith('/'):
                            rev_img = request.build_absolute_uri(img_url)
                        else:
                            rev_img = img_url
                    elif r.project.portfolio_image:
                        rev_img = request.build_absolute_uri(r.project.portfolio_image.url)

                results.append({
                    "id": f"proj_{r.id}",
                    "client_name": c_name,
                    "name": c_name,
                    "avatar": c_avatar,
                    "client_avatar": c_avatar,
                    "rating_communication": r.rating_communication,
                    "rating_quality": r.rating_quality,
                    "rating_timeliness": r.rating_timeliness,
                    "rating": r.average_rating,
                    "comment": r.comment,
                    "text": r.comment,
                    "service_title": r.project.service.title if (r.project and r.project.service) else (r.project.title if r.project else "Completed Project"),
                    "review_image": rev_img,
                    "completion_image_url": rev_img,
                    "created_at": r.created_at.isoformat() if hasattr(r, 'created_at') and r.created_at else "",
                })
        except Exception:
            pass

        # 2. Service Reviews
        svc_reviews = ServiceReview.objects.select_related('service').order_by('-created_at')
        if service_id:
            svc_reviews = svc_reviews.filter(Q(service__id=service_id) | Q(service__slug=service_id))

        for s_rev in svc_reviews:
            s_avatar = None
            if s_rev.client_avatar:
                s_avatar = request.build_absolute_uri(s_rev.client_avatar.url)
            elif s_rev.image_url:
                s_avatar = s_rev.image_url

            results.append({
                "id": f"svc_{s_rev.id}",
                "client_name": s_rev.client_name or "Client",
                "name": s_rev.client_name or "Client",
                "avatar": s_avatar,
                "client_avatar": s_avatar,
                "rating_communication": s_rev.rating,
                "rating_quality": s_rev.rating,
                "rating_timeliness": s_rev.rating,
                "rating": float(s_rev.rating),
                "comment": s_rev.text,
                "text": s_rev.text,
                "service_title": s_rev.service.title if s_rev.service else "Service Catalog",
                "created_at": s_rev.created_at.isoformat() if hasattr(s_rev, 'created_at') and s_rev.created_at else "",
            })

        return Response(results[:limit_num])


from rest_framework.parsers import MultiPartParser, FormParser
from django.core.files.storage import default_storage
import uuid

class AdminServiceUploadImageView(APIView):
    """POST /admin/services/upload-image/"""
    permission_classes = [IsStaffUser]
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        file_obj = request.FILES.get('file') or request.FILES.get('image')
        if not file_obj:
            return Response({'error': 'No image file provided'}, status=status.HTTP_400_BAD_REQUEST)

        filename_unique = f"services/gallery/{uuid.uuid4().hex[:10]}_{file_obj.name}"
        saved_path = default_storage.save(filename_unique, file_obj)
        file_url = default_storage.url(saved_path)
        abs_url = request.build_absolute_uri(file_url)

        return Response({
            'url': file_url,
            'file_url': file_url,
            'image_url': abs_url,
            'abs_url': abs_url,
            'path': file_url
        }, status=status.HTTP_201_CREATED)

