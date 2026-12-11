import { describe, expect, it } from 'vitest';
import { STAGES, applyLifecycle, deadlineLabel, deadlineMoment, paidOfTotal, paymentStatus } from './project-meta';

describe('paymentStatus', () => {
    it('compares paid_amount with value; no price means no status', () => {
        expect(paymentStatus({ paid_amount: '500.00', value: '500.00' })).toBe('paid');
        expect(paymentStatus({ paid_amount: '600', value: '500' })).toBe('paid');
        expect(paymentStatus({ paid_amount: '100.00', value: '500.00' })).toBe('partial');
        expect(paymentStatus({ paid_amount: '0.00', value: '500.00' })).toBe('unpaid');
        expect(paymentStatus({ paid_amount: '0.00', value: '0.00' })).toBeNull();
        expect(paymentStatus(null)).toBeNull();
    });
});

describe('paidOfTotal', () => {
    it('shows paid over value', () => {
        expect(paidOfTotal({ paid_amount: '90.00', value: '180.00' })).toBe('$90/$180');
        expect(paidOfTotal({ paid_amount: '1250.5', value: 2500 })).toBe('$1,250.50/$2,500');
        expect(paidOfTotal({})).toBe('$0/$0');
    });
});

const p = (stage, status) => ({ id: 'PRJ-001', stage, status });

describe('applyLifecycle (mirrors apps/projects/services.py)', () => {
    it('has no Staging stage', () => {
        expect(STAGES).toEqual(['Analysis', 'Architecture', 'Dev', 'QA', 'Complete']);
    });

    it('dropping on Complete completes the project', () => {
        expect(applyLifecycle(p('QA', 'active'), { stage: 'Complete' })).toMatchObject({ stage: 'Complete', status: 'completed' });
        expect(applyLifecycle(p('Dev', 'cancelled'), { stage: 'Complete' })).toMatchObject({ status: 'completed' });
    });

    it('completing from the status menu moves the card to Complete', () => {
        expect(applyLifecycle(p('Dev', 'active'), { status: 'completed' })).toMatchObject({ stage: 'Complete' });
    });

    it('dragging a completed card out of Complete reopens it', () => {
        expect(applyLifecycle(p('Complete', 'completed'), { stage: 'Dev' })).toMatchObject({ stage: 'Dev', status: 'active' });
    });

    it('reopening a completed project from the status menu sends it back to QA', () => {
        expect(applyLifecycle(p('Complete', 'completed'), { status: 'active' })).toMatchObject({ stage: 'QA', status: 'active' });
    });

    it('cancelled → active keeps the stage, and a cancelled card can move freely', () => {
        expect(applyLifecycle(p('Dev', 'cancelled'), { status: 'active' })).toMatchObject({ stage: 'Dev', status: 'active' });
        expect(applyLifecycle(p('Dev', 'cancelled'), { stage: 'QA' })).toMatchObject({ stage: 'QA', status: 'cancelled' });
    });
});

describe('deadlineLabel (due at the end of the deadline date, local time)', () => {
    const at = (s) => new Date(s);
    it('shows hours when less than a day is left', () => {
        expect(deadlineLabel('2026-12-02', at('2026-12-02T14:00:00'))).toEqual({ text: '10 hours left', tone: 'pending' });
        expect(deadlineLabel('2026-12-02', at('2026-12-02T23:00:00')).text).toBe('1 hour left');
    });
    it('shows minutes in the last hour', () => {
        expect(deadlineLabel('2026-12-02', at('2026-12-02T23:35:00')).text).toBe('25 minutes left');
    });
    it('the evening before is still a day away', () => {
        expect(deadlineLabel('2026-12-03', at('2026-12-02T19:30:00')).text).toBe('1 day left');
        expect(deadlineLabel('2026-12-20', at('2026-12-02T00:00:00'))).toEqual({ text: '19 days left', tone: 'neutral' });
    });
    it('is overdue only once the deadline day is over', () => {
        expect(deadlineLabel('2026-12-01', at('2026-12-02T05:00:00'))).toEqual({ text: '5 hours overdue', tone: 'danger' });
        expect(deadlineLabel('2026-11-28', at('2026-12-02T05:00:00')).text).toBe('3 days overdue');
    });
    it('returns null without a valid deadline', () => {
        expect(deadlineLabel(null)).toBeNull();
        expect(deadlineLabel('not a date')).toBeNull();
    });
});

describe('deadlineMoment', () => {
    it('is 00:00 local time the day after the deadline, not midnight UTC', () => {
        const due = deadlineMoment('2026-12-03');
        expect([due.getFullYear(), due.getMonth(), due.getDate(), due.getHours()]).toEqual([2026, 11, 4, 0]);
        expect(deadlineMoment('2026-12-31').getFullYear()).toBe(2027);
    });
});
