import { describe, expect, it } from 'vitest';
import { formatLastActivity, formatTokenCount, usagePercent } from '../adminUsageFormat';

describe('adminUsageFormat helpers', () => {
  it('formats small token counts with locale grouping', () => {
    expect(formatTokenCount(0, 'fr')).toBe('0');
    expect(formatTokenCount(999, 'en')).toBe('999');
    expect(formatTokenCount(null, 'fr')).toBe('0');
    expect(formatTokenCount(undefined, 'en')).toBe('0');
  });

  it('formats large token counts in readable compact form', () => {
    expect(formatTokenCount(1500, 'en')).toBe('1.5k');
    expect(formatTokenCount(1500, 'fr')).toBe('1,5\u00a0k');
    expect(formatTokenCount(12500, 'fr')).toBe('12,5\u00a0k');
    expect(formatTokenCount(12500, 'en')).toBe('12.5k');
    expect(formatTokenCount(500000, 'en')).toBe('500k');
    expect(formatTokenCount(2_000_000, 'en')).toBe('2M');
    expect(formatTokenCount(2_500_000, 'fr')).toBe('2,5\u00a0M');
  });

  it('formats last activity dates and returns null when absent or invalid', () => {
    expect(formatLastActivity(null, 'fr')).toBeNull();
    expect(formatLastActivity(undefined, 'en')).toBeNull();
    expect(formatLastActivity('not-a-date', 'fr')).toBeNull();
    const formatted = formatLastActivity('2026-12-18T09:30:00Z', 'fr');
    expect(formatted).not.toBeNull();
    expect(formatted).toContain('2026');
  });

  it('computes bounded usage percentage', () => {
    expect(usagePercent(50, 100)).toBe(50);
    expect(usagePercent(150, 100)).toBe(100);
    expect(usagePercent(10, 0)).toBe(0);
    expect(usagePercent(10, null)).toBe(0);
    expect(usagePercent(null, 100)).toBe(0);
  });
});
