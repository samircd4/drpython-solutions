'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Loader2, Send } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useMe } from '@/hooks/useMe';
import { useCreateLead } from '@/hooks/useCreateLead';
import { LEAD_FIELD_MAP, contactSchema, contactToLead } from '@/lib/schemas/leads';

const EMPTY = { name: '', email: '', message: '' };

export default function ContactForm() {
    const { data: me } = useMe();
    const createLead = useCreateLead();
    const form = useForm({ resolver: zodResolver(contactSchema), defaultValues: EMPTY });

    // Prefill for signed-in users without overwriting what they typed.
    useEffect(() => {
        if (!me) return;
        const fullName = `${me.first_name || ''} ${me.last_name || ''}`.trim() || me.username || '';
        if (!form.getValues('name') && fullName) form.setValue('name', fullName);
        if (!form.getValues('email') && me.email) form.setValue('email', me.email);
    }, [me, form]);

    const onSubmit = (values) =>
        createLead.mutate(contactToLead(values), {
            onSuccess: () => form.reset(EMPTY),
            onError: (err) => {
                Object.entries(err?.data ?? {}).forEach(([field, msgs]) => {
                    const name = LEAD_FIELD_MAP[field];
                    if (name) form.setError(name, { message: Array.isArray(msgs) ? msgs[0] : String(msgs) });
                });
            },
        });

    if (createLead.isSuccess) {
        return (
            <div className="rounded-2xl border border-border bg-card p-6 md:p-8" role="status">
                <CheckCircle2 className="size-8 text-brand-ink" aria-hidden="true" />
                <h2 className="mt-4 text-2xl font-semibold tracking-tight">Message sent</h2>
                <p className="mt-2 max-w-prose leading-relaxed text-muted-foreground">
                    Thanks. We&apos;ll reply by email. If it&apos;s a project, you can also send a structured brief now.
                </p>
                <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                    <Button asChild className="h-11">
                        <Link href="/start-project">Send a project brief</Link>
                    </Button>
                    <Button variant="outline" className="h-11" onClick={() => createLead.reset()}>
                        Send another message
                    </Button>
                </div>
            </div>
        );
    }

    const err = createLead.error;
    const fieldErrorsOnly = err?.data && Object.keys(err.data).every((k) => LEAD_FIELD_MAP[k]);

    return (
        <Form {...form}>
            <form
                onSubmit={form.handleSubmit(onSubmit)}
                noValidate
                className="space-y-5 rounded-2xl border border-border bg-card p-6 md:p-8"
                aria-labelledby="contact-form-title"
            >
                <h2 id="contact-form-title" className="text-2xl font-semibold tracking-tight">
                    Send a message
                </h2>

                {err && !fieldErrorsOnly ? (
                    <Alert variant="destructive">
                        <AlertTitle>Your message wasn&apos;t sent</AlertTitle>
                        <AlertDescription>
                            {err.data?.detail || err.message || 'Please try again, or email us directly.'}
                        </AlertDescription>
                    </Alert>
                ) : null}

                <div className="grid gap-5 sm:grid-cols-2">
                    <FormField
                        control={form.control}
                        name="name"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Name</FormLabel>
                                <FormControl>
                                    <Input autoComplete="name" className="h-11" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="email"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Email</FormLabel>
                                <FormControl>
                                    <Input type="email" autoComplete="email" className="h-11" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                </div>

                <FormField
                    control={form.control}
                    name="message"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Message</FormLabel>
                            <FormControl>
                                <Textarea rows={6} placeholder="What do you need help with?" {...field} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />

                <Button type="submit" className="h-11 w-full gap-2 sm:w-auto" disabled={createLead.isPending}>
                    {createLead.isPending ? (
                        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    ) : (
                        <Send className="size-4" aria-hidden="true" />
                    )}
                    {createLead.isPending ? 'Sending…' : 'Send message'}
                </Button>
            </form>
        </Form>
    );
}
