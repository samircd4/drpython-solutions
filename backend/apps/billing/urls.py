from django.urls import path

from .views import (
    AdminProposalListCreateView,
    AdminProposalDetailView,
    AdminProposalSendView,
    AdminInvoiceListCreateView,
    AdminInvoiceDetailView,
    AdminInvoiceItemListCreateView,
    AdminInvoiceItemDetailView,
    AdminInvoiceMarkPaidView,
    AdminInvoiceMarkUnpaidView,
    AdminInvoiceSendView,
    AdminInvoicePrintView,
    ClientInvoiceListView,
    ClientInvoiceDetailView,
    ClientInvoicePrintView,
    ClientInvoiceCheckoutView,
    ClientInvoiceSyncStripeStatusView,
    ClientProposalListView,
    ClientProposalDetailView,
    ClientProposalRespondView,
    StripeWebhookView,
    PublicPaymentSessionCreateView,

    # Global Admin endpoints
    AdminGlobalInvoiceListView,
    AdminGlobalInvoiceDetailView,
    AdminGlobalInvoiceMarkPaidView,
    AdminGlobalInvoiceMarkUnpaidView,
    AdminGlobalInvoiceSendView,
    AdminGlobalInvoiceItemListCreateView,
    AdminGlobalInvoiceItemDetailView,
    AdminGlobalProposalListView,
    AdminGlobalPaymentListView,
    AdminGlobalBillingStatsView,
)


urlpatterns = [
    # Public Payment/Order Checkout Session creation
    path("payments/create-session/", PublicPaymentSessionCreateView.as_view(), name="public_payment_session_create"),

    # Stripe webhook
    path("billing/stripe/webhook/", StripeWebhookView.as_view(), name="stripe_webhook"),

    # Global Admin billing URLs
    path("admin/invoices/", AdminGlobalInvoiceListView.as_view(), name="admin_global_invoices"),
    path("admin/invoices/<int:pk>/", AdminGlobalInvoiceDetailView.as_view(), name="admin_global_invoice_detail"),
    path("admin/invoices/<int:pk>/mark-paid/", AdminGlobalInvoiceMarkPaidView.as_view(), name="admin_global_invoice_mark_paid"),
    path("admin/invoices/<int:pk>/mark-unpaid/", AdminGlobalInvoiceMarkUnpaidView.as_view(), name="admin_global_invoice_mark_unpaid"),
    path("admin/invoices/<int:pk>/send/", AdminGlobalInvoiceSendView.as_view(), name="admin_global_invoice_send"),
    path("admin/invoices/<int:invoice_id>/items/", AdminGlobalInvoiceItemListCreateView.as_view(), name="admin_global_invoice_items"),
    path("admin/invoices/<int:invoice_id>/items/<int:pk>/", AdminGlobalInvoiceItemDetailView.as_view(), name="admin_global_invoice_item_detail"),
    path("admin/proposals/", AdminGlobalProposalListView.as_view(), name="admin_global_proposals"),
    path("admin/payments/", AdminGlobalPaymentListView.as_view(), name="admin_global_payments"),
    path("admin/billing/stats/", AdminGlobalBillingStatsView.as_view(), name="admin_global_billing_stats"),

    # Project-context Admin - Proposals
    path("admin/projects/<str:project_id>/proposals/", AdminProposalListCreateView.as_view(), name="admin_proposal_list"),
    path("admin/proposals/<int:pk>/", AdminProposalDetailView.as_view(), name="admin_proposal_detail"),
    path("admin/proposals/<int:pk>/send/", AdminProposalSendView.as_view(), name="admin_proposal_send"),

    # Project-context Admin - Invoices
    path("admin/projects/<str:project_id>/invoices/", AdminInvoiceListCreateView.as_view(), name="admin_invoice_list"),
    path("admin/projects/<str:project_id>/invoices/<int:pk>/", AdminInvoiceDetailView.as_view(), name="admin_invoice_detail"),
    path("admin/projects/<str:project_id>/invoices/<int:pk>/send/", AdminInvoiceSendView.as_view(), name="admin_invoice_send"),
    path("admin/projects/<str:project_id>/invoices/<int:pk>/mark-paid/", AdminInvoiceMarkPaidView.as_view(), name="admin_invoice_mark_paid"),
    path("admin/projects/<str:project_id>/invoices/<int:pk>/mark-unpaid/", AdminInvoiceMarkUnpaidView.as_view(), name="admin_invoice_mark_unpaid"),
    path("admin/projects/<str:project_id>/invoices/<int:pk>/print/", AdminInvoicePrintView.as_view(), name="admin_invoice_print"),

    # Project-context Admin - Invoice Items
    path("admin/projects/<str:project_id>/invoices/<int:invoice_id>/items/", AdminInvoiceItemListCreateView.as_view(), name="admin_invoice_item_list"),
    path("admin/projects/<str:project_id>/invoices/<int:invoice_id>/items/<int:pk>/", AdminInvoiceItemDetailView.as_view(), name="admin_invoice_item_detail"),

    # Client - Invoices (read only)
    path("client/projects/<str:project_id>/invoices/", ClientInvoiceListView.as_view(), name="client_invoice_list"),
    path("client/projects/<str:project_id>/invoices/<int:pk>/", ClientInvoiceDetailView.as_view(), name="client_invoice_detail"),
    path("client/projects/<str:project_id>/invoices/<int:pk>/print/", ClientInvoicePrintView.as_view(), name="client_invoice_print"),
    path("client/projects/<str:project_id>/invoices/<int:pk>/checkout/", ClientInvoiceCheckoutView.as_view(), name="client_invoice_checkout"),
    path("client/projects/<str:project_id>/invoices/<int:pk>/sync-stripe/", ClientInvoiceSyncStripeStatusView.as_view(), name="client_invoice_sync_stripe"),

    # Client - Proposals
    path("client/projects/<str:project_id>/proposals/", ClientProposalListView.as_view(), name="client_proposal_list"),
    path("client/projects/<str:project_id>/proposals/<int:pk>/", ClientProposalDetailView.as_view(), name="client_proposal_detail"),
    path("client/projects/<str:project_id>/proposals/<int:pk>/respond/", ClientProposalRespondView.as_view(), name="client_proposal_respond"),
]
