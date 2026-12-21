
import { useState } from 'react';
import { NavLink, Route, Routes } from 'react-router-dom';

import Dashboard from './pages/Dashboard.jsx';
import Parts from './pages/Parts.jsx';
import PartDetails from './pages/PartDetails.jsx';
import StockIn from './pages/StockIn.jsx';
import StockOut from './pages/StockOut.jsx';
import Activity from './pages/Activity.jsx';
import Logo from './components/Logo.jsx';
import OilLayout from './pages/oil/OilLayout.jsx';
import OilRegister from './pages/oil/OilRegister.jsx';
import OilIssue from './pages/oil/OilIssue.jsx';
import OilReturn from './pages/oil/OilReturn.jsx';
import OilReceive from './pages/oil/OilReceive.jsx';
import OilByCrane from './pages/oil/OilByCrane.jsx';

export default function App() {
  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  return (
    <div className="layout">

      {/* Mobile Header */}
      <header className="mobile-header">
        <Logo />

        <button
          className="mobile-menu-toggle"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Toggle navigation"
          aria-expanded={menuOpen}
        >
          {menuOpen ? '✕' : '☰'}
        </button>
      </header>

      {/* Sidebar */}
      <aside className={`sidebar ${menuOpen ? 'mobile-open' : ''}`}>
        <div className="desktop-logo">
          <Logo />
        </div>

        <nav>
          <NavLink to="/" end onClick={closeMenu}>Dashboard</NavLink>
          <NavLink to="/parts" onClick={closeMenu}>Parts Stock</NavLink>
          <NavLink to="/stock-in" onClick={closeMenu}>Stock In</NavLink>
          <NavLink to="/stock-out" onClick={closeMenu}>Stock Out</NavLink>
          <NavLink to="/oil" onClick={closeMenu}>Oil</NavLink>
          <NavLink to="/activity" onClick={closeMenu}>Activity</NavLink>
        </nav>
      </aside>

      {/* Main Content */}
      <main className="content">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/parts" element={<Parts />} />
          <Route path="/parts/:partId" element={<PartDetails />} />
          <Route path="/stock-in" element={<StockIn />} />
          <Route path="/stock-out" element={<StockOut />} />

          <Route path="/oil" element={<OilLayout />}>
            <Route index element={<OilRegister />} />
            <Route path="issue" element={<OilIssue />} />
            <Route path="return" element={<OilReturn />} />
            <Route path="receive" element={<OilReceive />} />
            <Route path="by-crane" element={<OilByCrane />} />
          </Route>

          <Route path="/activity" element={<Activity />} />
        </Routes>
      </main>
    </div>
  );
}
