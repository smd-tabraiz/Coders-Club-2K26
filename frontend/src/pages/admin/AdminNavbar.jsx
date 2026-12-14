import NavbarBase from '../../components/layout/NavbarBase';

const AdminNavbar = ({ onMobileToggle }) => (
  <NavbarBase
    onMobileToggle={onMobileToggle}
    searchPlaceholder="Search events, members..."
    roleLabel="Admin"
  />
);

export default AdminNavbar;
