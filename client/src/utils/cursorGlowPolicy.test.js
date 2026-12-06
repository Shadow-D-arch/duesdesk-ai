import { describe, expect, it } from 'vitest';
import {
  isCursorParamDisabled,
  isInsideGlassCard,
  shouldEnableCursorGlow,
} from './cursorGlowPolicy.js';

describe('CursorGlow enable/disable policy', () => {
  it('enables only on fine hover devices when reduced motion is off and cursor is not disabled', () => {
    expect(
      shouldEnableCursorGlow({ fineHover: true, reducedMotion: false, search: '' })
    ).toBe(true);
    expect(
      shouldEnableCursorGlow({ fineHover: true, reducedMotion: false, search: '?dev=1' })
    ).toBe(true);
  });

  it('disables on coarse/touch pointers or devices without hover capability', () => {
    expect(
      shouldEnableCursorGlow({ fineHover: false, reducedMotion: false, search: '' })
    ).toBe(false);
  });

  it('disables when prefers-reduced-motion is active', () => {
    expect(
      shouldEnableCursorGlow({ fineHover: true, reducedMotion: true, search: '' })
    ).toBe(false);
  });

  it('disables cleanly when ?cursor=0 query param is present', () => {
    expect(isCursorParamDisabled('?cursor=0')).toBe(true);
    expect(isCursorParamDisabled('?dev=1&cursor=0&intro=0')).toBe(true);
    expect(isCursorParamDisabled('?cursor=1')).toBe(false);

    expect(
      shouldEnableCursorGlow({ fineHover: true, reducedMotion: false, search: '?cursor=0' })
    ).toBe(false);
    expect(
      shouldEnableCursorGlow({ fineHover: true, reducedMotion: false, search: '?dev=1&cursor=0' })
    ).toBe(false);
  });

  it('skips global ripple only when click target is inside .glass-doc-card', () => {
    const insideCard = {
      closest: (selector) => (selector === '.glass-doc-card' ? {} : null),
    };
    const outsideCard = {
      closest: () => null,
    };
    expect(isInsideGlassCard(insideCard)).toBe(true);
    expect(isInsideGlassCard(outsideCard)).toBe(false);
    expect(isInsideGlassCard(null)).toBe(false);
  });
});
