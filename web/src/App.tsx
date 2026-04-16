import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, NavLink } from 'react-router-dom';
import Dashboard from './pages/Dashboard';
import Channels from './pages/Channels';
import Settings from './pages/Settings';

function App() {
  const [dark, setDark] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('theme');
      if (saved) return saved === 'dark';
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  }, [dark]);

  return (
    <BrowserRouter>
      <div className="flex h-screen bg-paper text-ink">
        {/* Sidebar */}
        <aside className="w-56 bg-bg-panel border-r border-border-decorative flex flex-col">
          <div className="p-5 border-b border-border-decorative flex items-center justify-between">
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-text-heading">
                ChannelMonitor
              </h1>
              <p className="text-xs text-text-subtle mt-0.5">Cloud Edition</p>
            </div>
            <button
              onClick={() => setDark(!dark)}
              className="p-1.5 rounded-md text-text-muted hover:text-ink hover:bg-bg-inset transition-colors"
              aria-label="Toggle theme"
            >
              {dark ? (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                </svg>
              ) : (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                </svg>
              )}
            </button>
          </div>
          <nav className="flex-1 p-3 space-y-1">
            <SidebarLink to="/" label="Dashboard" />
            <SidebarLink to="/channels" label="Channels" />
            <SidebarLink to="/settings" label="Settings" />
          </nav>
        </aside>

        {/* Main content */}
        <main className="flex-1 overflow-auto p-6">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/channels" element={<Channels />} />
            <Route path="/settings" element={<Settings />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}

function SidebarLink({ to, label }: { to: string; label: string }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        `block px-3 py-2 rounded-md text-sm transition-colors ${
          isActive
            ? 'bg-bg-inset text-text-heading font-medium'
            : 'text-text-muted hover:bg-bg-inset hover:text-ink'
        }`
      }
    >
      {label}
    </NavLink>
  );
}

export default App;
