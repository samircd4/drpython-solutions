// Review status of a marketplace service (Service.approval_status on the API).
// Seller listings start as "pending" and go live when staff approve them.

export const APPROVAL = {
    pending: { label: 'Pending review', variant: 'secondary' },
    approved: { label: 'Approved', variant: 'outline' },
    rejected: { label: 'Changes requested', variant: 'destructive' },
};

/** One status for lists: review state first, then published / draft. */
export function serviceStatusLabel(service) {
    const status = service?.approval_status ?? 'approved';
    if (status !== 'approved') return APPROVAL[status]?.label ?? status;
    return service?.is_published ? 'Published' : 'Draft';
}

export const SERVICE_STATUS_OPTIONS = ['Published', 'Draft', 'Pending review', 'Changes requested'];
