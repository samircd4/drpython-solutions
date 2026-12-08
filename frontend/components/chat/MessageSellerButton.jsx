'use client';

import Link from 'next/link';
import { MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMe } from '@/hooks/useMe';

/**
 * "Message" for a seller (on their profile, a service page, a project). A signed-in member
 * goes to the dashboard's Messages tab with that seller's conversation open (it starts
 * with their first message). A visitor gets `fallback` instead, usually the Contact form
 * that creates a lead. Staff and the seller themselves see nothing.
 *
 * `sellerRef` is the seller's SLR- id or public slug.
 */
export default function MessageSellerButton({
    sellerRef,
    fallback = null,
    variant = 'default',
    size = 'default',
    className,
    label = 'Message',
}) {
    const { data: me } = useMe();
    if (!sellerRef) return fallback;
    if (!me) return fallback;
    const own = me.seller_profile && (me.seller_profile.id === sellerRef || me.seller_profile.slug === sellerRef);
    if (me.is_staff || own) return null;
    return (
        <Button asChild variant={variant} size={size} className={className}>
            <Link href={`/dashboard/comms?seller=${encodeURIComponent(sellerRef)}`}>
                <MessageSquare aria-hidden="true" />
                {label}
            </Link>
        </Button>
    );
}
