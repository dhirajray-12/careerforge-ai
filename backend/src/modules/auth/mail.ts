import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import nodemailer from "nodemailer";
import type { Settings } from "../../config/env.js";

export type Mail = { to: string; subject: string; text: string };
export type SendMail = (mail: Mail) => Promise<void>;

export function createMailer(config: Settings): SendMail | undefined {
  if (config.SMTP_URL && config.SMTP_FROM) {
    const smtp = new URL(config.SMTP_URL);
    const transport = nodemailer.createTransport({
      host: smtp.hostname,
      port: smtp.port ? Number(smtp.port) : undefined,
      secure: smtp.protocol === "smtps:",
      requireTLS: config.NODE_ENV === "production",
      auth: smtp.username
        ? {
            user: decodeURIComponent(smtp.username),
            pass: decodeURIComponent(smtp.password),
          }
        : undefined,
      connectionTimeout: 8000,
      socketTimeout: 15000,
    });
    return async (mail) => {
      await transport.sendMail({ ...mail, from: config.SMTP_FROM });
    };
  }
  if (config.DEV_MAIL_DIRECTORY) {
    const directory = resolve(config.DEV_MAIL_DIRECTORY);
    const transport = nodemailer.createTransport({
      streamTransport: true,
      buffer: true,
    });
    return async (mail) => {
      await mkdir(directory, { recursive: true, mode: 0o700 });
      const result = await transport.sendMail({
        ...mail,
        from: "careerforge@localhost",
      });
      await writeFile(
        resolve(directory, `${randomUUID()}.eml`),
        result.message,
        { mode: 0o600, flag: "wx" },
      );
    };
  }
}
