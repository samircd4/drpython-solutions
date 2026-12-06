'use client';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import ProfileForm from '@/components/settings/ProfileForm';
import SecurityPanel from '@/components/settings/SecurityPanel';
import { useAdminSession } from '@/hooks/useAdminSession';

export default function AdminSettings() {
    // The admin shell only renders pages once the user has loaded; the account hooks
    // write changes back to queryKeys.me, which the shell reads.
    const { user } = useAdminSession();

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-xl font-semibold text-foreground">Settings</h1>
                <p className="text-sm text-muted-foreground">Manage your account and security settings.</p>
            </div>

            <Tabs defaultValue="personal">
                <TabsList>
                    <TabsTrigger value="personal">Personal info</TabsTrigger>
                    <TabsTrigger value="security">Security</TabsTrigger>
                </TabsList>
                <TabsContent value="personal" className="pt-2">
                    <ProfileForm key={user?.id} user={user} />
                </TabsContent>
                <TabsContent value="security" className="pt-2">
                    <SecurityPanel user={user} />
                </TabsContent>
            </Tabs>
        </div>
    );
}
