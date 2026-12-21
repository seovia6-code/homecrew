import nodemailer from "nodemailer";
import prisma from "@/lib/prisma";
import { ensureDefaultEmailTemplates } from "@/lib/email-templates";
import { getAppUrl, rewriteLocalhostLinks } from "@/lib/app-url";

const appName = process.env.NEXT_PUBLIC_APP_NAME ?? "HomeCreww";

type SendOptions = {
  to: string;
  subject: string;
  html: string;
  /** Plain-text alternative — improves inbox placement */
  text?: string;
};

type SmtpRuntime = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
  fromEmail: string;
  replyTo: string;
};

function renderVars(template: string, vars: Record<string, string>) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => vars[key] ?? "");
}

function htmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<\/div>/gi, "\n")
    .replace(/<\/h[1-6]>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function wrapBase(content: string) {
  // Transactional layout: text brand header (no remote image) — remote logos often hurt Gmail placement for new senders
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light only" />
  <title>${appName}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f4;font-family:Arial,Helvetica,sans-serif;color:#333333;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f4;padding:32px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e8e8e8;">
        <tr>
          <td style="padding:20px 28px;border-bottom:1px solid #eef2f7;font-size:18px;font-weight:700;color:#0B2A4A;">
            ${appName}
          </td>
        </tr>
        <tr><td style="padding:28px;">${content}</td></tr>
        <tr>
          <td style="padding:16px 28px;border-top:1px solid #e5e5e5;font-size:12px;color:#888888;line-height:1.5;">
            This message was sent by ${appName}. If you did not expect it, you can ignore it.<br />
            © ${new Date().getFullYear()} ${appName}
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function otpEmailHtml(heading: string, intro: string, code: string) {
  return wrapBase(`
    <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;color:#0B2A4A;">${heading}</h1>
    <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#444444;">${intro}</p>
    <p style="margin:0 0 8px;font-size:13px;color:#666666;">Your code:</p>
    <p style="margin:0 0 20px;font-size:28px;font-weight:700;letter-spacing:6px;color:#0B2A4A;font-family:Arial,Helvetica,sans-serif;">${code}</p>
    <p style="margin:0;font-size:13px;line-height:1.5;color:#666666;">This code expires in 10 minutes. Do not share it with anyone.</p>
  `);
}

function otpEmailText(heading: string, intro: string, code: string) {
  return [
    `${appName}`,
    "",
    heading,
    "",
    intro,
    "",
    `Your code: ${code}`,
    "",
    "This code expires in 10 minutes. Do not share it with anyone.",
    "",
    `© ${new Date().getFullYear()} ${appName}`,
  ].join("\n");
}

function extractEmailAddress(from: string): string {
  const m = from.match(/<([^>]+)>/);
  return (m?.[1] ?? from).trim().toLowerCase();
}

function isGmailSmtp(host: string) {
  const h = host.toLowerCase();
  return h === "smtp.gmail.com" || h.endsWith(".gmail.com");
}

/** Reject demo/placeholder hosts that only cause DNS errors (e.g. smtp.example.com). */
export function isUsableSmtpHost(host: string | null | undefined): boolean {
  const h = (host ?? "").trim().toLowerCase();
  if (!h) return false;
  if (
    h === "smtp.example.com" ||
    h === "example.com" ||
    h.endsWith(".example.com") ||
    h.endsWith(".example.org") ||
    h === "localhost" ||
    h === "127.0.0.1"
  ) {
    return false;
  }
  return true;
}

function buildSmtpRuntime(opts: {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromEmail: string;
  fromName?: string | null;
}): SmtpRuntime {
  const host = opts.host.trim();
  const user = opts.user.trim();
  const fromName = (opts.fromName ?? appName).trim() || appName;
  let fromEmail = opts.fromEmail.trim().toLowerCase();

  // Gmail SMTP only allows sending as the authenticated account (or configured alias).
  // Mismatched From → spam / rejection.
  if (isGmailSmtp(host) && user.includes("@")) {
    const userEmail = user.toLowerCase();
    if (fromEmail !== userEmail) {
      console.warn(
        `[EMAIL] From "${fromEmail}" does not match Gmail SMTP user "${userEmail}". Using SMTP user as From to improve inbox delivery.`
      );
      fromEmail = userEmail;
    }
  }

  return {
    host,
    port: opts.port,
    secure: opts.secure || opts.port === 465,
    user,
    pass: opts.pass,
    fromEmail,
    from: `${fromName} <${fromEmail}>`,
    replyTo: fromEmail,
  };
}

async function getSmtpConfig(): Promise<SmtpRuntime | null> {
  const db = await prisma.smtpSettings
    .findFirst({ where: { isActive: true }, orderBy: { updatedAt: "desc" } })
    .catch(() => null);

  if (db?.host) {
    if (!isUsableSmtpHost(db.host)) {
      console.warn(
        `[EMAIL] Ignoring placeholder SMTP host "${db.host}". Update Admin → Settings → Email.`
      );
      await prisma.smtpSettings
        .update({ where: { id: db.id }, data: { isActive: false } })
        .catch(() => null);
    } else {
      return buildSmtpRuntime({
        host: db.host,
        port: db.port,
        secure: db.secure,
        user: db.username,
        pass: db.password,
        fromEmail: db.fromEmail,
        fromName: db.fromName,
      });
    }
  }

  const envHost = process.env.EMAIL_SERVER_HOST?.trim() || "";
  if (!envHost || !isUsableSmtpHost(envHost)) return null;

  const envFrom = (process.env.EMAIL_FROM ?? "").trim();
  return buildSmtpRuntime({
    host: envHost,
    port: Number(process.env.EMAIL_SERVER_PORT ?? 587),
    secure: Number(process.env.EMAIL_SERVER_PORT) === 465,
    user: process.env.EMAIL_SERVER_USER ?? "",
    pass: process.env.EMAIL_SERVER_PASSWORD ?? "",
    fromEmail: envFrom.includes("@") ? envFrom : process.env.EMAIL_SERVER_USER ?? "",
    fromName: appName,
  });
}

/** HTTPS email API — used where the host blocks SMTP (e.g. Railway Hobby). */
async function sendViaResend(apiKey: string, { to, subject, html, text }: SendOptions) {
  const envFrom = (process.env.EMAIL_FROM ?? "").trim();
  if (!envFrom.includes("@")) {
    return { success: false, message: "EMAIL_FROM is not set (required with RESEND_API_KEY)" };
  }
  const from = envFrom.includes("<") ? envFrom : `${appName} <${envFrom}>`;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to, subject, html, text: text?.trim() || htmlToText(html) }),
      signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) return { success: true };

    const body = (await res.json().catch(() => null)) as { message?: string } | null;
    const message = body?.message ?? `Resend request failed (${res.status})`;
    console.error("[EMAIL] Resend send failed", res.status, message);
    return { success: false, message };
  } catch (err) {
    console.error("[EMAIL] Resend send failed", err);
    return {
      success: false,
      message: err instanceof Error ? err.message : "Failed to send email",
    };
  }
}

async function sendEmail({ to, subject, html, text }: SendOptions) {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) return sendViaResend(resendKey, { to, subject, html, text });

  const smtp = await getSmtpConfig();

  if (!smtp) {
    console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("📧 [EMAIL — SMTP not configured]");
    console.log(`To: ${to}`);
    console.log(`Subject: ${subject}`);
    console.log("────────────────────────────────────");
    console.log(html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 400));
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");
    return { success: true, logged: true };
  }

  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: { user: smtp.user, pass: smtp.pass },
  });

  const plain = text?.trim() || htmlToText(html);
  const messageIdDomain = smtp.fromEmail.split("@")[1] || "homecreww.local";

  try {
    await transporter.sendMail({
      from: smtp.from,
      replyTo: smtp.replyTo,
      to,
      subject,
      text: plain,
      html,
      headers: {
        "X-Mailer": appName,
        "X-Auto-Response-Suppress": "OOF, AutoReply",
      },
      messageId: `<${Date.now()}.${Math.random().toString(36).slice(2)}@${messageIdDomain}>`,
    });
    return { success: true };
  } catch (err) {
    console.error("[EMAIL] sendMail failed", err);
    return {
      success: false,
      message: err instanceof Error ? err.message : "Failed to send email",
    };
  }
}

/** Send using an admin-managed template key */
export async function sendTemplateEmail(
  templateKey: string,
  to: string,
  vars: Record<string, string>
) {
  try {
    await ensureDefaultEmailTemplates();

    const template = await prisma.emailTemplate.findUnique({ where: { key: templateKey } });
    if (!template || !template.isActive) {
      console.warn(`[EMAIL] Template "${templateKey}" missing or inactive`);
      return { success: false, message: "Template inactive" };
    }

    const base = getAppUrl();
    const merged = {
      appName,
      appUrl: base,
      loginUrl: `${base}/login`,
      servicesUrl: `${base}/services`,
      privacyUrl: `${base}/privacy`,
      ...vars,
    };

    const subject = rewriteLocalhostLinks(renderVars(template.subject, merged));
    const body = rewriteLocalhostLinks(renderVars(template.bodyHtml, merged));

    return await sendEmail({
      to,
      subject,
      html: wrapBase(body),
    });
  } catch (err) {
    console.error(`[EMAIL] Failed to send ${templateKey} to ${to}`, err);
    return { success: false, message: "Send failed" };
  }
}

function assertOtpEmailSent(
  result: { success: boolean; message?: string; logged?: boolean },
  kind: string
) {
  if (!result.success) {
    const detail = result.message ?? "";
    if (/EBUSY|ENOTFOUND|getaddrinfo|example\.com/i.test(detail)) {
      throw new Error(
        `Failed to send ${kind} OTP: SMTP host is invalid or unreachable. Open Admin → Settings → Email and save a real host (e.g. smtp.gmail.com), not smtp.example.com.`
      );
    }
    throw new Error(
      detail
        ? `Failed to send ${kind} OTP: ${detail}`
        : `Failed to send ${kind} OTP email`
    );
  }
  if (result.logged) {
    throw new Error(
      "SMTP is not configured. Save a real mail server in Admin → Settings → Email (host like smtp.gmail.com), then try again."
    );
  }
}

export async function sendSignupOtpEmail(email: string, code: string) {
  const heading = "Verify your email";
  const intro = `Enter this 6-digit code to finish creating your ${appName} account.`;
  const result = await sendEmail({
    to: email.trim().toLowerCase(),
    // Do not put the OTP in the subject — Gmail often treats that as spam
    subject: `${appName} email verification`,
    html: otpEmailHtml(heading, intro, code),
    text: otpEmailText(heading, intro, code),
  });
  assertOtpEmailSent(result, "signup");
  return result;
}

export async function sendLoginOtpEmail(email: string, code: string) {
  const heading = `Sign in to ${appName}`;
  const intro = "Enter this 6-digit code to sign in to your account.";
  const result = await sendEmail({
    to: email.trim().toLowerCase(),
    subject: `${appName} sign-in code`,
    html: otpEmailHtml(heading, intro, code),
    text: otpEmailText(heading, intro, code),
  });
  assertOtpEmailSent(result, "login");
  return result;
}

export async function sendVerificationEmail(email: string, token: string) {
  const verifyUrl = `${getAppUrl()}/verify-email?token=${encodeURIComponent(token)}`;
  const result = await sendEmail({
    to: email.trim().toLowerCase(),
    subject: `Verify your email — ${appName}`,
    html: wrapBase(`
      <h2 style="color:#1e3a5f;margin:0 0 16px;">Verify Your Email</h2>
      <p style="color:#555;line-height:1.6;">Click below to verify your account. Link expires in 24 hours.</p>
      <div style="text-align:center;margin:28px 0;">
        <a href="${verifyUrl}" style="background:#1e3a5f;color:#fff;text-decoration:none;padding:14px 32px;border-radius:8px;font-weight:600;display:inline-block;">Verify Email</a>
      </div>
      <p style="color:#999;font-size:12px;word-break:break-all;">Or paste this link: ${verifyUrl}</p>
    `),
  });
  if (!result.success) {
    throw new Error("Failed to send verification email");
  }
  // SMTP missing → email only printed to server logs (not delivered)
  if ("logged" in result && result.logged) {
    throw new Error(
      "SMTP is not configured. Save email settings in Admin → Settings → Email."
    );
  }
  return result;
}

export async function sendPasswordResetEmail(email: string, token: string, userName = "there") {
  const resetUrl = `${getAppUrl()}/reset-password?token=${encodeURIComponent(token)}`;
  return sendTemplateEmail("password_reset", email, {
    userName,
    resetUrl,
  });
}

export async function sendPasswordResetOtpEmail(email: string, code: string) {
  const heading = "Reset your password";
  const intro = `Enter this 6-digit code to reset your ${appName} password.`;
  const result = await sendEmail({
    to: email.trim().toLowerCase(),
    subject: `${appName} password reset`,
    html: otpEmailHtml(heading, intro, code),
    text: otpEmailText(heading, intro, code),
  });
  assertOtpEmailSent(result, "password reset");
  return result;
}

export async function sendWelcomeEmail(name: string, email: string) {
  const base = getAppUrl();
  await sendTemplateEmail("welcome", email, {
    userName: name,
    userEmail: email,
    loginUrl: `${base}/login`,
    privacyUrl: `${base}/privacy`,
  });
}

export async function testSmtpConnection() {
  if (process.env.RESEND_API_KEY?.trim()) {
    return {
      success: true,
      message:
        "Email is sent through Resend (RESEND_API_KEY is set), so SMTP settings are not used. This check does not send a test email.",
    };
  }

  const smtp = await getSmtpConfig();
  if (!smtp) return { success: false, message: "No SMTP configured. Save settings first." };

  try {
    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: { user: smtp.user, pass: smtp.pass },
    });
    await transporter.verify();
    const tip =
      isGmailSmtp(smtp.host) &&
      smtp.user.toLowerCase() !== extractEmailAddress(smtp.from)
        ? ` Connected as ${smtp.user}; mail will send From ${smtp.fromEmail}.`
        : "";
    return {
      success: true,
      message: `SMTP connection successful. From: ${smtp.from}.${tip}`,
    };
  } catch (err) {
    console.error("[SMTP_TEST]", err);
    return {
      success: false,
      message: err instanceof Error ? err.message : "SMTP connection failed",
    };
  }
}

export { appName, getAppUrl };
/** @deprecated Use getAppUrl() — snapshot at import time may be wrong on Vercel. */
export const appUrl = getAppUrl();
