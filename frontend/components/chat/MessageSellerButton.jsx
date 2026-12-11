'use client';

import Link from 'next/link';
import { MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMe } from '@/hooks/useMe';
import { loginHref } from '@/lib/schemas/auth';

/**
 * "Message" for a seller (on their profile, a service page, a project). A signed-in member
 * goes to the dashboard's Messages tab with that seller's conversation open (it starts
 * with their first message). A visitor gets the same button, pointing at the sign-in page,
 * which brings them back to that conversation; `visitorExtra` (e.g. the Contact form) is
 * shown beside it for visitors only. Staff and the seller themselves see nothing.
 *
 * `sellerRef` is the seller's SLR- id or public slug.
 */
export default function MessageSellerButton({
    sellerRef,
    visitorExtra = null,
    variant = 'default',
    size = 'default',
    className,
    label = 'Message',
}) {
    const { data: me } = useMe();
    if (!sellerRef) return null;
    const conversation = `/dashboard/comms?seller=${encodeURIComponent(sellerRef)}`;
    if (me) {
        const own = me.seller_profile && (me.seller_profile.id === sellerRef || me.seller_profile.slug === sellerRef);
        if (me.is_staff || own) return null;
    }
    const button = (
        <Button asChild variant={variant} size={size} className={className}>
            <Link href={me ? conversation : loginHref(conversation)}>
                <MessageSquare aria-hidden="true" />
                {label}
            </Link>
        </Button>
    );
    if (me || !visitorExtra) return button;
    return (
        <>
            {button}
            {visitorExtra}
        </>
    );
}
