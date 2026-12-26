import { useEffect, useState } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import NotificationSchedule from '../components/NotificationSchedule';
import AccountStatement from '../components/AccountStatement';
import useSEO from '../hooks/useSEO';
import { Banknote, HandCoins, TrendingUp, Sparkles, LayoutDashboard, Pencil, Bell } from 'lucide-react';
import {
  Page, PageHeader, Card, Alert, Loading,
} from '../components/ui';
import { money, shortDate } from '../lib/format';

const apiUrl = import.meta.env.VITE_API_URL;

function MyProfile() {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editMode, setEditMode] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [success, setSuccess] = useState('');

  // SEO optimization for profile page
  useSEO({
    title: 'My profile - Jaza Nyumba',
    description: 'Your Jaza Nyumba profile: your details, savings history and account statement.',
    keywords: 'chama profile, savings history, account statement, Kenyan savings groups',
    ogTitle: 'My profile - Jaza Nyumba',
    ogDescription: 'Your chama details, savings history and account statement on Jaza Nyumba.',
    canonical: '/my-profile'
  });

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const token = localStorage.getItem('token');
        const response = await axios.get(`${apiUrl}/api/savings/my-profile`, {
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
        });
        setProfile(response.data);
        setFullName(response.data.full_name);
        setPhone(response.data.phone);
      } catch (err) {
        setError('We could not load your profile. Refresh the page to try again.');
        console.error('Error fetching profile:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, []);

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      const token = localStorage.getItem('token');
      await axios.put(
        `${apiUrl}/api/auth/update-profile`,
        { full_name: fullName, phone },
        {
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
        }
      );
      setSuccess('Your details are saved.');
      setProfile({ ...profile, full_name: fullName, phone });
      setEditMode(false);
    } catch (err) {
      setError('We could not save your details. Check them and try again.');
    }
  };

  if (loading) return <Page><Loading label="Loading your profile" /></Page>;
  // A failed profile update keeps the page; only a failed load replaces it
  if (error && !profile) return <Page><Alert tone="danger">{error}</Alert></Page>;
  if (!profile) return null;

  // Find the logged-in member's name (case-insensitive match)
  const myName = profile.full_name?.toLowerCase();
  const rowStyle = { display: 'flex', justifyContent: 'space-between', gap: 12, padding: '8px 0', borderBottom: '1px solid var(--line)' };

  return (
    <Page>
      <PageHeader title="My profile" intro="Your details, your savings and where you stand in the group." />

      <Card title="Go to">
        <div className="ui-row">
          <Link to="/withdrawal-request" className="ui-btn ui-btn-secondary ui-btn-sm">
            <Banknote size={15} aria-hidden="true" /> Request a withdrawal
          </Link>
          <Link to="/loans" className="ui-btn ui-btn-secondary ui-btn-sm">
            <HandCoins size={15} aria-hidden="true" /> My loans
          </Link>
          <Link to="/performance" className="ui-btn ui-btn-secondary ui-btn-sm">
            <TrendingUp size={15} aria-hidden="true" /> My performance
          </Link>
          <Link to="/ai-dashboard" className="ui-btn ui-btn-secondary ui-btn-sm">
            <Sparkles size={15} aria-hidden="true" /> AI assistant
          </Link>
          <Link to="/dashboard" className="ui-btn ui-btn-secondary ui-btn-sm">
            <LayoutDashboard size={15} aria-hidden="true" /> Dashboard
          </Link>
        </div>
      </Card>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
          gap: 16,
          alignItems: 'start',
          margin: '16px 0',
        }}
      >
        {/* Personal details */}
        <Card
          title="Personal details"
          style={{ marginTop: 0 }}
          actions={!editMode && (
            <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" onClick={() => { setSuccess(''); setError(''); setEditMode(true); }}>
              <Pencil size={15} aria-hidden="true" /> Edit
            </button>
          )}
        >
          <Alert tone="ok">{success}</Alert>
          <Alert tone="danger">{error}</Alert>
          {editMode ? (
            <form onSubmit={handleUpdateProfile}>
              <div className="ui-field">
                <label htmlFor="profile-name">Full name</label>
                <input
                  id="profile-name"
                  type="text"
                  className="ui-input"
                  autoComplete="name"
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  required
                />
              </div>
              <div className="ui-field">
                <label htmlFor="profile-phone">Phone number</label>
                <input
                  id="profile-phone"
                  type="tel"
                  className="ui-input"
                  autoComplete="tel"
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  placeholder="e.g. 0712345678"
                  required
                />
              </div>
              <div className="ui-row">
                <button type="submit" className="ui-btn ui-btn-primary">Save details</button>
                <button type="button" className="ui-btn ui-btn-secondary" onClick={() => setEditMode(false)}>Cancel</button>
              </div>
            </form>
          ) : (
            <dl style={{ margin: 0 }}>
              <div style={rowStyle}><dt style={{ color: 'var(--ink-2)', fontWeight: 500 }}>Full name</dt><dd style={{ margin: 0, textAlign: 'right' }}>{profile.full_name}</dd></div>
              <div style={{ ...rowStyle, borderBottom: 'none' }}><dt style={{ color: 'var(--ink-2)', fontWeight: 500 }}>Phone</dt><dd style={{ margin: 0, textAlign: 'right' }}>{profile.phone}</dd></div>
            </dl>
          )}
        </Card>

        {/* Savings summary */}
        <Card title="Savings" style={{ marginTop: 0 }}>
          <dl style={{ margin: 0, fontVariantNumeric: 'tabular-nums' }}>
            <div style={rowStyle}>
              <dt style={{ color: 'var(--ink-2)', fontWeight: 500 }}>Group</dt>
              <dd style={{ margin: 0, textAlign: 'right', textTransform: 'capitalize' }}>{profile.group_name || 'Not set'}</dd>
            </div>
            <div style={rowStyle}>
              <dt style={{ color: 'var(--ink-2)', fontWeight: 500 }}>Your total savings</dt>
              <dd style={{ margin: 0, textAlign: 'right', fontWeight: 700 }}>{money(profile.total_savings)}</dd>
            </div>
            <div style={rowStyle}>
              <dt style={{ color: 'var(--ink-2)', fontWeight: 500 }}>Your rank</dt>
              <dd style={{ margin: 0, textAlign: 'right' }}>
                {profile.rank !== null && profile.rank !== undefined ? `#${profile.rank}` : 'Not ranked yet'}
              </dd>
            </div>
            <div style={{ ...rowStyle, borderBottom: 'none' }}>
              <dt style={{ color: 'var(--ink-2)', fontWeight: 500 }}>Group total</dt>
              <dd style={{ margin: 0, textAlign: 'right' }}>
                {profile.group_total_savings !== 'Hidden'
                  ? <strong>{money(profile.group_total_savings)}</strong>
                  : <span style={{ color: 'var(--ink-2)' }}>Hidden for this group</span>}
              </dd>
            </div>
          </dl>
        </Card>

        {/* Leaderboard */}
        <Card title="Group leaderboard" style={{ marginTop: 0 }}>
          {(!profile.leaderboard || profile.leaderboard.length === 0) ? (
            <p style={{ margin: 0, color: 'var(--ink-2)' }}>No savings recorded in the group yet.</p>
          ) : (
            <ol style={{ listStyle: 'none', padding: 0, margin: 0, maxHeight: 260, overflowY: 'auto', fontVariantNumeric: 'tabular-nums' }}>
              {profile.leaderboard.map((member, index) => {
                const isMe = member.name?.toLowerCase() === myName;
                return (
                  <li
                    key={index}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                      padding: '8px 10px',
                      borderRadius: 'var(--radius-sm)',
                      background: isMe ? 'var(--brand-tint)' : 'transparent',
                      fontWeight: isMe ? 600 : 400,
                    }}
                  >
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: 'inline-block', minWidth: 24, color: 'var(--ink-2)' }}>{index + 1}.</span>
                      {member.name}
                      {isMe && <span style={{ color: 'var(--brand-strong)' }}> (you)</span>}
                    </span>
                    <span style={{ whiteSpace: 'nowrap' }}>
                      {member.total_savings && member.total_savings > 0
                        ? money(member.total_savings)
                        : <span style={{ color: 'var(--ink-2)', fontWeight: 400 }}>Nothing yet</span>}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>
      </div>

      {/* Bar Chart below the grid */}
      {profile.leaderboard && profile.leaderboard.length > 0 && (
        <Card title="Savings by member" intro="Your bar is in green.">
          <div style={{ width: '100%', height: 300 }}>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={profile.leaderboard} margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
                <XAxis dataKey="name" tick={{ fill: 'var(--ink-2)', fontSize: 12 }} />
                <YAxis tick={{ fill: 'var(--ink-2)', fontSize: 12 }} tickFormatter={(v) => Number(v).toLocaleString('en-KE')} />
                <Tooltip formatter={(v) => [money(v), 'Savings']} cursor={{ fill: 'var(--panel-2)' }} />
                <Bar dataKey="total_savings" radius={[4, 4, 0, 0]}>
                  {profile.leaderboard.map((entry, idx) => (
                    <Cell
                      key={`cell-${idx}`}
                      fill={entry.name?.toLowerCase() === myName ? 'var(--brand)' : 'var(--line-strong)'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      {/* Savings History below the chart */}
      <Card title="Your savings history">
        {(!profile.savingsHistory || profile.savingsHistory.length === 0) ? (
          <p style={{ margin: 0, color: 'var(--ink-2)' }}>No savings recorded for you yet.</p>
        ) : (
          <div className="ui-table-wrap" style={{ maxHeight: 320, overflowY: 'auto' }}>
            <table className="ui-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th className="num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {profile.savingsHistory.map(saving => (
                  <tr key={saving.id}>
                    <td>{shortDate(saving.created_at)}</td>
                    <td className="num">{money(saving.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Notification Schedule - Collapsible */}
      <details className="ui-card" style={{ marginTop: 16 }}>
        <summary style={{ fontWeight: 700, fontSize: '1.05rem', color: 'var(--ink)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}>
          <Bell size={18} aria-hidden="true" style={{ color: 'var(--brand)' }} />
          Notification schedule (optional)
        </summary>
        <div style={{ marginTop: 16 }}>
          <NotificationSchedule />
        </div>
      </details>

      {/* Account Statement Section */}
      <div style={{ marginTop: 16 }}>
        <AccountStatement />
      </div>
    </Page>
  );
}

export default MyProfile;
