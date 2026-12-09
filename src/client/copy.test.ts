import { describe, expect, it } from 'vitest';
import { copyText } from './copy';

describe('copyText()', () => {
  it('copia el texto visible sin espacios en los extremos', () => {
    expect(copyText({ innerText: '  Bio de la banda\n', textContent: 'x' })).toBe(
      'Bio de la banda',
    );
    expect(copyText({ innerText: '', textContent: ' Bio ' })).toBe('Bio');
  });
});
