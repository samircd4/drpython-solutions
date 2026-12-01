'use client';

import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Textarea } from '@/components/ui/textarea';
import { projectBriefSchema } from '@/lib/schemas/project';

/** One-field start: the text carries over to /start-project as the project description. */
export default function HomeCtaForm() {
    const router = useRouter();
    const form = useForm({
        resolver: zodResolver(projectBriefSchema),
        defaultValues: { brief: '' },
    });

    const onSubmit = ({ brief }) => {
        router.push(`/start-project?brief=${encodeURIComponent(brief)}`);
    };

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-3" noValidate>
                <FormField
                    control={form.control}
                    name="brief"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-base text-foreground">What do you do by hand today?</FormLabel>
                            <FormControl>
                                <Textarea
                                    rows={4}
                                    placeholder="e.g. Every Monday I copy prices from 5 supplier sites into a spreadsheet…"
                                    className="resize-none bg-card text-base text-foreground"
                                    {...field}
                                />
                            </FormControl>
                            <FormDescription>You&apos;ll add contact details and budget on the next page.</FormDescription>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                <Button type="submit" size="lg" className="h-12 text-base">
                    Continue
                    <ArrowRight aria-hidden="true" />
                </Button>
            </form>
        </Form>
    );
}
