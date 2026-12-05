import { describe, expect, it } from 'vitest';
import { buildSystemPrompt, isB2BIntent } from '../workers/ai-worker/index';

describe('ai worker: grounded system prompts', () => {
  it('consumer prompt refuses to invent facts when context is missing', () => {
    const prompt = buildSystemPrompt('How big is the Family Oasis?', '');
    expect(prompt).toContain('cannot confirm');
    expect(prompt).toContain('never guess');
    expect(prompt).toContain('ONLY');
  });

  it('b2b prompt refuses to invent specs, MOQs and lead times', () => {
    const prompt = buildSystemPrompt('Can I get a wholesale quote for 50 units?', '');
    expect(prompt).toContain('never invent');
    expect(prompt).toContain('cannot confirm');
  });

  it('embeds the verified context into the prompt', () => {
    const prompt = buildSystemPrompt('How big is the Family Oasis?', 'Family Oasis is 4.0 m x 2.2 m.');
    expect(prompt).toContain('Family Oasis is 4.0 m x 2.2 m.');
  });

  it('switches between consumer and commercial mode via intent detection', () => {
    const consumer = buildSystemPrompt('Is it safe for kids?', '');
    const b2b = buildSystemPrompt('Do you offer OEM manufacturing?', '');
    expect(consumer).toContain('product advisor');
    expect(b2b).toContain('commercial assistant');
    expect(isB2BIntent('Is it safe for kids?')).toBe(false);
    expect(isB2BIntent('Do you offer OEM manufacturing?')).toBe(true);
  });
});
