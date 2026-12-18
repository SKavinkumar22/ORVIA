import { Injectable, Logger } from '@nestjs/common';
import { isIP } from 'node:net';
import nodemailer from 'nodemailer';
import { sendBrevoMail, usesBrevoMail } from '../../communications/brevo-mail.js';

@Injectable()
export class AuthMailService {
  private readonly logger = new Logger(AuthMailService.name);
  async send(
    email: string,
    purpose: 'verify' | 'reset',
    token: string,
  ): Promise<void> {
    const brevo = usesBrevoMail();
    const development =
      process.env.NODE_ENV === 'development';

    const host = process.env.SMTP_HOST ??
      (development ? '127.0.0.1' : '');

    const port = Number(process.env.SMTP_PORT ??
      (development ? '1025' : '587'));

    const from = process.env.SMTP_FROM ??
      (development ? 'ORVIA <no-reply@orvia.test>' : '');

    const frontendUrl = process.env.FRONTEND_URL ??
      (development ? 'http://localhost:5173' : '');

    if (
      !frontendUrl || (!brevo && (
        !host || !from || !Number.isInteger(port) || port < 1 || port > 65535
      ))
    ) {
      throw new Error('Email delivery is not configured.');
    }

    const url = new URL(
      purpose === 'verify'
        ? '/verify-email'
        : '/reset-password',
      frontendUrl,
    );

    const frontendHost = url.hostname.replace(/\.$/, '');
    if (!development && (url.protocol !== 'https:' || !frontendHost.includes('.')
      || isIP(frontendHost) !== 0 || frontendHost.endsWith('.localhost')
      || frontendHost.endsWith('.local') || url.username || url.password)) {
      throw new Error('Public HTTPS frontend URL required.');
    }

    url.hash = new URLSearchParams({ token }).toString();

    const username = process.env.SMTP_USER;
    const password = process.env.SMTP_PASSWORD;

    if (!brevo && Boolean(username) !== Boolean(password)) {
      throw new Error('Incomplete SMTP credentials.');
    }

    const transport = brevo ? null : nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      requireTLS:
        port !== 465 &&
        (!development ||
          !['127.0.0.1', 'localhost', '::1'].includes(host)),
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 10000,
      ...(username && password
        ? { auth: { user: username, pass: password } }
        : {}),
    });

    try {
      const verification = purpose === 'verify';

      const message = {
        from,
        to: email,
        subject: verification
          ? 'ORVIA | Verify your passenger account'
          : 'ORVIA | Reset your password',
        text: [
          'ORVIA - Journey Beyond Earth',
          '',
          verification
            ? 'Verify your passenger account using the link below.'
            : 'A password reset was requested for your account.',
          '',
          url.toString(),
          '',
          verification
            ? 'This link expires in 24 hours.'
            : 'This link expires in 15 minutes.',
          '',
          'If you did not request this, ignore this email.',
          'ORVIA is a fictional travel simulation platform.',
        ].join('\n'),
      };
      if (transport) await transport.sendMail(message);
      else await sendBrevoMail(message);
    } catch {
      this.logger.warn('Account email delivery failed. Check the configured email provider.');
      throw new Error('Account email delivery failed.');
    } finally {
      transport?.close();
    }
  }
}
