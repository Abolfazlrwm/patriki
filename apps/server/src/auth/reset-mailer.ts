import { spawn } from 'node:child_process';
import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config/config.js';
import { ApiError } from '../common/errors.js';

export type MailPurpose = 'reset' | 'verify';
export interface AccountMailTransport {
  send(email: string, code: string, purpose?: MailPurpose): Promise<void>;
}

/** Optional local sendmail-compatible MTA. No vendor, mailbox on disk, link host, or logging of codes. */
@Injectable()
export class ResetMailer implements AccountMailTransport {
  // No HTTP reader, disk, stdout or telemetry. The bounded mailbox is for in-process development tests.
  private readonly mailbox = new Map<string, { code: string; expires: number }>();
  takeTestMessage(email: string, purpose: MailPurpose): string | undefined {
    if (!this.config.auth.localMailbox) return undefined;
    const key = `${purpose}:${email}`;
    const message = this.mailbox.get(key);
    this.mailbox.delete(key);
    return message && message.expires > Date.now() ? message.code : undefined;
  }
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}
  get configured(): boolean {
    return !!this.config.auth.sendmail || this.config.auth.localMailbox;
  }
  async send(email: string, code: string, purpose: MailPurpose = 'reset'): Promise<void> {
    if (this.config.auth.localMailbox) {
      for (const [key, message] of this.mailbox) {
        if (message.expires <= Date.now()) this.mailbox.delete(key);
      }
      const key = `${purpose}:${email}`;
      if (!this.mailbox.has(key) && this.mailbox.size >= 128) throw new Error('Test mailbox full');
      this.mailbox.set(key, { code, expires: Date.now() + 900_000 });
      return;
    }
    const subject = purpose === 'verify' ? 'email verification' : 'password reset';
    const instruction =
      purpose === 'verify'
        ? 'If you want a Patriki account, enter this code and choose your own password within 15 minutes. Otherwise ignore this message.\nاگر حساب پاتریکی می‌خواهید، تا ۱۵ دقیقه این کد و گذرواژهٔ انتخابی خود را وارد کنید. در غیر این صورت، این پیام را نادیده بگیرید.'
        : 'Enter this code on the Patriki password reset screen within 15 minutes.\nکد زیر را تا ۱۵ دقیقه در صفحهٔ بازیابی گذرواژه وارد کنید.';
    const { sendmail, mailFrom } = this.config.auth;
    if (!sendmail || !mailFrom) throw new ApiError(503, 'auth.mail-unavailable');
    // Envelope recipients come from the validated ASCII To header, never from shell arguments.
    await new Promise<void>((resolve, reject) => {
      const child = spawn(sendmail, ['-i', '-t'], {
        stdio: ['pipe', 'ignore', 'ignore'],
        timeout: 5000,
        killSignal: 'SIGKILL',
      });
      child.once('error', reject);
      child.stdin.once('error', reject);
      child.once('close', (status) => (status === 0 ? resolve() : reject(new Error('mail handoff failed'))));
      child.stdin.end(
        `From: ${mailFrom}\nTo: ${email}\nSubject: Patriki ${subject}\nMIME-Version: 1.0\nContent-Type: text/plain; charset=UTF-8\n\n${instruction}\n\n${code}\n`,
      );
    });
  }
}
