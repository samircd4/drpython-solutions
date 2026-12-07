import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import ProjectStageSteps from './ProjectStageSteps';
import { formatBytes } from '@/lib/utils/formatters';
import { stageIndex, stageLabel } from '@/lib/project-stages';

describe('ProjectStageSteps', () => {
    it('marks earlier stages done and the current one', () => {
        render(<ProjectStageSteps stage="Dev" />);
        expect(screen.getByText('Development', { exact: false }).textContent).toMatch(/current stage/);
        expect(screen.getByText('Analysis', { exact: false }).textContent).toMatch(/done/);
        expect(screen.getByText('QA', { exact: false }).textContent).not.toMatch(/done|current/);
    });

    it('treats Complete as all done', () => {
        render(<ProjectStageSteps stage="Complete" />);
        expect(screen.getByText('Complete', { exact: false }).textContent).toMatch(/done/);
    });
});

describe('project stages', () => {
    it('maps backend stage values', () => {
        expect(stageIndex('Analysis')).toBe(0);
        expect(stageIndex('Complete')).toBe(4);
        expect(stageIndex('Unknown')).toBe(0);
        expect(stageLabel('Dev')).toBe('Development');
    });
});

describe('formatBytes', () => {
    it('formats byte strings and hides empty sizes', () => {
        expect(formatBytes('')).toBe('—');
        expect(formatBytes('512')).toBe('512 B');
        expect(formatBytes('2048')).toBe('2.0 KB');
        expect(formatBytes(String(3 * 1024 * 1024))).toBe('3.0 MB');
    });
});
