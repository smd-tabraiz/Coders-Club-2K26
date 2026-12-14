import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import {
  HiEnvelope,
  HiLockClosed,
  HiEye,
  HiEyeSlash,
  HiExclamationCircle,
  HiArrowLeft,
} from 'react-icons/hi2';
import Card from '../../components/ui/Card';

const Login = () => {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const onChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    if (error) setError('');
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const result = await login(formData.email.trim(), formData.password);
      if (result.success) {
        navigate('/dashboard');
      } else {
        setError(result.message || 'Wrong email or password. Please check your credentials.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Wrong email or password. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-tr from-slate-900 via-slate-800 to-slate-900 p-6 relative overflow-hidden">
      <div className="absolute top-1/4 -left-20 w-80 h-80 rounded-full bg-primary/20 blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 -right-20 w-80 h-80 rounded-full bg-accent/20 blur-3xl pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-md z-10"
      >
        <Card className="border border-white/10 p-8 bg-slate-900/80 backdrop-blur-xl shadow-2xl rounded-2xl">
          <button
            type="button"
            onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/'))}
            aria-label="Go back"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white mb-4 transition-colors cursor-pointer"
          >
            <HiArrowLeft className="w-4 h-4" /> Back
          </button>
          <div className="flex flex-col items-center mb-8 text-center">
            <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-primary to-secondary text-white font-extrabold text-2xl shadow-xl shadow-primary/30 mb-3">
              CC
            </div>
            <h2 className="text-2xl font-extrabold text-white">Sign In</h2>
            <p className="text-slate-400 text-sm mt-1">Access the Coders Club GPREC portal</p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-6 p-4 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-300 text-sm font-semibold flex items-center gap-2.5"
            >
              <HiExclamationCircle className="w-5 h-5 text-rose-400 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={onSubmit} className="space-y-5">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1.5">Email Address</label>
              <div className="relative">
                <HiEnvelope className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="email"
                  name="email"
                  placeholder="e.g. name@gprec.ac.in"
                  value={formData.email}
                  onChange={onChange}
                  required
                  className={`w-full py-3 pl-12 pr-4 bg-slate-800/80 border rounded-xl text-white placeholder-slate-500 outline-none focus:ring-2 text-sm transition-all ${
                    error
                      ? 'border-rose-500/60 focus:ring-rose-500/50 focus:border-rose-500'
                      : 'border-slate-700 focus:ring-primary/60 focus:border-primary/60'
                  }`}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1.5">Password</label>
              <div className="relative">
                <HiLockClosed className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  placeholder="••••••••"
                  value={formData.password}
                  onChange={onChange}
                  required
                  className={`w-full py-3 pl-12 pr-12 bg-slate-800/80 border rounded-xl text-white placeholder-slate-500 outline-none focus:ring-2 text-sm transition-all ${
                    error
                      ? 'border-rose-500/60 focus:ring-rose-500/50 focus:border-rose-500'
                      : 'border-slate-700 focus:ring-primary/60 focus:border-primary/60'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  {showPassword ? <HiEyeSlash className="w-5 h-5" /> : <HiEye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            <div className="flex justify-end text-xs">
              <Link to="/forgot-password" className="text-slate-400 hover:text-white font-semibold transition-colors">
                Forgot Password?
              </Link>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-primary to-secondary text-white font-bold shadow-lg shadow-primary/30 hover:shadow-xl hover:shadow-primary/40 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-300 disabled:opacity-60 disabled:cursor-not-allowed disabled:transform-none cursor-pointer"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="animate-spin w-5 h-5" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                  </svg>
                  Signing In...
                </span>
              ) : 'Sign In'}
            </button>
          </form>

          <p className="mt-8 text-center text-sm text-slate-400">
            Don&apos;t have an account?{' '}
            <Link to="/register" className="font-bold text-slate-300 hover:text-white transition-colors">
              Register
            </Link>
          </p>
        </Card>
      </motion.div>
    </div>
  );
};

export default Login;
