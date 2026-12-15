import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  HiWrenchScrewdriver,
  HiClock,
  HiEnvelope,
  HiArrowRightOnRectangle,
  HiShieldCheck,
} from 'react-icons/hi2';
import ClubLogo from '../ui/ClubLogo';

const UnderConstruction = ({ settings, user, onLogout }) => {
  const title = settings?.underConstructionTitle || 'Application Under Construction';
  const message =
    settings?.underConstructionMessage ||
    "We are upgrading the Coders' Club GPREC portal with new features. Please check back shortly!";
  const eta = settings?.underConstructionEta || '';
  const college = settings?.college || 'G. Pulla Reddy Engineering College';
  const department = settings?.facultyCoordinator || 'Department of ECS';
  const email = settings?.email || 'codersclub@gprec.ac.in';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-6 relative overflow-hidden">
      {/* Subtle architectural dot grid & soft brand ambient glows */}
      <div
        className="absolute inset-0 opacity-60 dark:opacity-20 pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(rgba(124,58,237,0.16) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      />
      <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-primary/15 blur-[110px] pointer-events-none" />
      <div className="absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-accent/15 blur-[110px] pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="relative z-10 w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl shadow-2xl shadow-primary/10 p-8 sm:p-11 text-center space-y-6"
      >
        <div className="flex flex-col items-center gap-3">
          <div className="relative">
            <ClubLogo size="lg" alt="Coders' Club Logo" />
            <motion.div
              animate={{ rotate: [0, 12, -12, 0] }}
              transition={{ repeat: Infinity, duration: 3.5, ease: 'easeInOut' }}
              className="absolute -bottom-1 -right-2 w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-lg"
            >
              <HiWrenchScrewdriver className="w-4 h-4" />
            </motion.div>
          </div>
          <div className="space-y-0.5">
            <p className="text-xs font-bold uppercase tracking-widest text-primary">
              {college}
            </p>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {settings?.clubName || "Coders' Club"} · {department}
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-600 dark:text-amber-400 text-xs font-bold uppercase tracking-wider">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
            Scheduled Maintenance
          </span>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {title}
          </h1>

          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-md mx-auto">
            {message}
          </p>
        </div>

        {eta && (
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <HiClock className="w-4 h-4 text-primary" />
            <span>Expected Return: {eta}</span>
          </div>
        )}

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          {email && (
            <a
              href={`mailto:${email}`}
              className="inline-flex items-center gap-1.5 text-slate-500 hover:text-primary transition-colors font-medium"
            >
              <HiEnvelope className="w-4 h-4" />
              <span>{email}</span>
            </a>
          )}

          {user ? (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer transition-colors"
            >
              <HiArrowRightOnRectangle className="w-4 h-4" />
              Sign Out
            </button>
          ) : (
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary/10 hover:bg-primary/15 text-primary font-semibold transition-colors"
            >
              <HiShieldCheck className="w-4 h-4" />
              Admin Login
            </Link>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default UnderConstruction;
