/**
 * Transactional email delivery powered primarily by Nodemailer (SMTP / Gmail App Password),
 * configurable either via environment variables or Admin Site Content & Settings.
 * Falls back to Resend HTTP API if RESEND_API_KEY is set, or safe console logging in dev/test.
 */
const nodemailer = require('nodemailer');

let cachedTransporter = null;
let cachedConfigKey = '';
let runtimeSmtpConfig = null;
let testTransporterOverride = null;

const cleanStr = (val) => String(val ?? '').trim();

const setRuntimeConfig = (cfg) => {
  if (!cfg || typeof cfg !== 'object') {
    runtimeSmtpConfig = null;
    cachedTransporter = null;
    cachedConfigKey = '';
    return;
  }

  const next = {
    smtpService: cleanStr(cfg.smtpService),
    smtpHost: cleanStr(cfg.smtpHost),
    smtpPort: Number(cfg.smtpPort) || 587,
    smtpSecure: Boolean(cfg.smtpSecure),
    smtpUser: cleanStr(cfg.smtpUser),
    smtpPass: cleanStr(cfg.smtpPass),
    emailFrom: cleanStr(cfg.emailFrom),
  };

  if (next.smtpUser && next.smtpPass && (next.smtpHost || next.smtpService)) {
    runtimeSmtpConfig = next;
  } else {
    runtimeSmtpConfig = null;
  }
  cachedTransporter = null;
  cachedConfigKey = '';
};

const getRuntimeConfig = () => runtimeSmtpConfig;

const resetTransporter = () => {
  cachedTransporter = null;
  cachedConfigKey = '';
};

const setTestTransporter = (transporter) => {
  testTransporterOverride = transporter || null;
};

const resolveSmtpConfig = (override = null) => {
  const mergedOverride =
    override && typeof override === 'object'
      ? {
          smtpService: cleanStr(override.smtpService ?? runtimeSmtpConfig?.smtpService),
          smtpHost: cleanStr(override.smtpHost ?? runtimeSmtpConfig?.smtpHost),
          smtpPort: Number(override.smtpPort ?? runtimeSmtpConfig?.smtpPort) || 587,
          smtpSecure:
            override.smtpSecure !== undefined
              ? Boolean(override.smtpSecure)
              : Boolean(runtimeSmtpConfig?.smtpSecure),
          smtpUser: cleanStr(override.smtpUser ?? runtimeSmtpConfig?.smtpUser),
          smtpPass: cleanStr(override.smtpPass || runtimeSmtpConfig?.smtpPass),
          emailFrom: cleanStr(override.emailFrom ?? runtimeSmtpConfig?.emailFrom),
        }
      : null;

  const source = mergedOverride || runtimeSmtpConfig;
  if (source && source.smtpUser && source.smtpPass && (source.smtpHost || source.smtpService)) {
    const port = Number(source.smtpPort) || (source.smtpService.toLowerCase() === 'gmail' ? 465 : 587);
    const secure =
      source.smtpSecure ||
      port === 465 ||
      (source.smtpService.toLowerCase() === 'gmail' && !source.smtpHost);
    return {
      source: mergedOverride ? 'custom' : 'settings',
      service: source.smtpService || '',
      host: source.smtpHost || '',
      port,
      secure,
      user: source.smtpUser,
      pass: source.smtpPass,
      from: source.emailFrom || `Coders Club GPREC <${source.smtpUser}>`,
    };
  }

  const envHost = cleanStr(process.env.SMTP_HOST);
  const envService = cleanStr(process.env.SMTP_SERVICE);
  const envUser = cleanStr(process.env.SMTP_USER || process.env.SMTP_EMAIL);
  const envPass = cleanStr(process.env.SMTP_PASS || process.env.SMTP_PASSWORD);

  if ((envHost || envService) && envUser && envPass) {
    const port = Number(process.env.SMTP_PORT) || 587;
    const secure = port === 465 || process.env.SMTP_SECURE === 'true';
    return {
      source: 'env-smtp',
      service: envService,
      host: envHost,
      port,
      secure,
      user: envUser,
      pass: envPass,
      from: cleanStr(process.env.EMAIL_FROM) || `Coders Club GPREC <${envUser}>`,
    };
  }

  const gmailUser = cleanStr(process.env.GMAIL_USER);
  const gmailPass = cleanStr(process.env.GMAIL_APP_PASSWORD);
  if (gmailUser && gmailPass) {
    return {
      source: 'env-gmail',
      service: 'gmail',
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      user: gmailUser,
      pass: gmailPass,
      from: cleanStr(process.env.EMAIL_FROM) || `Coders Club GPREC <${gmailUser}>`,
    };
  }

  return null;
};

const buildNodemailerTransport = (cfg) => {
  if (!cfg) return null;
  if (cfg.host) {
    return nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: {
        user: cfg.user,
        pass: cfg.pass,
      },
    });
  }
  return nodemailer.createTransport({
    service: cfg.service || 'gmail',
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
  });
};

const getSmtpTransporter = () => {
  if (testTransporterOverride) {
    return {
      transporter: testTransporterOverride,
      config: {
        source: 'test-mock',
        from: cleanStr(process.env.EMAIL_FROM) || 'Coders Club GPREC <noreply@codersclub.local>',
      },
    };
  }

  if (process.env.NODE_ENV === 'test' && process.env.ALLOW_LIVE_EMAIL_IN_TEST !== 'true') {
    return null;
  }

  const cfg = resolveSmtpConfig();
  if (!cfg) return null;

  const key = `${cfg.service}|${cfg.host}|${cfg.port}|${cfg.secure}|${cfg.user}|${cfg.pass}`;
  if (!cachedTransporter || cachedConfigKey !== key) {
    cachedTransporter = buildNodemailerTransport(cfg);
    cachedConfigKey = key;
  }
  return { transporter: cachedTransporter, config: cfg };
};

const getEmailConfigStatus = () => {
  const cfg = resolveSmtpConfig();
  if (cfg) {
    return {
      configured: true,
      provider: 'nodemailer',
      source: cfg.source,
      service: cfg.service,
      host: cfg.host || (cfg.service === 'gmail' ? 'smtp.gmail.com' : ''),
      port: cfg.port,
      secure: cfg.secure,
      user: cfg.user,
      from: cfg.from,
    };
  }
  if (cleanStr(process.env.RESEND_API_KEY)) {
    return {
      configured: true,
      provider: 'resend',
      source: 'env-resend',
      service: '',
      host: 'api.resend.com',
      port: 443,
      secure: true,
      user: '',
      from: cleanStr(process.env.EMAIL_FROM) || 'Coders Club GPREC <noreply@codersclub.local>',
    };
  }
  return {
    configured: false,
    provider: 'console',
    source: 'unconfigured',
    service: '',
    host: '',
    port: 587,
    secure: false,
    user: '',
    from: cleanStr(process.env.EMAIL_FROM) || 'Coders Club GPREC <noreply@codersclub.local>',
  };
};

const verifySmtpConnection = async (override = null) => {
  if (testTransporterOverride) {
    if (typeof testTransporterOverride.verify === 'function') {
      await testTransporterOverride.verify();
    }
    return { verified: true, provider: 'nodemailer', host: 'test-mock' };
  }

  const cfg = resolveSmtpConfig(override);
  if (!cfg) {
    const err = new Error(
      'Nodemailer is not configured. Provide SMTP host/service, email username, and password/app-password.'
    );
    err.statusCode = 400;
    throw err;
  }

  const transporter = buildNodemailerTransport(cfg);
  await transporter.verify();

  return {
    verified: true,
    provider: 'nodemailer',
    source: cfg.source,
    service: cfg.service,
    host: cfg.host || (cfg.service === 'gmail' ? 'smtp.gmail.com' : ''),
    port: cfg.port,
    user: cfg.user,
  };
};

const sendEmail = async ({ to, subject, html, text, attachments = [] }) => {
  const activeSmtp = getSmtpTransporter();
  const from =
    activeSmtp?.config?.from ||
    cleanStr(process.env.EMAIL_FROM) ||
    (process.env.GMAIL_USER ? `Coders Club GPREC <${process.env.GMAIL_USER}>` : '') ||
    'Coders Club GPREC <noreply@codersclub.local>';

  if (activeSmtp?.transporter) {
    const info = await activeSmtp.transporter.sendMail({
      from,
      to,
      subject,
      text,
      html: html || text,
      attachments: (attachments || []).map((att) => ({
        filename: att.filename,
        content: att.content,
        contentType: att.contentType,
      })),
    });
    return {
      delivered: true,
      provider: 'nodemailer',
      messageId: info?.messageId || '',
    };
  }

  if (cleanStr(process.env.RESEND_API_KEY) && process.env.NODE_ENV !== 'test') {
    const resendPayload = {
      from,
      to: [to],
      subject,
      html: html || text,
      text,
    };

    if (Array.isArray(attachments) && attachments.length > 0) {
      resendPayload.attachments = attachments.map((att) => ({
        filename: att.filename,
        content: Buffer.isBuffer(att.content)
          ? att.content.toString('base64')
          : att.content,
      }));
    }

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(resendPayload),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Email delivery failed: ${errorText}`);
    }

    return { delivered: true, provider: 'resend' };
  }

  if (process.env.NODE_ENV !== 'production') {
    const attNames = (attachments || []).map((a) => a.filename).join(', ');
    console.info(
      `[DEV EMAIL] To: ${to} | Subject: ${subject}${attNames ? ` | Attachments: ${attNames}` : ''}`
    );
  } else {
    console.warn(
      'Nodemailer is not configured (configure SMTP settings in Site Settings or .env) — email skipped.'
    );
  }

  return { delivered: false, provider: 'console' };
};

sendEmail.setRuntimeConfig = setRuntimeConfig;
sendEmail.getRuntimeConfig = getRuntimeConfig;
sendEmail.resetTransporter = resetTransporter;
sendEmail.setTestTransporter = setTestTransporter;
sendEmail.getEmailConfigStatus = getEmailConfigStatus;
sendEmail.verifySmtpConnection = verifySmtpConnection;

module.exports = sendEmail;
