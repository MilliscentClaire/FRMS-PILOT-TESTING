import { describe, expect, it } from 'vitest';
import {
  doesBlockApplyToEventCategory,
  formatBlockedEventTypesLabel,
  normalizeBlockedEventTypes,
  resolveBookingEventCategory,
} from '../lib/blockedDateUtils';

describe('blockedDateUtils', () => {
  it('normalizes blockedEventTypes into "all" or sorted comma-separated categories', () => {
    expect(normalizeBlockedEventTypes('all')).toBe('all');
    expect(normalizeBlockedEventTypes(['internal_academic', 'internal_non_academic', 'external'])).toBe('all');
    expect(normalizeBlockedEventTypes(['external', 'internal_non_academic'])).toBe('external,internal_non_academic');
    expect(normalizeBlockedEventTypes('')).toBe('all');
  });

  it('resolves booking event categories accurately for internal academic, non-academic, and external guests', () => {
    expect(resolveBookingEventCategory({ userRole: 'guest', activityType: 'academic' })).toBe('external');
    expect(resolveBookingEventCategory({ userRole: 'student', formVariant: 'internal-non-academic' })).toBe('internal_non_academic');
    expect(resolveBookingEventCategory({ userRole: 'student', activityType: 'student' })).toBe('internal_non_academic');
    expect(resolveBookingEventCategory({ userRole: 'faculty', activityType: 'university' })).toBe('internal_academic');
  });

  it('matches selective blocks without blocking allowed event types', () => {
    // Exam week: block External & Non-Academic, leave Internal Academic open
    const examWeekBlock = normalizeBlockedEventTypes(['external', 'internal_non_academic']);
    expect(doesBlockApplyToEventCategory(examWeekBlock, 'external')).toBe(true);
    expect(doesBlockApplyToEventCategory(examWeekBlock, 'internal_non_academic')).toBe(true);
    expect(doesBlockApplyToEventCategory(examWeekBlock, 'internal_academic')).toBe(false);

    // Block All blocks everything
    expect(doesBlockApplyToEventCategory('all', 'internal_academic')).toBe(true);
    expect(doesBlockApplyToEventCategory('all', 'external')).toBe(true);
    expect(formatBlockedEventTypesLabel('all')).toBe('All Event Types');
    expect(formatBlockedEventTypesLabel(examWeekBlock)).toBe('External / Guest, Internal Non-Academic');
  });
});
