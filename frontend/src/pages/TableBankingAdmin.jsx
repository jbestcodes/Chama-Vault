import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
    ArrowUp, ArrowDown, ArrowUpDown, Check, HandCoins, Pencil, Play, Plus, RefreshCw, ScrollText, Star, X,
} from 'lucide-react';
import {
  Page, PageHeader, Card, Button, Badge, Alert, Field, Empty, Loading,
} from '../components/ui';
import { money } from '../lib/format';

const apiUrl = import.meta.env.VITE_API_URL;

const modalTitle = { fontSize: '1.2rem', fontWeight: 700, margin: '0 0 18px' };

// Simple dialog: dim backdrop, panel scrolls inside the viewport.
function Modal({ titleId, onClose, width = 500, children }) {
    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);
    return (
        <div
            style={{ position: 'fixed', inset: 0, background: 'rgba(16, 24, 20, 0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 1000 }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                style={{ background: 'var(--panel)', borderRadius: 'var(--radius)', boxShadow: 'var(--shadow)', padding: 24, width: '100%', maxWidth: width, maxHeight: '90vh', overflowY: 'auto', boxSizing: 'border-box' }}
            >
                {children}
            </div>
        </div>
    );
}

const TableBankingAdmin = () => {
    const [groupData, setGroupData] = useState(null);
    const [currentCycle, setCurrentCycle] = useState(null);
    const [members, setMembers] = useState([]);
    const [contributions, setContributions] = useState([]);
    const [showSetupModal, setShowSetupModal] = useState(false);
    const [roundSummary, setRoundSummary] = useState(null);
    const [payAmounts, setPayAmounts] = useState({}); // memberId -> amount typed by the admin
    const [actionMsg, setActionMsg] = useState('');
    const [actionError, setActionError] = useState('');
    
    // Timing rating features
    const [timingAnalytics, setTimingAnalytics] = useState(null);
    const [showRatingModal, setShowRatingModal] = useState(false);
    const [selectedContribution, setSelectedContribution] = useState(null);
    const [ratingData, setRatingData] = useState({ timing_rating: '', rating_notes: '' });
    
    // Group rules features
    const [groupRules, setGroupRules] = useState([]);
    const [showRulesModal, setShowRulesModal] = useState(false);
    const [showAddRuleModal, setShowAddRuleModal] = useState(false);
    const [newRule, setNewRule] = useState({
        category: 'general',
        title: '',
        description: '',
        enforcement_level: 'rule',
        has_penalty: false,
        penalty_amount: '',
        penalty_description: '',
        include_in_ai_responses: true
    });
    
    // New cycle setup state
    const [newCycleData, setNewCycleData] = useState({
        contributionAmount: '',
        frequency: 'monthly',
        startDate: '',
        orderMode: 'random', // 'random' or 'manual'
        memberOrder: []      // member ids in turn order, when manual
    });
    // Changing the order of the turns still to come
    const [editingOrder, setEditingOrder] = useState(null); // array of member ids, or null

    // Move an item one place up (-1) or down (+1)
    const moveItem = (list, index, dir) => {
        const next = [...list];
        const j = index + dir;
        if (j < 0 || j >= next.length) return next;
        [next[index], next[j]] = [next[j], next[index]];
        return next;
    };
    const nameOf = (id) => members.find(m => String(m._id) === String(id))?.full_name || 'Member';

    const saveOrder = async () => {
        setActionMsg('');
        setActionError('');
        try {
            const token = localStorage.getItem('token');
            const res = await axios.post(`${apiUrl}/api/table-banking/reorder`, { cycleId: currentCycle._id, order: editingOrder }, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setActionMsg(res.data.message);
            setEditingOrder(null);
            fetchTableBankingData();
        } catch (error) {
            setActionError(error.response?.data?.error || 'Could not save the order.');
        }
    };

    useEffect(() => {
        fetchTableBankingData();
    }, []);

    const fetchTableBankingData = async () => {
        try {
            const token = localStorage.getItem('token');
            const response = await axios.get(`${apiUrl}/api/table-banking/admin-dashboard`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            
            setGroupData(response.data.group);
            setCurrentCycle(response.data.currentCycle);
            setMembers(response.data.members);
            setContributions(response.data.contributions);
            setRoundSummary(response.data.roundSummary || null);
            
            // Fetch timing analytics if there are contributions
            if (response.data.contributions?.length > 0) {
                fetchTimingAnalytics(response.data.group._id);
            }
            
            // Fetch group rules
            fetchGroupRules(response.data.group._id);
        } catch (error) {
            console.error('Failed to fetch merry-go-round data:', error);
        }
    };
    
    const fetchTimingAnalytics = async (groupId) => {
        try {
            const token = localStorage.getItem('token');
            const response = await axios.get(`${apiUrl}/api/table-banking/timing-analytics/${groupId}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setTimingAnalytics(response.data.analytics);
        } catch (error) {
            console.error('Failed to fetch timing analytics:', error);
        }
    };
    
    const fetchGroupRules = async (groupId) => {
        try {
            const token = localStorage.getItem('token');
            const response = await axios.get(`${apiUrl}/api/group-rules/group/${groupId}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setGroupRules(response.data.rules);
        } catch (error) {
            console.error('Failed to fetch group rules:', error);
        }
    };

    const startNewCycle = async () => {
        try {
            const token = localStorage.getItem('token');
            await axios.post(`${apiUrl}/api/table-banking/start-cycle`, newCycleData, {
                headers: { Authorization: `Bearer ${token}` }
            });
            
            setShowSetupModal(false);
            setActionError('');
            fetchTableBankingData();
        } catch (error) {
            setActionError(error.response?.data?.error || 'Could not start the round. Check the amount and start date, then try again.');
            setShowSetupModal(false);
        }
    };
    
    const rateContribution = async () => {
        try {
            const token = localStorage.getItem('token');
            await axios.post(
                `${apiUrl}/api/table-banking/contributions/${selectedContribution._id}/rate-timing`, 
                ratingData,
                { headers: { Authorization: `Bearer ${token}` } }
            );
            
            setShowRatingModal(false);
            setSelectedContribution(null);
            setRatingData({ timing_rating: '', rating_notes: '' });
            fetchTableBankingData();
        } catch (error) {
            console.error('Failed to rate contribution:', error);
            alert('Could not save the rating. Check your connection and try again.');
        }
    };
    
    const addGroupRule = async () => {
        try {
            const token = localStorage.getItem('token');
            await axios.post(`${apiUrl}/api/group-rules/create`, newRule, {
                headers: { Authorization: `Bearer ${token}` }
            });
            
            setShowAddRuleModal(false);
            setNewRule({
                category: 'general',
                title: '',
                description: '',
                enforcement_level: 'rule',
                has_penalty: false,
                penalty_amount: '',
                penalty_description: '',
                include_in_ai_responses: true
            });
            fetchGroupRules(groupData._id);
        } catch (error) {
            console.error('Failed to add group rule:', error);
            alert('Could not add the rule. Check your connection and try again.');
        }
    };
    
    const openRatingModal = (contribution) => {
        setSelectedContribution(contribution);
        setRatingData({ 
            timing_rating: contribution.timing_rating || '', 
            rating_notes: contribution.rating_notes || '' 
        });
        setShowRatingModal(true);
    };

    const recordContribution = async (memberId, amount) => {
        setActionMsg('');
        setActionError('');
        try {
            const token = localStorage.getItem('token');
            const res = await axios.post(`${apiUrl}/api/table-banking/record-contribution`, {
                memberId,
                amount,
                cycleId: currentCycle._id
            }, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setActionMsg(res.data.message);
            setPayAmounts(a => ({ ...a, [memberId]: '' }));
            fetchTableBankingData();
        } catch (error) {
            setActionError(error.response?.data?.error || 'Could not record the payment.');
        }
    };

    // Pay this turn's pot to the member whose turn it is
    const payOut = async (recipientName, collected) => {
        if (!window.confirm(`Have you given ${money(collected)} to ${recipientName}? This moves the rotation to the next person.`)) return;
        setActionMsg('');
        setActionError('');
        try {
            const token = localStorage.getItem('token');
            const res = await axios.post(`${apiUrl}/api/table-banking/progress-cycle`, { cycleId: currentCycle._id }, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setActionMsg(res.data.message);
            fetchTableBankingData();
        } catch (error) {
            setActionError(error.response?.data?.error || 'Could not complete the payout.');
        }
    };

    const performanceTone = (performance) => {
        switch (performance?.rating) {
            case 'excellent': return 'ok';
            case 'good': return 'info';
            case 'poor': return 'warn';
            default: return 'neutral';
        }
    };
    const performanceLabel = (performance) => {
        switch (performance?.rating) {
            case 'excellent': return 'Pays on time';
            case 'good': return 'Mostly on time';
            case 'poor': return 'Often late';
            default: return 'New';
        }
    };
    const ratingTone = { early: 'ok', on_time: 'info', late: 'warn' };
    const ratingLabel = { early: 'Early', on_time: 'On time', late: 'Late' };

    // Formatted date, or null when the value is missing or not a real date
    const validDate = (d) => {
        if (!d) return null;
        const date = new Date(d);
        return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString();
    };

    const maskPhoneNumber = (phone) => {
        if (!phone) return '';
        return phone.slice(0, 3) + '*'.repeat(Math.max(0, phone.length - 6)) + phone.slice(-3);
    };

    if (!groupData) {
        return <Page><Loading label="Loading the merry-go-round" /></Page>;
    }

    if (groupData.group_type !== 'table_banking') {
        return (
            <Page narrow>
                <PageHeader title="Merry-go-round" />
                <Card>
                    <Empty icon={RefreshCw} title="This group is not a merry-go-round">
                        It is set up as a savings and loans group, so there is no rotation to manage here.
                    </Empty>
                </Card>
            </Page>
        );
    }

    const ruleBadges = (rule) => (
        <span className="ui-row" style={{ gap: 6 }}>
            <Badge tone="neutral">{rule.category === 'table_banking' ? 'Merry-go-round' : rule.category.replace('_', ' ')}</Badge>
            {rule.include_in_ai_responses && <Badge tone="info">Assistant can use</Badge>}
        </span>
    );

    return (
        <Page>
            <PageHeader title="Merry-go-round" intro={groupData.group_name} />

            {/* Current cycle */}
            {currentCycle ? (
                <Card title={`Round ${currentCycle.cycle_number}`}>
                    <dl className="ui-stat-row">
                        <div className="ui-stat">
                            <dt>Each person pays</dt>
                            <dd>{money(currentCycle.contribution_amount)}</dd>
                        </div>
                        <div className="ui-stat">
                            <dt>How often</dt>
                            <dd style={{ textTransform: 'capitalize' }}>{currentCycle.frequency}</dd>
                        </div>
                        <div className="ui-stat">
                            <dt>Current turn</dt>
                            <dd>{currentCycle.current_recipient_position}</dd>
                        </div>
                    </dl>

                    {/* Rotation order */}
                    <div className="ui-row" style={{ justifyContent: 'space-between', margin: '8px 0 12px' }}>
                        <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Order of turns</h3>
                        {!editingOrder && (
                            <Button
                                variant="secondary"
                                size="sm"
                                icon={ArrowUpDown}
                                onClick={() => setEditingOrder(
                                    [...currentCycle.member_order]
                                        .sort((a, b) => a.position - b.position)
                                        .filter(o => o.position >= currentCycle.current_recipient_position)
                                        .map(o => String(o.member_id))
                                )}
                            >
                                Change order
                            </Button>
                        )}
                    </div>

                    {editingOrder && (
                        <div style={{ background: 'var(--brand-tint)', border: '1px solid var(--brand-tint-2)', borderRadius: 'var(--radius-sm)', padding: 16, marginBottom: 16 }}>
                            <p style={{ margin: '0 0 10px', color: 'var(--ink)' }}>
                                Turns already paid out stay as they are. Move people up or down for the turns still to come.
                            </p>
                            <ol style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                                {editingOrder.map((id, i) => (
                                    <li key={id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', borderBottom: i < editingOrder.length - 1 ? '1px solid var(--brand-tint-2)' : 'none' }}>
                                        <span style={{ minWidth: 56, color: 'var(--ink-2)', fontSize: '0.9rem' }}>Turn {currentCycle.current_recipient_position + i}</span>
                                        <span style={{ flex: 1, minWidth: 0, fontWeight: 600 }}>{nameOf(id)}</span>
                                        <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" aria-label={`Move ${nameOf(id)} up`} disabled={i === 0} onClick={() => setEditingOrder(moveItem(editingOrder, i, -1))}>
                                            <ArrowUp size={16} aria-hidden="true" />
                                        </button>
                                        <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" aria-label={`Move ${nameOf(id)} down`} disabled={i === editingOrder.length - 1} onClick={() => setEditingOrder(moveItem(editingOrder, i, 1))}>
                                            <ArrowDown size={16} aria-hidden="true" />
                                        </button>
                                    </li>
                                ))}
                            </ol>
                            <div className="ui-row" style={{ marginTop: 12 }}>
                                <Button icon={Check} onClick={saveOrder}>Save order</Button>
                                <Button variant="secondary" onClick={() => setEditingOrder(null)}>Cancel</Button>
                            </div>
                        </div>
                    )}

                    <ol style={{ listStyle: 'none', padding: 0, margin: 0, border: '1px solid var(--line)', borderRadius: 'var(--radius-sm)' }}>
                        {[...(currentCycle.member_order || [])].sort((a, b) => a.position - b.position).map((memberOrder, index) => {
                            const member = members.find(m => String(m._id) === String(memberOrder.member_id));
                            if (!member) return null;
                            const isCurrent = memberOrder.position === currentCycle.current_recipient_position;

                            return (
                                <li key={memberOrder.member_id} style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    gap: 10,
                                    padding: '10px 12px',
                                    background: isCurrent ? 'var(--brand-tint)' : 'transparent',
                                    borderBottom: index < currentCycle.member_order.length - 1 ? '1px solid var(--line)' : 'none'
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                                        <span style={{
                                            width: 30,
                                            height: 30,
                                            flexShrink: 0,
                                            borderRadius: '50%',
                                            background: isCurrent ? 'var(--brand)' : 'var(--panel-2)',
                                            border: isCurrent ? '1px solid var(--brand)' : '1px solid var(--line-strong)',
                                            color: isCurrent ? '#fff' : 'var(--ink)',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            fontSize: '0.875rem',
                                            fontWeight: 700
                                        }}>
                                            {memberOrder.position}
                                        </span>
                                        <div style={{ minWidth: 0 }}>
                                            <div style={{ fontWeight: 600 }}>{member.full_name}</div>
                                            <div style={{ fontSize: '0.85rem', color: 'var(--ink-3)' }}>{maskPhoneNumber(member.phone)}</div>
                                        </div>
                                    </div>
                                    <div>
                                        {memberOrder.has_received && <Badge tone="neutral" icon={Check}>Received</Badge>}
                                        {isCurrent && !memberOrder.has_received && <Badge tone="ok">Current turn</Badge>}
                                    </div>
                                </li>
                            );
                        })}
                    </ol>

                    {/* This turn: record payments, then pay out */}
                    {roundSummary && (() => {
                        const recipient = members.find(m => String(m._id) === String(roundSummary.recipient_id));
                        const recipientName = recipient ? recipient.full_name : 'this member';
                        const thisRound = contributions.filter(c => (c.round || 1) === roundSummary.round);
                        const statusOf = (s) => s === 'paid' ? { tone: 'ok', label: 'Paid' }
                            : s === 'late' ? { tone: 'warn', label: 'Paid late' }
                            : s === 'partially_paid' ? { tone: 'warn', label: 'Part paid' }
                            : { tone: 'neutral', label: 'Not paid' };
                        return (
                            <div style={{ marginTop: 24 }}>
                                <h3 style={{ margin: '0 0 4px', fontSize: '1.05rem', fontWeight: 700 }}>
                                    Turn {roundSummary.round}: {recipient ? recipient.full_name : 'member'} receives
                                </h3>
                                <p style={{ margin: '0 0 14px', color: 'var(--ink-2)' }}>
                                    Collected {money(roundSummary.collected)} of {money(roundSummary.expected)} · {roundSummary.paid_count} of {roundSummary.member_count} paid in full
                                </p>
                                <Alert tone="ok">{actionMsg}</Alert>
                                <Alert tone="danger">{actionError}</Alert>
                                <div className="ui-table-wrap">
                                    <table className="ui-table">
                                        <thead>
                                            <tr>
                                                <th>Member</th>
                                                <th className="num">Due</th>
                                                <th className="num">Paid</th>
                                                <th>Status</th>
                                                <th>Record payment</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {thisRound.map(c => {
                                                const id = c.member_id?._id || c.member_id;
                                                const name = c.member_id?.full_name || 'member';
                                                const remaining = Number(c.expected_amount || 0) - Number(c.paid_amount || 0);
                                                const st = statusOf(c.status);
                                                return (
                                                    <tr key={c._id}>
                                                        <td>{c.member_id?.full_name || 'Member'}</td>
                                                        <td className="num">{money(c.expected_amount)}</td>
                                                        <td className="num">{money(c.paid_amount)}</td>
                                                        <td><Badge tone={st.tone}>{st.label}</Badge></td>
                                                        <td>
                                                            {remaining <= 0 ? '—' : (
                                                                <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                                                    <label className="visually-hidden" htmlFor={`pay-${id}`}>Amount paid by {name} (KSh)</label>
                                                                    <input
                                                                        id={`pay-${id}`}
                                                                        type="number"
                                                                        inputMode="decimal"
                                                                        min="1"
                                                                        className="ui-input"
                                                                        placeholder={String(remaining)}
                                                                        value={payAmounts[id] ?? ''}
                                                                        onChange={e => setPayAmounts(a => ({ ...a, [id]: e.target.value }))}
                                                                        style={{ width: 110, minHeight: 34, padding: '4px 8px' }}
                                                                    />
                                                                    <Button
                                                                        size="sm"
                                                                        aria-label={`Record payment from ${name}`}
                                                                        onClick={() => recordContribution(id, Number(payAmounts[id] || remaining))}
                                                                    >
                                                                        Record
                                                                    </Button>
                                                                </span>
                                                            )}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                                <p className="ui-hint" style={{ fontSize: '0.85rem', color: 'var(--ink-3)', margin: '6px 0 0' }}>
                                    Leave the amount empty to record the full amount still due.
                                </p>
                                <div style={{ marginTop: 14 }}>
                                    <Button
                                        icon={HandCoins}
                                        disabled={roundSummary.collected <= 0}
                                        onClick={() => payOut(recipientName, roundSummary.collected)}
                                        style={{ whiteSpace: 'normal', textAlign: 'left', lineHeight: 1.3, padding: '8px 16px' }}
                                    >
                                        Pay out {money(roundSummary.collected)} to {recipientName}
                                    </Button>
                                </div>
                                {roundSummary.paid_count < roundSummary.member_count && roundSummary.collected > 0 && (
                                    <p style={{ fontSize: '0.875rem', color: 'var(--warn)', margin: '8px 0 0' }}>
                                        Not everyone has paid. Paying out now gives {recipient ? recipient.full_name : 'them'} only what has been collected.
                                    </p>
                                )}
                            </div>
                        );
                    })()}
                </Card>
            ) : (
                <Card>
                    <Alert tone="danger">{actionError}</Alert>
                    <Empty icon={RefreshCw} title="No round running">
                        <p style={{ margin: '0 0 14px' }}>Start a round to begin recording payments and paying out turns.</p>
                        <Button
                            icon={Play}
                            onClick={() => {
                                setNewCycleData(d => ({ ...d, memberOrder: members.map(m => String(m._id)) }));
                                setShowSetupModal(true);
                            }}
                        >
                            Start a round
                        </Button>
                    </Empty>
                </Card>
            )}

            {/* Member performance */}
            <Card title="How members are paying" intro="Based on the early, on time and late ratings you give each payment.">
                <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                    {members.map((member, index) => (
                        <li key={member._id} className="ui-row" style={{
                            justifyContent: 'space-between',
                            padding: '10px 0',
                            borderBottom: index < members.length - 1 ? '1px solid var(--line)' : 'none'
                        }}>
                            <div style={{ minWidth: 0 }}>
                                <div style={{ fontWeight: 600 }}>{member.full_name}</div>
                                <div style={{ fontSize: '0.85rem', color: 'var(--ink-3)' }}>{maskPhoneNumber(member.phone)}</div>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                                <Badge tone={performanceTone(member.performance)}>{performanceLabel(member.performance)}</Badge>
                                {member.performance?.total > 0 && (
                                    <div style={{ fontSize: '0.85rem', color: 'var(--ink-2)', marginTop: 2 }}>
                                        {member.performance.percentage.toFixed(0)}% on time
                                    </div>
                                )}
                            </div>
                        </li>
                    ))}
                </ul>
            </Card>

            {/* Timing summary */}
            {timingAnalytics && (
                <Card
                    title="Payment timing"
                    intro={`${timingAnalytics.total_rated} of ${timingAnalytics.total_contributions} payments rated`}
                >
                    <dl className="ui-stat-row" style={{ marginBottom: 0, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 130px), 1fr))' }}>
                        <div className="ui-stat">
                            <dt>Early</dt>
                            <dd>{timingAnalytics.ratings.early.count} <span style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--ink-2)' }}>({timingAnalytics.ratings.early.percentage.toFixed(1)}%)</span></dd>
                        </div>
                        <div className="ui-stat">
                            <dt>On time</dt>
                            <dd>{timingAnalytics.ratings.on_time.count} <span style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--ink-2)' }}>({timingAnalytics.ratings.on_time.percentage.toFixed(1)}%)</span></dd>
                        </div>
                        <div className="ui-stat">
                            <dt>Late</dt>
                            <dd>{timingAnalytics.ratings.late.count} <span style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--ink-2)' }}>({timingAnalytics.ratings.late.percentage.toFixed(1)}%)</span></dd>
                        </div>
                        <div className="ui-stat">
                            <dt>Not rated</dt>
                            <dd>{timingAnalytics.ratings.not_rated.count}</dd>
                        </div>
                    </dl>
                </Card>
            )}

            {/* Recent contributions with rating */}
            {contributions.length > 0 && (
                <Card title="Recent payments" intro="Rate each payment as early, on time or late.">
                    <ul style={{ listStyle: 'none', padding: 0, margin: 0, maxHeight: 420, overflowY: 'auto', display: 'grid', gap: 8 }}>
                        {contributions.slice(0, 10).map((contribution, index) => {
                            const member = contribution.member_id?.full_name ? contribution.member_id : members.find(m => String(m._id) === String(contribution.member_id));
                            const rated = contribution.timing_rating && contribution.timing_rating !== 'not_rated';
                            const due = validDate(contribution.due_date);
                            const paid = validDate(contribution.paid_date);

                            return (
                                <li key={index} className="ui-row" style={{
                                    justifyContent: 'space-between',
                                    padding: 12,
                                    border: '1px solid var(--line)',
                                    borderRadius: 'var(--radius-sm)'
                                }}>
                                    <div style={{ minWidth: 0 }}>
                                        <div style={{ fontWeight: 600, marginBottom: 2 }}>
                                            {member?.full_name || 'Unknown member'}
                                        </div>
                                        <div style={{ fontSize: '0.875rem', color: 'var(--ink-2)' }}>
                                            {money(contribution.paid_amount)}
                                            {due && ` · Due ${due}`}
                                            {paid && ` · Paid ${paid}`}
                                        </div>
                                    </div>

                                    <div className="ui-row">
                                        {rated
                                            ? <Badge tone={ratingTone[contribution.timing_rating] || 'neutral'}>{ratingLabel[contribution.timing_rating] || contribution.timing_rating.replace('_', ' ')}</Badge>
                                            : <Badge tone="neutral">Not rated</Badge>}
                                        <Button variant="secondary" size="sm" icon={rated ? Pencil : Star} onClick={() => openRatingModal(contribution)}>
                                            {rated ? 'Change rating' : 'Rate'}
                                        </Button>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                </Card>
            )}

            {/* Group rules */}
            <Card
                title="Group rules"
                actions={
                    <>
                        <Button size="sm" icon={Plus} onClick={() => setShowAddRuleModal(true)}>Add rule</Button>
                        <Button variant="secondary" size="sm" onClick={() => setShowRulesModal(true)}>See all ({groupRules.length})</Button>
                    </>
                }
            >
                {groupRules.length > 0 ? (
                    <div style={{ display: 'grid', gap: 8 }}>
                        {groupRules.slice(0, 3).map((rule, index) => (
                            <div key={index} style={{ padding: 12, border: '1px solid var(--line)', borderRadius: 'var(--radius-sm)' }}>
                                <div className="ui-row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
                                    <div style={{ fontWeight: 600 }}>{rule.title}</div>
                                    {ruleBadges(rule)}
                                </div>
                                <div style={{ fontSize: '0.9rem', color: 'var(--ink-2)', lineHeight: 1.5 }}>
                                    {rule.description.length > 100 ? rule.description.substring(0, 100) + '…' : rule.description}
                                </div>
                            </div>
                        ))}
                        {groupRules.length > 3 && (
                            <div>
                                <Button variant="ghost" size="sm" onClick={() => setShowRulesModal(true)}>
                                    See {groupRules.length - 3} more rules
                                </Button>
                            </div>
                        )}
                    </div>
                ) : (
                    <Empty icon={ScrollText} title="No group rules yet">
                        Write down your group's rules here. The assistant can use them when it answers members' questions.
                    </Empty>
                )}
            </Card>

            {/* Setup modal */}
            {showSetupModal && (
                <Modal titleId="setup-title" onClose={() => setShowSetupModal(false)}>
                    <h2 id="setup-title" style={modalTitle}>Start a merry-go-round round</h2>

                    <Field label="Amount each person pays (KSh)" htmlFor="cycle-amount">
                        <input
                            id="cycle-amount"
                            type="number"
                            inputMode="decimal"
                            className="ui-input"
                            placeholder="1000"
                            value={newCycleData.contributionAmount}
                            onChange={(e) => setNewCycleData({...newCycleData, contributionAmount: e.target.value})}
                        />
                    </Field>

                    <Field label="How often" htmlFor="cycle-frequency">
                        <select
                            id="cycle-frequency"
                            className="ui-input"
                            value={newCycleData.frequency}
                            onChange={(e) => setNewCycleData({...newCycleData, frequency: e.target.value})}
                        >
                            <option value="weekly">Weekly</option>
                            <option value="monthly">Monthly</option>
                        </select>
                    </Field>

                    <Field label="Start date" htmlFor="cycle-start">
                        <input
                            id="cycle-start"
                            type="date"
                            className="ui-input"
                            value={newCycleData.startDate}
                            onChange={(e) => setNewCycleData({...newCycleData, startDate: e.target.value})}
                        />
                    </Field>

                    <fieldset style={{ marginBottom: 20, border: 'none', padding: 0 }}>
                        <legend className="ui-label" style={{ marginBottom: 8 }}>Who receives first?</legend>
                        <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}>
                            <input
                                type="radio"
                                name="orderMode"
                                checked={newCycleData.orderMode === 'random'}
                                onChange={() => setNewCycleData({ ...newCycleData, orderMode: 'random' })}
                                style={{ accentColor: 'var(--brand)' }}
                            />
                            Let the app pick a random order
                        </label>
                        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                            <input
                                type="radio"
                                name="orderMode"
                                checked={newCycleData.orderMode === 'manual'}
                                onChange={() => setNewCycleData({ ...newCycleData, orderMode: 'manual' })}
                                style={{ accentColor: 'var(--brand)' }}
                            />
                            I'll set the order
                        </label>
                        {newCycleData.orderMode === 'manual' && (
                            <ol style={{ listStyle: 'none', margin: '10px 0 0', background: 'var(--panel-2)', border: '1px solid var(--line)', borderRadius: 'var(--radius-sm)', padding: '6px 10px' }}>
                                {newCycleData.memberOrder.map((id, i) => (
                                    <li key={id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0' }}>
                                        <span style={{ minWidth: 24, color: 'var(--ink-2)' }}>{i + 1}.</span>
                                        <span style={{ flex: 1, minWidth: 0 }}>{nameOf(id)}</span>
                                        <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" aria-label={`Move ${nameOf(id)} up`} disabled={i === 0}
                                            onClick={() => setNewCycleData({ ...newCycleData, memberOrder: moveItem(newCycleData.memberOrder, i, -1) })}>
                                            <ArrowUp size={16} aria-hidden="true" />
                                        </button>
                                        <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" aria-label={`Move ${nameOf(id)} down`} disabled={i === newCycleData.memberOrder.length - 1}
                                            onClick={() => setNewCycleData({ ...newCycleData, memberOrder: moveItem(newCycleData.memberOrder, i, 1) })}>
                                            <ArrowDown size={16} aria-hidden="true" />
                                        </button>
                                    </li>
                                ))}
                            </ol>
                        )}
                    </fieldset>

                    <div className="ui-row" style={{ justifyContent: 'flex-end' }}>
                        <Button variant="secondary" onClick={() => setShowSetupModal(false)}>Cancel</Button>
                        <Button icon={Play} onClick={startNewCycle}>Start round</Button>
                    </div>
                </Modal>
            )}

            {/* Rating modal */}
            {showRatingModal && selectedContribution && (
                <Modal titleId="rating-title" onClose={() => setShowRatingModal(false)} width={420}>
                    <h2 id="rating-title" style={modalTitle}>Rate payment timing</h2>

                    <div style={{ marginBottom: 16 }}>
                        <div style={{ fontWeight: 600, marginBottom: 4 }}>
                            {selectedContribution.member_id?.full_name
                                || members.find(m => String(m._id) === String(selectedContribution.member_id))?.full_name
                                || 'Member'}
                        </div>
                        <div style={{ fontSize: '0.9rem', color: 'var(--ink-2)' }}>
                            {money(selectedContribution.paid_amount)}
                            {validDate(selectedContribution.due_date) && ` · Due ${validDate(selectedContribution.due_date)}`}
                        </div>
                    </div>

                    <Field label="Was this payment early, on time or late?" htmlFor="rating-timing">
                        <select
                            id="rating-timing"
                            className="ui-input"
                            value={ratingData.timing_rating}
                            onChange={(e) => setRatingData({...ratingData, timing_rating: e.target.value})}
                        >
                            <option value="">Choose a rating</option>
                            <option value="early">Early</option>
                            <option value="on_time">On time</option>
                            <option value="late">Late</option>
                        </select>
                    </Field>

                    <Field label="Note (optional)" htmlFor="rating-notes">
                        <textarea
                            id="rating-notes"
                            className="ui-input"
                            value={ratingData.rating_notes}
                            onChange={(e) => setRatingData({...ratingData, rating_notes: e.target.value})}
                            placeholder="For example: paid two days after the meeting"
                            style={{ minHeight: 80, resize: 'vertical' }}
                        />
                    </Field>

                    <div className="ui-row" style={{ justifyContent: 'flex-end' }}>
                        <Button variant="secondary" onClick={() => setShowRatingModal(false)}>Cancel</Button>
                        <Button onClick={rateContribution} disabled={!ratingData.timing_rating}>Save rating</Button>
                    </div>
                </Modal>
            )}

            {/* Add rule modal */}
            {showAddRuleModal && (
                <Modal titleId="add-rule-title" onClose={() => setShowAddRuleModal(false)}>
                    <h2 id="add-rule-title" style={modalTitle}>Add a group rule</h2>

                    <Field label="Category" htmlFor="rule-category">
                        <select
                            id="rule-category"
                            className="ui-input"
                            value={newRule.category}
                            onChange={(e) => setNewRule({...newRule, category: e.target.value})}
                        >
                            <option value="general">General</option>
                            <option value="membership">Membership</option>
                            <option value="contributions">Contributions</option>
                            <option value="loans">Loans</option>
                            <option value="meetings">Meetings</option>
                            <option value="table_banking">Merry-go-round</option>
                            <option value="penalties">Penalties</option>
                            <option value="withdrawals">Withdrawals</option>
                            <option value="governance">Governance</option>
                        </select>
                    </Field>

                    <Field label="Rule title" htmlFor="rule-title">
                        <input
                            id="rule-title"
                            type="text"
                            className="ui-input"
                            value={newRule.title}
                            onChange={(e) => setNewRule({...newRule, title: e.target.value})}
                            placeholder="For example: Pay by the 5th of each month"
                        />
                    </Field>

                    <Field label="What the rule says" htmlFor="rule-description">
                        <textarea
                            id="rule-description"
                            className="ui-input"
                            value={newRule.description}
                            onChange={(e) => setNewRule({...newRule, description: e.target.value})}
                            placeholder="Explain the rule so every member reads it the same way"
                            style={{ minHeight: 100, resize: 'vertical' }}
                        />
                    </Field>

                    <label style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14, fontWeight: 600 }}>
                        <input
                            type="checkbox"
                            checked={newRule.has_penalty}
                            onChange={(e) => setNewRule({...newRule, has_penalty: e.target.checked})}
                            style={{ width: 18, height: 18, accentColor: 'var(--brand)' }}
                        />
                        Breaking this rule carries a penalty
                    </label>

                    {newRule.has_penalty && (
                        <Field label="Penalty amount (KSh)" htmlFor="rule-penalty">
                            <input
                                id="rule-penalty"
                                type="number"
                                inputMode="decimal"
                                className="ui-input"
                                value={newRule.penalty_amount}
                                onChange={(e) => setNewRule({...newRule, penalty_amount: e.target.value})}
                                placeholder="200"
                            />
                        </Field>
                    )}

                    <div style={{ marginBottom: 20 }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 600 }}>
                            <input
                                type="checkbox"
                                checked={newRule.include_in_ai_responses}
                                onChange={(e) => setNewRule({...newRule, include_in_ai_responses: e.target.checked})}
                                style={{ width: 18, height: 18, accentColor: 'var(--brand)' }}
                            />
                            Let the assistant use this rule
                        </label>
                        <div style={{ fontSize: '0.85rem', color: 'var(--ink-3)', marginTop: 4, marginLeft: 28 }}>
                            The assistant can then refer to this rule when members ask it questions.
                        </div>
                    </div>

                    <div className="ui-row" style={{ justifyContent: 'flex-end' }}>
                        <Button variant="secondary" onClick={() => setShowAddRuleModal(false)}>Cancel</Button>
                        <Button icon={Plus} onClick={addGroupRule} disabled={!newRule.title || !newRule.description}>Add rule</Button>
                    </div>
                </Modal>
            )}

            {/* All rules modal */}
            {showRulesModal && (
                <Modal titleId="rules-title" onClose={() => setShowRulesModal(false)} width={600}>
                    <div className="ui-row" style={{ justifyContent: 'space-between', marginBottom: 16 }}>
                        <h2 id="rules-title" style={{ ...modalTitle, margin: 0 }}>Group rules ({groupRules.length})</h2>
                        <Button variant="ghost" size="sm" icon={X} onClick={() => setShowRulesModal(false)}>Close</Button>
                    </div>

                    <div style={{ marginBottom: 16 }}>
                        <Button size="sm" icon={Plus} onClick={() => setShowAddRuleModal(true)}>Add rule</Button>
                    </div>

                    {groupRules.length > 0 ? (
                        <div style={{ display: 'grid', gap: 10 }}>
                            {groupRules.map((rule, index) => (
                                <div key={index} style={{ padding: 14, border: '1px solid var(--line)', borderRadius: 'var(--radius-sm)' }}>
                                    <div className="ui-row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
                                        <div style={{ fontWeight: 600 }}>{rule.title}</div>
                                        {ruleBadges(rule)}
                                    </div>
                                    <div style={{ fontSize: '0.9rem', color: 'var(--ink-2)', lineHeight: 1.5, marginBottom: 8 }}>
                                        {rule.description}
                                    </div>
                                    {rule.has_penalty && rule.penalty_amount && (
                                        <Badge tone="danger">Penalty: {money(rule.penalty_amount)}</Badge>
                                    )}
                                </div>
                            ))}
                        </div>
                    ) : (
                        <Empty icon={ScrollText} title="No rules yet">
                            <Button
                                icon={Plus}
                                onClick={() => {
                                    setShowRulesModal(false);
                                    setShowAddRuleModal(true);
                                }}
                            >
                                Add the first rule
                            </Button>
                        </Empty>
                    )}
                </Modal>
            )}
        </Page>
    );
};

export default TableBankingAdmin;
