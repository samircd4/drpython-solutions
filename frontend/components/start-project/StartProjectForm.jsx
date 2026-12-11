'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2, Send } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
    Form,
    FormControl,
    FormDescription,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from '@/components/ui/form';
import { useMe } from '@/hooks/useMe';
import { useCreateLead, useCreateProjectRequest } from '@/hooks/useCreateLead';
import {
    BUDGET_RANGES,
    PROJECT_TYPES,
    TIMELINES,
    startProjectSchema,
    startProjectToLead,
    startProjectToRequest,
} from '@/lib/schemas/project';

const STEPS = [
    { title: 'Kind of work', fields: ['service'] },
    { title: 'Budget and timing', fields: ['budget', 'timeline'] },
    { title: 'About you', fields: ['name', 'email', 'company', 'description'] },
    { title: 'Review', fields: [] },
];

/** A radio option styled as a selectable card (whole card is the label). */
function ChoiceCard({ value, title, hint, className }) {
    return (
        <FormItem className={className}>
            <FormLabel
                className={cn(
                    'flex h-full min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-border bg-card p-4 font-normal transition-colors hover:border-primary/50',
                    'has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-accent has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                )}
            >
                <FormControl>
                    <RadioGroupItem value={value} className="mt-0.5" />
                </FormControl>
                <span>
                    <span className="block font-semibold text-foreground">{title}</span>
                    {hint ? <span className="mt-0.5 block text-sm text-muted-foreground">{hint}</span> : null}
                </span>
            </FormLabel>
        </FormItem>
    );
}

function Progress({ step }) {
    return (
        <ol className="flex flex-wrap items-center gap-x-3 gap-y-2 font-mono text-xs text-muted-foreground" aria-label="Form progress">
            {STEPS.map((s, i) => {
                const state = i < step ? 'done' : i === step ? 'current' : 'todo';
                return (
                    <li key={s.title} className="flex items-center gap-2" aria-current={state === 'current' ? 'step' : undefined}>
                        <span
                            className={cn(
                                'inline-flex size-6 items-center justify-center rounded-full border border-border',
                                state === 'current' && 'border-primary bg-primary text-primary-foreground',
                                state === 'done' && 'border-primary text-brand-ink',
                            )}
                        >
                            {i + 1}
                        </span>
                        <span className={cn('hidden sm:inline', state === 'current' && 'font-medium text-foreground')}>{s.title}</span>
                        {i < STEPS.length - 1 ? <span aria-hidden="true" className="h-px w-4 bg-border" /> : null}
                    </li>
                );
            })}
        </ol>
    );
}

export default function StartProjectForm({ initialBrief = '' }) {
    const [step, setStep] = useState(0);
    const headingRef = useRef(null);
    const { data: me } = useMe();
    const createLead = useCreateLead();
    const createRequest = useCreateProjectRequest();
    // A signed-in client's brief becomes a project waiting for approval; a visitor's is a lead.
    const asProject = Boolean(me && !me.is_staff);
    const sending = asProject ? createRequest : createLead;

    const form = useForm({
        resolver: zodResolver(startProjectSchema),
        defaultValues: {
            service: undefined,
            budget: undefined,
            timeline: undefined,
            name: '',
            email: '',
            company: '',
            description: initialBrief.slice(0, 2000),
        },
        shouldUnregister: false,
    });
    const values = useWatch({ control: form.control });

    useEffect(() => {
        if (!me) return;
        const fullName = `${me.first_name || ''} ${me.last_name || ''}`.trim() || me.username || '';
        if (!form.getValues('name') && fullName) form.setValue('name', fullName);
        if (!form.getValues('email') && me.email) form.setValue('email', me.email);
    }, [me, form]);

    const goTo = (next) => {
        setStep(next);
        // Move focus to the step heading so keyboard and screen reader users land on the new step.
        requestAnimationFrame(() => headingRef.current?.focus());
    };

    const next = async () => {
        const ok = await form.trigger(STEPS[step].fields, { shouldFocus: true });
        if (ok) goTo(Math.min(step + 1, STEPS.length - 1));
    };

    const onSubmit = (values) =>
        asProject ? createRequest.mutate(startProjectToRequest(values)) : createLead.mutate(startProjectToLead(values));

    if (createRequest.isSuccess) {
        return (
            <div className="rounded-2xl border border-border bg-card p-6 md:p-10" role="status">
                <CheckCircle2 className="size-10 text-brand-ink" aria-hidden="true" />
                <h2 className="mt-4 font-display text-3xl font-semibold tracking-tight">Request sent</h2>
                <p className="mt-3 max-w-prose text-lg leading-relaxed text-muted-foreground">
                    Your project is waiting for approval. We&apos;ll pick a seller for it and you&apos;ll get a
                    notification when work starts.
                </p>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                    <Button asChild className="h-11">
                        <Link href={`/dashboard/projects/${createRequest.data?.id}`}>Open the project</Link>
                    </Button>
                    <Button asChild variant="outline" className="h-11">
                        <Link href="/dashboard/projects">All projects</Link>
                    </Button>
                </div>
            </div>
        );
    }

    if (createLead.isSuccess) {
        return (
            <div className="rounded-2xl border border-border bg-card p-6 md:p-10" role="status">
                <CheckCircle2 className="size-10 text-brand-ink" aria-hidden="true" />
                <h2 className="mt-4 font-display text-3xl font-semibold tracking-tight">Brief received</h2>
                <p className="mt-3 max-w-prose text-lg leading-relaxed text-muted-foreground">
                    Thanks, {form.getValues('name').split(' ')[0]}. We&apos;ll read it and reply to{' '}
                    <span className="font-medium text-foreground">{form.getValues('email')}</span> with questions or a first scope
                    and price.
                </p>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                    <Button asChild className="h-11">
                        <Link href="/portfolio">See past projects</Link>
                    </Button>
                    <Button asChild variant="outline" className="h-11">
                        <Link href="/our-process">How a project runs</Link>
                    </Button>
                </div>
            </div>
        );
    }

    const review = [
        { label: 'Kind of work', value: values.service, step: 0 },
        { label: 'Budget', value: values.budget || 'Not given', step: 1 },
        { label: 'Timeline', value: values.timeline || 'Not given', step: 1 },
        { label: 'Name', value: values.name, step: 2 },
        { label: 'Email', value: values.email, step: 2 },
        { label: 'Company', value: values.company || 'Not given', step: 2 },
    ];

    return (
        <Form {...form}>
            <form
                onSubmit={form.handleSubmit(onSubmit)}
                noValidate
                className="space-y-8 rounded-2xl border border-border bg-card p-6 md:p-10"
                aria-labelledby="step-heading"
            >
                <Progress step={step} />

                <h2 id="step-heading" ref={headingRef} tabIndex={-1} className="font-display text-2xl font-semibold tracking-tight outline-none md:text-3xl">
                    <span className="sr-only">
                        Step {step + 1} of {STEPS.length}:{' '}
                    </span>
                    {step === 0 && 'What do you need?'}
                    {step === 1 && 'Budget and timing'}
                    {step === 2 && 'About you and the job'}
                    {step === 3 && 'Check and send'}
                </h2>

                {step === 0 ? (
                    <FormField
                        control={form.control}
                        name="service"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel className="sr-only">Kind of work</FormLabel>
                                <FormControl>
                                    <RadioGroup value={field.value ?? ''} onValueChange={field.onChange} className="grid gap-3 sm:grid-cols-2">
                                        {PROJECT_TYPES.map((p) => (
                                            <ChoiceCard key={p.value} value={p.value} title={p.value} hint={p.hint} />
                                        ))}
                                    </RadioGroup>
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                ) : null}

                {step === 1 ? (
                    <div className="space-y-8">
                        <FormField
                            control={form.control}
                            name="budget"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel className="text-base">Budget (optional)</FormLabel>
                                    <FormControl>
                                        <RadioGroup value={field.value ?? ''} onValueChange={field.onChange} className="grid grid-cols-2 gap-3 md:grid-cols-4">
                                            {BUDGET_RANGES.map((b) => (
                                                <ChoiceCard key={b} value={b} title={b} />
                                            ))}
                                        </RadioGroup>
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="timeline"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel className="text-base">When do you need it? (optional)</FormLabel>
                                    <FormControl>
                                        <RadioGroup value={field.value ?? ''} onValueChange={field.onChange} className="grid gap-3 sm:grid-cols-3">
                                            {TIMELINES.map((t) => (
                                                <ChoiceCard key={t.value} value={t.value} title={t.value} hint={t.hint} />
                                            ))}
                                        </RadioGroup>
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                    </div>
                ) : null}

                {step === 2 ? (
                    <div className="space-y-5">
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
                            name="company"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Company (optional)</FormLabel>
                                    <FormControl>
                                        <Input autoComplete="organization" className="h-11" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="description"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>What do you do by hand today, and what should change?</FormLabel>
                                    <FormControl>
                                        <Textarea rows={7} {...field} />
                                    </FormControl>
                                    <FormDescription>Links to the sites, tools or spreadsheets involved help a lot.</FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                    </div>
                ) : null}

                {step === 3 ? (
                    <div className="space-y-6">
                        <dl className="grid gap-x-6 gap-y-4 rounded-xl border border-border p-5 sm:grid-cols-2">
                            {review.map((r) => (
                                <div key={r.label} className="min-w-0">
                                    <dt className="text-sm text-muted-foreground">{r.label}</dt>
                                    <dd className="break-words font-medium text-foreground">{r.value}</dd>
                                </div>
                            ))}
                        </dl>
                        <div className="rounded-xl border border-border p-5">
                            <p className="text-sm text-muted-foreground">The job</p>
                            <p className="mt-1 whitespace-pre-line break-words text-foreground">{values.description}</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {[0, 1, 2].map((s) => (
                                <Button key={s} type="button" variant="ghost" className="h-11" onClick={() => goTo(s)}>
                                    Edit {STEPS[s].title.toLowerCase()}
                                </Button>
                            ))}
                        </div>
                        {sending.isError ? (
                            <Alert variant="destructive">
                                <AlertTitle>Your brief wasn&apos;t sent</AlertTitle>
                                <AlertDescription>
                                    {sending.error?.data?.detail || sending.error?.message || 'Please try again.'}
                                </AlertDescription>
                            </Alert>
                        ) : null}
                    </div>
                ) : null}

                <div className="flex flex-col-reverse gap-3 border-t border-border pt-6 sm:flex-row sm:justify-between">
                    <Button
                        type="button"
                        variant="outline"
                        className={cn('h-11 gap-2', step === 0 && 'invisible')}
                        onClick={() => goTo(Math.max(step - 1, 0))}
                        aria-hidden={step === 0}
                        tabIndex={step === 0 ? -1 : undefined}
                    >
                        <ArrowLeft className="size-4" aria-hidden="true" />
                        Back
                    </Button>
                    {/* Separate keys: React must not reuse the Continue button as the submit button, or
                        the browser submits the form from the click that only moved to the review step. */}
                    {step < STEPS.length - 1 ? (
                        <Button key="next" type="button" className="h-11 gap-2" onClick={next}>
                            Continue
                            <ArrowRight className="size-4" aria-hidden="true" />
                        </Button>
                    ) : (
                        <Button key="submit" type="submit" className="h-11 gap-2 hover:shadow-glow-teal" disabled={sending.isPending}>
                            {sending.isPending ? (
                                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                            ) : (
                                <Send className="size-4" aria-hidden="true" />
                            )}
                            {sending.isPending ? 'Sending…' : 'Send brief'}
                        </Button>
                    )}
                </div>
            </form>
        </Form>
    );
}
