'use client';

import { useFormContext, useWatch } from 'react-hook-form';
import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import StringListField from '@/components/services/StringListField';
import { SERVICE_LIMITS, TIER_KEYS } from '@/lib/schemas/services';
import { formatPrice, parsePrice } from '@/lib/service-utils';
import { cn } from '@/lib/utils';

const LABELS = { basic: 'Basic', standard: 'Standard', premium: 'Premium' };

function TierPanel({ control, tierKey, disabled, highlights }) {
    const base = `tiers.${tierKey}`;
    const enabled = useWatch({ control, name: `${base}.enabled` });
    const off = disabled || !enabled;
    const { clearErrors, trigger, getFieldState } = useFormContext();

    /** Switching a package off drops its errors; with errors showing, every package is re-checked. */
    function toggle(on, onChange) {
        onChange(on);
        // Once errors are showing (after Next or a submit), re-check every package; this also
        // clears "Offer at least one package".
        if (getFieldState('tiers').invalid) trigger('tiers');
        else if (!on) clearErrors(base);
    }

    return (
        <div className="space-y-4">
            <FormField
                control={control}
                name={`${base}.enabled`}
                render={({ field }) => (
                    <FormItem className="flex items-center justify-between gap-4 rounded-md border border-border px-3 py-2">
                        <div className="space-y-0.5">
                            <FormLabel>Offer this package</FormLabel>
                            <FormDescription>
                                {field.value ? 'Shown on the pricing card and in the comparison.' : 'Hidden; its details are kept here but not saved.'}
                            </FormDescription>
                            <FormMessage />
                        </div>
                        <FormControl>
                            <Switch checked={field.value} onCheckedChange={(on) => toggle(on, field.onChange)} disabled={disabled} />
                        </FormControl>
                    </FormItem>
                )}
            />

            <div className={cn('space-y-4', !enabled && 'opacity-60')}>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FormField
                        control={control}
                        name={`${base}.name`}
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Package name</FormLabel>
                                <FormControl>
                                    <Input className="h-9" placeholder={LABELS[tierKey]} disabled={off} {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={control}
                        name={`${base}.price`}
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Price (USD)</FormLabel>
                                <div className="relative">
                                    <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
                                        $
                                    </span>
                                    <FormControl>
                                        <Input
                                            className="h-9 pl-6 font-mono tabular-nums"
                                            inputMode="decimal"
                                            placeholder="299"
                                            disabled={off}
                                            {...field}
                                        />
                                    </FormControl>
                                </div>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={control}
                        name={`${base}.delivery_time`}
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Delivery time</FormLabel>
                                <FormControl>
                                    <Input className="h-9" placeholder="Up to 5 days" disabled={off} {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={control}
                        name={`${base}.revisions`}
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Revisions</FormLabel>
                                <FormControl>
                                    <Input
                                        className="h-9 tabular-nums"
                                        type="number"
                                        min={0}
                                        max={SERVICE_LIMITS.maxRevisions}
                                        step={1}
                                        inputMode="numeric"
                                        placeholder="0"
                                        disabled={off}
                                        {...field}
                                    />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                </div>
                <FormField
                    control={control}
                    name={`${base}.description`}
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>What&apos;s included</FormLabel>
                            <FormControl>
                                <Textarea rows={2} placeholder="One or two sentences for the pricing card." disabled={off} {...field} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                <FormField
                    control={control}
                    name={`${base}.features`}
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Feature checklist</FormLabel>
                            <FormControl>
                                <StringListField
                                    value={field.value}
                                    onChange={field.onChange}
                                    disabled={off}
                                    max={SERVICE_LIMITS.tierFeatures}
                                    maxLength={SERVICE_LIMITS.featureLength}
                                    noun="feature"
                                    placeholder="e.g. Source code and docs"
                                    suggestions={highlights}
                                    suggestionsLabel="Add from the service highlights"
                                />
                            </FormControl>
                            <FormDescription>Ticked items on the pricing card and rows in the package comparison.</FormDescription>
                            <FormMessage />
                        </FormItem>
                    )}
                />
            </div>
        </div>
    );
}

/** Basic / Standard / Premium package editor. `tab` / `onTabChange` let the editor jump to a tier with errors. */
export default function TierFields({ control, errors, tab, onTabChange, disabled }) {
    const tiers = useWatch({ control, name: 'tiers' });
    const highlights = useWatch({ control, name: 'features' }) ?? [];

    return (
        <Tabs value={tab} onValueChange={onTabChange} className="gap-4">
            <TabsList className="grid h-auto w-full grid-cols-3">
                {TIER_KEYS.map((key) => {
                    const t = tiers?.[key];
                    const hasError = Boolean(errors?.[key]);
                    return (
                        <TabsTrigger key={key} value={key} className="flex-col gap-0 py-1.5 sm:flex-row sm:gap-2">
                            <span className="flex items-center gap-1.5">
                                {hasError && <span className="size-1.5 rounded-full bg-destructive" aria-hidden />}
                                {LABELS[key]}
                                {hasError && <span className="sr-only">(has errors)</span>}
                            </span>
                            <span className="font-mono text-xs text-muted-foreground tabular-nums">
                                {t?.enabled ? (parsePrice(t.price) > 0 ? formatPrice(t.price) : '—') : 'Off'}
                            </span>
                        </TabsTrigger>
                    );
                })}
            </TabsList>
            {TIER_KEYS.map((key) => (
                <TabsContent key={key} value={key} forceMount className="data-[state=inactive]:hidden">
                    <TierPanel control={control} tierKey={key} disabled={disabled} highlights={highlights} />
                </TabsContent>
            ))}
        </Tabs>
    );
}
