import nodemailer from 'nodemailer';

const mode = process.env.ORVIA_SMTP_MODE;
if (!['mailpit', 'brevo'].includes(mode)) {
  console.error('Run the diagnostic using an ORVIA mail startup profile.');
  process.exit(1);
}
const transport = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT),
  requireTLS: mode === 'brevo',
  connectionTimeout: 5000,
  greetingTimeout: 5000,
  socketTimeout: 10000,
  ...(mode === 'brevo' ? { auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } } : {}),
});

try {
  await transport.verify();
  console.log(`SMTP handshake succeeded (${mode}).`);
} catch {
  console.error(`SMTP handshake failed (${mode}). Check endpoint access and provider configuration.`);
  process.exitCode = 1;
} finally {
  transport.close();
}
