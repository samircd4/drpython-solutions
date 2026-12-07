'use client';

import { forwardRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { MAX_SKILL_LENGTH, MAX_SKILLS } from '@/lib/schemas/seller-profile';

/**
 * Free-text skill tags. Enter, comma or "Add" adds the typed skill; Backspace in an empty box
 * removes the last one. Duplicates (any case) are ignored. Spread FormControl's props onto it:
 * they land on the text box, so the label and error message point at it.
 */
const SkillsInput = forwardRef(function SkillsInput({ value = [], onChange, onBlur, disabled, ...inputProps }, ref) {
    const [draft, setDraft] = useState('');
    const full = value.length >= MAX_SKILLS;

    const add = () => {
        const skill = draft.replace(/,/g, ' ').split(/\s+/).filter(Boolean).join(' ').slice(0, MAX_SKILL_LENGTH);
        setDraft('');
        if (!skill || full || value.some((s) => s.toLowerCase() === skill.toLowerCase())) return;
        onChange([...value, skill]);
    };
    const remove = (skill) => onChange(value.filter((s) => s !== skill));

    return (
        <div className="space-y-2">
            <div className="flex gap-2">
                <Input
                    ref={ref}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ',') {
                            e.preventDefault();
                            add();
                        } else if (e.key === 'Backspace' && !draft && value.length) {
                            remove(value[value.length - 1]);
                        }
                    }}
                    onBlur={onBlur}
                    maxLength={MAX_SKILL_LENGTH}
                    placeholder={full ? `You've added ${MAX_SKILLS} skills` : 'e.g. Web scraping'}
                    disabled={disabled || full}
                    {...inputProps}
                />
                <Button
                    type="button"
                    variant="outline"
                    className="cursor-pointer"
                    onClick={add}
                    disabled={disabled || full || !draft.trim()}
                >
                    <Plus />
                    Add
                </Button>
            </div>
            {value.length > 0 && (
                <ul className="flex flex-wrap gap-1.5" aria-label="Your skills">
                    {value.map((skill) => (
                        <li key={skill}>
                            <Badge variant="secondary" className="gap-1 py-1 pr-1">
                                {skill}
                                <button
                                    type="button"
                                    className="cursor-pointer rounded-sm p-0.5 hover:bg-background/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                                    onClick={() => remove(skill)}
                                    disabled={disabled}
                                    aria-label={`Remove ${skill}`}
                                >
                                    <X className="size-3" />
                                </button>
                            </Badge>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
});

export default SkillsInput;
