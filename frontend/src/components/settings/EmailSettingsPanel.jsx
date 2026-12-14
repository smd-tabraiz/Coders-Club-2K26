import { useState } from 'react';
import {
  HiEnvelope,
  HiCheckCircle,
  HiExclamationTriangle,
  HiPaperAirplane,
  HiShieldCheck,
} from 'react-icons/hi2';
import { verifyEmailTransport, sendTestEmail } from '../../api/services';
import Card from '../ui/Card';
import Button from '../ui/Button';

const EmailSettingsPanel = ({ form, onFieldChange, onBulkChange }) => {
  const [testEmailTo, setTestEmailTo] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);

  const emailStatus = form.emailStatus || {};
  const isNodemailerActive = emailStatus.provider === 'nodemailer' && emailStatus.configured;

  const applyGmailPreset = () => {
    onBulkChange({
      smtpService: 'gmail',
      smtpHost: 'smtp.gmail.com',
      smtpPort: 465,
      smtpSecure: true,
    });
  };

  const applyCustomSmtpPreset = () => {
    onBulkChange({
      smtpService: '',
      smtpHost: form.smtpHost || 'smtp.gmail.com',
      smtpPort: 587,
      smtpSecure: false,
    });
  };

  const handleVerify = async () => {
    setVerifying(true);
    setStatusMessage(null);
    try {
      const res = await verifyEmailTransport({
        smtpService: form.smtpService || '',
        smtpHost: form.smtpHost || '',
        smtpPort: Number(form.smtpPort) || 587,
        smtpSecure: Boolean(form.smtpSecure),
        smtpUser: form.smtpUser || '',
        ...(form.smtpPass ? { smtpPass: form.smtpPass } : {}),
        emailFrom: form.emailFrom || '',
      });
      const data = res.data?.data || {};
      setStatusMessage({
        type: 'success',
        text: `Nodemailer SMTP connection verified (${data.host || data.service || 'SMTP'} · ${data.user || 'configured account'}).`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err.response?.data?.message || 'Could not verify Nodemailer connection.',
      });
    } finally {
      setVerifying(false);
    }
  };

  const handleSendTest = async () => {
    setSendingTest(true);
    setStatusMessage(null);
    try {
      const res = await sendTestEmail({
        to: testEmailTo.trim() || undefined,
      });
      setStatusMessage({
        type: res.data?.data?.delivered ? 'success' : 'warning',
        text: res.data?.message || 'Test email processed.',
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to send test email.',
      });
    } finally {
      setSendingTest(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200/10">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
              <HiEnvelope className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-800 dark:text-white text-base">
                Nodemailer SMTP Configuration
              </h3>
              <p className="text-xs text-slate-500">
                Powers password reset emails, batch-of-50 event certificate delivery, and single certificate emails.
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold self-start sm:self-auto ${
              isNodemailerActive
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isNodemailerActive ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            {isNodemailerActive
              ? `Active: Nodemailer (${emailStatus.host || emailStatus.service})`
              : 'Not Configured (Console Fallback)'}
          </span>
        </div>

        {/* Presets */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 mr-1">Quick Presets:</span>
          <button
            type="button"
            onClick={applyGmailPreset}
            className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-primary/10 hover:text-primary text-xs font-semibold transition-colors cursor-pointer"
          >
            Gmail (App Password · Port 465)
          </button>
          <button
            type="button"
            onClick={applyCustomSmtpPreset}
            className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-primary/10 hover:text-primary text-xs font-semibold transition-colors cursor-pointer"
          >
            Custom SMTP (STARTTLS · Port 587)
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              SMTP Service (Optional)
            </label>
            <input
              type="text"
              name="smtpService"
              value={form.smtpService || ''}
              onChange={onFieldChange}
              placeholder="e.g. gmail (leave blank for custom SMTP)"
              className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              SMTP Host
            </label>
            <input
              type="text"
              name="smtpHost"
              value={form.smtpHost || ''}
              onChange={onFieldChange}
              placeholder="smtp.gmail.com"
              className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              SMTP Port
            </label>
            <input
              type="number"
              name="smtpPort"
              value={form.smtpPort ?? 587}
              onChange={onFieldChange}
              placeholder="587"
              className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm"
            />
          </div>

          <div className="flex items-center justify-between pt-5">
            <div>
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Use SSL/TLS (Port 465)
              </p>
              <p className="text-xs text-slate-500">
                Enable for port 465, disable for STARTTLS on 587
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                name="smtpSecure"
                checked={Boolean(form.smtpSecure)}
                onChange={onFieldChange}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary" />
            </label>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              SMTP Email / Username
            </label>
            <input
              type="text"
              name="smtpUser"
              value={form.smtpUser || ''}
              onChange={onFieldChange}
              placeholder="codersclub@gmail.com"
              className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              SMTP Password / Gmail App Password
            </label>
            <input
              type="password"
              name="smtpPass"
              value={form.smtpPass || ''}
              onChange={onFieldChange}
              autoComplete="new-password"
              placeholder={
                form.hasSmtpPass
                  ? 'Saved (leave blank to keep existing password)'
                  : '16-character Gmail App Password or SMTP key'
              }
              className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              From Display Header (Optional)
            </label>
            <input
              type="text"
              name="emailFrom"
              value={form.emailFrom || ''}
              onChange={onFieldChange}
              placeholder="Coders Club GPREC <codersclub@gmail.com>"
              className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-primary/50 text-sm"
            />
          </div>
        </div>

        <p className="text-xs text-slate-500">
          Remember to click <strong className="text-slate-700 dark:text-slate-200">Save &amp; Publish Live</strong> below after updating credentials. You can also configure <code className="px-1 py-0.5 rounded bg-slate-200/50 dark:bg-slate-800">SMTP_HOST</code>/<code className="px-1 py-0.5 rounded bg-slate-200/50 dark:bg-slate-800">GMAIL_USER</code> in <code className="px-1 py-0.5 rounded bg-slate-200/50 dark:bg-slate-800">backend/.env</code>.
        </p>
      </Card>

      {/* Verify & Test Card */}
      <Card className="space-y-4">
        <div className="flex items-center gap-3 pb-3 border-b border-slate-200/10">
          <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-500">
            <HiShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h4 className="font-bold text-slate-800 dark:text-white text-sm">
              Verify &amp; Test Email Delivery
            </h4>
            <p className="text-xs text-slate-500">
              Test your Nodemailer connection or send a live verification email.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={verifying}
            onClick={handleVerify}
          >
            {verifying ? 'Verifying...' : 'Verify Nodemailer Connection'}
          </Button>

          <div className="flex-1 flex gap-2">
            <input
              type="email"
              value={testEmailTo}
              onChange={(e) => setTestEmailTo(e.target.value)}
              placeholder="Recipient email (defaults to your admin email)"
              className="flex-1 py-2 px-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs outline-none focus:ring-2 focus:ring-primary/50"
            />
            <Button
              type="button"
              size="sm"
              disabled={sendingTest}
              onClick={handleSendTest}
            >
              <HiPaperAirplane className="w-4 h-4 mr-1" />
              {sendingTest ? 'Sending...' : 'Send Test'}
            </Button>
          </div>
        </div>

        {statusMessage && (
          <div
            className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
              statusMessage.type === 'success'
                ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                : statusMessage.type === 'warning'
                ? 'bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400'
                : 'bg-rose-500/10 border border-rose-500/20 text-rose-500'
            }`}
          >
            {statusMessage.type === 'success' ? (
              <HiCheckCircle className="w-4 h-4 shrink-0" />
            ) : (
              <HiExclamationTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{statusMessage.text}</span>
          </div>
        )}
      </Card>
    </div>
  );
};

export default EmailSettingsPanel;
