import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { SiGithub, SiLinkedin, SiInstagram } from 'react-icons/si';
import { HiMapPin, HiEnvelope, HiPhone, HiUsers } from 'react-icons/hi2';
import { sendContactMessage, getPublicSettings } from '../../api/services';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';

const DEFAULT_MAP_EMBED =
  'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3838.223846663246!2d78.03152641477759!3d15.820986789033327!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3bb5e33d4e0e5a87%3A0xe54fb77d0cf0c451!2sG.Pulla%20Reddy%20Engineering%20College!5e0!3m2!1sen!2sin!4v1689255655021!5m2!1sen!2sin';

const Contact = () => {
  const { user } = useAuth();
  const [site, setSite] = useState(null);

  const [formData, setFormData] = useState({
    name: user?.name || '',
    email: user?.email || '',
    subject: '',
    message: '',
  });

  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  const loadSettings = useCallback(() => {
    getPublicSettings()
      .then((res) => {
        if (res.data?.data) setSite(res.data.data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useSocketEvent('settings:updated', (payload) => {
    if (payload?.settings) {
      setSite(payload.settings);
    } else {
      loadSettings();
    }
  });

  const onChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      await sendContactMessage(formData);
      setSuccess(true);
      setFormData({ name: user?.name || '', email: user?.email || '', subject: '', message: '' });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send message. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const campusLocation = site?.campusLocation || 'G. Pulla Reddy Engineering College, Kurnool - 518007';
  const email = site?.email || 'codersclub@gprec.ac.in';
  const phone = site?.phone || '';
  const facultyCoordinator = site?.facultyCoordinator || 'Department of CSE, GPREC';
  const mapEmbedUrl = site?.mapEmbedUrl || DEFAULT_MAP_EMBED;

  return (
    <div className="space-y-8 select-none">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-800 dark:text-white">Contact Us</h1>
        <p className="text-sm text-slate-500">Reach out for collaborations, doubts, or sponsorship queries</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <Card className="space-y-6">
          <h3 className="font-bold text-slate-800 dark:text-white text-lg">Send a Message</h3>
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold">
              {error}
            </div>
          )}

          {success && (
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-sm font-medium text-center">
              Thank you! Your message has been received. You can track admin replies under My Queries.
            </div>
          )}

          <form onSubmit={onSubmit} className="space-y-4">
            <Input
              label="Your Name"
              name="name"
              value={formData.name}
              onChange={onChange}
              required
            />
            <Input
              label="Email Address"
              type="email"
              name="email"
              value={formData.email}
              onChange={onChange}
              required
            />
            <Input
              label="Subject"
              name="subject"
              placeholder="e.g. Collaboration query"
              value={formData.subject}
              onChange={onChange}
              required
            />
            <div className="flex flex-col gap-1.5 w-full">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Message</label>
              <textarea
                name="message"
                placeholder="Write your query details here..."
                value={formData.message}
                onChange={onChange}
                rows={5}
                className="w-full py-3 px-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-white rounded-xl outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all duration-300"
                required
              />
            </div>

            <Button type="submit" variant="primary" loading={loading} className="w-full py-3">
              Send Message
            </Button>
          </form>
        </Card>

        <div className="space-y-8">
          <Card className="space-y-4">
            <h3 className="font-bold text-slate-800 dark:text-white text-lg">Contact Info</h3>
            <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
              <p className="flex items-center gap-3">
                <HiMapPin className="text-primary text-lg shrink-0" /> {campusLocation}
              </p>
              <p className="flex items-center gap-3">
                <HiEnvelope className="text-accent text-lg shrink-0" /> {email}
              </p>
              {phone && (
                <p className="flex items-center gap-3">
                  <HiPhone className="text-emerald-500 text-lg shrink-0" /> {phone}
                </p>
              )}
              <p className="flex items-center gap-3">
                <HiUsers className="text-secondary text-lg shrink-0" /> Faculty guidance: {facultyCoordinator}
              </p>
            </div>

            {(site?.github || site?.linkedIn || site?.instagram) && (
              <div className="flex items-center gap-4 text-xl pt-4 border-t border-slate-200/10">
                {site.github && (
                  <a href={site.github} target="_blank" rel="noreferrer" className="hover:text-primary transition-colors">
                    <SiGithub />
                  </a>
                )}
                {site.linkedIn && (
                  <a href={site.linkedIn} target="_blank" rel="noreferrer" className="hover:text-primary transition-colors">
                    <SiLinkedin />
                  </a>
                )}
                {site.instagram && (
                  <a href={site.instagram} target="_blank" rel="noreferrer" className="hover:text-primary transition-colors">
                    <SiInstagram />
                  </a>
                )}
              </div>
            )}
          </Card>

          {mapEmbedUrl && (
            <Card className="p-0 overflow-hidden h-72 relative">
              <iframe
                src={mapEmbedUrl}
                width="100%"
                height="100%"
                style={{ border: 0 }}
                allowFullScreen=""
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                title="Campus Map"
              />
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};

export default Contact;
