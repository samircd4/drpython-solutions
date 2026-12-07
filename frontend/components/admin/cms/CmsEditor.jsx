'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, ArrowLeft, ExternalLink, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import Markdown from '@/components/content/Markdown';
import { useUnsavedWarning } from '@/hooks/useUnsavedWarning';
import GalleryField from '@/components/media/GalleryField';
import ImageUrlField from '@/components/media/ImageUrlField';
import TagPicker from '@/components/admin/cms/TagPicker';
import { cmsConfig, useAdminTags, useSaveCmsEntry, useSellerTags, useUploadCmsImage } from '@/hooks/useAdminCms';
import { useUploadSellerServiceImage } from '@/hooks/useServiceEditor';
import {
    MAX_SELLER_TAGS,
    PORTFOLIO_CATEGORIES,
    blogPostSchema,
    portfolioSchema,
    slugify,
    toFormValues,
    toPayload,
} from '@/lib/schemas/cms';

const FORM_ID = 'cms-editor';

/**
 * Markdown body with Write / Preview. `bodyRef` gets the textarea and `selectionRef` the last
 * caret position, so images can be inserted where the author was typing (see insertIntoBody).
 */
function MarkdownField({ control, disabled, placeholder, tab, onTabChange, bodyRef, selectionRef }) {
    const body = useWatch({ control, name: 'content_markdown' });
    const remember = (e) => {
        selectionRef.current = [e.target.selectionStart, e.target.selectionEnd];
    };
    return (
        <FormField
            control={control}
            name="content_markdown"
            render={({ field }) => (
                <FormItem>
                    <Tabs value={tab} onValueChange={onTabChange} className="gap-2">
                        <div className="flex items-center justify-between gap-2">
                            <FormLabel>Content (Markdown)</FormLabel>
                            <TabsList className="h-8">
                                <TabsTrigger value="write" className="text-xs">
                                    Write
                                </TabsTrigger>
                                <TabsTrigger value="preview" className="text-xs">
                                    Preview
                                </TabsTrigger>
                            </TabsList>
                        </div>
                        <TabsContent value="write">
                            <FormControl>
                                <Textarea
                                    rows={24}
                                    className="min-h-96 field-sizing-fixed font-mono text-sm" // fixed: content sizing grows to the longest line
                                    placeholder={placeholder}
                                    disabled={disabled}
                                    {...field}
                                    ref={(el) => {
                                        field.ref(el);
                                        bodyRef.current = el;
                                    }}
                                    onSelect={remember}
                                    onBlur={(e) => {
                                        remember(e);
                                        field.onBlur();
                                    }}
                                />
                            </FormControl>
                        </TabsContent>
                        <TabsContent value="preview">
                            <div className="min-h-96 rounded-md border border-border p-4 text-sm">
                                {body?.trim() ? (
                                    <Markdown className="max-w-none">{body}</Markdown>
                                ) : (
                                    <p className="text-muted-foreground">Nothing to preview yet.</p>
                                )}
                            </div>
                        </TabsContent>
                    </Tabs>
                    <FormMessage />
                </FormItem>
            )}
        />
    );
}

function TextField({ control, name, label, description, placeholder, disabled, className, ...input }) {
    return (
        <FormField
            control={control}
            name={name}
            render={({ field }) => (
                <FormItem className={className}>
                    <FormLabel>{label}</FormLabel>
                    <FormControl>
                        <Input className="h-9" placeholder={placeholder} disabled={disabled} {...input} {...field} value={field.value ?? ''} />
                    </FormControl>
                    {description && <FormDescription>{description}</FormDescription>}
                    <FormMessage />
                </FormItem>
            )}
        />
    );
}

/** First message in a DRF error value: a string, a list, or (list fields) `{ "0": [...] }`. */
const firstMessage = (msg) => {
    if (msg == null) return '';
    if (typeof msg === 'string') return msg;
    if (Array.isArray(msg)) return firstMessage(msg[0]);
    if (typeof msg === 'object') return firstMessage(Object.values(msg)[0]);
    return String(msg);
};

const nameList = (items) => (items ?? []).map((t) => (typeof t === 'string' ? t : t?.name)).filter(Boolean);

/**
 * Full-page editor for a portfolio case study (`kind="portfolio"`) or journal post (`kind="blog"`).
 * `entry` is the record to edit, or null for a new one. After saving it returns to the list.
 * `scope="seller"` edits the seller's own entries (see SELLER_CMS): seller endpoints and image
 * upload. Seller case studies get a free-text Technologies list; seller posts get tags by name,
 * suggested from the existing ones, and new names become tags on save.
 */
export default function CmsEditor({ kind, entry, scope = 'admin' }) {
    const router = useRouter();
    const cfg = cmsConfig(kind, scope);
    const isNew = !entry;
    const noun = cfg.noun.toLowerCase();
    const listHref = cfg.listHref;
    const usesTags = cfg.tagsField === 'tags';
    const useUpload = scope === 'seller' ? useUploadSellerServiceImage : useUploadCmsImage;
    const schema = cfg.schema ?? (kind === 'portfolio' ? portfolioSchema : blogPostSchema);
    const defaults = toFormValues(kind, entry);
    if (!usesTags) defaults.tags = nameList(entry?.[cfg.tagsField]);
    const form = useForm({ resolver: zodResolver(schema), defaultValues: defaults });
    const save = useSaveCmsEntry(kind, scope);
    const adminTags = useAdminTags({ enabled: usesTags && scope === 'admin' });
    const sellerTags = useSellerTags({ enabled: usesTags && scope === 'seller' });
    const tags = scope === 'seller' ? sellerTags : adminTags;
    const pending = save.isPending;
    const { control } = form;
    const published = useWatch({ control, name: cfg.publishedField });
    const [bodyTab, setBodyTab] = useState('write');
    const bodyRef = useRef(null);
    const selectionRef = useRef(null);

    /** Insert `![title](url)` at the last caret position in the body (or at the end). */
    function insertIntoBody(url) {
        const current = form.getValues('content_markdown') ?? '';
        const [start, end] = selectionRef.current ?? [current.length, current.length];
        const alt = (form.getValues('title') || 'Image').replace(/[[\]]/g, '');
        const before = current.slice(0, start);
        const after = current.slice(end);
        const lead = before && !before.endsWith('\n\n') ? (before.endsWith('\n') ? '\n' : '\n\n') : '';
        // Reuse blank lines that are already there, so the image sits in its own paragraph.
        const tail = !after || after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n';
        const snippet = `${lead}![${alt}](${url})${tail}`;
        form.setValue('content_markdown', before + snippet + after, { shouldDirty: true, shouldValidate: form.formState.isSubmitted });
        const caret = before.length + snippet.length;
        selectionRef.current = [caret, caret];
        setBodyTab('write');
        // After the Write tab mounts the textarea, put the caret after the inserted image.
        requestAnimationFrame(() => {
            const el = bodyRef.current;
            if (!el) return;
            el.focus();
            el.setSelectionRange(caret, caret);
        });
        toast.success('Image inserted into the content');
    }
    const hasUploadedCover = scope === 'admin' && Boolean(entry && (entry.image || entry.featured_image));

    useUnsavedWarning(form.formState.isDirty && !pending && !save.isSuccess);

    const onSubmit = (values) =>
        save.mutate(
            { id: entry?.id, payload: toPayload(kind, values) },
            {
                onSuccess: () => router.push(listHref),
                onError: (err) => {
                    let mapped = false;
                    for (const [field, msg] of Object.entries(err?.data ?? {})) {
                        if (field in defaults) {
                            form.setError(field, { message: firstMessage(msg) || 'Check this field.' });
                            mapped = true;
                        }
                    }
                    if (!mapped) form.setError('root', { message: err?.message || 'Could not save. Try again.' });
                },
            },
        );

    return (
        <div className="space-y-4">
            <div className="space-y-1">
                <Button asChild variant="ghost" size="sm" className="-ml-2 text-muted-foreground">
                    <Link href={listHref}>
                        <ArrowLeft />
                        {cfg.listLabel}
                    </Link>
                </Button>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div className="min-w-0">
                        <h1 className="truncate text-xl font-semibold text-foreground">
                            {isNew ? `New ${noun}` : entry.title}
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            {isNew ? 'The slug follows the title until you edit it.' : `${entry.id} · Edit ${noun}`}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {!isNew && entry[cfg.publishedField] && (
                            <Button asChild variant="ghost" className="h-9">
                                <a href={cfg.publicPath(entry)} target="_blank" rel="noreferrer">
                                    <ExternalLink />
                                    View on site
                                </a>
                            </Button>
                        )}
                        <Button asChild variant="outline" className="h-9">
                            <Link href={listHref}>Cancel</Link>
                        </Button>
                        <Button type="submit" form={FORM_ID} className="h-9" disabled={pending}>
                            {pending && <Loader2 className="animate-spin" />}
                            {isNew ? `Create ${noun}` : 'Save changes'}
                        </Button>
                    </div>
                </div>
            </div>

            {form.formState.errors.root?.message && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>{form.formState.errors.root.message}</AlertDescription>
                </Alert>
            )}

            <Form {...form}>
                <form
                    id={FORM_ID}
                    onSubmit={form.handleSubmit(onSubmit)}
                    noValidate
                    className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]"
                >
                    <Card>
                        <CardContent className="space-y-4">
                            <FormField
                                control={control}
                                name="title"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Title</FormLabel>
                                        <FormControl>
                                            <Input
                                                className="h-9"
                                                disabled={pending}
                                                {...field}
                                                onChange={(e) => {
                                                    field.onChange(e);
                                                    // Suggest a slug for new entries until the slug is edited by hand.
                                                    if (isNew && !form.getFieldState('slug').isDirty) {
                                                        form.setValue('slug', slugify(e.target.value));
                                                    }
                                                }}
                                            />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={control}
                                name="slug"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Slug</FormLabel>
                                        <FormControl>
                                            <Input
                                                className="h-9 font-mono text-sm"
                                                placeholder="built-from-the-title"
                                                disabled={pending}
                                                {...field}
                                                onChange={(e) => field.onChange(e.target.value.replace(/\s+/g, '-'))}
                                            />
                                        </FormControl>
                                        <FormDescription>
                                            Public address: /{kind === 'portfolio' ? 'portfolio' : 'blog'}/{field.value || '…'}
                                        </FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            {kind === 'portfolio' && (
                                <FormField
                                    control={control}
                                    name="description"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Card summary</FormLabel>
                                            <FormControl>
                                                <Textarea
                                                    rows={3}
                                                    placeholder="One or two sentences for the portfolio grid."
                                                    disabled={pending}
                                                    {...field}
                                                />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            )}
                            <MarkdownField
                                control={control}
                                disabled={pending}
                                tab={bodyTab}
                                onTabChange={setBodyTab}
                                bodyRef={bodyRef}
                                selectionRef={selectionRef}
                                placeholder={kind === 'portfolio' ? 'Write the case study in Markdown…' : 'Write the article in Markdown…'}
                            />
                        </CardContent>
                    </Card>

                    <div className="space-y-4">
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-sm">Publishing</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <FormField
                                    control={control}
                                    name={cfg.publishedField}
                                    render={({ field }) => (
                                        <FormItem className="flex items-center justify-between gap-4">
                                            <div className="space-y-0.5">
                                                <FormLabel>Published</FormLabel>
                                                <FormDescription>
                                                    {published
                                                        ? `Live on the public ${kind === 'portfolio' ? 'portfolio' : 'blog'}.`
                                                        : 'Draft: hidden from the public site.'}
                                                </FormDescription>
                                            </div>
                                            <FormControl>
                                                <Switch checked={field.value} onCheckedChange={field.onChange} disabled={pending} />
                                            </FormControl>
                                        </FormItem>
                                    )}
                                />
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader>
                                <CardTitle className="text-sm">Images</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <FormField
                                    control={control}
                                    name="cover_image_url"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Cover image</FormLabel>
                                            <FormControl>
                                                <ImageUrlField {...field} disabled={pending} onInsert={insertIntoBody} useUpload={useUpload} label="cover image" />
                                            </FormControl>
                                            {hasUploadedCover && (
                                                <FormDescription>
                                                    A file uploaded in Django admin is the cover on the site; this one is used if that file is removed.
                                                </FormDescription>
                                            )}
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
                                                    useUpload={useUpload}
                                                    value={field.value}
                                                    onChange={(next) => field.onChange(next)}
                                                    cover={form.getValues('cover_image_url')}
                                                    onCoverChange={(url) =>
                                                        form.setValue('cover_image_url', url, { shouldDirty: true })
                                                    }
                                                    onInsert={insertIntoBody}
                                                    disabled={pending}
                                                />
                                            </FormControl>
                                            <FormDescription>
                                                {kind === 'portfolio'
                                                    ? 'Shown with the cover as a carousel on the case study.'
                                                    : 'Shown as a carousel below the article.'}
                                            </FormDescription>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader>
                                <CardTitle className="text-sm">Details</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <FormField
                                    control={control}
                                    name="tags"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>{usesTags ? 'Tags' : 'Technologies'}</FormLabel>
                                            <FormControl>
                                                <TagPicker
                                                    value={field.value}
                                                    onChange={field.onChange}
                                                    options={usesTags ? tags.data ?? [] : []}
                                                    loading={usesTags && tags.isPending}
                                                    disabled={pending}
                                                />
                                            </FormControl>
                                            {scope === 'seller' && usesTags && (
                                                <FormDescription>
                                                    Pick existing tags or type a new one. Up to {MAX_SELLER_TAGS}.
                                                </FormDescription>
                                            )}
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                {kind === 'portfolio' && (
                                    <>
                                        <FormField
                                            control={control}
                                            name="category"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Category</FormLabel>
                                                    <Select value={field.value} onValueChange={field.onChange} disabled={pending}>
                                                        <FormControl>
                                                            <SelectTrigger className="h-9 w-full">
                                                                <SelectValue placeholder="Pick a category" />
                                                            </SelectTrigger>
                                                        </FormControl>
                                                        <SelectContent>
                                                            {PORTFOLIO_CATEGORIES.map((c) => (
                                                                <SelectItem key={c.value} value={c.value}>
                                                                    {c.label}
                                                                </SelectItem>
                                                            ))}
                                                        </SelectContent>
                                                    </Select>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                        <TextField
                                            control={control}
                                            name="client_name"
                                            label="Client name"
                                            placeholder="Confidential Client"
                                            disabled={pending}
                                        />
                                        <TextField
                                            control={control}
                                            name="impact_metric"
                                            label="Impact (optional)"
                                            placeholder="e.g. 10M+ records daily"
                                            disabled={pending}
                                        />
                                        <TextField
                                            control={control}
                                            name="live_url"
                                            label="Live URL (optional)"
                                            type="url"
                                            inputMode="url"
                                            placeholder="https://"
                                            disabled={pending}
                                        />
                                        <TextField
                                            control={control}
                                            name="github_url"
                                            label="GitHub URL (optional)"
                                            type="url"
                                            inputMode="url"
                                            placeholder="https://github.com/…"
                                            disabled={pending}
                                        />
                                    </>
                                )}
                            </CardContent>
                        </Card>
                    </div>
                </form>
            </Form>
        </div>
    );
}
