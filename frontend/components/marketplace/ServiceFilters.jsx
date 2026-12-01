'use client';

import { useId } from 'react';
import { cn } from '@/lib/utils';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
    ALL_CATEGORIES,
    BUDGET_OPTIONS,
    DELIVERY_OPTIONS,
    SORT_OPTIONS,
} from '@/lib/service-utils';

function FilterSelect({ id, label, value, options, onChange, stacked }) {
    return (
        <div className={cn('grid gap-1.5', !stacked && 'min-w-0')}>
            <Label htmlFor={id} className="text-xs font-medium text-muted-foreground">
                {label}
            </Label>
            <Select value={value} onValueChange={onChange}>
                <SelectTrigger id={id} className="h-11 w-full bg-card">
                    <SelectValue />
                </SelectTrigger>
                <SelectContent className="theme-light">
                    {options.map((opt) => (
                        <SelectItem key={opt} value={opt}>
                            {opt}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </div>
    );
}

/** Sort, category, delivery and budget. `stacked` is the mobile Sheet layout. */
export default function ServiceFilters({ filters, onChange, categories = [], stacked = false, className }) {
    const uid = useId();
    const set = (key) => (value) => onChange({ ...filters, [key]: value });

    const groups = [
        { key: 'sort', label: 'Sort by', options: SORT_OPTIONS },
        { key: 'category', label: 'Category', options: [ALL_CATEGORIES, ...categories] },
        { key: 'delivery', label: 'Delivery', options: DELIVERY_OPTIONS },
        { key: 'budget', label: 'Starting price', options: BUDGET_OPTIONS },
    ];

    return (
        <div className={cn(stacked ? 'grid gap-5' : 'grid grid-cols-4 gap-3', className)}>
            {groups.map((g) => (
                <FilterSelect
                    key={g.key}
                    id={`${uid}-${g.key}`}
                    label={g.label}
                    value={filters[g.key]}
                    options={g.options}
                    onChange={set(g.key)}
                    stacked={stacked}
                />
            ))}
        </div>
    );
}
