import { describe, expect, it } from 'vitest';
import { resolveSupportDestination } from './support.js';

describe('voluntary support destination', () => {
  it.each([undefined, null, '', '   '])('keeps support unavailable for an absent destination: %s', value => {
    expect(resolveSupportDestination(value)).toBeNull();
  });

  it('preserves a complete HTTPS provider link without adding player or payment state', () => {
    expect(resolveSupportDestination('  https://support.example.org/aden?campaign=world#support  ')).toEqual({
      href: 'https://support.example.org/aden?campaign=world#support',
      hostname: 'support.example.org',
    });
  });

  it.each([
    'http://support.example.org/aden',
    'javascript:alert(1)',
    'data:text/html,checkout',
    '//support.example.org/aden',
    'support.example.org/aden',
    'https:',
    'https:checkout.example.org',
    'https://',
    'https://name:secret@support.example.org/aden',
    'https://name@support.example.org/aden',
    'https://support.example.org\n/aden',
    'https://support.example.org\t/aden',
    'https://support.example.org/\u0000aden',
    'https://support.example.org/aden%0Acheckout',
    'https://support.example.org\\@elsewhere.example/aden',
  ])('rejects an unsafe or ambiguous destination: %s', value => {
    expect(resolveSupportDestination(value)).toBeNull();
  });
});
