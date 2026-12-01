import { Suspense } from 'react';
import StartProjectView from './StartProjectView';

// StartProjectView reads ?brief= with useSearchParams, so it sits in a Suspense
// boundary (Next 16 prerendering requirement).
export default function StartProjectPage() {
    return (
        <Suspense fallback={<div className="min-h-screen bg-background" />}>
            <StartProjectView />
        </Suspense>
    );
}
