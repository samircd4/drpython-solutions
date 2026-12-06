'use client';

import { motion } from 'framer-motion';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import ProfileForm from '@/components/settings/ProfileForm';
import SecurityPanel from '@/components/settings/SecurityPanel';

/**
 * Client/seller Settings tab. The forms are the shared account settings (components/settings/),
 * the same ones the admin uses; this wrapper is redesigned with the rest of the dashboard in phase 3.
 * `onUserChange` updates the dashboard's copy of the user after a save.
 */
export default function Settings({ currentUser, settingsView, setSettingsView, onUserChange }) {
    return (
        <motion.div key="settings" initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }}>
            <div className="mb-6">
                <h1 className="mb-1 text-2xl font-black uppercase tracking-tight text-foreground">System Config</h1>
                <p className="text-xs text-muted-foreground">Manage your account and security settings.</p>
            </div>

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
        </motion.div>
    );
}
