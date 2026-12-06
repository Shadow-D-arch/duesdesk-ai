import { describe, expect, it } from 'vitest';
import { shouldPlayIntro } from './introPolicy.js';

describe('introPolicy — Home intro playback rules', () => {
  it('plays full intro on first visit to "/" when unseen and reduced motion is off', () => {
    expect(
      shouldPlayIntro({
        pathname: '/',
        search: '',
        seenFlag: null,
        reducedMotion: false,
      })
    ).toBe('full');
  });

  it('does not play once session seen flag is set (unless overridden)', () => {
    expect(
      shouldPlayIntro({
        pathname: '/',
        search: '',
        seenFlag: '1',
        reducedMotion: false,
      })
    ).toBe('off');
  });

  it('never plays on deep links such as /cases/* or /lab/*', () => {
    expect(
      shouldPlayIntro({
        pathname: '/cases/case-syn-b',
        search: '',
        seenFlag: null,
        reducedMotion: false,
      })
    ).toBe('off');

    expect(
      shouldPlayIntro({
        pathname: '/cases/new',
        search: '?intro=1',
        seenFlag: null,
        reducedMotion: false,
      })
    ).toBe('off');

    expect(
      shouldPlayIntro({
        pathname: '/lab/glass',
        search: '',
        seenFlag: null,
        reducedMotion: false,
      })
    ).toBe('off');
  });

  it('respects ?intro=0 (always off) and ?intro=1 (forces replay on "/" even if already seen)', () => {
    expect(
      shouldPlayIntro({
        pathname: '/',
        search: '?intro=0',
        seenFlag: null,
        reducedMotion: false,
      })
    ).toBe('off');

    expect(
      shouldPlayIntro({
        pathname: '/',
        search: '?intro=1',
        seenFlag: '1',
        reducedMotion: false,
      })
    ).toBe('full');
  });

  it('returns "reduced" mode when prefers-reduced-motion is enabled', () => {
    expect(
      shouldPlayIntro({
        pathname: '/',
        search: '',
        seenFlag: null,
        reducedMotion: true,
      })
    ).toBe('reduced');

    expect(
      shouldPlayIntro({
        pathname: '/',
        search: '?intro=1',
        seenFlag: '1',
        reducedMotion: true,
      })
    ).toBe('reduced');
  });
});
