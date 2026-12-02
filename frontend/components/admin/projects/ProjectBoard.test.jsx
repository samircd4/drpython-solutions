import { describe, expect, it } from 'vitest';
import { byUrgency } from './ProjectBoard';

describe('byUrgency', () => {
    it('sorts by priority, then nearest deadline, then no deadline', () => {
        const rows = [
            { id: 'low', priority: 'Low', deadline: '2026-01-01' },
            { id: 'high-none', priority: 'High', deadline: null },
            { id: 'high-late', priority: 'High', deadline: '2026-09-01' },
            { id: 'critical', priority: 'Critical', deadline: null },
            { id: 'high-soon', priority: 'High', deadline: '2026-02-01' },
        ];
        expect([...rows].sort(byUrgency).map((r) => r.id)).toEqual(['critical', 'high-soon', 'high-late', 'high-none', 'low']);
    });
});
