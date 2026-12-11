'use client';

import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Loader2, Mail, Send } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useMe } from '@/hooks/useMe';
import { useContactSeller } from '@/hooks/usePublicSellers';
import { applyServerErrors } from '@/lib/form-errors';
import { SELLER_CONTACT_FIELD_MAP, sellerContactSchema, sellerContactToBody } from '@/lib/schemas/leads';

const EMPTY = { name: '', email: '', subject: '', message: '', budget: '' };
const FORM_FIELDS = Object.values(SELLER_CONTACT_FIELD_MAP);

/** "Contact seller": a Dialog with a short brief that becomes a lead tagged to this seller. */
export default function SellerContactDialog({ slug, sellerName, triggerClassName, variant = 'default' }) {
    const [open, setOpen] = useState(false);
    const [formError, setFormError] = useState('');
    const { data: me } = useMe();
    const contact = useContactSeller(slug);
    const form = useForm({ resolver: zodResolver(sellerContactSchema), defaultValues: EMPTY });

    // Prefill for signed-in users without overwriting what they typed.
    useEffect(() => {
        if (!me || !open) return;
        const fullName = `${me.first_name || ''} ${me.last_name || ''}`.trim() || me.username || '';
        if (!form.getValues('name') && fullName) form.setValue('name', fullName);
        if (!form.getValues('email') && me.email) form.setValue('email', me.email);
    }, [me, open, form]);

    const onOpenChange = (next) => {
        setOpen(next);
        // A sent message starts fresh next time; a draft is kept.
        if (!next && contact.isSuccess) {
            contact.reset();
            form.reset(EMPTY);
        }
        if (!next) setFormError('');
    };

    const onSubmit = (values) => {
        setFormError('');
        contact.mutate(sellerContactToBody(values), {
            onError: (err) => {
                // DRF names → form names, so field errors land on the right input.
                const mapped = { ...err, data: err?.data && typeof err.data === 'object' ? {} : err?.data };
                if (mapped.data) {
                    for (const [key, value] of Object.entries(err.data)) {
                        mapped.data[SELLER_CONTACT_FIELD_MAP[key] || key] = value;
                    }
                }
                const message =
                    err?.status === 429
                        ? 'Too many messages from this connection. Please wait a little and try again.'
                        : applyServerErrors(form, mapped, FORM_FIELDS, 'Your message wasn’t sent. Please try again.');
                setFormError(message);
            },
        });
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogTrigger asChild>
                <Button size="lg" variant={variant} className={triggerClassName ?? 'h-12 gap-2 px-6 text-base hover:shadow-glow-teal'}>
                    <Mail className="size-4" aria-hidden="true" />
                    Contact {sellerName}
                </Button>
            </DialogTrigger>
            <DialogContent className="theme-light max-h-[90dvh] overflow-y-auto bg-background text-foreground sm:max-w-lg">
                {contact.isSuccess ? (
                    <div role="status">
                        <DialogHeader>
                            <CheckCircle2 className="size-8 text-brand-ink" aria-hidden="true" />
                            <DialogTitle className="text-2xl">Message sent</DialogTitle>
                            <DialogDescription>
                                {`${sellerName} will reply by email. Our team sees the message too, so nothing gets lost.`}
                            </DialogDescription>
                        </DialogHeader>
                        <DialogFooter className="mt-6">
                            <Button className="h-11" onClick={() => onOpenChange(false)}>
                                Done
                            </Button>
                        </DialogFooter>
                    </div>
                ) : (
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-5">
                            <DialogHeader>
                                <DialogTitle className="text-2xl">Contact {sellerName}</DialogTitle>
                                <DialogDescription>
                                    {`Describe the work. ${sellerName} replies by email; your address isn’t shown publicly.`}
                                </DialogDescription>
                            </DialogHeader>

                            {formError ? (
                                <Alert variant="destructive">
                                    <AlertTitle>Your message wasn&apos;t sent</AlertTitle>
                                    <AlertDescription>{formError}</AlertDescription>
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
                                name="subject"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Subject</FormLabel>
                                        <FormControl>
                                            <Input placeholder="e.g. Scraper for 3 retail sites" className="h-11" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            <FormField
                                control={form.control}
                                name="message"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Message</FormLabel>
                                        <FormControl>
                                            <Textarea
                                                rows={6}
                                                placeholder="What should it do, which sites or tools are involved, and when do you need it?"
                                                {...field}
                                            />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            <FormField
                                control={form.control}
                                name="budget"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Budget (optional)</FormLabel>
                                        <FormControl>
                                            <Input placeholder="e.g. $300–$500" className="h-11" {...field} />
                                        </FormControl>
                                        <FormDescription>A rough range helps the seller scope the work.</FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            <DialogFooter>
                                <Button type="submit" className="h-11 w-full gap-2 sm:w-auto" disabled={contact.isPending}>
                                    {contact.isPending ? (
                                        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                                    ) : (
                                        <Send className="size-4" aria-hidden="true" />
                                    )}
                                    {contact.isPending ? 'Sending…' : 'Send message'}
                                </Button>
                            </DialogFooter>
                        </form>
                    </Form>
                )}
            </DialogContent>
        </Dialog>
    );
}
