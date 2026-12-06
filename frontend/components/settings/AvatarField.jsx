'use client';

import { useEffect, useId, useMemo, useRef } from 'react';
import { Camera, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { getFullAvatarUrl } from '@/lib/api';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

export function initialsOf(user) {
    if (user?.first_name && user?.last_name) return `${user.first_name[0]}${user.last_name[0]}`.toUpperCase();
    return (user?.username || '?').slice(0, 2).toUpperCase();
}

/**
 * Profile photo picker. The new file is only held here (`value` / `onChange`); it's uploaded
 * when the profile form is saved. "Undo" drops the picked file and shows the saved photo again.
 */
export default function AvatarField({ user, value, onChange, disabled }) {
    const inputId = useId();
    const fileRef = useRef(null);
    // A local preview of the picked file, released when it's replaced or dropped.
    const preview = useMemo(() => (value ? URL.createObjectURL(value) : null), [value]);
    useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

    function pick(file) {
        if (!file) return;
        if (!ALLOWED_TYPES.includes(file.type)) {
            toast.error('Use a JPEG, PNG, GIF or WebP image.');
            return;
        }
        if (file.size > MAX_BYTES) {
            toast.error('Use an image under 5 MB.');
            return;
        }
        onChange(file);
    }

    function undo() {
        onChange(null);
        if (fileRef.current) fileRef.current.value = '';
    }

    const src = preview || (user?.avatar ? getFullAvatarUrl(user.avatar) : null);

    return (
        <div className="flex items-center gap-4">
            <Avatar className="size-16 rounded-lg">
                {src && <AvatarImage src={src} alt="" className="object-cover" />}
                <AvatarFallback className="rounded-lg text-base">{initialsOf(user)}</AvatarFallback>
            </Avatar>
            <div className="space-y-1.5">
                <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => fileRef.current?.click()}>
                        <Camera />
                        {user?.avatar || value ? 'Change photo' : 'Upload photo'}
                    </Button>
                    {value && (
                        <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={undo}>
                            <Undo2 />
                            Undo
                        </Button>
                    )}
                </div>
                <p className="text-xs text-muted-foreground">
                    {value ? 'Save to use this photo.' : 'JPEG, PNG, GIF or WebP, up to 5 MB.'}
                </p>
                <input
                    id={inputId}
                    ref={fileRef}
                    type="file"
                    accept={ALLOWED_TYPES.join(',')}
                    className="sr-only"
                    tabIndex={-1}
                    aria-label="Profile photo"
                    disabled={disabled}
                    onChange={(e) => pick(e.target.files?.[0])}
                />
            </div>
        </div>
    );
}
