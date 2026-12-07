'use client';

import { useFieldArray, useWatch } from 'react-hook-form';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import SkillsInput from '@/components/seller-profile/SkillsInput';
import {
    BIO_MAX_LENGTH,
    LANGUAGE_LEVELS,
    MAX_LANGUAGES,
    MAX_SKILLS,
    toSlug,
} from '@/lib/schemas/seller-profile';
import { SITE_URL } from '@/lib/site';

const SITE_HOST = SITE_URL.replace(/^https?:\/\//, '');

/** Display name, headline, address and bio. Used by the seller editor and the admin sheet. */
export function ProfileBasicsFields({ form, disabled }) {
    const bio = useWatch({ control: form.control, name: 'bio' }) ?? '';
    const slug = useWatch({ control: form.control, name: 'slug' }) ?? '';

    return (
        <>
            <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                    control={form.control}
                    name="display_name"
                    render={({ field }) => (
                        <FormItem className="content-start">
                            <FormLabel>Display name</FormLabel>
                            <FormControl>
                                <Input maxLength={80} disabled={disabled} {...field} />
                            </FormControl>
                            <FormDescription>Leave empty to use the account name.</FormDescription>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                <FormField
                    control={form.control}
                    name="title_headline"
                    render={({ field }) => (
                        <FormItem className="content-start">
                            <FormLabel>Headline</FormLabel>
                            <FormControl>
                                <Input maxLength={120} placeholder="e.g. Python developer for scrapers and ETL" disabled={disabled} {...field} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
            </div>

            <FormField
                control={form.control}
                name="slug"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel>Profile address</FormLabel>
                        <FormControl>
                            <Input
                                autoCapitalize="none"
                                autoComplete="off"
                                spellCheck={false}
                                maxLength={60}
                                className="font-mono"
                                disabled={disabled}
                                {...field}
                                onChange={(e) => field.onChange(toSlug(e.target.value))}
                            />
                        </FormControl>
                        <FormDescription className="break-all font-mono text-xs">
                            {SITE_HOST}/sellers/{slug || '…'}
                        </FormDescription>
                        <FormMessage />
                    </FormItem>
                )}
            />

            <FormField
                control={form.control}
                name="bio"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel>About</FormLabel>
                        <FormControl>
                            <Textarea
                                rows={7}
                                className="min-h-40"
                                maxLength={BIO_MAX_LENGTH}
                                placeholder="What you build, who you build it for, and how you work."
                                disabled={disabled}
                                {...field}
                            />
                        </FormControl>
                        <FormDescription className="text-right tabular-nums" aria-live="polite">
                            {bio.length.toLocaleString()} / {BIO_MAX_LENGTH.toLocaleString()}
                        </FormDescription>
                        <FormMessage />
                    </FormItem>
                )}
            />
        </>
    );
}

/** Skill tags (max 15). */
export function SkillsField({ form, disabled }) {
    return (
        <FormField
            control={form.control}
            name="skills"
            render={({ field }) => (
                <FormItem>
                    <FormLabel>Skills</FormLabel>
                    <FormControl>
                        <SkillsInput value={field.value} onChange={field.onChange} onBlur={field.onBlur} ref={field.ref} disabled={disabled} />
                    </FormControl>
                    <FormDescription>
                        Up to {MAX_SKILLS}. Visitors can filter the seller directory by these.
                    </FormDescription>
                    <FormMessage />
                </FormItem>
            )}
        />
    );
}

/** Repeatable language + level rows (max 8). */
export function LanguagesField({ form, disabled }) {
    const { fields, append, remove } = useFieldArray({ control: form.control, name: 'languages' });
    const errors = form.formState.errors.languages;
    const listError = errors?.message || errors?.root?.message;

    return (
        <fieldset className="space-y-3">
            <legend className="text-sm font-medium text-foreground">Languages</legend>
            {fields.length === 0 && <p className="text-sm text-muted-foreground">No languages yet.</p>}
            <ul className="space-y-2">
                {fields.map((row, index) => (
                    <li key={row.id} className="flex items-start gap-2">
                        <FormField
                            control={form.control}
                            name={`languages.${index}.name`}
                            render={({ field }) => (
                                <FormItem className="min-w-0 flex-1">
                                    <FormLabel className="sr-only">Language {index + 1}</FormLabel>
                                    <FormControl>
                                        <Input placeholder="e.g. English" maxLength={40} disabled={disabled} {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name={`languages.${index}.level`}
                            render={({ field }) => (
                                <FormItem className="w-36 shrink-0 sm:w-44">
                                    <FormLabel className="sr-only">Level for language {index + 1}</FormLabel>
                                    <Select value={field.value} onValueChange={field.onChange} disabled={disabled}>
                                        <FormControl>
                                            <SelectTrigger className="w-full cursor-pointer">
                                                <SelectValue placeholder="Level" />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            {LANGUAGE_LEVELS.map((l) => (
                                                <SelectItem key={l.value} value={l.value} className="cursor-pointer">
                                                    {l.label}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="shrink-0 cursor-pointer"
                            onClick={() => remove(index)}
                            disabled={disabled}
                            aria-label={`Remove language ${index + 1}`}
                        >
                            <Trash2 />
                        </Button>
                    </li>
                ))}
            </ul>
            {listError && (
                <p role="alert" className="text-sm text-destructive">
                    {listError}
                </p>
            )}
            <Button
                type="button"
                variant="outline"
                size="sm"
                className="cursor-pointer"
                onClick={() => append({ name: '', level: 'fluent' })}
                disabled={disabled || fields.length >= MAX_LANGUAGES}
            >
                <Plus />
                Add language
            </Button>
        </fieldset>
    );
}
