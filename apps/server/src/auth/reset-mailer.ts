import { spawn } from 'node:child_process';
import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config/config.js';
import { ApiError } from '../common/errors.js';

/** Optional local sendmail-compatible MTA. No vendor, mailbox on disk, link host, or logging of codes. */
@Injectable()
export class ResetMailer {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}
  get configured(): boolean {
    return !!this.config.auth.sendmail;
  }
  async send(email: string, code: string): Promise<void> {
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
        `From: ${mailFrom}\nTo: ${email}\nSubject: patriki password reset\nMIME-Version: 1.0\nContent-Type: text/plain; charset=UTF-8\n\nEnter this code on the patriki password reset screen within 15 minutes.\nکد زیر را تا ۱۵ دقیقه در صفحهٔ بازیابی گذرواژه وارد کنید.\n\n${code}\n`,
      );
    });
  }
}
