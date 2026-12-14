import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { HiArrowRight } from 'react-icons/hi2';
import Card from './Card';

export const StatCard = ({ label, value, icon: Icon, gradient, delay = 0 }) => (
  <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay }}>
    <Card className="flex items-center gap-4 h-full">
      <div className={`p-3.5 rounded-xl bg-gradient-to-tr ${gradient} text-white shadow-lg flex-shrink-0`}>
        <Icon className="w-6 h-6" />
      </div>
      <div>
        <p className="text-2xl font-black text-slate-800 dark:text-white leading-none">{value}</p>
        <p className="text-xs text-slate-500 font-semibold mt-0.5 leading-tight">{label}</p>
      </div>
    </Card>
  </motion.div>
);

export const QuickAction = ({ title, desc, to, icon: Icon, gradient }) => (
  <Link to={to}>
    <motion.div
      whileHover={{ scale: 1.03, y: -3 }}
      whileTap={{ scale: 0.97 }}
      className={`p-5 rounded-2xl bg-gradient-to-tr ${gradient} text-white shadow-lg cursor-pointer h-full`}
    >
      <Icon className="w-7 h-7 mb-3 opacity-90" />
      <h4 className="font-bold text-sm">{title}</h4>
      <p className="text-[11px] opacity-75 mt-1 leading-relaxed">{desc}</p>
      <div className="flex items-center gap-1 mt-3 text-xs font-bold opacity-90">
        Go <HiArrowRight className="w-3 h-3" />
      </div>
    </motion.div>
  </Link>
);
