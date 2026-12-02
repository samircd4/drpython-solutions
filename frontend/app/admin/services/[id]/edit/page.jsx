'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import ServiceForm from '@/components/services/ServiceForm';
import { api } from '@/lib/api';
import { Loader2 } from 'lucide-react';

export default function AdminEditServicePage() {
    const { id } = useParams() || {};
    const [service, setService] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!id) return;
        async function fetchService() {
            try {
                const data = await api.getAdminServiceDetail(id);
                setService(data);
            } catch (err) {
                console.error('Failed to load service detail:', err);
            } finally {
                setLoading(false);
            }
        }
        fetchService();
    }, [id]);

    if (loading) {
        return (
            <div className="flex min-h-[50vh] items-center justify-center text-white">
                <Loader2 size={32} className="animate-spin text-brand-teal" />
            </div>
        );
    }

    return (
        <div className="text-white">
            <ServiceForm initialData={service} isSeller={false} backUrl="/admin/services" />
        </div>
    );
}
