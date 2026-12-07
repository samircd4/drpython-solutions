'use client';

import { useState } from 'react';
import { Check, ChevronsUpDown, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useAdminServices } from '@/hooks/useAdminServices';
import { usePatchProject } from '@/hooks/useAdminProjects';
import { cn } from '@/lib/utils';

const CUSTOM = '__custom__';

/** Staff pick the service by title or ID; "Custom project" clears it. The price is not touched. */
export function ServicePicker({ project, disabled }) {
    const [open, setOpen] = useState(false);
    const { data: services = [], isPending, isError } = useAdminServices();
    const patch = usePatchProject(project.id);
    const current = project.service_id ?? project.service ?? null;

    const choose = (id) => {
        setOpen(false);
        if (String(id ?? '') === String(current ?? '')) return;
        patch.mutate({ service: id });
    };

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={open}
                    aria-label="Service"
                    className="w-full justify-between font-normal"
                    disabled={disabled || patch.isPending}
                >
                    <span className="truncate">{project.service_title || 'Custom project'}</span>
                    {patch.isPending ? <Loader2 className="animate-spin" /> : <ChevronsUpDown className="opacity-50" />}
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-(--radix-popover-trigger-width) min-w-64 p-0" align="start">
                <Command>
                    <CommandInput placeholder="Search by title or ID…" />
                    <CommandList>
                        <CommandEmpty>{isPending ? 'Loading services…' : isError ? 'Could not load services.' : 'No service found.'}</CommandEmpty>
                        <CommandGroup>
                            <CommandItem value={CUSTOM} keywords={['custom', 'none']} onSelect={() => choose(null)}>
                                <Check className={cn(current == null ? 'opacity-100' : 'opacity-0')} />
                                Custom project
                            </CommandItem>
                            {services.map((s) => (
                                <CommandItem key={s.id} value={String(s.id)} keywords={[s.title ?? '']} onSelect={() => choose(s.id)}>
                                    <Check className={cn(String(s.id) === String(current) ? 'opacity-100' : 'opacity-0')} />
                                    <span className="truncate">{s.title}</span>
                                    <span className="ml-auto font-mono text-xs text-muted-foreground">{s.id}</span>
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    </CommandList>
                </Command>
            </PopoverContent>
        </Popover>
    );
}

/** The service the project was bought from. Staff can change it while the project is open. */
export default function ServiceCard({ project, viewer, locked }) {
    return (
        <Card className="gap-3">
            <CardHeader>
                <CardTitle className="text-sm">Service</CardTitle>
            </CardHeader>
            <CardContent className="text-sm">
                {viewer === 'staff' && !locked ? (
                    <ServicePicker project={project} />
                ) : (
                    <p className={project.service_title ? 'text-foreground' : 'text-muted-foreground'}>{project.service_title || 'Custom project'}</p>
                )}
            </CardContent>
        </Card>
    );
}
