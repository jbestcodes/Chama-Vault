import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Trophy, Medal, Info } from 'lucide-react';
import { Card, Badge, Alert, Empty, Loading } from './ui';

const apiUrl = import.meta.env.VITE_API_URL;

const GroupLeaderboard = () => {
    const [leaderboard, setLeaderboard] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        fetchLeaderboard();
    }, []);

    const fetchLeaderboard = async () => {
        try {
            const token = localStorage.getItem('token');
            const response = await axios.get(`${apiUrl}/api/leaderboard/leaderboard`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setLeaderboard(response.data.leaderboard);
        } catch (error) {
            console.error('Error fetching leaderboard:', error);
            setError('Could not load the leaderboard. Refresh the page to try again.');
        } finally {
            setLoading(false);
        }
    };

    const getRatingTone = (rating) => {
        switch (rating) {
            case 'excellent': return 'ok';
            case 'good': return 'ok';
            case 'fair': return 'warn';
            case 'poor': return 'danger';
            default: return 'neutral';
        }
    };

    const ratingLabel = (rating) => (rating ? rating.charAt(0).toUpperCase() + rating.slice(1) : 'Not rated');

    const title = <span className="ui-row"><Trophy size={18} aria-hidden="true" />Group leaderboard</span>;

    if (loading) return <Card title={title}><Loading label="Loading leaderboard" /></Card>;
    if (error) return <Card title={title}><Alert tone="danger">{error}</Alert></Card>;
    if (leaderboard.length === 0) return <Card title={title}><Empty title="No rankings yet">Rankings appear once savings are recorded.</Empty></Card>;

    return (
        <Card title={title} intro="Members ranked by total savings." style={{ margin: '20px 0' }}>
            <div className="ui-table-wrap">
                <table className="ui-table">
                    <thead>
                        <tr>
                            <th>Rank</th>
                            <th>Member</th>
                            <th className="num">Savings</th>
                            <th>Performance</th>
                        </tr>
                    </thead>
                    <tbody>
                        {leaderboard.map((member) => (
                            <tr
                                key={member.id}
                                style={member.isCurrentUser ? { background: 'var(--brand-tint)', fontWeight: 600 } : undefined}
                            >
                                <td>
                                    <span className="ui-row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                                        {member.rank <= 3 && (
                                            <Medal size={16} aria-hidden="true" style={{ color: 'var(--brand)' }} />
                                        )}
                                        {member.rank}
                                    </span>
                                </td>
                                <td>
                                    {member.name}
                                    {member.isCurrentUser && ' (you)'}
                                </td>
                                <td className="num">
                                    KSh {Number(member.totalSavings || 0).toLocaleString()}
                                </td>
                                <td>
                                    <Badge tone={getRatingTone(member.rating)}>{ratingLabel(member.rating)}</Badge>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <p className="ui-muted" style={{ margin: '12px 0 0', fontSize: '0.85rem', display: 'flex', gap: 6, alignItems: 'center' }}>
                <Info size={15} aria-hidden="true" />
                Other members' names are partly hidden for privacy. Yours is shown in full.
            </p>
        </Card>
    );
};

export default GroupLeaderboard;
