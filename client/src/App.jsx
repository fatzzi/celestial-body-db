import { createContext, useContext, useEffect, useState } from 'react';
import { Navigate, NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { clearSession, get, getSession, saveSession } from './api.js';
import SqlPanel from './components/SqlPanel.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Catalogue from './pages/Catalogue.jsx';
import BodyDetail from './pages/BodyDetail.jsx';
import BodyForm from './pages/BodyForm.jsx';
import Observations from './pages/Observations.jsx';
import Projects from './pages/Projects.jsx';
import ProjectDetail from './pages/ProjectDetail.jsx';
import Facilities from './pages/Facilities.jsx';
import Reports from './pages/Reports.jsx';
import Users from './pages/Users.jsx';
import Activity from './pages/Activity.jsx';

// ---- logged-in user, available to every page via useAuth() ---------
const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

function NavBar() {
  const { user, logout } = useAuth();
  const links = [
    ['/', 'Dashboard'],
    ['/bodies', 'Catalogue'],
    ['/observations', 'Observations'],
    ['/projects', 'Projects'],
    ['/facilities', 'Facilities'],
    ['/reports', 'Reports'],
  ];
  if (user.role === 'admin') links.push(['/users', 'Users'], ['/activity', 'Activity Log']);

  return (
    <header className="topbar">
      <div className="brand">
        <span className="logo" aria-hidden="true" />
        Celestial DB
      </div>
      <nav>
        {links.map(([to, label]) => (
          <NavLink key={to} to={to} end={to === '/'}>
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="who">
        <span>{user.username}</span>
        <span className={`role role-${user.role}`}>{user.role}</span>
        <button className="btn ghost small" onClick={logout}>Log out</button>
      </div>
    </header>
  );
}

export default function App() {
  const [session, setSession] = useState(getSession());
  const navigate = useNavigate();

  // The server checks the role on every request. Refresh the saved copy
  // once per visit too, so the menu matches it if an admin changed the role.
  const token = session?.token;
  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();
    get('/auth/me', { signal: controller.signal })
      .then((user) => {
        const fresh = { token, user };
        saveSession(fresh);
        setSession(fresh);
      })
      .catch(() => {});   // a 401 already logs the user out (api.js)
    return () => controller.abort();
  }, [token]);

  const auth = {
    user: session?.user,
    canEdit: ['admin', 'researcher'].includes(session?.user?.role),
    isAdmin: session?.user?.role === 'admin',
    login(s) {
      saveSession(s);
      setSession(s);
      navigate('/');
    },
    logout() {
      clearSession();
      setSession(null);
      navigate('/login');
    },
  };

  if (!session) {
    return (
      <AuthContext.Provider value={auth}>
        <Routes>
          <Route path="/register" element={<Register />} />
          <Route path="*" element={<Login />} />
        </Routes>
      </AuthContext.Provider>
    );
  }

  return (
    <AuthContext.Provider value={auth}>
      <NavBar />
      <main className="page">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/bodies" element={<Catalogue />} />
          <Route path="/bodies/new" element={<BodyForm />} />
          <Route path="/bodies/:id" element={<BodyDetail />} />
          <Route path="/bodies/:id/edit" element={<BodyForm />} />
          <Route path="/observations" element={<Observations />} />
          <Route path="/projects" element={<Projects />} />
          <Route path="/projects/:id" element={<ProjectDetail />} />
          <Route path="/facilities" element={<Facilities />} />
          <Route path="/reports" element={<Reports />} />
          {auth.isAdmin && <Route path="/users" element={<Users />} />}
          {auth.isAdmin && <Route path="/activity" element={<Activity />} />}
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </main>
      <SqlPanel />
    </AuthContext.Provider>
  );
}
