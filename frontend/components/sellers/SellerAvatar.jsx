import { cn } from '@/lib/utils';
import { getFullAvatarUrl } from '@/lib/api';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { sellerInitials } from '@/lib/seller-utils';

/** A seller's real avatar with an initials fallback. Decorative: the name is always next to it. */
export default function SellerAvatar({ name, src, className, fallbackClassName }) {
    const url = src ? getFullAvatarUrl(src) : null;
    return (
        <Avatar className={cn('size-8', className)}>
            {url ? <AvatarImage src={url} alt="" className="object-cover" /> : null}
            <AvatarFallback className={cn('bg-accent text-xs font-semibold text-brand-ink', fallbackClassName)}>
                {sellerInitials(name)}
            </AvatarFallback>
        </Avatar>
    );
}
