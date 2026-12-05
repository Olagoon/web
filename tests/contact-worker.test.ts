import { describe, expect, it } from 'vitest';
import { isHoneypotTripped, sanitize, validateInquiry } from '../workers/contact-worker/index';
import type { InquiryFields } from '../workers/contact-worker/index';

function validFields(overrides: Partial<InquiryFields> = {}): InquiryFields {
  return {
    firstName: 'Jane',
    lastName: 'Doe',
    companyName: '',
    address: '',
    zip: '',
    country: '',
    email: 'jane@example.com',
    tel: '',
    subject: 'Pool question',
    message: 'How long does setup take?',
    ...overrides,
  };
}

describe('contact worker: sanitize', () => {
  it('strips control characters, trims and caps length', () => {
    expect(sanitize('  hello world  ')).toBe('hello world');
    expect(sanitize('a\nb')).toBe('ab');
    expect(sanitize(42)).toBe('');
    expect(sanitize(null)).toBe('');
    expect(sanitize('x'.repeat(50), 10)).toBe('xxxxxxxxxx');
  });
});

describe('contact worker: honeypot', () => {
  it('trips when the hidden field is filled with a different value', () => {
    expect(isHoneypotTripped('bot-trap', 'jane@example.com')).toBe(true);
  });

  it('treats exact email match as browser autofill, not a bot', () => {
    expect(isHoneypotTripped('jane@example.com', 'jane@example.com')).toBe(false);
  });

  it('ignores empty honeypot fields and non-strings', () => {
    expect(isHoneypotTripped('', 'jane@example.com')).toBe(false);
    expect(isHoneypotTripped(undefined, 'jane@example.com')).toBe(false);
    expect(isHoneypotTripped(null, undefined)).toBe(false);
  });
});

describe('contact worker: inquiry validation', () => {
  it('accepts a normal inquiry', () => {
    expect(validateInquiry(validFields())).toBeNull();
  });

  it('accepts a message with up to two links', () => {
    expect(validateInquiry(validFields({ message: 'See https://a.com and www.b.com please' }))).toBeNull();
  });

  it('requires names, email and a minimal message', () => {
    expect(validateInquiry(validFields({ firstName: '' }))).toBe('First and last name required');
    expect(validateInquiry(validFields({ email: '' }))).toBe('Email required');
    expect(validateInquiry(validFields({ email: 'not-an-email' }))).toBe('Invalid email');
    expect(validateInquiry(validFields({ message: 'hi' }))).toBe('Message too short');
    expect(validateInquiry(validFields({ message: '' }))).toBe('Message too short');
  });

  it('rejects spam keywords in message and subject', () => {
    expect(validateInquiry(validFields({ message: 'cheap viagra now' }))).toBe('Submission rejected');
    expect(validateInquiry(validFields({ subject: 'crypto airdrop inside' }))).toBe('Submission rejected');
  });

  it('rejects link spam in name/address/company/zip and BBCode payloads', () => {
    expect(validateInquiry(validFields({ address: 'https://spam.example' }))).toBe('Submission rejected');
    expect(validateInquiry(validFields({ firstName: 'www.spam.example' }))).toBe('Submission rejected');
    expect(validateInquiry(validFields({ companyName: 'http://spam.example' }))).toBe('Submission rejected');
    expect(validateInquiry(validFields({ zip: 'www.spam.example' }))).toBe('Submission rejected');
    expect(validateInquiry(validFields({ message: '[url=http://x]click[/url] please' }))).toBe('Submission rejected');
  });

  it('rejects messages with three or more links', () => {
    expect(validateInquiry(validFields({ message: 'a https://a.com b https://b.com c https://c.com' }))).toBe(
      'Submission rejected'
    );
  });

  it('rejects disposable mailbox domains', () => {
    expect(validateInquiry(validFields({ email: 'spam@mailinator.com' }))).toBe('Submission rejected');
    expect(validateInquiry(validFields({ email: 'spam@10minutemail.com' }))).toBe('Submission rejected');
    expect(validateInquiry(validFields({ email: 'jane@olagoon.com' }))).toBeNull();
  });
});
