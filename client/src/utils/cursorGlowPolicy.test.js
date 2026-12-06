import { describe, expect, it } from 'vitest';
import {
  CURSOR_ACTIVE_HTML_CLASS,
  isCursorParamDisabled,
  isInsideGlassCard,
  isInteractiveCursorTarget,
  isTextInputTarget,
  shouldEnableCursorGlow,
  syncHtmlCursorClass,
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

  it('manages html cursor-glow--active class lifecycle cleanly', () => {
    const classes = new Set();
    const fakeDoc = {
      documentElement: {
        classList: {
          add: (c) => classes.add(c),
          remove: (c) => classes.delete(c),
        },
      },
    };
    // Inactive initially
    expect(classes.has(CURSOR_ACTIVE_HTML_CLASS)).toBe(false);
    // Added on first fine pointer move
    expect(syncHtmlCursorClass(fakeDoc, true)).toBe(true);
    expect(classes.has(CURSOR_ACTIVE_HTML_CLASS)).toBe(true);
    // Removed on touch event / reduced motion / unmount
    expect(syncHtmlCursorClass(fakeDoc, false)).toBe(false);
    expect(classes.has(CURSOR_ACTIVE_HTML_CLASS)).toBe(false);
  });

  it('distinguishes text-entry controls from interactive cursor targets', () => {
    const textInput = {
      closest: (sel) => (sel.includes('textarea') ? {} : null),
    };
    const buttonEl = {
      closest: (sel) => (sel.includes('button') && !sel.includes('textarea') ? {} : null),
    };
    const editableEl = { isContentEditable: true, closest: () => null };

    expect(isTextInputTarget(textInput)).toBe(true);
    expect(isInteractiveCursorTarget(textInput)).toBe(false);

    expect(isTextInputTarget(editableEl)).toBe(true);
    expect(isInteractiveCursorTarget(editableEl)).toBe(false);

    expect(isTextInputTarget(buttonEl)).toBe(false);
    expect(isInteractiveCursorTarget(buttonEl)).toBe(true);
  });
});
