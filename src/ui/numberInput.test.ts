import { describe, expect, it } from 'vitest';
import {
  parseBoundedInput,
  resolveNumberInputChange,
  resolveNumberInputCommit,
} from './numberInput';

describe('Bounded number input resolution', () => {
  it('parses, rounds, and clamps valid input strings and rejects empty or non-finite values', () => {
    expect(parseBoundedInput('', 0, 100)).toBeNull();
    expect(parseBoundedInput('   ', 0, 100)).toBeNull();
    expect(parseBoundedInput('abc', 0, 100)).toBeNull();
    expect(parseBoundedInput('Infinity', 0, 100)).toBeNull();
    expect(parseBoundedInput('-5', 0, 100)).toBe(0);
    expect(parseBoundedInput('150', 0, 100)).toBe(100);
    expect(parseBoundedInput('3.56', 0, 25, 1)).toBe(3.6);
  });

  it('commits in-range values immediately and preserves partial drafts for out-of-range or decimal typing', () => {
    // Inclusive boundaries min and max commit immediately
    expect(resolveNumberInputChange('11', 11, 60)).toEqual({
      nextDraft: null,
      committedValue: 11,
    });
    expect(resolveNumberInputChange('60', 11, 60)).toEqual({
      nextDraft: null,
      committedValue: 60,
    });
    // In-range exact integer clears draft and commits
    expect(resolveNumberInputChange('15', 11, 60)).toEqual({
      nextDraft: null,
      committedValue: 15,
    });
    // Typing "1" on the way to "15" when min=11 preserves draft without premature clamping
    expect(resolveNumberInputChange('1', 11, 60)).toEqual({
      nextDraft: '1',
      committedValue: null,
    });
    // Typing above max preserves draft until blur/commit
    expect(resolveNumberInputChange('75', 11, 60)).toEqual({
      nextDraft: '75',
      committedValue: null,
    });
    // Trailing decimal preserves draft while committing numeric value
    expect(resolveNumberInputChange('3.', 0, 25, 1)).toEqual({
      nextDraft: '3.',
      committedValue: 3,
    });
    // Empty (even when min=0!) or non-numeric keeps draft without committing
    expect(resolveNumberInputChange('', 0, 100)).toEqual({
      nextDraft: '',
      committedValue: null,
    });
    expect(resolveNumberInputChange('NaN', 11, 60)).toEqual({
      nextDraft: 'NaN',
      committedValue: null,
    });
  });

  it('clamps out-of-range drafts on commit and suppresses redundant callbacks when unchanged', () => {
    expect(resolveNumberInputCommit('8', 25, 16, 60)).toBe(16);
    expect(resolveNumberInputCommit('99', 25, 16, 60)).toBe(60);
    expect(resolveNumberInputCommit('16', 16, 16, 60)).toBeNull();
    expect(resolveNumberInputCommit('', 25, 16, 60)).toBeNull();
  });
});
