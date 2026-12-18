import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthMailService } from './auth-mail.service.js';

describe('production Brevo account email', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('ORVIA_MAIL_TRANSPORT', 'brevo');
    vi.stubEnv('BREVO_API_KEY', 'mock-key');
    vi.stubEnv('BREVO_SENDER_EMAIL', 'sender@example.test');
    vi.stubEnv('FRONTEND_URL', 'https://orvia.example.test');
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(new Response('{"messageId":"mock-id"}', { status: 201 }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('sends verification fragments only to the approved HTTPS frontend', async () => {
    await new AuthMailService().send('passenger@example.test', 'verify', 'mock-token');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.brevo.com/v3/smtp/email',
      expect.objectContaining({
        method: 'POST',
        redirect: 'error',
        body: expect.stringContaining('https://orvia.example.test/verify-email#token=mock-token'),
      }),
    );
  });

  it('sends password recovery using the existing route', async () => {
    await new AuthMailService().send('passenger@example.test', 'reset', 'mock-token');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.brevo.com/v3/smtp/email',
      expect.objectContaining({
        body: expect.stringContaining('https://orvia.example.test/reset-password#token=mock-token'),
      }),
    );
  });

  it('refuses a non-HTTPS frontend', async () => {
    vi.stubEnv('FRONTEND_URL', 'http://orvia.example.test');
    await expect(new AuthMailService().send('passenger@example.test', 'verify', 'mock-token')).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fails safely when Brevo rejects a request', async () => {
    fetchMock.mockResolvedValue(new Response('rejected', { status: 429 }));
    await expect(new AuthMailService().send('passenger@example.test', 'reset', 'mock-token')).rejects.toThrow('Account email delivery failed.');
  });

  it('fails safely when the API key is missing', async () => {
    vi.stubEnv('BREVO_API_KEY', '');
    await expect(new AuthMailService().send('passenger@example.test', 'reset', 'mock-token')).rejects.toThrow('Account email delivery failed.');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
