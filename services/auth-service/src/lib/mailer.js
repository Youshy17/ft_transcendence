'use strict';

const { dependency } = require('./errors');
let transporter;

async function sendVerificationCode(email, code) {
  try {
    if (!process.env.SMTP_HOST || !process.env.MAIL_FROM) throw new Error('SMTP configuration missing');
    if (!transporter) {
      const port = Number(process.env.SMTP_PORT || 587);
      transporter = require('nodemailer').createTransport({
        host: process.env.SMTP_HOST,
        port,
        secure: port === 465,
        requireTLS: port !== 465 && !(process.env.SMTP_ALLOW_INSECURE === 'true' && process.env.NODE_ENV !== 'production'),
        ...(process.env.SMTP_USER ? { auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } } : {}),
        connectionTimeout: 5000,
        greetingTimeout: 5000,
        socketTimeout: 5000,
      });
    }
    await transporter.sendMail({
      from: process.env.MAIL_FROM,
      to: email,
      subject: 'Your verification code',
      text: `Your verification code is ${code}. It expires in 10 minutes.`,
    });
  } catch (_error) {
    throw dependency('mail');
  }
}

module.exports = { sendVerificationCode };
