
import { NavLink, Outlet } from 'react-router-dom';

export default function PartsLayout() {
  return (
    <>
      <h2>Parts Management</h2>

      <nav className="subtabs">
        <NavLink to="/parts" end>Overview</NavLink>
        <NavLink to="/parts/register">Parts Stock</NavLink>
        <NavLink to="/parts/stock-in">Stock In</NavLink>
        <NavLink to="/parts/stock-out">Stock Out</NavLink>
        <NavLink to="/parts/activity">Activity</NavLink>
      </nav>

      <Outlet />
    </>
  );
}
