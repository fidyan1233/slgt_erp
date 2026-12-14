import { NavLink, Outlet } from 'react-router-dom';

export default function OilLayout() {
  return (
    <>
      <h2>Oil Management</h2>
      <nav className="subtabs">
        <NavLink to="/oil" end>Register</NavLink>
        <NavLink to="/oil/issue">Issue Oil</NavLink>
        <NavLink to="/oil/return">Return Oil</NavLink>
        <NavLink to="/oil/receive">Receive Stock</NavLink>
        <NavLink to="/oil/by-crane">By Crane</NavLink>
      </nav>
      <Outlet />
    </>
  );
}
