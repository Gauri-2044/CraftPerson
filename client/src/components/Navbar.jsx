import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from './ToastProvider.jsx';

const linkClass = ({ isActive }) =>
  `rounded-full px-3 py-1.5 text-sm ${isActive ? 'bg-lime text-forest font-medium' : 'text-ink hover:text-forest'}`;

export default function Navbar() {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();

  async function handleLogout() {
    try {
      await logout();
    } catch (error) {
      showToast(error.message, { type: 'error' });
    } finally {
      navigate('/');
    }
  }

  return (
    <header className="border-b border-line bg-mint">
      <nav className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4" aria-label="Main">
        <Link to="/" className="font-serif text-2xl font-semibold text-forest">Gathr</Link>
        <div className="flex flex-wrap items-center gap-1">
          <NavLink to="/" end className={linkClass}>Events</NavLink>
          {user && <NavLink to="/my-bookings" className={linkClass}>My bookings</NavLink>}
          {isAdmin && <NavLink to="/admin" className={linkClass}>Admin</NavLink>}
          {user ? (
            <button className="btn-outline ml-2" onClick={handleLogout}>Log out</button>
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
