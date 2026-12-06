'use client';

// Field building blocks for the service editor steps (components/services/ServiceEditor.jsx).

import { useState } from 'react';
import { useWatch } from 'react-hook-form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import Markdown from '@/components/content/Markdown';
import { useServiceCategories } from '@/hooks/useServiceEditor';
import { DEFAULT_CATEGORIES } from '@/lib/schemas/services';

export function Section({ title, description, children }) {
    return (
        <Card>
            <CardHeader>
                <CardTitle className="text-base">{title}</CardTitle>
                {description && <CardDescription>{description}</CardDescription>}
            </CardHeader>
            <CardContent className="space-y-4">{children}</CardContent>
        </Card>
    );
}

export function TextField({ control, name, label, description, placeholder, disabled, className, ...input }) {
    return (
        <FormField
            control={control}
            name={name}
            render={({ field }) => (
                <FormItem className={className}>
                    <FormLabel>{label}</FormLabel>
                    <FormControl>
                        <Input className="h-9" placeholder={placeholder} disabled={disabled} {...input} {...field} />
                    </FormControl>
                    {description && <FormDescription>{description}</FormDescription>}
                    <FormMessage />
                </FormItem>
            )}
        />
    );
}

export function MarkdownField({ control, disabled }) {
    const [tab, setTab] = useState('write');
    const body = useWatch({ control, name: 'long_description' });
    return (
        <FormField
            control={control}
            name="long_description"
            render={({ field }) => (
                <FormItem>
                    <Tabs value={tab} onValueChange={setTab} className="gap-2">
                        <div className="flex items-center justify-between gap-2">
                            <FormLabel>Full description (Markdown)</FormLabel>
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
                                    rows={12}
                                    className="min-h-64 field-sizing-fixed font-mono text-sm"
                                    placeholder={'## Overview\n\nWhat you build, the stack, and what the client gets.'}
                                    disabled={disabled}
                                    {...field}
                                />
                            </FormControl>
                        </TabsContent>
                        <TabsContent value="preview">
                            <div className="min-h-64 rounded-md border border-border p-4 text-sm">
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

export function CategoryField({ control, disabled }) {
    const categories = useServiceCategories();
    const current = useWatch({ control, name: 'category_name' });
    const loaded = categories.data?.length ? categories.data : DEFAULT_CATEGORIES;
    // Keep a stored category that is no longer in the list, so editing doesn't silently change it.
    const options = [...new Set([...(current ? [current] : []), ...loaded])];
    return (
        <FormField
            control={control}
            name="category_name"
            render={({ field }) => (
                // content-start: the row is as tall as the delivery field (it has a hint); don't stretch the label
                <FormItem className="content-start">
                    <FormLabel>Category</FormLabel>
                    <Select value={field.value ?? ''} onValueChange={field.onChange} disabled={disabled}>
                        <FormControl>
                            <SelectTrigger ref={field.ref} onBlur={field.onBlur} className="w-full">
                                <SelectValue placeholder={categories.isPending ? 'Loading…' : 'Pick a category'} />
                            </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                            {options.map((name) => (
                                <SelectItem key={name} value={name}>
                                    {name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <FormMessage />
                </FormItem>
            )}
        />
    );
}
