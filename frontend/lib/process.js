// How a project runs. Shared by the home page (HomeProcess) and /our-process so the
// two never drift apart. `youGet` only lists what the platform and process really provide.
export const processSteps = [
    {
        title: 'Scope call',
        body: 'Thirty minutes on what you need and what it replaces. You get a written scope, a fixed price and a list of milestones.',
        youGet: ['Written scope', 'Fixed price', 'Milestone plan'],
    },
    {
        title: 'Build in milestones',
        body: 'A demo on a staging link every week. Progress, files and messages sit in your client dashboard, not in email threads.',
        youGet: ['Weekly staging demo', 'Progress in your dashboard', 'Files and messages in one place'],
    },
    {
        title: 'Launch',
        body: 'We deploy to your server or ours, set up monitoring, and walk your team through how it works.',
        youGet: ['Deployment', 'Monitoring set up', 'Walkthrough for your team'],
    },
    {
        title: 'Hand over',
        body: 'Source code, docs and credentials are yours. Ongoing support is available, never required.',
        youGet: ['Source code', 'Documentation', 'Credentials', 'Optional support'],
    },
];
