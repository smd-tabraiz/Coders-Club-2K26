import {
  HiHome, HiCalendarDays, HiPhoto, HiUser, HiEnvelope,
  HiBell, HiClipboardDocumentList, HiUserGroup, HiAcademicCap, HiChatBubbleLeftRight,
} from 'react-icons/hi2';

export const STUDENT_ROLE_CONFIG = {
  label: 'Student',
  gradient: 'from-secondary to-accent',
  badge: 'bg-secondary/20 text-secondary-300 border-secondary/30',
};

export const STUDENT_MENU = [
  { label: 'MY SPACE' },
  { name: 'Dashboard',        path: '/dashboard',                  icon: HiHome, end: true },
  { name: 'My Registrations', path: '/dashboard/my-registrations', icon: HiClipboardDocumentList },
  { name: 'My Certificates',  path: '/dashboard/my-certificates',  icon: HiAcademicCap },
  { label: 'EXPLORE' },
  { name: 'Browse Events',    path: '/dashboard/events',           icon: HiCalendarDays },
  { name: 'Teams',            path: '/dashboard/teams',            icon: HiUserGroup },
  { name: 'Gallery',          path: '/dashboard/gallery',          icon: HiPhoto },
  { label: 'ACCOUNT' },
  { name: 'Notifications',    path: '/dashboard/notifications',    icon: HiBell },
  { name: 'My Queries',       path: '/dashboard/my-queries',       icon: HiChatBubbleLeftRight },
  { name: 'Profile',          path: '/dashboard/profile',          icon: HiUser },
  { name: 'Contact',          path: '/dashboard/contact',          icon: HiEnvelope },
];
