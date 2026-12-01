import { Suspense } from 'react';
import StartProjectView from './StartProjectView';

export const metadata = {
    title: 'Start a project',
    description: 'Describe the job in four short steps and get questions or a first scope and a fixed price back.',
    alternates: { canonical: '/start-project' },
};

// StartProjectView reads ?brief= with useSearchParams, so it sits in a Suspense
// boundary (Next 16 prerendering requirement).
export default function StartProjectPage() {
    return (
        <Suspense fallback={<div className="theme-light min-h-screen bg-background" />}>
            <StartProjectView />
        </Suspense>
    );
}
