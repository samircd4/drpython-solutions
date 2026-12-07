'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CircleAlert, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { LanguagesField, ProfileBasicsFields, SkillsField } from '@/components/seller-profile/ProfileFields';
import { useUpdateAdminSeller } from '@/hooks/useAdminSellers';
import { applyServerErrors } from '@/lib/form-errors';
import {
    ADMIN_SELLER_FIELDS,
    SELLER_STATUSES,
    adminSellerDefaults,
    adminSellerSchema,
    changedFields,
} from '@/lib/schemas/seller-profile';

function EditForm({ seller, onDone }) {
    const form = useForm({ resolver: zodResolver(adminSellerSchema), defaultValues: adminSellerDefaults(seller) });
    const save = useUpdateAdminSeller();
    const [error, setError] = useState('');
    const busy = save.isPending;

    function onSubmit(values) {
        setError('');
        const changes = changedFields(values, form.formState.defaultValues, ADMIN_SELLER_FIELDS);
        if (!Object.keys(changes).length) {
            onDone();
            return;
        }
        save.mutate(
            { id: seller.id, changes },
            {
                onSuccess: () => {
                    toast.success('Seller saved');
                    onDone();
                },
                onError: (err) =>
                    setError(applyServerErrors(form, err, ADMIN_SELLER_FIELDS, 'Could not save this seller. Please try again.')),
            },
        );
    }

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex min-h-0 flex-1 flex-col">
                <div className="flex-1 space-y-5 overflow-y-auto p-4">
                    {error && (
                        <Alert variant="destructive">
                            <CircleAlert />
                            <AlertDescription>{error}</AlertDescription>
                        </Alert>
                    )}

                    <FormField
                        control={form.control}
                        name="hidden_by_staff"
                        render={({ field }) => (
                            <FormItem className="flex flex-row items-center justify-between gap-4 rounded-md border border-border p-3">
                                <div className="space-y-0.5">
                                    <FormLabel className="cursor-pointer">Hide public profile</FormLabel>
                                    <FormDescription>
                                        Takes the profile off /sellers. The seller can’t undo this.
                                        {!seller.is_public && ' (They haven’t made it public yet.)'}
                                    </FormDescription>
                                </div>
                                <FormControl>
                                    <Switch checked={field.value} onCheckedChange={field.onChange} disabled={busy} className="cursor-pointer" />
                                </FormControl>
                            </FormItem>
                        )}
                    />

                    <div className="grid gap-4 sm:grid-cols-3">
                        <FormField
                            control={form.control}
                            name="status"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Status</FormLabel>
                                    <Select value={field.value} onValueChange={field.onChange} disabled={busy}>
                                        <FormControl>
                                            <SelectTrigger className="w-full cursor-pointer">
                                                <SelectValue />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            {SELLER_STATUSES.map((s) => (
                                                <SelectItem key={s.value} value={s.value} className="cursor-pointer">
                                                    {s.label}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="seller_level"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Level</FormLabel>
                                    <FormControl>
                                        <Input maxLength={50} disabled={busy} {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="hourly_rate"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Hourly rate (USD)</FormLabel>
                                    <FormControl>
                                        <Input inputMode="decimal" disabled={busy} {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                    </div>

                    <Separator />
                    <ProfileBasicsFields form={form} disabled={busy} />
                    <SkillsField form={form} disabled={busy} />
                    <LanguagesField form={form} disabled={busy} />
                </div>
                <SheetFooter className="flex-row justify-end gap-2 border-t border-border">
                    <Button type="button" variant="ghost" className="cursor-pointer" onClick={onDone} disabled={busy}>
                        Cancel
                    </Button>
                    <Button type="submit" className="cursor-pointer" disabled={busy}>
                        {busy && <Loader2 className="animate-spin" />}
                        Save seller
                    </Button>
                </SheetFooter>
            </form>
        </Form>
    );
}

/** Admin › Sellers › Edit: every public-profile field plus status, level, rate and force-hide. */
export default function SellerEditSheet({ seller, onOpenChange }) {
    return (
        <Sheet open={Boolean(seller)} onOpenChange={onOpenChange}>
            <SheetContent className="w-full gap-0 sm:max-w-xl">
                {seller && (
                    <>
                        <SheetHeader className="border-b border-border">
                            <SheetTitle>Edit {seller.name}</SheetTitle>
                            <SheetDescription>
                                <span className="font-mono">{seller.id}</span>
                                {seller.email && ` · ${seller.email}`}
                            </SheetDescription>
                        </SheetHeader>
                        <EditForm key={seller.id} seller={seller} onDone={() => onOpenChange(false)} />
                    </>
                )}
            </SheetContent>
        </Sheet>
    );
}
