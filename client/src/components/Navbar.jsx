import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { isMockEventMode } from '../services/api.js';

const linkClass = ({ isActive }) =>
  `rounded-full px-3 py-1.5 text-sm ${isActive ? 'bg-lime text-forest font-medium' : 'text-ink hover:text-forest'}`;

export default function Navbar() {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="border-b border-line bg-mint">
      {isMockEventMode && (
        <p className="bg-lime px-4 py-1 text-center text-xs text-forest">
          Sample events are for browsing only. Sign-in and account data use the backend; booking sample events is disabled.
        </p>
      )}
      <nav className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4" aria-label="Main">
        <Link to="/" className="font-serif text-2xl font-semibold text-forest">Gathr</Link>
        <div className="flex flex-wrap items-center gap-1">
          <NavLink to="/" end className={linkClass}>Events</NavLink>
          {user && <NavLink to="/my-bookings" className={linkClass}>My bookings</NavLink>}
          {isAdmin && <NavLink to="/admin" className={linkClass}>Admin</NavLink>}
          {user ? (
            <button className="btn-outline ml-2" onClick={() => { logout(); navigate('/'); }}>Log out</button>
          ) : (
            <>
              <NavLink to="/login" className={linkClass}>Log in</NavLink>
              <Link to="/register" className="btn-primary ml-2">Sign up</Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
