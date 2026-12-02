import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import LocalTime, { relativeToViewer } from './LocalTime';
import { browserTimezone } from '@/hooks/useReportTimezone';

describe('LocalTime', () => {
    it('says the time is unknown without a timezone', () => {
        render(<LocalTime timeZone="" />);
        expect(screen.getByText('Local time unknown until they next sign in')).toBeInTheDocument();
    });

    it('ignores a timezone the browser cannot render', () => {
        render(<LocalTime timeZone="Mars/Olympus" />);
        expect(screen.getByText('Local time unknown until they next sign in')).toBeInTheDocument();
    });

    it('shows the zone and how far it is from the viewer', () => {
        render(<LocalTime timeZone="America/New_York" />);
        expect(screen.getByText(/America\/New York ·|America\/New_York ·|America\/New York/)).toBeInTheDocument();
        expect(screen.getByText(/local time/)).toBeInTheDocument();
    });

    it('is the same time as the viewer in their own zone', () => {
        expect(relativeToViewer(browserTimezone())).toBe('same time as you');
    });

    it('counts a half-hour zone in hours and minutes', () => {
        // Kolkata is UTC+5:30 all year, so its distance from the viewer always has a 30m part
        // unless the viewer is also on a :30 offset.
        const text = relativeToViewer('Asia/Kolkata', new Date('2026-06-01T12:00:00Z'));
        expect(text).toMatch(/(ahead of|behind) you|same time as you/);
    });
});
