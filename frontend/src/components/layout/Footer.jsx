import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { SiGithub, SiLinkedin, SiInstagram } from 'react-icons/si';
import { getPublicSettings } from '../../api/services';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import ClubLogo from '../ui/ClubLogo';

const Footer = ({ settings: providedSettings, lightOnly = false }) => {
  const [fetchedSettings, setFetchedSettings] = useState(null);

  const loadSettings = useCallback(() => {
    if (providedSettings) return;
    getPublicSettings()
      .then((res) => {
        if (res.data?.data) setFetchedSettings(res.data.data);
      })
      .catch(() => {});
  }, [providedSettings]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useSocketEvent('settings:updated', (payload) => {
    if (!providedSettings && payload?.settings) {
      setFetchedSettings(payload.settings);
    }
  });

  const s = providedSettings || fetchedSettings || {};
  const clubName = s.clubName || 'Coders Club GPREC';
  const footerDesc =
    s.footerDescription ||
    'The official student coding community at G. Pulla Reddy Engineering College — advancing DSA, software engineering, and collaborative building.';
  const college = s.college || 'G. Pulla Reddy Engineering College';
  const campusLocation = s.campusLocation || 'Kurnool, Andhra Pradesh 518007';
  const email = s.email || 'codersclub@gprec.ac.in';

  const headingCls = lightOnly
    ? 'font-semibold text-slate-900 text-sm uppercase tracking-wider'
    : 'font-semibold text-white text-sm uppercase tracking-wider';
  const linkHoverCls = lightOnly ? 'hover:text-primary transition-colors' : 'hover:text-white transition-colors';

  return (
    <footer
      className={
        lightOnly
          ? 'bg-white border-t border-slate-200 text-slate-600 py-14 px-6'
          : 'bg-slate-950 border-t border-slate-800/80 text-slate-400 py-14 px-6'
      }
    >
      <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-10">
        {/* Brand */}
        <div className="space-y-4">
          <Link to="/" className="inline-flex items-center gap-3">
            <ClubLogo size="sm" alt={`${clubName} Logo`} />
            <span className={`font-bold text-lg tracking-tight ${lightOnly ? 'text-slate-900' : 'text-white'}`}>
              {clubName}
            </span>
          </Link>
          <p className={`text-sm leading-relaxed ${lightOnly ? 'text-slate-500' : 'text-slate-400'}`}>
            {footerDesc}
          </p>
        </div>

        {/* Navigation */}
        <div>
          <h4 className={`${headingCls} mb-4`}>Explore</h4>
          <ul className="space-y-2.5 text-sm">
            <li><a href="#about" className={linkHoverCls}>What We Do</a></li>
            <li><a href="#events" className={linkHoverCls}>Events</a></li>
            <li><a href="#team" className={linkHoverCls}>Core Team</a></li>
            <li><a href="#gallery" className={linkHoverCls}>Gallery</a></li>
            <li><a href="#contact" className={linkHoverCls}>Contact</a></li>
          </ul>
        </div>

        {/* Campus Info */}
        <div>
          <h4 className={`${headingCls} mb-4`}>Campus</h4>
          <ul className="space-y-2.5 text-sm">
            <li>{college}</li>
            <li>{campusLocation}</li>
            {email && (
              <li>
                <a href={`mailto:${email}`} className={linkHoverCls}>
                  {email}
                </a>
              </li>
            )}
          </ul>
        </div>

        {/* Portal & Socials */}
        <div className="space-y-4">
          <h4 className={headingCls}>Portal</h4>
          <div className="flex flex-col gap-2 text-sm">
            <Link to="/login" className={linkHoverCls}>Member Login</Link>
            <Link to="/register" className={linkHoverCls}>Student Registration</Link>
          </div>
          {(s.github || s.linkedIn || s.instagram) && (
            <div className="flex items-center gap-4 text-lg pt-2">
              {s.github && (
                <a href={s.github} target="_blank" rel="noreferrer" aria-label="GitHub" className={linkHoverCls}>
                  <SiGithub />
                </a>
              )}
              {s.linkedIn && (
                <a href={s.linkedIn} target="_blank" rel="noreferrer" aria-label="LinkedIn" className={linkHoverCls}>
                  <SiLinkedin />
                </a>
              )}
              {s.instagram && (
                <a href={s.instagram} target="_blank" rel="noreferrer" aria-label="Instagram" className={linkHoverCls}>
                  <SiInstagram />
                </a>
              )}
            </div>
          )}
        </div>
      </div>

      <div
        className={`max-w-7xl mx-auto border-t mt-10 pt-6 flex flex-col sm:flex-row items-center justify-between text-xs gap-4 ${
          lightOnly ? 'border-slate-200 text-slate-500' : 'border-slate-800/80 text-slate-500'
        }`}
      >
        <p>© {new Date().getFullYear()} {clubName}. All rights reserved.</p>
        <p>{college}</p>
      </div>
    </footer>
  );
};

export default Footer;
