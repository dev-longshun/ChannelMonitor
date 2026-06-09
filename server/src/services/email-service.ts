/**
 * EmailService - SMTP email via nodemailer
 * Ported from ChannelMonitor/Services/EmailService.swift
 */
import nodemailer from 'nodemailer';

export async function sendEmail(
  smtpUsername: string,
  smtpAuthCode: string,
  subject: string,
  body: string,
  toAddress?: string,
): Promise<void> {
  const transporter = nodemailer.createTransport({
    host: 'smtp.qq.com',
    port: 465,
    secure: true,
    auth: { user: smtpUsername, pass: smtpAuthCode },
  });

  await transporter.sendMail({
    from: smtpUsername,
    to: toAddress || smtpUsername,
    subject,
    text: body,
  });
}

export async function sendTestEmail(smtpUsername: string, smtpAuthCode: string): Promise<void> {
  await sendEmail(smtpUsername, smtpAuthCode, '【ChannelMonitor】测试邮件', '这是一封测试邮件，如果您收到了说明邮件配置正确。');
}
