import { Check, Circle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PASSWORD_RULES } from '@/lib/schemas/auth';
import { useFormField } from '@/components/ui/form';

/**
 * Live password requirements: each rule ticks as soon as the typed password meets it.
 * After a failed submit (`showErrors`), unmet rules turn red. Render it inside the password
 * FormField: it takes the field's description id, so screen readers read it with the input.
 */
export default function PasswordChecklist({ value = '', showErrors = false }) {
    const { formDescriptionId } = useFormField();
    return (
        <ul id={formDescriptionId} className="grid gap-1.5 text-sm sm:grid-cols-2">
            <li className="sr-only">Your password needs:</li>
            {PASSWORD_RULES.map((rule) => {
                const met = rule.test(value);
                return (
                    <li
                        key={rule.id}
                        className={cn(
                            'flex items-center gap-2 transition-colors',
                            met ? 'text-brand-ink' : showErrors ? 'text-destructive' : 'text-muted-foreground',
                        )}
                    >
                        {met ? (
                            <Check className="size-4 shrink-0" aria-hidden="true" />
                        ) : (
                            <Circle className="size-4 shrink-0" aria-hidden="true" />
                        )}
                        <span>
                            {rule.label}
                            <span className="sr-only">{met ? ': done' : ': not yet'}</span>
                        </span>
                    </li>
                );
            })}
        </ul>
    );
}
