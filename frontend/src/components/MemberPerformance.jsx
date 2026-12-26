import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Star, ThumbsUp, Minus, TrendingDown, CircleHelp, RefreshCw, HandCoins, Lightbulb } from 'lucide-react';
import { Page, PageHeader, Card, Badge, Alert, Field, Empty, Loading } from './ui';

const apiUrl = import.meta.env.VITE_API_URL;

const MemberPerformance = () => {
    const [memberData, setMemberData] = useState(null);
    const [performanceData, setPerformanceData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [isAdmin, setIsAdmin] = useState(false);
    const [selectedMemberId, setSelectedMemberId] = useState(null);
    const [groupMembers, setGroupMembers] = useState([]);


    useEffect(() => {
        fetchMemberDataAndGroup();
    }, []);

    useEffect(() => {
        if (selectedMemberId) {
            fetchPerformanceData(selectedMemberId);
        }
    }, [selectedMemberId]);

    // Fetch member info and group members for admin
    const fetchMemberDataAndGroup = async () => {
        try {
            const token = localStorage.getItem('token');
            const storedMember = JSON.parse(localStorage.getItem('member'));
            setMemberData(storedMember);
            const isAdminVal = storedMember?.is_admin || storedMember?.role === 'admin';
            setIsAdmin(isAdminVal);
            setSelectedMemberId(storedMember._id || storedMember.id);

            // If admin, fetch all group members
            if (isAdminVal && storedMember?.group_id) {
                const res = await axios.get(`${apiUrl}/api/groups/members`, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                setGroupMembers(res.data.members || []);
            } else {
                setGroupMembers([{...storedMember, _id: storedMember._id || storedMember.id, full_name: storedMember.full_name || storedMember.name}]);
            }
        } catch (error) {
            console.error('Error fetching member/group data:', error);
            setError('Could not load your group members. Refresh the page to try again.');
        }
    };

    const fetchPerformanceData = async (memberId) => {
        try {
            setLoading(true);
            const token = localStorage.getItem('token');
            const response = await axios.get(`${apiUrl}/api/repayments/combined-performance/${memberId}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setPerformanceData(response.data);
        } catch (error) {
            console.error('Error fetching performance data:', error);
            setError('Could not load the payment record. Refresh the page to try again.');
        } finally {
            setLoading(false);
        }
    };

    const getPerformanceTone = (rating) => {
        switch (rating) {
            case 'excellent': return 'ok';
            case 'good': return 'ok';
            case 'fair': return 'warn';
            case 'poor': return 'danger';
            default: return 'neutral';
        }
    };

    const getPerformanceIcon = (rating) => {
        switch (rating) {
            case 'excellent': return Star;
            case 'good': return ThumbsUp;
            case 'fair': return Minus;
            case 'poor': return TrendingDown;
            default: return CircleHelp;
        }
    };

    const ratingLabel = (rating) => {
        if (!rating) return 'Not rated';
        const text = String(rating).replace(/_/g, ' ');
        return text.charAt(0).toUpperCase() + text.slice(1);
    };

    const getRatingDescription = (rating) => {
        switch (rating) {
            case 'excellent': return 'Payments are early or on time, consistently.';
            case 'good': return 'Most payments are on time.';
            case 'fair': return 'Some payments are late.';
            case 'poor': return 'Payments are often late.';
            default: return 'Not enough payments yet to give a rating.';
        }
    };

    const ratingColor = { ok: 'var(--brand)', warn: 'var(--warn)', danger: 'var(--danger)', neutral: 'var(--ink-2)' };

    const header = (
        <PageHeader
            title="Payment record"
            intro="How often merry-go-round contributions and loan repayments are early, on time or late. The admin rates each payment."
        />
    );

    if (loading) {
        return (
            <Page narrow>
                {header}
                <Loading label="Loading payment record" />
            </Page>
        );
    }

    if (error) {
        return (
            <Page narrow>
                {header}
                <Alert tone="danger">{error}</Alert>
            </Page>
        );
    }

    const Breakdown = ({ perf, noun, emptyIcon, emptyText, extra }) => {
        if (!(perf.total_rated > 0)) {
            return <Empty icon={emptyIcon} title="No ratings yet">{emptyText}</Empty>;
        }
        const tone = getPerformanceTone(perf.average_rating);
        const Icon = getPerformanceIcon(perf.average_rating);
        const cells = [
            { label: 'Early', value: perf.breakdown.early },
            { label: 'On time', value: perf.breakdown.on_time },
            { label: 'Late', value: perf.breakdown.late, late: true },
        ];
        return (
            <>
                <div className="ui-row" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
                    <Badge tone={tone} icon={Icon}>{ratingLabel(perf.average_rating)}</Badge>
                    <span style={{ fontSize: '0.9rem', color: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' }}>
                        Score {perf.score?.toFixed(2)} of 3.0
                    </span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, margin: '0 0 12px' }}>
                    {cells.map((c) => (
                        <div key={c.label} style={{ textAlign: 'center', padding: '10px 6px', background: 'var(--panel-2)', border: '1px solid var(--line)', borderRadius: 'var(--radius-sm)' }}>
                            <div style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700, color: c.late && c.value > 0 ? 'var(--danger)' : 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
                                {c.value}
                            </div>
                            <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)' }}>{c.label}</div>
                        </div>
                    ))}
                </div>
                <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--ink-3)' }}>
                    {perf.total_rated} {noun} rated
                    {extra}
                </p>
            </>
        );
    };

    return (
        <Page narrow>
            {header}

            {/* Member Selector (Admin Only) */}
            {isAdmin && groupMembers.length > 0 && (
                <Card>
                    <Field label="Member" htmlFor="perf-member">
                        <select
                            id="perf-member"
                            className="ui-input"
                            value={selectedMemberId || ''}
                            onChange={(e) => setSelectedMemberId(e.target.value)}
                        >
                            {groupMembers.map(member => (
                                <option key={member._id} value={member._id}>
                                    {member.full_name || member.name || (member.first_name + ' ' + member.last_name) || member.phone}
                                    {member.is_admin ? ' (admin)' : ''}
                                </option>
                            ))}
                        </select>
                    </Field>
                </Card>
            )}

            {/* Performance Overview */}
            {performanceData && (() => {
                const overall = performanceData.combined_performance.overall_rating;
                const overallTone = getPerformanceTone(overall);
                const OverallIcon = getPerformanceIcon(overall);
                return (
                    <>
                        {/* Overall Performance Card */}
                        <Card>
                            <div className="ui-row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 }}>
                                <div style={{ minWidth: 0 }}>
                                    <h2 style={{ margin: '0 0 6px', fontSize: '1.25rem', fontWeight: 700, color: 'var(--ink)' }}>
                                        {performanceData.member.name}
                                    </h2>
                                    <p style={{ margin: '0 0 6px', display: 'flex', alignItems: 'center', gap: 8, fontSize: '1.15rem', fontWeight: 700, color: ratingColor[overallTone] }}>
                                        <OverallIcon size={20} aria-hidden="true" />
                                        {ratingLabel(overall)}
                                    </p>
                                    <p style={{ margin: 0, color: 'var(--ink-2)', maxWidth: '50ch' }}>
                                        {getRatingDescription(overall)}
                                    </p>
                                </div>

                                {performanceData.combined_performance.total_activities > 0 && (
                                    <div className="ui-stat" style={{ minWidth: 160 }}>
                                        <div style={{ fontSize: '0.85rem', color: 'var(--ink-2)' }}>Overall score</div>
                                        <div style={{ margin: '4px 0 0', fontSize: '1.35rem', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                                            {performanceData.combined_performance.overall_score.toFixed(2)} of 3.0
                                        </div>
                                        <div style={{ fontSize: '0.8rem', color: 'var(--ink-3)', marginTop: 2 }}>
                                            From {performanceData.combined_performance.total_activities} rated payments
                                        </div>
                                    </div>
                                )}
                            </div>
                        </Card>

                        {/* Detailed Performance Breakdown */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 16, margin: '16px 0' }}>
                            <Card
                                title={<span className="ui-row"><RefreshCw size={18} aria-hidden="true" />Merry-go-round contributions</span>}
                                style={{ margin: 0 }}
                            >
                                <Breakdown
                                    perf={performanceData.contribution_performance}
                                    noun="contributions"
                                    emptyIcon={RefreshCw}
                                    emptyText="No merry-go-round contributions have been rated."
                                />
                            </Card>

                            <Card
                                title={<span className="ui-row"><HandCoins size={18} aria-hidden="true" />Loan repayments</span>}
                                style={{ margin: 0 }}
                            >
                                <Breakdown
                                    perf={performanceData.loan_performance}
                                    noun="repayments"
                                    emptyIcon={HandCoins}
                                    emptyText="No loan repayments have been rated."
                                    extra={<><br />On average {performanceData.loan_performance.average_days_late?.toFixed(1)} days late</>}
                                />
                            </Card>
                        </div>

                        {/* Performance Tips */}
                        {overall !== 'excellent' && (
                            <Card title={<span className="ui-row"><Lightbulb size={18} aria-hidden="true" />How to improve this record</span>}>
                                <ul style={{ margin: 0, paddingLeft: 20, color: 'var(--ink)', lineHeight: 1.6 }}>
                                    {performanceData.contribution_performance.total_rated === 0 && (
                                        <li>Take part in merry-go-round contributions to build a payment record.</li>
                                    )}
                                    {performanceData.loan_performance.total_rated === 0 && performanceData.contribution_performance.average_rating === 'excellent' && (
                                        <li>Your contribution record is excellent, which may help when you ask for a loan.</li>
                                    )}
                                    {overall === 'poor' && (
                                        <li>Set a reminder for each due date so payments are not late.</li>
                                    )}
                                    {(overall === 'fair' || overall === 'poor') && (
                                        <li>Try to pay a few days before the due date.</li>
                                    )}
                                    <li>Paying early or on time keeps your record strong and helps when you ask for a loan.</li>
                                </ul>
                            </Card>
                        )}
                    </>
                );
            })()}
        </Page>
    );
};

export default MemberPerformance;
