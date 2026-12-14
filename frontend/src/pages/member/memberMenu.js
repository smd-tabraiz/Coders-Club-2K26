import {
  HiHome, HiCalendarDays, HiUserGroup, HiPhoto, HiUser, HiEnvelope,
  HiChartBar, HiClipboardDocumentList, HiAcademicCap, HiChatBubbleLeftRight,
} from 'react-icons/hi2';

export const MEMBER_ROLE_CONFIG = {
  label: 'Club Member',
  gradient: 'from-emerald-400 to-teal-500',
  badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
};

export const MEMBER_MENU = [
  { label: 'OVERVIEW' },
  { name: 'Dashboard',       path: '/dashboard',                        icon: HiHome,                  end: true },
  { label: 'VIEW ACCESS' },
  { name: 'All Events',      path: '/dashboard/member/events',          icon: HiCalendarDays },
  { name: 'Registrations',   path: '/dashboard/member/registrations',   icon: HiClipboardDocumentList },
  { name: 'My Certificates', path: '/dashboard/my-certificates',        icon: HiAcademicCap },
  { name: 'Teams',           path: '/dashboard/teams',                  icon: HiUserGroup },
  { name: 'Gallery',         path: '/dashboard/gallery',                icon: HiPhoto },
  { label: 'REPORTS' },
  { name: 'Analytics',       path: '/dashboard/analytics',              icon: HiChartBar },
  { label: 'ACCOUNT' },
  { name: 'My Queries',      path: '/dashboard/my-queries',               icon: HiChatBubbleLeftRight },
  { name: 'Profile',         path: '/dashboard/profile',                  icon: HiUser },
  { name: 'Contact',         path: '/dashboard/contact',                  icon: HiEnvelope },
];
