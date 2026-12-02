'use client';

import React from 'react';
import ServiceForm from '@/components/services/ServiceForm';

export default function AdminNewServicePage() {
    return (
        <div className="text-foreground">
            <ServiceForm isSeller={false} backUrl="/admin/services" />
        </div>
    );
}
