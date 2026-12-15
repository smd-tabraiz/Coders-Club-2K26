import {
  HiHome, HiCalendarDays, HiUserGroup, HiPhoto, HiUser,
  HiChartBar, HiUsers, HiAcademicCap, HiCog6Tooth, HiBell,
  HiClipboardDocumentList, HiPlusCircle, HiUserPlus, HiEnvelope, HiBuildingOffice2, HiSparkles,
} from 'react-icons/hi2';

export const SUPERADMIN_ROLE_CONFIG = {
  label: 'Super Admin',
  gradient: 'from-amber-400 to-rose-500',
  badge: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
};

export const SUPERADMIN_MENU = [
  { label: 'OVERVIEW' },
  { name: 'Dashboard',               path: '/dashboard',                        icon: HiHome,                  end: true },
  { label: 'USER CONTROL' },
  { name: 'User Management',         path: '/dashboard/superadmin/users',       icon: HiUsers },
  { name: 'Certificates',            path: '/dashboard/superadmin/certificates', icon: HiAcademicCap },
  { name: 'Add Admin',               path: '/dashboard/admin/add-admin',        icon: HiUserPlus },
  { name: 'Contact Inquiries',       path: '/dashboard/admin/messages',         icon: HiEnvelope },
  { label: 'CONTENT' },
  { name: 'Manage Events',           path: '/dashboard/admin/events',           icon: HiCalendarDays },
  { name: 'Create Event',            path: '/dashboard/events/create',          icon: HiPlusCircle },
  { name: 'Registrations',           path: '/dashboard/admin/registrations',    icon: HiClipboardDocumentList },
  { name: 'Venue Allocation',        path: '/dashboard/admin/venue-allocation', icon: HiBuildingOffice2 },
  { name: 'Teams',                   path: '/dashboard/teams',                  icon: HiUserGroup },
  { name: 'Gallery',                 path: '/dashboard/gallery',                icon: HiPhoto },
  { name: 'Landing Pages',           path: '/dashboard/admin/landing-pages',    icon: HiSparkles },
  { label: 'REPORTS' },
  { name: 'Analytics',               path: '/dashboard/analytics',              icon: HiChartBar },
  { name: 'Send Notification',       path: '/dashboard/admin/notifications',    icon: HiBell },
  { label: 'SYSTEM' },
  { name: 'Site Content & Settings', path: '/dashboard/superadmin/settings',    icon: HiCog6Tooth },
  { name: 'Profile',                 path: '/dashboard/profile',                icon: HiUser },
];
