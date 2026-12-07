'use client';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeader } from '@/components/admin/PageState';
import ProfileForm from '@/components/settings/ProfileForm';
import SecurityPanel from '@/components/settings/SecurityPanel';

/**
 * Client/seller Settings tab. The forms are the shared account settings (components/settings/),
 * the same ones the admin uses.
 * `onUserChange` updates the dashboard's copy of the user after a save.
 */
export default function Settings({ currentUser, settingsView, setSettingsView, onUserChange }) {
    return (
        <div className="space-y-6">
            <PageHeader title="Settings" description="Manage your account and security settings." />

            <Tabs value={settingsView} onValueChange={setSettingsView}>
                <TabsList>
                    <TabsTrigger value="personal">Personal info</TabsTrigger>
                    <TabsTrigger value="security">Security</TabsTrigger>
                </TabsList>
                <TabsContent value="personal" className="pt-2">
                    <ProfileForm key={currentUser?.id} user={currentUser} onUserChange={onUserChange} />
                </TabsContent>
                <TabsContent value="security" className="pt-2">
                    <SecurityPanel user={currentUser} onUserChange={onUserChange} />
                </TabsContent>
            </Tabs>
        </div>
    );
}
