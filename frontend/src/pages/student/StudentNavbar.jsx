import NavbarBase from '../../components/layout/NavbarBase';

const StudentNavbar = ({ onMobileToggle }) => (
  <NavbarBase
    onMobileToggle={onMobileToggle}
    searchPlaceholder="Search upcoming events..."
    roleLabel="Student"
  />
);

export default StudentNavbar;
