"""Public seller profiles: /public/sellers/… (AllowAny, only SellerProfile.objects.public())."""

from django.db.models import Count, Q, TextField
from django.db.models.functions import Cast
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.authentication import SessionAuthentication
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.authentication import JWTAuthentication

from apps.leads.models import Lead
from apps.services.models import Service

from .models import SellerProfile
from .serializers import (
    PublicSellerCardSerializer,
    PublicSellerContactSerializer,
    PublicSellerSerializer,
)
from .services import mask_reviewer_name, seller_reviews_queryset

ORDERINGS = {
    "-rating": ("-rating", "-reviews_count", "joined_at"),
    "-completed_projects": ("-completed_projects", "-rating", "joined_at"),
    "-joined_at": ("-joined_at",),
}


def public_sellers():
    return (
        SellerProfile.objects.public()
        .select_related("user")
        .annotate(
            completed_projects=Count(
                "user__assigned_projects", filter=Q(user__assigned_projects__stage="Complete"), distinct=True
            ),
            # Live listings only (published and approved), the same rule as /public/services/.
            services_count=Count(
                "services",
                filter=Q(services__is_published=True, services__approval_status=Service.Approval.APPROVED),
                distinct=True,
            ),
        )
    )


def get_public_seller(slug):
    return get_object_or_404(public_sellers(), slug=slug)


class _Public:
    permission_classes = [AllowAny]
    authentication_classes = [SessionAuthentication, JWTAuthentication]


class PublicSellerListView(_Public, APIView):
    """GET /public/sellers/?search=&skill=&level=&ordering=-rating|-completed_projects|-joined_at

    An array, like the other public lists (the sitemap reads it).
    """

    def get(self, request):
        qs = public_sellers().annotate(skills_text=Cast("skills", TextField()))
        params = request.query_params

        search = (params.get("search") or "").strip()[:100]
        if search:
            qs = qs.filter(
                Q(display_name__icontains=search)
                | Q(title_headline__icontains=search)
                | Q(user__first_name__icontains=search)
                | Q(user__last_name__icontains=search)
                | Q(skills_text__icontains=search)
            )

        skill = (params.get("skill") or "").strip()[:40]
        if skill:
            # JSON text of the list: '["Python", "Django"]' — match one whole element.
            qs = qs.filter(skills_text__icontains=f'"{skill}"')

        level = (params.get("level") or "").strip()[:50]
        if level:
            qs = qs.filter(seller_level__iexact=level)

        ordering = ORDERINGS.get(params.get("ordering"), ORDERINGS["-rating"])
        qs = qs.order_by(*ordering)
        return Response(PublicSellerCardSerializer(qs, many=True, context={"request": request}).data)


class PublicSellerFacetsView(_Public, APIView):
    """GET /public/sellers/facets/ — skills and levels used by public sellers, for the directory filters."""

    def get(self, request):
        skills, levels = {}, set()
        for profile_skills, level in SellerProfile.objects.public().values_list("skills", "seller_level"):
            for skill in profile_skills or []:
                if isinstance(skill, str) and skill.strip():
                    key = skill.strip().lower()
                    name, count = skills.get(key, (skill.strip(), 0))
                    skills[key] = (name, count + 1)
            if level:
                levels.add(level)
        ranked = sorted(skills.values(), key=lambda item: (-item[1], item[0].lower()))
        return Response({
            "skills": [{"name": name, "count": count} for name, count in ranked[:40]],
            "levels": sorted(levels),
        })


class PublicSellerDetailView(_Public, APIView):
    """GET /public/sellers/<slug>/"""

    def get(self, request, slug):
        return Response(PublicSellerSerializer(get_public_seller(slug), context={"request": request}).data)


class _ReviewPagination(PageNumberPagination):
    page_size = 10
    max_page_size = 30
    page_size_query_param = "page_size"


class PublicSellerReviewListView(_Public, APIView):
    """GET /public/sellers/<slug>/reviews/?page= — client reviews of this seller's projects.

    Reviewers appear as "First L." with their avatar; nothing else about the client.
    """

    def get(self, request, slug):
        profile = get_public_seller(slug)
        reviews = (
            seller_reviews_queryset(profile)
            .select_related("project__client__user", "project__service")
            .order_by("-created_at", "-id")
        )
        paginator = _ReviewPagination()
        page = paginator.paginate_queryset(reviews, request, view=self)
        rows = []
        for review in page:
            project = review.project
            client_user = project.client.user if project.client_id and project.client else None
            avatar = None
            if client_user and client_user.avatar:
                avatar = request.build_absolute_uri(client_user.avatar.url)
            service = project.service if project.service_id else None
            if service and not (service.is_published and service.approval_status == service.Approval.APPROVED):
                service = None
            rows.append({
                "id": review.id,
                "reviewer_name": mask_reviewer_name(client_user),
                "reviewer_avatar": avatar,
                "rating": review.average_rating,
                "rating_communication": review.rating_communication,
                "rating_quality": review.rating_quality,
                "rating_timeliness": review.rating_timeliness,
                "comment": review.comment,
                # Only a live service is named; private project titles stay private.
                "service_title": service.title if service else None,
                "service_slug": service.slug if service else None,
                "created_at": review.created_at.isoformat(),
            })
        return paginator.get_paginated_response(rows)


class PublicSellerContactView(_Public, APIView):
    """POST /public/sellers/<slug>/contact/ — a Lead tagged to the seller; staff and the seller see it."""

    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "public_lead"

    def post(self, request, slug):
        profile = get_public_seller(slug)
        serializer = PublicSellerContactSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        Lead.objects.create(seller=profile, **serializer.validated_data)
        return Response({"detail": "Message sent."}, status=status.HTTP_201_CREATED)
