'use client';

import { useRef, useState } from 'react';
import { Download, FileText, Loader2, Trash2, Upload } from 'lucide-react';
import { getFullAvatarUrl } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import ConfirmDialog from '@/components/admin/ConfirmDialog';
import RowActions from '@/components/admin/RowActions';
import { EmptyState } from '@/components/admin/PageState';
import { cn } from '@/lib/utils';
import { useDeleteProjectFile, useUploadProjectFile } from '@/hooks/useAdminProjects';
import { formatBytes } from '@/lib/project-meta';

const ADMIN_HOOKS = { useUpload: useUploadProjectFile, useDelete: useDeleteProjectFile };

/**
 * Deliverables shared with the client: upload (button or drop), download, delete. `hooks` picks the
 * endpoints (admin by default, `sellerFileHooks` for the seller; fixed while mounted). `locked` hides
 * upload and delete, which is also the read-only buyer view.
 */
export default function FilesPanel({ project, locked, hooks = ADMIN_HOOKS }) {
    const files = project.files ?? [];
    const upload = hooks.useUpload(project.id);
    const del = hooks.useDelete(project.id);
    const input = useRef(null);
    const [over, setOver] = useState(false);
    const [toDelete, setToDelete] = useState(null);

    const send = (list) => {
        for (const file of Array.from(list ?? [])) upload.mutate(file);
    };

    return (
        <div className="space-y-4">
            {!locked && (
                <div
                    onDragOver={(e) => {
                        e.preventDefault();
                        setOver(true);
                    }}
                    onDragLeave={() => setOver(false)}
                    onDrop={(e) => {
                        e.preventDefault();
                        setOver(false);
                        send(e.dataTransfer.files);
                    }}
                    className={cn(
                        'flex flex-col items-center gap-2 rounded-md border border-dashed px-4 py-6 text-center transition-colors duration-150',
                        over ? 'border-primary bg-primary/5' : 'border-border',
                    )}
                >
                    <Upload className="size-5 text-muted-foreground" aria-hidden />
                    <p className="text-sm text-foreground">Drop files here to share them with the client</p>
                    <Input
                        ref={input}
                        type="file"
                        multiple
                        className="sr-only"
                        tabIndex={-1}
                        aria-hidden
                        onChange={(e) => {
                            send(e.target.files);
                            e.target.value = '';
                        }}
                    />
                    <Button variant="outline" size="sm" onClick={() => input.current?.click()} disabled={upload.isPending}>
                        {upload.isPending ? <Loader2 className="animate-spin" /> : <Upload />}
                        {upload.isPending ? 'Uploading…' : 'Choose files'}
                    </Button>
                </div>
            )}

            {files.length === 0 ? (
                <EmptyState icon={FileText} title="No files yet" className="py-6" />
            ) : (
                <ul className="divide-y divide-border rounded-md border border-border" aria-label="Files">
                    {files.map((f) => {
                        const url = getFullAvatarUrl(f.file_url);
                        return (
                            <li key={f.id} className="flex items-center gap-3 px-3 py-2.5">
                                <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                                <div className="min-w-0 flex-1">
                                    <a
                                        href={url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="block truncate text-sm text-foreground underline-offset-4 hover:underline"
                                    >
                                        {f.name}
                                    </a>
                                    <p className="text-xs text-muted-foreground tabular-nums">
                                        {formatBytes(f.size)}
                                        {f.uploaded_at && ` · ${new Date(f.uploaded_at).toLocaleDateString()}`}
                                    </p>
                                </div>
                                <RowActions label={`Actions for ${f.name}`}>
                                    <DropdownMenuItem asChild>
                                        <a href={url} download={f.name} target="_blank" rel="noreferrer">
                                            <Download />
                                            Download
                                        </a>
                                    </DropdownMenuItem>
                                    {!locked && (
                                        <>
                                            <DropdownMenuSeparator />
                                            <DropdownMenuItem variant="destructive" onSelect={() => setToDelete(f)}>
                                                <Trash2 />
                                                Delete
                                            </DropdownMenuItem>
                                        </>
                                    )}
                                </RowActions>
                            </li>
                        );
                    })}
                </ul>
            )}

            <ConfirmDialog
                open={Boolean(toDelete)}
                onOpenChange={(o) => !o && setToDelete(null)}
                title="Delete this file?"
                description={toDelete ? `“${toDelete.name}” is removed for you and the client. This can't be undone.` : undefined}
                confirmLabel="Delete file"
                pending={del.isPending}
                onConfirm={() => del.mutate(toDelete.id, { onSuccess: () => setToDelete(null) })}
            />
        </div>
    );
}
