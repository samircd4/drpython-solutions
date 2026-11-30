---
name: forms
description: Build or migrate any form in this project's frontend with shadcn Form + react-hook-form + zod — login, register, settings, start-project wizard, contact, order modal, service editor, CMS editors, invoice/proposal editors. Use whenever a form, input validation, or form error handling is involved.
---

# Forms (shadcn Form + react-hook-form + zod)

## Setup (one time)
```bash
cd frontend
npm install react-hook-form zod @hookform/resolvers --legacy-peer-deps
npx shadcn@latest add form input textarea select checkbox switch radio-group label calendar popover
```

## Rules
1. **Schemas** live in `frontend/lib/schemas/<domain>.js` (`auth.js`, `billing.js`, `services.js`, `leads.js`, …), one exported schema per form. Move rules from the legacy `lib/schemas.js` into them and delete it once nothing imports it.
2. The zod schema is the single source of client validation. Its messages are short and say how to fix the problem ("Enter a valid email").
3. Use **shadcn `Form` components** (`FormField`, `FormItem`, `FormLabel`, `FormControl`, `FormMessage`). Never use bare `<input>`.
4. **Submit** through a TanStack `useMutation` (`data-fetching` skill). Disable the button and show a spinner while `isPending`.
5. **Server errors**: map DRF 400 bodies `{field: ["msg"]}` onto fields with `form.setError(field, {message})`. `detail` / `non_field_errors` go to a form-level `Alert`. A 401 with `requires_otp` on login shows the OTP field.
6. Money inputs take dollars in the UI. Convert to **cents** before sending to billing endpoints.
7. Dates use shadcn Calendar + Popover (replaces `components/ui/DatePicker.jsx`). Send `YYYY-MM-DD`.
8. Dynamic lists (service features, roadmap, FAQs, tiers, invoice items) use `useFieldArray`.
9. Multi-step forms (start-project wizard): one schema per step, plus a merged schema on final submit. Keep the step in the URL or state, and validate each step with `form.trigger(fields)`.

## Skeleton
```jsx
"use client";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { leadSchema } from "@/lib/schemas/leads";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useCreateLead } from "@/hooks/useLeads";

export function LeadForm() {
  const form = useForm({ resolver: zodResolver(leadSchema), defaultValues: { client_name: "", client_email: "" } });
  const createLead = useCreateLead();

  const onSubmit = (values) =>
    createLead.mutate(values, {
      onError: (err) => Object.entries(err?.data ?? {}).forEach(([f, m]) =>
        form.setError(f, { message: Array.isArray(m) ? m[0] : String(m) })),
    });

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <FormField control={form.control} name="client_name" render={({ field }) => (
          <FormItem>
            <FormLabel>Name</FormLabel>
            <FormControl><Input {...field} /></FormControl>
            <FormMessage />
          </FormItem>
        )} />
        <Button type="submit" disabled={createLead.isPending}>Send</Button>
      </form>
    </Form>
  );
}
```
`request()` in `lib/api.js` throws an `Error` whose `.data` is the DRF error body and `.status` is the HTTP code, so `err?.data` above is correct.
