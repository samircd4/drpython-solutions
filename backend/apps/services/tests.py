from django.test import TestCase
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient
from apps.services.models import ServiceCategory, Service, ServiceReview
from apps.leads.models import Lead


class ServiceAPITestCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.category = ServiceCategory.objects.create(
            name="Development",
            description="Dev services"
        )
        self.service = Service.objects.create(
            id="test-service",
            title="Test Next.js Service",
            category=self.category,
            category_name="Development",
            description="Test short description",
            is_published=True,
            tiers={
                "basic": {"name": "Basic", "price": 100, "description": "Basic tier"}
            }
        )

    def test_public_services_list(self):
        url = reverse('public-services-list')
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(len(response.data), 1)

    def test_public_service_detail(self):
        url = reverse('public-service-detail', kwargs={'identifier': 'test-service'})
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['title'], "Test Next.js Service")

    def test_public_service_order(self):
        url = reverse('public-service-order', kwargs={'identifier': 'test-service'})
        payload = {
            "client_name": "Tony Stark",
            "client_email": "tony@stark.com",
            "tier": "basic",
            "price": "$1",  # ignored: the price comes from the service tier (R2)
            "notes": "Urgent project requirement"
        }
        response = self.client.post(url, data=payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        lead = Lead.objects.get(client_email="tony@stark.com")
        self.assertEqual(lead.estimated_budget, "$100.00")
        self.assertIn("Basic ($100.00)", lead.description)

    def test_public_service_order_unknown_tier(self):
        url = reverse('public-service-order', kwargs={'identifier': 'test-service'})
        payload = {"client_name": "Tony", "client_email": "tony@stark.com", "tier": "gold"}
        response = self.client.post(url, data=payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(Lead.objects.exists())

    def test_public_service_favorite_toggle(self):
        url = reverse('public-service-favorite', kwargs={'identifier': 'test-service'})
        response = self.client.post(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['service_id'], 'test-service')

    def test_authenticated_favorite_toggle(self):
        from django.contrib.auth import get_user_model
        User = get_user_model()
        user = User.objects.create_user(username="testuser", password="password")
        self.client.force_authenticate(user=user)
        url = reverse('public-service-favorite', kwargs={'identifier': 'test-service'})
        
        # 1. Favorite
        response = self.client.post(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['is_favorite'])
        self.assertIn('test-service', response.data['favorites'])

        # 2. Unfavorite
        response2 = self.client.post(url)
        self.assertEqual(response2.status_code, status.HTTP_200_OK)
        self.assertFalse(response2.data['is_favorite'])
