'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, ArrowLeft, ArrowRight, Check, ExternalLink, Info, Loader2, Lock, Pencil, Send } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import GalleryField from '@/components/media/GalleryField';
import ImageUrlField from '@/components/media/ImageUrlField';
import { FaqFields, RoadmapFields } from '@/components/services/ItemListFields';
import { AdminReviewBar, SellerReviewNotice } from '@/components/services/ServiceReviewBar';
import { CategoryField, MarkdownField, Section, TextField } from '@/components/services/ServiceFields';
import StringListField from '@/components/services/StringListField';
import TierFields from '@/components/services/TierFields';
import {
    SERVICE_SCOPES,
    useSaveService,
    useUploadAdminServiceImage,
    useUploadSellerServiceImage,
} from '@/hooks/useServiceEditor';
import { useUnsavedWarning } from '@/hooks/useUnsavedWarning';
import { IMAGE_FILE_RULES, SERVICE_IMAGE_SIZE, imageSrc } from '@/lib/media';
import { SERVICE_LIMITS, TIER_KEYS, serviceErrorPaths, serviceSchema, toServiceFormValues, toServicePayload } from '@/lib/schemas/services';
import { formatPrice, parsePrice } from '@/lib/service-utils';
import { cn } from '@/lib/utils';

const FORM_ID = 'service-editor';
const DEFAULT_COVER = '/images/service-code.png';

/** The wizard. `fields` are validated before the next step opens. */
const STEPS = [
    { id: 'overview', title: 'Overview', hint: 'Name, category and description', fields: ['title', 'category_name', 'delivery_time', 'description', 'long_description'] },
    { id: 'packages', title: 'Packages', hint: 'Prices and what each package includes', fields: ['tiers'] },
    { id: 'details', title: 'Details', hint: 'Highlights, FAQ and delivery roadmap', fields: ['features', 'faqs', 'roadmap'] },
    { id: 'images', title: 'Images', hint: 'Cover and gallery, uploaded from your computer', fields: ['cover_image_url', 'gallery'] },
    { id: 'review', title: 'Review', hint: 'Check everything, then submit', fields: ['is_published', 'is_featured', 'badges'] },
];
const LAST = STEPS.length - 1;
const stepOfField = (path) => {
    const root = String(path).split('.')[0];
    const i = STEPS.findIndex((s) => s.fields.includes(root));
    return i === -1 ? 0 : i;
};

/** Step bar. Steps after the furthest one reached are locked. */
function Stepper({ step, maxReached, onGo, disabled }) {
    return (
        <nav aria-label="Service steps">
            <p className="mb-2 text-sm text-muted-foreground sm:hidden">
                Step {step + 1} of {STEPS.length}: <span className="font-medium text-foreground">{STEPS[step].title}</span>
            </p>
            <ol className="grid grid-cols-5 gap-1.5 sm:gap-2">
                {STEPS.map((s, i) => {
                    const done = i < step || (i <= maxReached && i !== step);
                    const current = i === step;
                    const locked = i > maxReached;
                    return (
                        <li key={s.id}>
                            <button
                                type="button"
                                onClick={() => onGo(i)}
                                disabled={disabled || locked}
                                aria-current={current ? 'step' : undefined}
                                aria-label={`Step ${i + 1}: ${s.title}${locked ? ' (complete the earlier steps first)' : ''}`}
                                className={cn(
                                    'group flex w-full flex-col gap-1.5 rounded-md text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed',
                                )}
                            >
                                <span
                                    className={cn(
                                        'h-1 w-full rounded-full transition-colors',
                                        current ? 'bg-primary' : done ? 'bg-primary/50' : 'bg-muted',
                                    )}
                                    aria-hidden
                                />
                                <span className="hidden items-center gap-2 sm:flex">
                                    <span
                                        className={cn(
                                            'flex size-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold tabular-nums',
                                            current && 'border-primary bg-primary text-primary-foreground',
                                            done && !current && 'border-primary/50 text-primary',
                                            locked && 'border-border text-muted-foreground',
                                        )}
                                        aria-hidden
                                    >
                                        {done && !current ? <Check className="size-3" /> : locked ? <Lock className="size-2.5" /> : i + 1}
                                    </span>
                                    <span className={cn('truncate text-sm', current ? 'font-medium text-foreground' : 'text-muted-foreground', !locked && !current && 'group-hover:text-foreground')}>
                                        {s.title}
                                    </span>
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ol>
        </nav>
    );
}

function SummaryRow({ label, children }) {
    return (
        <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3 py-2 text-sm">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 break-words text-foreground">{children || <span className="text-muted-foreground">—</span>}</dd>
        </div>
    );
}

function SummaryCard({ title, onEdit, children }) {
    return (
        <Card className="gap-2">
            <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle className="text-sm">{title}</CardTitle>
                <Button type="button" variant="ghost" size="sm" className="h-7" onClick={onEdit}>
                    <Pencil />
                    Edit
                    <span className="sr-only"> {title}</span>
                </Button>
            </CardHeader>
            <CardContent>
                <dl className="divide-y divide-border">{children}</dl>
            </CardContent>
        </Card>
    );
}

/** Last step: everything at a glance, then publishing (staff) or the review notice (sellers). */
function ReviewStep({ control, cfg, service, goTo, disabled }) {
    const v = useWatch({ control });
    const tiers = TIER_KEYS.filter((k) => v.tiers?.[k]?.enabled);
    const approved = !service || service.approval_status === 'approved' || !service.approval_status;
    const published = v.is_published;

    return (
        <div className="space-y-4">
            <SummaryCard title="Overview" onEdit={() => goTo(0)}>
                <SummaryRow label="Title">{v.title}</SummaryRow>
                <SummaryRow label="Category">{v.category_name}</SummaryRow>
                <SummaryRow label="Delivery">{v.delivery_time}</SummaryRow>
                <SummaryRow label="Summary">{v.description}</SummaryRow>
                <SummaryRow label="Description">
                    {v.long_description ? `${v.long_description.trim().split(/\s+/).length} words of Markdown` : null}
                </SummaryRow>
            </SummaryCard>
            <SummaryCard title="Packages" onEdit={() => goTo(1)}>
                {tiers.map((k) => {
                    const t = v.tiers[k];
                    return (
                        <SummaryRow key={k} label={t.name || k}>
                            <span className="font-mono tabular-nums">{formatPrice(parsePrice(t.price))}</span>
                            {' · '}
                            {t.delivery_time}
                            {' · '}
                            {t.revisions || 0} revision{Number(t.revisions) === 1 ? '' : 's'}
                            {t.features?.length ? ` · ${t.features.length} feature${t.features.length === 1 ? '' : 's'}` : ''}
                        </SummaryRow>
                    );
                })}
            </SummaryCard>
            <SummaryCard title="Details" onEdit={() => goTo(2)}>
                <SummaryRow label="Highlights">{v.features?.length ? v.features.join(', ') : null}</SummaryRow>
                <SummaryRow label="FAQ">{v.faqs?.length ? `${v.faqs.length} question${v.faqs.length === 1 ? '' : 's'}` : null}</SummaryRow>
                <SummaryRow label="Roadmap">{v.roadmap?.length ? v.roadmap.map((s, i) => `${i + 1}. ${s.title}`).join('  ') : null}</SummaryRow>
            </SummaryCard>
            <SummaryCard title="Images" onEdit={() => goTo(3)}>
                <SummaryRow label="Cover">
                    {v.cover_image_url ? (
                        // eslint-disable-next-line @next/next/no-img-element -- uploaded media
                        <img src={imageSrc(v.cover_image_url)} alt="Cover" className="h-16 w-28 rounded border border-border object-cover" />
                    ) : (
                        'Not set: the catalogue shows a placeholder.'
                    )}
                </SummaryRow>
                <SummaryRow label="Gallery">{v.gallery?.length ? `${v.gallery.length} image${v.gallery.length === 1 ? '' : 's'}` : null}</SummaryRow>
            </SummaryCard>

            {cfg.canCurate ? (
                <Section title="Publishing">
                    <FormField
                        control={control}
                        name="is_published"
                        render={({ field }) => (
                            <FormItem className="flex items-center justify-between gap-4">
                                <div className="space-y-0.5">
                                    <FormLabel>Published</FormLabel>
                                    <FormDescription>
                                        {!approved
                                            ? 'Approve this seller listing (above) to publish it.'
                                            : published
                                              ? 'Listed in the marketplace as soon as you save.'
                                              : 'Draft: hidden from the marketplace.'}
                                    </FormDescription>
                                    <FormMessage />
                                </div>
                                <FormControl>
                                    <Switch checked={field.value} onCheckedChange={field.onChange} disabled={disabled || !approved} />
                                </FormControl>
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={control}
                        name="is_featured"
                        render={({ field }) => (
                            <FormItem className="flex items-center justify-between gap-4">
                                <div className="space-y-0.5">
                                    <FormLabel>Featured</FormLabel>
                                    <FormDescription>Marks it as a featured service.</FormDescription>
                                </div>
                                <FormControl>
                                    <Switch checked={field.value} onCheckedChange={field.onChange} disabled={disabled} />
                                </FormControl>
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={control}
                        name="badges"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Badges</FormLabel>
                                <FormControl>
                                    <StringListField
                                        value={field.value}
                                        onChange={field.onChange}
                                        disabled={disabled}
                                        max={SERVICE_LIMITS.badges}
                                        maxLength={SERVICE_LIMITS.badgeLength}
                                        noun="badge"
                                        placeholder="e.g. Best value"
                                    />
                                </FormControl>
                                <FormDescription>Labels on the service card.</FormDescription>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                </Section>
            ) : (
                <Alert>
                    <Info />
                    <AlertDescription>
                        {service
                            ? 'If you changed anything, an admin reviews the listing again before the changes go live. Until then it is hidden from the marketplace.'
                            : 'An admin reviews every new service before it goes live. You can keep editing it while it waits, and you will see their note here if they ask for changes.'}
                    </AlertDescription>
                </Alert>
            )}
        </div>
    );
}

/**
 * Step-by-step editor for a marketplace service, shared by staff (`scope="admin"`) and sellers
 * (`scope="seller"`). `service` is the record to edit, or null for a new one.
 * - A step opens only once every earlier step is valid; Back / Next sit at the bottom and the
 *   last step has the submit button.
 * - Images are uploaded from the computer only.
 * - Sellers' listings wait for staff review; staff publish directly and review sellers' listings.
 */
/** What makes a good service image: the shape and size the catalogue card and service page show. */
function ImageSizeTip() {
    const { width, height, minWidth, minHeight } = SERVICE_IMAGE_SIZE;
    return (
        <Alert>
            <Info aria-hidden />
            <AlertDescription>
                <ul className="list-disc space-y-1 pl-4">
                    <li>
                        <span className="font-medium text-foreground">Shape:</span> landscape 16:10, the shape of the catalogue card. Other shapes are cropped to fit.
                    </li>
                    <li>
                        <span className="font-medium text-foreground">Size:</span> {width} × {height} px is ideal, at least {minWidth} × {minHeight} px. Smaller images look blurry on large screens.
                    </li>
                    <li>
                        <span className="font-medium text-foreground">File:</span> {IMAGE_FILE_RULES} Keep text and faces away from the edges.
                    </li>
                </ul>
            </AlertDescription>
        </Alert>
    );
}

export default function ServiceEditor({ scope, service = null }) {
    const router = useRouter();
    const cfg = SERVICE_SCOPES[scope];
    const isNew = !service;
    const form = useForm({ resolver: zodResolver(serviceSchema), defaultValues: toServiceFormValues(service) });
    const save = useSaveService(scope);
    const pending = save.isPending;
    const { control } = form;
    const [step, setStep] = useState(0);
    // An existing service has been through every step; a new one unlocks them one by one.
    const [maxReached, setMaxReached] = useState(isNew ? 0 : LAST);
    const [checking, setChecking] = useState(false);
    const [tierTab, setTierTab] = useState('basic');
    const useUpload = cfg.canCurate ? useUploadAdminServiceImage : useUploadSellerServiceImage;
    const hasUploadedCover = Boolean(service?.image && !service.image.endsWith(DEFAULT_COVER) && service.image !== service.cover_image_url);
    const publicHref = service ? `/services/${service.slug || service.id}` : null;
    const dirty = form.formState.isDirty;

    useUnsavedWarning(dirty && !pending && !save.isSuccess);

    const show = (i) => {
        setStep(i);
        setMaxReached((m) => Math.max(m, i));
        requestAnimationFrame(() => document.getElementById(FORM_ID)?.scrollIntoView?.({ block: 'start', behavior: 'smooth' }));
    };

    /** Package errors live in a tab: open the first tier with one and focus its field. */
    function revealTierError() {
        const key = TIER_KEYS.find((k) => form.getFieldState(`tiers.${k}`).invalid);
        if (!key) return;
        setTierTab(key);
        const field = Object.keys(form.getFieldState(`tiers.${key}`).error ?? {})[0];
        requestAnimationFrame(() => {
            try {
                if (field) form.setFocus(`tiers.${key}.${field}`);
            } catch {
                // switches and lists have no focusable ref; the open tab is enough
            }
        });
    }

    /** Validate one step's fields. Shows its errors (and focuses the first) when it fails. */
    async function stepIsValid(i) {
        const ok = await form.trigger(STEPS[i].fields, { shouldFocus: i === step });
        if (!ok && STEPS[i].id === 'packages') revealTierError();
        return ok;
    }

    async function next() {
        setChecking(true);
        const ok = await stepIsValid(step);
        setChecking(false);
        if (ok) show(Math.min(step + 1, LAST));
    }

    /** Going back is always allowed; going forward checks every step on the way. */
    async function goTo(target) {
        if (target <= step) return show(target);
        if (target > maxReached) return;
        setChecking(true);
        for (let i = step; i < target; i += 1) {
            if (!(await stepIsValid(i))) {
                setChecking(false);
                if (i !== step) show(i);
                return;
            }
        }
        setChecking(false);
        show(target);
    }

    const onSubmit = (values) =>
        save.mutate(
            { id: service?.id, payload: toServicePayload(values, { canCurate: cfg.canCurate }) },
            {
                onSuccess: () => router.push(cfg.listHref),
                onError: (err) => {
                    const paths = err?.status === 400 ? serviceErrorPaths(err.data) : [];
                    for (const [path, message] of paths) form.setError(path, { message });
                    if (paths.length === 0) {
                        form.setError('root', { message: err?.message || 'Could not save the service. Try again.' });
                        return;
                    }
                    form.setError('root', { message: 'Some fields need attention. They are marked on this step.' });
                    const first = Math.min(...paths.map(([p]) => stepOfField(p)));
                    show(first);
                    if (STEPS[first].id === 'packages') requestAnimationFrame(revealTierError);
                },
            },
        );

    /** A whole-form check failed on submit (only server-side rules can get here): open that step. */
    const onInvalid = (errs) => {
        const first = Math.min(...Object.keys(errs).map(stepOfField));
        show(first);
        if (STEPS[first].id === 'packages') requestAnimationFrame(revealTierError);
    };

    // Enter in a text box moves to the next step instead of submitting early.
    const handleFormSubmit = (e) => {
        if (step < LAST) {
            e.preventDefault();
            next();
            return undefined;
        }
        return form.handleSubmit(onSubmit, onInvalid)(e);
    };

    const submitLabel = cfg.needsReview
        ? isNew
            ? 'Submit for review'
            : 'Save and submit for review'
        : isNew
          ? 'Create service'
          : 'Save changes';
    const current = STEPS[step];

    return (
        <div className="mx-auto w-full max-w-4xl space-y-4">
            <div className="space-y-1">
                <Button asChild variant="ghost" size="sm" className="-ml-2 text-muted-foreground">
                    <Link href={cfg.listHref}>
                        <ArrowLeft />
                        {cfg.listLabel}
                    </Link>
                </Button>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div className="min-w-0">
                        <h1 className="truncate text-xl font-semibold text-foreground">{isNew ? 'New service' : service.title}</h1>
                        <p className="text-sm text-muted-foreground">{isNew ? 'Five short steps. Nothing is saved until you submit.' : `${service.id} · Edit service`}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {!isNew && service.is_published && service.approval_status !== 'pending' && (
                            <Button asChild variant="ghost" className="h-9">
                                <a href={publicHref} target="_blank" rel="noreferrer">
                                    <ExternalLink />
                                    View on site
                                </a>
                            </Button>
                        )}
                        <Button asChild variant="outline" className="h-9">
                            <Link href={cfg.listHref}>Cancel</Link>
                        </Button>
                    </div>
                </div>
            </div>

            {cfg.canCurate ? <AdminReviewBar service={service} dirty={dirty} /> : <SellerReviewNotice service={service} />}

            <Stepper step={step} maxReached={maxReached} onGo={goTo} disabled={pending || checking} />

            {form.formState.errors.root?.message && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>{form.formState.errors.root.message}</AlertDescription>
                </Alert>
            )}

            <Form {...form}>
                <form id={FORM_ID} onSubmit={handleFormSubmit} noValidate className="scroll-mt-20 space-y-4">
                    <div className="space-y-0.5">
                        <h2 className="text-base font-semibold text-foreground">
                            {step + 1}. {current.title}
                        </h2>
                        <p className="text-sm text-muted-foreground">{current.hint}</p>
                    </div>

                    {current.id === 'overview' && (
                        <Card>
                            <CardContent className="space-y-4">
                                <TextField control={control} name="title" label="Title" placeholder="e.g. Web scraping and data pipeline" disabled={pending} />
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <CategoryField control={control} disabled={pending} />
                                    <TextField
                                        control={control}
                                        name="delivery_time"
                                        label="Usual delivery time"
                                        placeholder="Up to 5 days"
                                        description="Shown on the catalogue card."
                                        disabled={pending}
                                    />
                                </div>
                                <FormField
                                    control={control}
                                    name="description"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Summary</FormLabel>
                                            <FormControl>
                                                <Textarea rows={2} placeholder="One or two sentences for the catalogue card." disabled={pending} {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <MarkdownField control={control} disabled={pending} />
                            </CardContent>
                        </Card>
                    )}

                    {current.id === 'packages' && (
                        <Section title="Packages" description="Offer one to three packages. Checkout charges the price set here.">
                            <TierFields control={control} errors={form.formState.errors.tiers} tab={tierTab} onTabChange={setTierTab} disabled={pending} />
                        </Section>
                    )}

                    {current.id === 'details' && (
                        <>
                            <Section title="Highlights" description="Key points listed on the service page. Packages can reuse them as features.">
                                <FormField
                                    control={control}
                                    name="features"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel className="sr-only">Highlights</FormLabel>
                                            <FormControl>
                                                <StringListField
                                                    value={field.value}
                                                    onChange={field.onChange}
                                                    disabled={pending}
                                                    max={SERVICE_LIMITS.features}
                                                    maxLength={SERVICE_LIMITS.featureLength}
                                                    noun="highlight"
                                                    placeholder="e.g. Proxy rotation and retries"
                                                />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </Section>
                            <Section title="FAQ" description="Optional. Shown as questions and answers on the service page.">
                                <FaqFields control={control} errors={form.formState.errors} disabled={pending} />
                            </Section>
                            <Section title="Delivery roadmap" description="Optional. The steps from order to hand-over, in order.">
                                <RoadmapFields control={control} errors={form.formState.errors} disabled={pending} />
                            </Section>
                        </>
                    )}

                    {current.id === 'images' && (
                        <Section title="Images" description="Upload them from your computer.">
                            <ImageSizeTip />
                            <FormField
                                control={control}
                                name="cover_image_url"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Cover image</FormLabel>
                                        <FormControl>
                                            <ImageUrlField {...field} disabled={pending} useUpload={useUpload} allowUrl={false} label="cover image" />
                                        </FormControl>
                                        <FormDescription>
                                            {hasUploadedCover
                                                ? 'A file uploaded in Django admin is the cover on the site; this one is used if that file is removed.'
                                                : `Shown on the catalogue card and at the top of the service page. Landscape, ideally ${SERVICE_IMAGE_SIZE.width} × ${SERVICE_IMAGE_SIZE.height} px.`}
                                        </FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={control}
                                name="gallery"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Gallery</FormLabel>
                                        <FormControl>
                                            <GalleryField
                                                value={field.value}
                                                onChange={(nextValue) => field.onChange(nextValue)}
                                                cover={form.getValues('cover_image_url')}
                                                onCoverChange={(url) => form.setValue('cover_image_url', url, { shouldDirty: true })}
                                                useUpload={useUpload}
                                                allowUrl={false}
                                                disabled={pending}
                                            />
                                        </FormControl>
                                        <FormDescription>Optional, up to {SERVICE_LIMITS.gallery} images in the same 16:10 shape. Use the menu on an image to reorder it or make it the cover.</FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </Section>
                    )}

                    {current.id === 'review' && (
                        <ReviewStep control={control} cfg={cfg} service={service} goTo={goTo} disabled={pending} />
                    )}

                    <div className="flex items-center justify-between gap-2 border-t border-border pt-4">
                        <Button type="button" variant="outline" className="h-9" onClick={() => show(step - 1)} disabled={step === 0 || pending}>
                            <ArrowLeft />
                            Back
                        </Button>
                        <span className="hidden text-xs text-muted-foreground tabular-nums sm:inline">
                            Step {step + 1} of {STEPS.length}
                        </span>
                        {/* Separate keys: the validation in next() resolves before the browser's default
                            click action, so a reused node would already be type="submit" and send the form. */}
                        {step < LAST ? (
                            <Button key="next" type="button" className="h-9" onClick={next} disabled={pending || checking}>
                                {checking && <Loader2 className="animate-spin" />}
                                Next: {STEPS[step + 1].title}
                                <ArrowRight />
                            </Button>
                        ) : (
                            <Button key="submit" type="submit" className="h-9" disabled={pending}>
                                {pending ? <Loader2 className="animate-spin" /> : cfg.needsReview ? <Send /> : <Check />}
                                {submitLabel}
                            </Button>
                        )}
                    </div>
                </form>
            </Form>
        </div>
    );
}
