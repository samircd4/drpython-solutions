'use client';

import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useMe } from '@/hooks/useMe';
import { useCreateBlogComment } from '@/hooks/usePublicBlog';
import { commentSchema } from '@/lib/schemas/blog';

/**
 * New comment, or a reply when `parentId` is set. Name and email are prefilled for
 * signed-in users. `onDone` runs after a successful post (e.g. to close a reply box).
 */
export default function CommentForm({ slug, parentId = null, onDone, onCancel }) {
    const { data: me } = useMe();
    const create = useCreateBlogComment(slug);
    const form = useForm({
        resolver: zodResolver(commentSchema),
        defaultValues: { author_name: '', author_email: '', content: '' },
    });

    useEffect(() => {
        if (!me) return;
        const fullName = [me.first_name, me.last_name].filter(Boolean).join(' ') || me.username || '';
        if (!form.getValues('author_name') && fullName) form.setValue('author_name', fullName);
        if (!form.getValues('author_email') && me.email) form.setValue('author_email', me.email);
    }, [me, form]);

    const onSubmit = (values) =>
        create.mutate(
            { ...values, author_email: values.author_email || undefined, ...(parentId ? { parent: parentId } : {}) },
            {
                onSuccess: () => {
                    form.reset({ ...form.getValues(), content: '' });
                    onDone?.();
                },
                onError: (err) => {
                    Object.entries(err?.data ?? {}).forEach(([field, msgs]) => {
                        if (field in commentSchema.shape) {
                            form.setError(field, { message: Array.isArray(msgs) ? msgs[0] : String(msgs) });
                        }
                    });
                },
            },
        );

    const fieldError = create.error?.data && Object.keys(create.error.data).some((k) => k in commentSchema.shape);

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                    <FormField
                        control={form.control}
                        name="author_name"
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
                        name="author_email"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Email (optional, not shown)</FormLabel>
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
                    name="content"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>{parentId ? 'Reply' : 'Comment'}</FormLabel>
                            <FormControl>
                                <Textarea rows={parentId ? 3 : 4} {...field} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                {create.isError && !fieldError ? (
                    <Alert variant="destructive">
                        <AlertDescription>
                            {create.error?.data?.detail || create.error?.message || 'Your comment wasn’t posted. Please try again.'}
                        </AlertDescription>
                    </Alert>
                ) : null}
                <div className="flex gap-3">
                    <Button type="submit" className="h-11 gap-2" disabled={create.isPending}>
                        {create.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
                        {parentId ? 'Post reply' : 'Post comment'}
                    </Button>
                    {onCancel ? (
                        <Button type="button" variant="ghost" className="h-11" onClick={onCancel}>
                            Cancel
                        </Button>
                    ) : null}
                </div>
                {create.isSuccess && !parentId ? (
                    <p className="text-sm text-brand-ink" role="status">
                        Thanks, your comment is posted.
                    </p>
                ) : null}
            </form>
        </Form>
    );
}
