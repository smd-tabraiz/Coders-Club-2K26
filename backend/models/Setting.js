const mongoose = require('mongoose');

const DEFAULT_PILLARS = [
  {
    title: 'Competitive Programming',
    desc: 'Structured DSA practice, weekly rated contests, and ICPC / LeetCode preparation tracks.',
    iconKey: 'command',
    tone: 'bg-primary/10 text-primary dark:text-primary-300',
  },
  {
    title: 'Technical Workshops',
    desc: 'Practical, code-along bootcamps on React, Node.js, cloud deployment, and applied AI/ML.',
    iconKey: 'cpu',
    tone: 'bg-secondary/10 text-secondary dark:text-secondary-300',
  },
  {
    title: 'Campus Hackathons',
    desc: 'Intensive 24-to-48 hour build sprints turning student ideas into working campus & industry tools.',
    iconKey: 'rocket',
    tone: 'bg-accent/10 text-accent-600 dark:text-accent-300',
  },
  {
    title: 'Coding Competitions',
    desc: 'Department-wide coding challenges with automated tickets, live rankings, and merit certificates.',
    iconKey: 'trophy',
    tone: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  },
  {
    title: 'Peer Mentorship',
    desc: 'Senior-led code reviews, resume clinics, mock technical interviews, and alumni sessions.',
    iconKey: 'academic',
    tone: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  },
  {
    title: 'Open-Source Projects',
    desc: 'Collaborative engineering teams shipping real web applications and utilities for GPREC.',
    iconKey: 'code',
    tone: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
  },
];

const PillarSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    desc: { type: String, required: true, trim: true },
    iconKey: { type: String, default: 'code', trim: true },
    tone: { type: String, default: 'bg-primary/10 text-primary dark:text-primary-300', trim: true },
  },
  { _id: true }
);

const TestimonialSchema = new mongoose.Schema(
  {
    quote: { type: String, required: true, trim: true },
    author: { type: String, required: true, trim: true },
    meta: { type: String, default: '', trim: true },
  },
  { _id: true }
);

const LandingBannerSchema = new mongoose.Schema(
  {
    imageUrl: { type: String, required: true, trim: true },
    title: { type: String, default: '', trim: true },
    subtitle: { type: String, default: '', trim: true },
    badgeText: { type: String, default: 'Featured Event', trim: true },
    ctaLabel: { type: String, default: 'View Event', trim: true },
    eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', default: null },
    linkUrl: { type: String, default: '', trim: true },
    isActive: { type: Boolean, default: true },
  },
  { _id: true }
);

const SettingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'global',
      unique: true,
    },
    clubName: {
      type: String,
      default: 'Coders Club GPREC',
      trim: true,
    },
    shortCode: {
      type: String,
      default: 'CC',
      trim: true,
    },
    tagline: {
      type: String,
      default: 'Code. Build. Innovate.',
      trim: true,
    },
    email: {
      type: String,
      default: 'codersclub@gprec.ac.in',
      trim: true,
    },
    phone: {
      type: String,
      default: '',
      trim: true,
    },
    college: {
      type: String,
      default: 'G. Pulla Reddy Engineering College (GPREC)',
      trim: true,
    },
    campusLocation: {
      type: String,
      default: 'G. Pulla Reddy Engineering College, Kurnool, Andhra Pradesh 518007',
      trim: true,
    },
    facultyCoordinator: {
      type: String,
      default: 'Department of ECS, GPREC',
      trim: true,
    },
    footerDescription: {
      type: String,
      default: 'The official student coding community at G. Pulla Reddy Engineering College — advancing DSA, software engineering, and collaborative building.',
      trim: true,
    },
    website: {
      type: String,
      default: 'https://gprec.ac.in',
      trim: true,
    },
    linkedIn: {
      type: String,
      default: '',
      trim: true,
    },
    github: {
      type: String,
      default: '',
      trim: true,
    },
    instagram: {
      type: String,
      default: '',
      trim: true,
    },
    mapEmbedUrl: {
      type: String,
      default: 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3838.223846663246!2d78.03152641477759!3d15.820986789033327!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3bb5e33d4e0e5a87%3A0xe54fb77d0cf0c451!2sG.Pulla%20Reddy%20Engineering%20College!5e0!3m2!1sen!2sin!4v1689255655021!5m2!1sen!2sin',
      trim: true,
    },
    heroBadge: {
      type: String,
      default: 'Kurnool, Andhra Pradesh · Official Student Coding Chapter',
      trim: true,
    },
    heroTitle: {
      type: String,
      default: 'G. Pulla Reddy Engineering College',
      trim: true,
    },
    heroHighlight: {
      type: String,
      default: "Coders' Club · Department of ECS",
      trim: true,
    },
    heroSubtitle: {
      type: String,
      default: 'Coders Club GPREC connects ambitious student engineers through weekly algorithmic contests, hands-on full-stack bootcamps, campus hackathons, and peer code mentorship.',
      trim: true,
    },
    heroTracks: {
      type: [String],
      default: () => ['DSA & Competitive Coding', 'Full-Stack Web', 'AI / ML & Cloud', 'Open Source'],
    },
    codeSnippetFile: {
      type: String,
      default: 'coders-club-gprec.ts',
      trim: true,
    },
    aboutEyebrow: {
      type: String,
      default: 'What We Do',
      trim: true,
    },
    aboutTitle: {
      type: String,
      default: 'Built for Student Engineers',
      trim: true,
    },
    aboutSubtitle: {
      type: String,
      default: 'Six core initiatives designed to bridge the gap between university coursework and production software engineering.',
      trim: true,
    },
    pillars: {
      type: [PillarSchema],
      default: () => DEFAULT_PILLARS,
    },
    testimonialsEyebrow: {
      type: String,
      default: 'Community Voices',
      trim: true,
    },
    testimonialsTitle: {
      type: String,
      default: 'What GPREC Coders Say',
      trim: true,
    },
    testimonials: {
      type: [TestimonialSchema],
      default: () => [],
    },
    ctaTitle: {
      type: String,
      default: 'Ready to Level Up Your Engineering Skills?',
      trim: true,
    },
    ctaSubtitle: {
      type: String,
      default: 'Create your student account to register for upcoming contests, download event tickets, and climb the GPREC leaderboard.',
      trim: true,
    },
    registrationOpen: {
      type: Boolean,
      default: true,
    },
    allowGuestView: {
      type: Boolean,
      default: true,
    },
    maxTeamSize: {
      type: Number,
      default: 5,
      min: 1,
      max: 20,
    },
    certificatePrefix: {
      type: String,
      default: 'CC-GPREC',
      trim: true,
    },
    underConstruction: {
      type: Boolean,
      default: false,
    },
    underConstructionTitle: {
      type: String,
      default: 'Application Under Construction',
      trim: true,
    },
    underConstructionMessage: {
      type: String,
      default: "We are upgrading the Coders' Club GPREC portal with new features. Please check back shortly!",
      trim: true,
    },
    underConstructionEta: {
      type: String,
      default: '',
      trim: true,
    },
    siteNoticeBanner: {
      type: String,
      default: '',
      trim: true,
    },
    landingBanners: {
      type: [LandingBannerSchema],
      default: () => [],
    },
    bannerAutoPlay: {
      type: Boolean,
      default: true,
    },
    bannerIntervalSeconds: {
      type: Number,
      default: 4,
      min: 2,
      max: 30,
    },
    bannerAnimationEffect: {
      type: String,
      enum: ['slide', 'fade', 'zoom', 'flip'],
      default: 'slide',
    },
    smtpService: {
      type: String,
      default: '',
      trim: true,
    },
    smtpHost: {
      type: String,
      default: '',
      trim: true,
    },
    smtpPort: {
      type: Number,
      default: 587,
    },
    smtpSecure: {
      type: Boolean,
      default: false,
    },
    smtpUser: {
      type: String,
      default: '',
      trim: true,
    },
    smtpPass: {
      type: String,
      default: '',
    },
    emailFrom: {
      type: String,
      default: '',
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Setting', SettingSchema);
module.exports.DEFAULT_PILLARS = DEFAULT_PILLARS;
