import NavbarBase from '../../components/layout/NavbarBase';

const SuperAdminNavbar = ({ onMobileToggle }) => (
  <NavbarBase
    onMobileToggle={onMobileToggle}
    searchPlaceholder="Search events, users..."
    roleLabel="Super Admin"
  />
);

export default SuperAdminNavbar;
