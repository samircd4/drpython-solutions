'use client';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import PersonalInfoSettings from '@/components/dashboard/PersonalInfoSettings';
import SecuritySettings from '@/components/dashboard/SecuritySettings';
import { useAdminSession } from '@/hooks/useAdminSession';
import { useAdminSettings } from '@/hooks/useAdminSettings';

function initialsOf(user) {
    if (user?.first_name && user?.last_name) return `${user.first_name[0]}${user.last_name[0]}`.toUpperCase();
    return (user?.username || 'AD').slice(0, 2).toUpperCase();
}

export default function AdminSettings() {
    // The admin shell only renders pages once the user has loaded.
    const { user } = useAdminSession();
    const settings = useAdminSettings(user);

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
                    <PersonalInfoSettings currentUser={user} userInitials={initialsOf(user)} {...settings} />
                </TabsContent>
                <TabsContent value="security" className="pt-2">
                    <SecuritySettings currentUser={user} />
                </TabsContent>
            </Tabs>
        </div>
    );
}
