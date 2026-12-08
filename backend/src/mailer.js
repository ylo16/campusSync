// Sends the password reset email through Gmail SMTP (free). Needs MAIL_USER (the Gmail address)
// and MAIL_PASSWORD (a Gmail app password). Without them nothing is sent and the caller is told.
// AI-assisted: first draft of this module was written with Claude; I reviewed it and set the limits.
const nodemailer = require('nodemailer');

function mailConfigured() {
  return Boolean(process.env.MAIL_USER && process.env.MAIL_PASSWORD);
}

async function sendResetEmail(to, link) {
  if (!mailConfigured()) return false;
  const transport = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: process.env.MAIL_USER, pass: process.env.MAIL_PASSWORD },
  });
  await transport.sendMail({
    from: `CampusSync <${process.env.MAIL_USER}>`,
    to,
    subject: 'Reset your CampusSync password',
    text: `Someone asked to reset the password for this CampusSync account.\n\nOpen this link within 1 hour to choose a new password:\n${link}\n\nIf you did not ask for this, you can ignore this email and your password stays the same.`,
  });
  return true;
}

module.exports = { sendResetEmail, mailConfigured };
