'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { loginHref } from '@/lib/schemas/auth';
import { setStoredActiveRole, useStoredActiveRole } from '@/lib/active-role';
import useSettings from './useSettings'; // Assuming useSettings is also a shared hook

export default function useAuthAndUser() {
    const router = useRouter();
    const [currentUser, setCurrentUser] = useState(null);
    const [loading, setLoading] = useState(true); // Initial loading for user data
    // Hydration-safe: 'buyer' on the server and first paint, then the stored role (lib/active-role.js).
    const storedRole = useStoredActiveRole();
    const mountedRef = useRef(false);

    const {
        settingsView,
        setSettingsView,
    } = useSettings();

    const handleLogout = async () => {
        try {
            await api.logout();
        } catch (error) {
            console.error('Logout error:', error);
        }
        router.push('/');
    };

    // Initial data fetch for user
    useEffect(() => {
        if (mountedRef.current) return;
        mountedRef.current = true;

        const initUser = async () => {
            const token =
                typeof window !== 'undefined'
                    ? localStorage.getItem('access_token')
                    : null;
            if (!token) {
                router.push(loginHref(window.location.pathname + window.location.search));
                setLoading(false); // Ensure loading is false if redirecting
                return;
            }

            try {
                const me = await api.getMe();
                if (me?.active_role) setStoredActiveRole(me.active_role);
                setCurrentUser(me);

            } catch (err) {
                console.error('Failed to fetch user data:', err);
                router.push(loginHref(window.location.pathname + window.location.search));
            } finally {
                setLoading(false);
            }
        };

        initUser();
    }, [router]);

    const handleSwitchRole = async (targetRole) => {
        try {
            const res = await api.switchRole(targetRole);
            if (res && res.user) {
                setStoredActiveRole(res.user.active_role || targetRole);
                setCurrentUser(res.user);
            } else {
                const me = await api.getMe();
                setStoredActiveRole(me.active_role || targetRole);
                setCurrentUser(me);
            }
            return true;
        } catch (err) {
            console.error('Failed to switch role:', err);
            throw err;
        }
    };


    const handleBecomeSeller = async (data = {}) => {
        try {
            const res = await api.becomeSeller(data);
            if (res && res.user) {
                setCurrentUser(res.user);
            } else {
                const me = await api.getMe();
                setCurrentUser(me);
            }
            return res;
        } catch (err) {
            console.error('Failed to activate seller profile:', err);
            throw err;
        }
    };

    const handleBecomeBuyer = async (data = {}) => {
        try {
            const res = await api.becomeBuyer(data);
            if (res && res.user) {
                setCurrentUser(res.user);
            } else {
                const me = await api.getMe();
                setCurrentUser(me);
            }
            return res;
        } catch (err) {
            console.error('Failed to activate buyer profile:', err);
            throw err;
        }
    };

    return {
        currentUser,
        setCurrentUser,
        loading,
        handleLogout,
        handleSwitchRole,
        handleBecomeSeller,
        handleBecomeBuyer,
        activeRole: currentUser?.active_role || storedRole,
        userRole: currentUser?.user_role || 'normal',
        isBuyer: currentUser?.is_buyer || storedRole === 'buyer' || false,
        isSeller: currentUser?.is_seller || storedRole === 'seller' || false,
        isBoth: currentUser?.is_both || false,
        settingsView,
        setSettingsView,
    };
}

