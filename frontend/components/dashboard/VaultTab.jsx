'use client';

import Link from 'next/link';
import { Download, FileText, FolderLock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyState, ErrorState, PageHeader } from '@/components/admin/PageState';
import useDashboard, { useDashboardData } from '@/hooks/useDashboard';
import { vaultFilesOf } from '@/hooks/useDashboardProjects';
import { formatBytes } from '@/lib/utils/formatters';

const formatDate = (value) => (value ? new Date(value).toLocaleDateString() : '—');

function DownloadButton({ file }) {
    if (!file.file_url) return <span className="text-sm text-muted-foreground">Unavailable</span>;
    return (
        <Button asChild variant="outline" size="sm">
            <a href={file.file_url} target="_blank" rel="noopener noreferrer" aria-label={`Download ${file.name}`}>
                <Download /> Download
            </a>
        </Button>
    );
}

/** Dashboard → Vault: every file delivered on the user's projects, newest first. */
export default function VaultTab() {
    const { activeRole } = useDashboard();
    const { projects, projectsLoading, projectsError, refetchProjects } = useDashboardData();
    const isSeller = activeRole === 'seller';
    const files = vaultFilesOf(projects).sort((a, b) => String(b.uploaded_at || '').localeCompare(String(a.uploaded_at || '')));

    return (
        <div className="space-y-6">
            <PageHeader
                title={isSeller ? 'Deliverables vault' : 'Secure vault'}
                description={isSeller ? 'Files you have delivered on your assigned projects.' : 'Briefs and deliverables from all your projects.'}
            />

            {projectsLoading ? (
                <div className="space-y-2" aria-busy="true">
                    <span className="sr-only">Loading files…</span>
                    {[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 rounded-lg" />)}
                </div>
            ) : projectsError ? (
                <ErrorState title="Could not load your files" error={projectsError} onRetry={refetchProjects} />
            ) : files.length === 0 ? (
                <Card>
                    <EmptyState
                        icon={FolderLock}
                        title="No files yet"
                        description={isSeller
                            ? 'Upload deliverables from a project page and they appear here.'
                            : 'Deliverables appear here as soon as they are uploaded to one of your projects.'}
                    >
                        <Button asChild variant="outline" size="sm" className="mt-2">
                            <Link href="/dashboard/projects">Go to projects</Link>
                        </Button>
                    </EmptyState>
                </Card>
            ) : (
                <>
                    {/* Phones: one card per file. */}
                    <ul className="space-y-2 md:hidden" aria-label="Files">
                        {files.map((file) => (
                            <li key={`${file.projectId}-${file.id}`}>
                                <Card className="gap-3 px-4 py-3">
                                    <div className="flex items-start gap-3">
                                        <FileText className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-sm font-medium text-foreground">{file.name || 'Untitled file'}</p>
                                            <p className="text-xs text-muted-foreground">
                                                {file.projectName} · {formatBytes(file.size)} · {formatDate(file.uploaded_at)}
                                            </p>
                                        </div>
                                    </div>
                                    <DownloadButton file={file} />
                                </Card>
                            </li>
                        ))}
                    </ul>

                    {/* md and up: a table. */}
                    <Card className="hidden py-0 md:block">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="pl-4">File</TableHead>
                                    <TableHead>Project</TableHead>
                                    <TableHead>Size</TableHead>
                                    <TableHead>Added</TableHead>
                                    <TableHead className="pr-4 text-right">
                                        <span className="sr-only">Download</span>
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {files.map((file) => (
                                    <TableRow key={`${file.projectId}-${file.id}`}>
                                        <TableCell className="max-w-72 pl-4">
                                            <span className="flex items-center gap-2">
                                                <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                                                <span className="truncate font-medium text-foreground">{file.name || 'Untitled file'}</span>
                                            </span>
                                        </TableCell>
                                        <TableCell className="max-w-56">
                                            <Link href={`/dashboard/projects/${file.projectId}`} className="block truncate text-muted-foreground hover:text-primary hover:underline">
                                                {file.projectName}
                                            </Link>
                                        </TableCell>
                                        <TableCell className="tabular-nums text-muted-foreground">{formatBytes(file.size)}</TableCell>
                                        <TableCell className="text-muted-foreground">{formatDate(file.uploaded_at)}</TableCell>
                                        <TableCell className="pr-4 text-right">
                                            <DownloadButton file={file} />
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </Card>
                </>
            )}
        </div>
    );
}
