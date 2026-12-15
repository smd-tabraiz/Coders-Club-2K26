import {
  HiHome, HiCalendarDays, HiUserGroup, HiPhoto, HiUser,
  HiChartBar, HiBell, HiClipboardDocumentList, HiPlusCircle,
  HiUserPlus, HiUsers, HiAcademicCap, HiCog6Tooth, HiEnvelope, HiBuildingOffice2, HiSparkles,
} from 'react-icons/hi2';

export const ADMIN_ROLE_CONFIG = {
  label: 'Admin',
  gradient: 'from-primary to-secondary',
  badge: 'bg-primary/20 text-primary-300 border-primary/30',
};

export const ADMIN_MENU = [
  { label: 'OVERVIEW' },
  { name: 'Dashboard',               path: '/dashboard',                      icon: HiHome,                  end: true },
  { label: 'MANAGEMENT' },
  { name: 'User Management',         path: '/dashboard/admin/users',          icon: HiUsers },
  { name: 'Certificates',            path: '/dashboard/admin/certificates',   icon: HiAcademicCap },
  { name: 'Add Admin',               path: '/dashboard/admin/add-admin',      icon: HiUserPlus },
  { name: 'Site Content & Settings', path: '/dashboard/admin/settings',       icon: HiCog6Tooth },
  { name: 'Contact Inquiries',       path: '/dashboard/admin/messages',       icon: HiEnvelope },
  { label: 'CONTENT' },
  { name: 'Manage Events',           path: '/dashboard/admin/events',         icon: HiCalendarDays },
  { name: 'Create Event',            path: '/dashboard/events/create',        icon: HiPlusCircle },
  { name: 'Registrations',           path: '/dashboard/admin/registrations',      icon: HiClipboardDocumentList },
  { name: 'Venue Allocation',        path: '/dashboard/admin/venue-allocation',   icon: HiBuildingOffice2 },
  { name: 'Teams',                   path: '/dashboard/teams',                    icon: HiUserGroup },
  { name: 'Gallery',                 path: '/dashboard/gallery',              icon: HiPhoto },
  { name: 'Landing Pages',           path: '/dashboard/admin/landing-pages',  icon: HiSparkles },
  { label: 'REPORTS' },
  { name: 'Analytics',               path: '/dashboard/analytics',            icon: HiChartBar },
  { name: 'Send Notification',       path: '/dashboard/admin/notifications',  icon: HiBell },
  { label: 'ACCOUNT' },
  { name: 'Profile',                 path: '/dashboard/profile',              icon: HiUser },
];
