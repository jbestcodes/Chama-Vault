import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import axios from 'axios';
import { Bell, Menu, X, LogOut, UserRound } from 'lucide-react';
import logoImage from './media/logo.png';

const apiUrl = import.meta.env.VITE_API_URL;

const timeAgo = (d) => {
    const mins = Math.round((Date.now() - new Date(d).getTime()) / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins} min ago`;
    const hrs = Math.round(mins / 60);
    if (hrs < 24) return `${hrs} h ago`;
    return new Date(d).toLocaleDateString('en-KE', { day: 'numeric', month: 'short' });
};

function Notifications({ token }) {
    const [open, setOpen] = useState(false);
    const [items, setItems] = useState([]);
    const [unread, setUnread] = useState(0);
    const panelRef = useRef(null);

    const load = useCallback(async () => {
        try {
            const res = await axios.get(`${apiUrl}/api/notifications`, {
                headers: { Authorization: `Bearer ${token}` },
            });
            setItems(res.data.notifications || []);
            setUnread(res.data.unread || 0);
        } catch {
            /* the bell stays quiet if the server is unreachable */
        }
    }, [token]);

    useEffect(() => {
        load();
        const t = setInterval(load, 60000);
        return () => clearInterval(t);
    }, [load]);

    useEffect(() => {
        if (!open) return;
        const close = (e) => {
            if (panelRef.current && !panelRef.current.contains(e.target)) setOpen(false);
        };
        const esc = (e) => e.key === 'Escape' && setOpen(false);
        document.addEventListener('mousedown', close);
        document.addEventListener('keydown', esc);
        return () => {
            document.removeEventListener('mousedown', close);
            document.removeEventListener('keydown', esc);
        };
    }, [open]);

    const markAllRead = async () => {
        try {
            await axios.post(`${apiUrl}/api/notifications/read`, {}, {
                headers: { Authorization: `Bearer ${token}` },
            });
            setUnread(0);
            setItems((list) => list.map((n) => ({ ...n, read_at: n.read_at || new Date().toISOString() })));
        } catch { /* try again next time */ }
    };

    return (
        <div ref={panelRef} style={{ position: 'static' }}>
            <button
                type="button"
                className="nav-icon-btn"
                aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
                aria-expanded={open}
                onClick={() => { setOpen(!open); if (!open) load(); }}
            >
                <Bell size={20} aria-hidden="true" />
                {unread > 0 && <span className="nav-dot">{unread > 9 ? '9+' : unread}</span>}
            </button>
            {open && (
                <div className="nav-panel" role="dialog" aria-label="Notifications">
                    <div className="nav-panel-head">
                        <strong>Notifications</strong>
                        {unread > 0 && (
                            <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" onClick={markAllRead}>
                                Mark all read
                            </button>
                        )}
                    </div>
                    {items.length === 0 ? (
                        <div className="ui-empty">
                            <strong>Nothing yet</strong>
                            Guarantor requests and loan updates show up here.
                        </div>
                    ) : (
                        items.map((n) => (
                            <Link
                                key={n._id}
                                to={n.link || '/dashboard'}
                                className={`notif${n.read_at ? '' : ' unread'}`}
                                onClick={() => setOpen(false)}
                            >
                                <div className="notif-title">{n.title}</div>
                                {n.body && <div className="notif-body">{n.body}</div>}
                                <div className="notif-time">{timeAgo(n.created_at)}</div>
                            </Link>
                        ))
                    )}
                </div>
            )}
        </div>
    );
}

function Navbar() {
    const [menuOpen, setMenuOpen] = useState(false);
    const [token, setToken] = useState(localStorage.getItem('token'));
    const location = useLocation();

    // Pick up log-in and log-out from this tab and others
    useEffect(() => {
        const sync = () => setToken(localStorage.getItem('token'));
        window.addEventListener('storage', sync);
        const t = setInterval(sync, 1000);
        return () => { window.removeEventListener('storage', sync); clearInterval(t); };
    }, []);

    useEffect(() => { setMenuOpen(false); }, [location.pathname]);

    const isAdmin = (localStorage.getItem('role') || '').toLowerCase() === 'admin';

    const handleLogout = () => {
        ['token', 'role', 'full_name', 'memberId', 'member', 'group_id', 'group_name'].forEach((k) =>
            localStorage.removeItem(k)
        );
        setToken(null);
        window.location.href = '/login';
    };

    const links = token
        ? [
            { to: '/dashboard', label: 'Dashboard' },
            { to: '/loans', label: 'Loans' },
            { to: isAdmin ? '/table-banking-admin' : '/table-banking-member', label: 'Merry-go-round' },
            ...(isAdmin ? [{ to: '/admin-panel', label: 'Admin' }] : []),
            { to: '/ai-dashboard', label: 'Assistant' },
            { to: '/user-guide', label: 'Guide' },
        ]
        : [
            { to: '/', label: 'Home' },
            { to: '/why-us', label: 'How it works' },
            { to: '/user-guide', label: 'Guide' },
            { to: '/contact', label: 'Contact' },
        ];

    return (
        <nav className="nav" aria-label="Main">
            <div className="nav-inner">
                <Link to={token ? '/dashboard' : '/'} className="nav-brand">
                    <img src={logoImage} alt="" />
                    Jaza Nyumba
                </Link>

                <div className={`nav-links${menuOpen ? ' open' : ''}`} id="nav-links">
                    {links.map((l) => (
                        <NavLink
                            key={l.to}
                            to={l.to}
                            end={l.to === '/'}
                            className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
                        >
                            {l.label}
                        </NavLink>
                    ))}
                    {!token && location.pathname !== '/login' && (
                        <NavLink to="/login" className="nav-link">Log in</NavLink>
                    )}
                </div>

                <div className="nav-actions">
                    {token ? (
                        <>
                            <Notifications token={token} />
                            <Link to="/my-profile" className="nav-icon-btn" aria-label="My profile" title="My profile">
                                <UserRound size={20} aria-hidden="true" />
                            </Link>
                            <button type="button" className="nav-icon-btn" onClick={handleLogout} aria-label="Log out" title="Log out">
                                <LogOut size={20} aria-hidden="true" />
                            </button>
                        </>
                    ) : (
                        location.pathname !== '/register' && (
                            <Link to="/register" className="ui-btn ui-btn-primary ui-btn-sm">Start a group</Link>
                        )
                    )}
                    <button
                        type="button"
                        className="nav-icon-btn nav-menu-btn"
                        aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                        aria-expanded={menuOpen}
                        aria-controls="nav-links"
                        onClick={() => setMenuOpen(!menuOpen)}
                    >
                        {menuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
                    </button>
                </div>
            </div>
        </nav>
    );
}

export default Navbar;
