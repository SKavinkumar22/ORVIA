import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { ConciergeService } from './concierge.service.js';

describe('concierge service', () => {
  beforeEach(() => {
    vi.stubEnv('ORVIA_AI_CHAT_COMPLETIONS_URL', '');
    vi.stubEnv('ORVIA_AI_API_KEY', '');
    vi.stubEnv('ORVIA_AI_MODEL', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('uses a clearly labelled deterministic mode when no provider is configured', async () => {
    const result = await new ConciergeService().answer('How do I review a refund?');
    expect(result.mode).toBe('knowledge');
    expect(result.answer).toContain('cannot change bookings');
    expect(result).not.toHaveProperty('providerUnavailable');
  });

  it('rejects credentials and unnecessary passenger personal data', async () => {
    const service = new ConciergeService();
    await expect(service.answer('My email is passenger@example.com')).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.answer('My token=abc123')).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.answer('My card is 4242 4242 4242 4242')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('sends only the validated question and fixed ORVIA context to a configured provider', async () => {
    vi.stubEnv('ORVIA_AI_CHAT_COMPLETIONS_URL', 'https://provider.example/v1/chat/completions');
    vi.stubEnv('ORVIA_AI_API_KEY', 'test-provider-secret');
    vi.stubEnv('ORVIA_AI_MODEL', 'test-model');
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: 'Use Billing to review the simulated refund.' } }],
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetch);

    const result = await new ConciergeService().answer('Where can I review a refund?');
    expect(result.mode).toBe('provider');
    expect(result.answer).toContain('Use Billing');
    const [url, request] = fetch.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toBe('https://provider.example/v1/chat/completions');
    expect(request.headers).toMatchObject({ authorization: 'Bearer test-provider-secret' });
    const payload = JSON.parse(request.body as string);
    expect(payload.messages[1]).toEqual({ role: 'user', content: 'Where can I review a refund?' });
    expect(payload.messages[0].content).toContain('fictional travel simulation');
    expect(JSON.stringify(payload)).not.toContain('test-provider-secret');
  });

  it('falls back to knowledge mode on provider failure and truncates provider output', async () => {
    vi.stubEnv('ORVIA_AI_CHAT_COMPLETIONS_URL', 'https://provider.example/v1/chat/completions');
    vi.stubEnv('ORVIA_AI_API_KEY', 'test-provider-secret');
    vi.stubEnv('ORVIA_AI_MODEL', 'test-model');
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        choices: [{ message: { content: 'x'.repeat(2500) } }],
      }), { status: 200 }));
    vi.stubGlobal('fetch', fetch);

    const service = new ConciergeService();
    const fallback = await service.answer('Where can I find mission details?');
    expect(fallback.mode).toBe('knowledge');
    expect(fallback.providerUnavailable).toBe(true);
    const bounded = await service.answer('Explain ORVIA missions.');
    expect(bounded.mode).toBe('provider');
    expect(bounded.answer).toHaveLength(1800);
  });
});