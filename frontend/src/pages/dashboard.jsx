import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import {
  User, HandCoins, TrendingUp, Repeat, ShieldCheck, ChevronRight, LogIn,
} from 'lucide-react';
import Milestones from './Milestones';
import TrialStatus from '../components/TrialStatus';
import GroupLeaderboard from '../components/GroupLeaderboard';
import GroupSettingsView from '../components/GroupSettingsView';
import useSEO from '../hooks/useSEO';
import {
  Page, PageHeader, Card, Alert, Loading,
} from '../components/ui';
import { money, shortDate } from '../lib/format';

const apiUrl = import.meta.env.VITE_API_URL;

// One row in the "Go to" list
function QuickLink({ to, icon: Icon, label, hint }) {
  return (
    <li style={{ borderBottom: '1px solid var(--line)' }}>
      <Link
        to={to}
        style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 4px', color: 'var(--ink)' }}
      >
        <Icon size={18} aria-hidden="true" style={{ color: 'var(--brand)', flexShrink: 0 }} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontWeight: 600 }}>{label}</span>
          {hint && <span style={{ display: 'block', fontSize: '0.875rem', color: 'var(--ink-2)', fontWeight: 400 }}>{hint}</span>}
        </span>
        <ChevronRight size={18} aria-hidden="true" style={{ color: 'var(--ink-3)', flexShrink: 0 }} />
      </Link>
    </li>
  );
}

const Dashboard = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const role = localStorage.getItem('role');
  const token = localStorage.getItem('token');
  const isAdmin = !!role && role.toLowerCase() === 'admin';

  // Get user's name from localStorage if available
  const userName = localStorage.getItem('full_name');

  useSEO({
    title: 'Dashboard - Jaza Nyumba',
    description: 'Your Jaza Nyumba dashboard: your savings, your group total, loans and merry-go-round.',
    keywords: 'chama dashboard, savings, chama loans, merry-go-round, Kenyan savings groups',
    ogTitle: 'Jaza Nyumba dashboard',
    ogDescription: 'See your chama savings, group total, loans and merry-go-round in one place.',
    canonical: '/dashboard'
  });

  useEffect(() => {
    if (!token) return;
    const fetchDashboardData = async () => {
      try {
        const res = await axios.get(`${apiUrl}/api/savings/dashboard`, {
          headers: {
            Authorization: `Bearer ${localStorage.getItem('token')}`,
          },
        });
        setData(res.data);
      } catch (err) {
        setError(err.response?.data?.error || 'We could not load your dashboard. Refresh the page to try again.');
      }
    };

    fetchDashboardData();
  }, [token]);

  // Check if user is logged in
  if (!token) {
    return (
      <Page narrow>
        <Card>
          <h1 style={{ fontSize: '1.375rem', fontWeight: 700, margin: '0 0 8px' }}>Log in to see your dashboard</h1>
          <p style={{ color: 'var(--ink-2)', margin: '0 0 16px' }}>Your savings and group records are only shown after you log in.</p>
          <Link to="/login" className="ui-btn ui-btn-primary">
            <LogIn size={17} aria-hidden="true" />
            Log in
          </Link>
        </Card>
      </Page>
    );
  }

  if (error) {
    return (
      <Page>
        <Alert tone="danger">{error}</Alert>
      </Page>
    );
  }

  if (!data) {
    return (
      <Page>
        <Loading label="Loading your dashboard" />
      </Page>
    );
  }

  const isMerryGoRound = data.groupType === 'table_banking';
  const firstName = userName ? userName.trim().split(/\s+/)[0] : '';

  return (
    <Page>
      <PageHeader
        title={firstName ? `Hello, ${firstName}` : 'Your dashboard'}
        intro={data.group_name ? <>Group: <span style={{ textTransform: 'capitalize' }}>{data.group_name}</span></> : undefined}
      />

      {/* AI Trial & Subscription Status */}
      <TrialStatus />

      <dl className="ui-stat-row">
        <div className="ui-stat">
          <dt>Your savings</dt>
          <dd>{money(data.totalSavings)}</dd>
        </div>
        <div className="ui-stat">
          <dt>Group savings</dt>
          <dd>{money(data.totalSavingsAll)}</dd>
        </div>
        <div className="ui-stat">
          <dt>Members</dt>
          <dd>{Number(data.memberCount || 0).toLocaleString('en-KE')}</dd>
        </div>
        <div className="ui-stat">
          <dt>Your rank</dt>
          <dd>{data.userRank ?? '—'}</dd>
        </div>
      </dl>

      <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', marginBottom: 16 }}>
        <Card title="Last contribution">
          {data.lastContribution ? (
            <p style={{ margin: 0, fontVariantNumeric: 'tabular-nums' }}>
              <strong>{money(data.lastContribution.amount)}</strong>
              <span style={{ color: 'var(--ink-2)' }}>
                {' '}on {data.lastContribution.date ? shortDate(data.lastContribution.date) : 'an unknown date'}
              </span>
            </p>
          ) : (
            <p style={{ margin: 0, color: 'var(--ink-2)' }}>No savings recorded for you yet.</p>
          )}
        </Card>

        <Card title="Go to" style={{ marginTop: 0 }}>
          <ul style={{ listStyle: 'none', padding: 0, margin: '-8px 0 0' }}>
            {isAdmin && (
              <QuickLink to="/admin-panel" icon={ShieldCheck} label="Admin panel" hint="Record savings and manage members" />
            )}
            {isAdmin && isMerryGoRound && (
              <QuickLink to="/table-banking-admin" icon={Repeat} label="Run the merry-go-round" hint="Order, rounds and payments" />
            )}
            {isMerryGoRound && (
              <QuickLink to="/table-banking-member" icon={Repeat} label="Merry-go-round" hint="Your turn and contributions" />
            )}
            <QuickLink to="/my-profile" icon={User} label="My profile" hint="Your details and savings history" />
            <QuickLink to="/loans" icon={HandCoins} label="Loans and repayments" />
            <QuickLink to="/performance" icon={TrendingUp} label="My performance" />
          </ul>
        </Card>
      </div>

      {/* Group Settings View for Members */}
      <GroupSettingsView />

      {/* Group Leaderboard */}
      <GroupLeaderboard />

      <Milestones />
    </Page>
  );
};

export default Dashboard;
