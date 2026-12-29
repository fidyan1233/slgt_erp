
import { useState } from 'react';
import { NavLink, Route, Routes, useNavigate } from 'react-router-dom';

import Dashboard from './pages/Dashboard.jsx';
import Parts from './pages/Parts.jsx';
import PartDetails from './pages/PartDetails.jsx';
import StockIn from './pages/StockIn.jsx';
import StockOut from './pages/StockOut.jsx';
import Activity from './pages/Activity.jsx';
import PartsLayout from './pages/PartsLayout.jsx';
import PartsOverview from './pages/PartsOverview.jsx';

import Logo from './components/Logo.jsx';
import Login from './pages/Login.jsx';
import { useAuth } from './context/AuthContext.jsx';

import OilLayout from './pages/oil/OilLayout.jsx';
import OilRegister from './pages/oil/OilRegister.jsx';
import OilIssue from './pages/oil/OilIssue.jsx';
import OilReturn from './pages/oil/OilReturn.jsx';
import OilReceive from './pages/oil/OilReceive.jsx';
import OilByCrane from './pages/oil/OilByCrane.jsx';

import ParcelRegister from './pages/ParcelRegister.jsx';
import { ImageViewerProvider } from './context/ImageViewerContext.jsx';

// const partCategories = [
//   { label: 'Card / Controller', slug: 'card-controller' },
//   { label: 'Joystick Lever', slug: 'joystick-lever' },
//   { label: 'Pumps', slug: 'pumps' },
//   { label: 'Motors', slug: 'motors' },
//   { label: 'Rotary', slug: 'rotary' },
//   { label: 'Sensors', slug: 'sensors' },
//   { label: 'Engine Parts', slug: 'engine-parts' },
//   { label: 'Engine', slug: 'engine' },
// ];

export default function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  // const [partsMenuOpen, setPartsMenuOpen] = useState(false);

  const { isAdmin, logout, loading } = useAuth();
  const navigate = useNavigate();

  const closeMenu = () => setMenuOpen(false);

  const handleLogout = async () => {
    const { error } = await logout();

    if (error) {
      alert('Logout failed: ' + error.message);
      return;
    }

    closeMenu();
    navigate('/', { replace: true });
  };

  if (loading) {
    return <div className="loading-screen">Loading...</div>;
  }

  return (
    <ImageViewerProvider>
      <div className="app-shell">

        <header className="topbar">
          <div className="topbar-brand">
            <Logo />
          </div>

          <button
            type="button"
            className="mobile-menu-toggle"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Toggle navigation"
            aria-expanded={menuOpen}
          >
            {menuOpen ? '✕' : '☰'}
          </button>

          <div className="topbar-actions">
            {isAdmin ? (
              <>
                <div className="topbar-user">
                  <span className="topbar-role">Admin</span>
                </div>

                <button
                  type="button"
                  className="topbar-logout"
                  onClick={handleLogout}
                >
                  Logout
                </button>
              </>
            ) : (
              <button
                type="button"
                className="topbar-login"
                onClick={() => {
                  closeMenu();
                  navigate('/login');
                }}
              >
                Admin Login
              </button>
            )}
          </div>
        </header>

        <div className="layout">

          <aside className={`sidebar ${menuOpen ? 'mobile-open' : ''}`}>
            <nav>
              <NavLink to="/" end onClick={closeMenu}>
                Dashboard
              </NavLink>

            <NavLink to="/parts" onClick={closeMenu}>
  Parts
</NavLink>

              <NavLink to="/oil" onClick={closeMenu}>
                Oil
              </NavLink>

              <NavLink to="/parcels" onClick={closeMenu}>
                Parcel Register
              </NavLink>
            </nav>
          </aside>

          <main className="content">
            <Routes>
              <Route path="/login" element={<Login />} />

              <Route path="/" element={<Dashboard />} />

              <Route path="/parts" element={<PartsLayout />}>
                <Route index element={<PartsOverview />} />
                <Route path="register" element={<Parts />} />
                <Route path="category/:categorySlug" element={<Parts />} />
                <Route path="stock-in" element={<StockIn />} />
                <Route path="stock-out" element={<StockOut />} />
                <Route path="activity" element={<Activity />} />
              </Route>

              <Route path="/parts/:partId" element={<PartDetails />} />

              <Route path="/oil" element={<OilLayout />}>
                <Route index element={<OilRegister />} />
                <Route path="issue" element={<OilIssue />} />
                <Route path="return" element={<OilReturn />} />
                <Route path="receive" element={<OilReceive />} />
                <Route path="by-crane" element={<OilByCrane />} />
              </Route>

              <Route path="/parcels" element={<ParcelRegister />} />
            </Routes>
          </main>

        </div>
      </div>
    </ImageViewerProvider>
  );
}
