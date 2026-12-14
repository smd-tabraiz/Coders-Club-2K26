import NavbarBase from '../../components/layout/NavbarBase';

const MemberNavbar = ({ onMobileToggle }) => (
  <NavbarBase
    onMobileToggle={onMobileToggle}
    searchPlaceholder="Search events, teams..."
    roleLabel="Club Member"
  />
);

export default MemberNavbar;
