# Templates

Replace `<app>`, `Thing` and the paths. Keep the shapes.

## services.py
```python
# backend/apps/<app>/services.py
from django.db import transaction
from django.core.exceptions import PermissionDenied
from apps.projects.models import Project, ActivityLog


@transaction.atomic
def create_thing(*, actor, project_id: str, data: dict):
    project = Project.objects.select_for_update().get(pk=project_id)
    if not (actor.is_staff or project.assigned_to_id == actor.id):
        raise PermissionDenied("Not allowed for this project.")
    thing = Thing.objects.create(project=project, **data)
    ActivityLog.objects.create(project=project, action_text=f"Thing {thing.pk} created.")
    return thing
```

## View
```python
# backend/apps/<app>/views.py
from rest_framework import generics, status
from rest_framework.response import Response
from apps.permissions import IsStaffUser
from . import services
from .serializers import ThingSerializer


class AdminThingListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsStaffUser]
    serializer_class = ThingSerializer

    def get_queryset(self):
        return Thing.objects.filter(project_id=self.kwargs["project_id"]).select_related("project")

    def create(self, request, *args, **kwargs):
        ser = self.get_serializer(data=request.data)
        ser.is_valid(raise_exception=True)
        thing = services.create_thing(actor=request.user, project_id=kwargs["project_id"], data=ser.validated_data)
        return Response(self.get_serializer(thing).data, status=status.HTTP_201_CREATED)


class ClientThingListView(generics.ListAPIView):
    serializer_class = ThingSerializer  # default permission: IsAuthenticated

    def get_queryset(self):
        return Thing.objects.filter(project__client__user=self.request.user, project_id=self.kwargs["project_id"])
```

## URL
```python
path("admin/projects/<str:project_id>/things/", AdminThingListCreateView.as_view(), name="admin_thing_list"),
path("client/projects/<str:project_id>/things/", ClientThingListView.as_view(), name="client_thing_list"),
```

## Role-permission tests
```python
# backend/apps/<app>/tests.py
from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase
from apps.users.models import ClientProfile
from apps.projects.models import Project

User = get_user_model()


class ThingPermissionTests(APITestCase):
    def setUp(self):
        self.staff = User.objects.create_user("staff", "s@x.com", "pw", is_staff=True)
        self.seller = User.objects.create_user("seller", "se@x.com", "pw", user_role="seller")
        self.client_a = User.objects.create_user("a", "a@x.com", "pw")
        self.client_b = User.objects.create_user("b", "b@x.com", "pw")
        self.project_a = Project.objects.create(client=ClientProfile.objects.create(user=self.client_a), title="A")
        self.project_b = Project.objects.create(client=ClientProfile.objects.create(user=self.client_b), title="B")
        self.admin_url = f"/admin/projects/{self.project_a.pk}/things/"
        self.client_url = lambda p: f"/client/projects/{p.pk}/things/"

    def test_anonymous_denied(self):
        self.assertEqual(self.client.get(self.admin_url).status_code, 401)

    def test_client_cannot_use_admin_endpoint(self):
        self.client.force_authenticate(self.client_a)
        self.assertEqual(self.client.get(self.admin_url).status_code, 403)

    def test_client_sees_only_own(self):
        self.client.force_authenticate(self.client_a)
        self.assertEqual(self.client.get(self.client_url(self.project_a)).status_code, 200)
        self.assertEqual(self.client.get(self.client_url(self.project_b)).json(), [])

    def test_seller_not_assigned_denied(self):
        self.client.force_authenticate(self.seller)
        self.assertEqual(self.client.get(self.admin_url).status_code, 403)

    def test_staff_can_create(self):
        self.client.force_authenticate(self.staff)
        res = self.client.post(self.admin_url, {"label": "x"}, format="json")
        self.assertEqual(res.status_code, 201)
```

## api method (frontend/lib/api.js, inside `export const api = { … }`)
```js
    async getClientThings(projectId) {
        return request(`/client/projects/${projectId}/things/`);
    },

    async createAdminThing(projectId, body) {
        return request(`/admin/projects/${projectId}/things/`, {
            method: "POST",
            body: JSON.stringify(body),
        });
    },
```

## Query hook
```js
// frontend/hooks/useThings.js
"use client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";

export function useClientThings(projectId) {
  return useQuery({
    queryKey: queryKeys.client.things(projectId),
    queryFn: () => api.getClientThings(projectId),
    enabled: !!projectId,
  });
}

export function useCreateThing(projectId) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.createAdminThing(projectId, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.admin.things(projectId) }),
  });
}
```

## Form
See `.claude/skills/forms/SKILL.md` for the shadcn `Form` + zod skeleton.
