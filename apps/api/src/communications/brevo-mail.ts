type TransactionalMail = { to: string; subject: string; text: string };

export function usesBrevoMail(): boolean {
  return process.env.ORVIA_MAIL_TRANSPORT === 'brevo';
}

export function brevoConfig() {
  const key = process.env.BREVO_API_KEY?.trim();
  const email = process.env.BREVO_SENDER_EMAIL?.trim();
  if (!key || !email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    throw new Error('Brevo delivery is not configured.');
  }
  return { key, email };
}

export async function sendBrevoMail(mail: TransactionalMail): Promise<void> {
  const { key, email } = brevoConfig();
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
    headers: {
      'api-key': key,
      accept: 'application/json',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      sender: { email, name: 'ORVIA' },
      to: [{ email: mail.to }],
      subject: mail.subject,
      textContent: mail.text,
    }),
  });
  if (response.status !== 201) {
    await response.body?.cancel();
    throw new Error('Email provider rejected delivery.');
  }
  const result: unknown = await response.json();
  if (!result || typeof result !== 'object' ||
      !('messageId' in result) || typeof result.messageId !== 'string' ||
      !result.messageId) {
    throw new Error('Email provider acceptance could not be confirmed.');
  }
}
