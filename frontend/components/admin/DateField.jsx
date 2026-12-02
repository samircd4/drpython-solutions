'use client';

import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { CalendarIcon, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

/**
 * Date picker for forms (shadcn Popover + Calendar). `value` and `onChange` use
 * "YYYY-MM-DD" strings, or "" for no date. Spread a react-hook-form `field` onto it.
 */
export default function DateField({ value, onChange, id, placeholder = 'Pick a date', clearable = true, disabled, ...rest }) {
    const [open, setOpen] = useState(false);
    const date = value ? parseISO(value) : undefined;

    return (
        <div className="flex items-center gap-1">
            <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger asChild>
                    <Button
                        id={id}
                        type="button"
                        variant="outline"
                        disabled={disabled}
                        className={cn('h-9 flex-1 justify-start font-normal', !date && 'text-muted-foreground')}
                        aria-invalid={rest['aria-invalid']}
                        aria-describedby={rest['aria-describedby']}
                    >
                        <CalendarIcon />
                        {date ? format(date, 'd MMM yyyy') : placeholder}
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                        mode="single"
                        selected={date}
                        defaultMonth={date}
                        onSelect={(d) => {
                            onChange(d ? format(d, 'yyyy-MM-dd') : '');
                            setOpen(false);
                        }}
                    />
                </PopoverContent>
            </Popover>
            {clearable && date && !disabled && (
                <Button type="button" variant="ghost" size="icon" className="size-9" onClick={() => onChange('')} aria-label="Clear date">
                    <X />
                </Button>
            )}
        </div>
    );
}
