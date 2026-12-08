import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import LocalTime from '@/components/admin/projects/LocalTime';
import { getFullAvatarUrl } from '@/lib/api';
import MessageSellerButton from '@/components/chat/MessageSellerButton';

const initials = (name) =>
    (name || '?')
        .split(/\s+/)
        .filter(Boolean)
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();

function PersonCard({ title, name, subtitle, avatar, timeZone, action }) {
    return (
        <Card className="gap-3">
            <CardHeader>
                <CardTitle className="text-sm">{title}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
                <div className="flex items-center gap-3">
                    <Avatar className="size-10">
                        {avatar && <AvatarImage src={getFullAvatarUrl(avatar)} alt="" />}
                        <AvatarFallback className="text-xs">{initials(name)}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">{name}</p>
                        {subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}
                    </div>
                </div>
                <LocalTime timeZone={timeZone} />
                {action}
            </CardContent>
        </Card>
    );
}

/** The buyer, for the seller and staff. */
export function ClientCard({ project }) {
    const c = project.client ?? project.client_profile;
    if (!c) return null;
    const name = c.full_name || c.name || project.client_name || c.username || 'Client';
    return (
        <PersonCard
            title="Client"
            name={name}
            subtitle={[c.company_name, c.country].filter(Boolean).join(' · ')}
            avatar={c.avatar}
            timeZone={c.timezone}
        />
    );
}

/** The assigned seller, for the buyer and staff. */
export function SellerCard({ project, viewer }) {
    const s = project.seller_profile;
    const name = s?.display_name || s?.full_name || s?.name || project.assigned_to_name;
    if (!name) return null;
    return (
        <PersonCard
            title={viewer === 'client' ? 'Your developer' : 'Assigned seller'}
            name={name}
            subtitle={[s?.title_headline, s?.country].filter(Boolean).join(' · ')}
            avatar={s?.avatar || project.assigned_to_avatar}
            timeZone={s?.timezone}
            action={
                viewer === 'client' && s?.id ? (
                    <MessageSellerButton sellerRef={s.id} variant="outline" size="sm" className="w-full" label={`Message ${name}`} />
                ) : null
            }
        />
    );
}
