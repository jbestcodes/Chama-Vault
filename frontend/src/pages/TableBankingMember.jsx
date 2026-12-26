import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { RefreshCw, CircleCheck, Clock, Gift } from 'lucide-react';
import {
  Page, PageHeader, Card, Badge, Empty, Loading,
} from '../components/ui';
import { money } from '../lib/format';
const apiUrl = import.meta.env.VITE_API_URL;

const TableBankingMember = () => {
    const [dashboardData, setDashboardData] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchDashboardData();
    }, []);

    const fetchDashboardData = async () => {
        try {
            const token = localStorage.getItem('token');
            const response = await axios.get(`${apiUrl}/api/table-banking/member-dashboard`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setDashboardData(response.data);
        } catch (error) {
            console.error('Failed to fetch dashboard data:', error);
        } finally {
            setLoading(false);
        }
    };

    const getPerformanceTone = (performance) => {
        switch (performance?.rating) {
            case 'excellent': return 'ok';
            case 'good': return 'info';
            case 'poor': return 'warn';
            default: return 'neutral';
        }
    };

    const getPerformanceText = (performance) => {
        switch (performance?.rating) {
            case 'excellent': return 'Pays on time';
            case 'good': return 'Mostly on time';
            case 'poor': return 'Often late';
            default: return 'New member';
        }
    };

    const formatDate = (date) => {
        if (!date) return 'N/A';
        const d = new Date(date);
        if (Number.isNaN(d.getTime())) return 'N/A';
        return d.toLocaleDateString('en-GB');
    };

    const getStatusTone = (status) => {
        switch (status) {
            case 'paid': return 'ok';
            case 'late': return 'warn';
            case 'pending': return 'neutral';
            case 'partially_paid': return 'warn';
            default: return 'neutral';
        }
    };

    const getStatusText = (status) => {
        switch (status) {
            case 'paid': return 'Paid';
            case 'late': return 'Late';
            case 'pending': return 'Not paid yet';
            case 'partially_paid': return 'Part paid';
            default: return 'Unknown';
        }
    };

    if (loading) {
        return <Page narrow><Loading label="Loading your merry-go-round" /></Page>;
    }

    if (!dashboardData?.group || dashboardData.group.group_type !== 'table_banking') {
        return (
            <Page narrow>
                <PageHeader title="Merry-go-round" />
                <Card>
                    <Empty icon={RefreshCw} title="This group is not a merry-go-round">
                        Your group admin chose a different group type, so there is no rotation to show.
                    </Empty>
                </Card>
            </Page>
        );
    }

    const { group, currentCycle, memberOrder, contributions, performance, members } = dashboardData;
    const isMyTurn = memberOrder && currentCycle && memberOrder.position === currentCycle.current_recipient_position;
    const turnsAhead = memberOrder && currentCycle ? memberOrder.position - currentCycle.current_recipient_position : 0;

    return (
        <Page narrow>
            <PageHeader title="Merry-go-round" intro={group.group_name} />

            {!currentCycle ? (
                <Card>
                    <Empty icon={RefreshCw} title="No round running">
                        Your admin has not started a merry-go-round round yet. It will show here when they do.
                    </Empty>
                </Card>
            ) : (
                <>
                    {/* Cycle overview */}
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
                            {memberOrder && (
                                <div className="ui-stat">
                                    <dt>Your place in the order</dt>
                                    <dd>{memberOrder.position}</dd>
                                </div>
                            )}
                        </dl>

                        {memberOrder && (
                            isMyTurn ? (
                                <div className="ui-alert ui-alert-ok" role="status" style={{ marginBottom: 0 }}>
                                    <Gift size={18} aria-hidden="true" />
                                    <div>
                                        <strong>It is your turn.</strong> You receive the pot this time.
                                    </div>
                                </div>
                            ) : memberOrder.position < currentCycle.current_recipient_position ? (
                                <div className="ui-alert ui-alert-ok" role="status" style={{ marginBottom: 0 }}>
                                    <CircleCheck size={18} aria-hidden="true" />
                                    <div>
                                        <strong>You have had your turn.</strong>{' '}
                                        {memberOrder.amount_received != null
                                            ? `You received ${money(memberOrder.amount_received)}.`
                                            : 'The amount you received is not recorded.'}
                                    </div>
                                </div>
                            ) : (
                                <div className="ui-alert" role="status" style={{ marginBottom: 0, background: 'var(--panel-2)', borderColor: 'var(--line)', color: 'var(--ink)' }}>
                                    <Clock size={18} aria-hidden="true" />
                                    <div>
                                        <strong>Your turn is coming.</strong>{' '}
                                        {turnsAhead === 1
                                            ? 'You are next.'
                                            : `${turnsAhead - 1} ${turnsAhead - 1 === 1 ? 'person receives' : 'people receive'} before you.`}
                                    </div>
                                </div>
                            )
                        )}
                    </Card>

                    {/* Payment record */}
                    <Card title="Your payment record" intro="Your admin marks each payment as early, on time or late.">
                        <div className="ui-row" style={{ gap: 14 }}>
                            <div style={{ fontSize: '1.6rem', fontWeight: 700, minWidth: 64 }}>
                                {performance?.percentage ? `${performance.percentage.toFixed(0)}%` : '—'}
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <Badge tone={getPerformanceTone(performance)}>{getPerformanceText(performance)}</Badge>
                                {performance?.total > 0 && (
                                    <div style={{ fontSize: '0.9rem', color: 'var(--ink-2)', marginTop: 4 }}>
                                        {performance.onTimePayments} of {performance.total} payments on time
                                    </div>
                                )}
                            </div>
                        </div>
                    </Card>
                </>
            )}

            {/* Contribution history */}
            {contributions && contributions.length > 0 && (
                <Card title="Your recent payments">
                    <div className="ui-table-wrap">
                        <table className="ui-table">
                            <thead>
                                <tr>
                                    <th>Due</th>
                                    <th className="num">Expected</th>
                                    <th className="num">Paid</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {contributions.slice(0, 5).map((contribution) => (
                                    <tr key={contribution._id}>
                                        <td>
                                            {formatDate(contribution.due_date)}
                                            {contribution.paid_date && (
                                                <div style={{ fontSize: '0.8rem', color: 'var(--ink-3)' }}>Paid {formatDate(contribution.paid_date)}</div>
                                            )}
                                            {contribution.days_late > 0 && (
                                                <div style={{ fontSize: '0.8rem', color: 'var(--warn)' }}>{contribution.days_late} days late</div>
                                            )}
                                        </td>
                                        <td className="num">{money(contribution.expected_amount)}</td>
                                        <td className="num">{contribution.status !== 'pending' ? money(contribution.paid_amount) : '—'}</td>
                                        <td><Badge tone={getStatusTone(contribution.status)}>{getStatusText(contribution.status)}</Badge></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </Card>
            )}

            {/* Group members */}
            {members && members.length > 0 && (
                <Card title="Group members">
                    <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                        {members.map((member, index) => (
                            <li key={member._id} className="ui-row" style={{
                                justifyContent: 'space-between',
                                padding: '10px 0',
                                borderBottom: index < members.length - 1 ? '1px solid var(--line)' : 'none'
                            }}>
                                <div style={{ minWidth: 0 }}>
                                    <div style={{ fontWeight: 600 }}>{member.full_name}</div>
                                    <div style={{ fontSize: '0.85rem', color: 'var(--ink-3)' }}>{member.phone}</div>
                                </div>
                                {currentCycle && memberOrder && (() => {
                                    const memberPos = currentCycle.member_order.find(
                                        order => order.member_id === member._id
                                    );
                                    if (!memberPos) return null;
                                    if (memberPos.has_received) return <Badge tone="neutral" icon={CircleCheck}>Received</Badge>;
                                    if (memberPos.position === currentCycle.current_recipient_position) return <Badge tone="ok">Receiving now</Badge>;
                                    return <span style={{ fontSize: '0.875rem', color: 'var(--ink-2)' }}>Turn {memberPos.position}</span>;
                                })()}
                            </li>
                        ))}
                    </ul>
                </Card>
            )}
        </Page>
    );
};

export default TableBankingMember;
