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
  return (
    <div className="layout">
      <aside className="sidebar">
        <Logo />
        <nav>
          <NavLink to="/" end>Dashboard</NavLink>
          <NavLink to="/parts">Parts Stock</NavLink>
          <NavLink to="/stock-in">Stock In</NavLink>
          <NavLink to="/stock-out">Stock Out</NavLink>
          <NavLink to="/oil">Oil</NavLink>
          <NavLink to="/activity">Activity</NavLink>
        </nav>
      </aside>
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
