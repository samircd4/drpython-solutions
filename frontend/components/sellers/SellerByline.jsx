import Link from 'next/link';
import { cn } from '@/lib/utils';
import SellerAvatar from './SellerAvatar';
import { sellerHref } from '@/lib/seller-utils';

/**
 * Avatar + name of a seller or author. Links to /sellers/<slug> only when the API sent a slug,
 * which it does only while that profile is public. `raised` lifts the link above a card's
 * stretched link so it stays clickable.
 */
export default function SellerByline({ name, avatar, slug, className, avatarClassName, nameClassName, raised = false }) {
    const href = sellerHref(slug);
    const content = (
        <>
            <SellerAvatar name={name} src={avatar} className={avatarClassName} />
            <span className={cn('truncate', nameClassName)}>{name}</span>
        </>
    );

    if (!href) return <span className={cn('flex min-w-0 items-center gap-2', className)}>{content}</span>;

    return (
        <Link
            href={href}
            className={cn(
                'flex min-w-0 cursor-pointer items-center gap-2 rounded-sm underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                raised && 'relative z-10',
                className,
            )}
        >
            {content}
        </Link>
    );
}
