import React, { useState, useEffect } from 'react';
import { ClipboardList, Info } from 'lucide-react';
import { Card, Alert, Loading } from './ui';

const GroupSettingsView = () => {
    const [settings, setSettings] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        // Get group_id from localStorage or member object
        let userGroupId = localStorage.getItem('group_id');

        // Fallback: try to get from member object
        if (!userGroupId) {
            const memberData = localStorage.getItem('member');
            if (memberData) {
                try {
                    const member = JSON.parse(memberData);
                    userGroupId = member.group_id;
                } catch (e) {
                    console.error('Error parsing member data:', e);
                }
            }
        }

        if (userGroupId) {
            fetchGroupSettings(userGroupId);
        } else {
            setError('Could not find your group. Please log out and log in again.');
            setLoading(false);
        }
    }, []);

    const fetchGroupSettings = async () => {
        try {
            const token = localStorage.getItem('token');
            const response = await fetch(`${import.meta.env.VITE_API_URL}/api/groups/settings`, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (response.ok) {
                const data = await response.json();
                setSettings(data);
            } else {
                const errorData = await response.json();
                setError(errorData.error || 'Could not load the group rules.');
            }
        } catch (error) {
            console.error('Error fetching settings:', error);
            setError('Could not load the group rules. Refresh the page to try again.');
        } finally {
            setLoading(false);
        }
    };

    const title = <span className="ui-row"><ClipboardList size={18} aria-hidden="true" />Group rules</span>;

    if (loading) {
        return <Card title={title} style={{ marginBottom: 20 }}><Loading label="Loading group rules" /></Card>;
    }

    if (error) {
        return <Card title={title} style={{ marginBottom: 20 }}><Alert tone="danger">{error}</Alert></Card>;
    }

    if (!settings) {
        return null;
    }

    const cs = settings.contribution_settings;
    const accountTypeLabel = { paybill: 'Paybill', account: 'Account number', mpesa: 'M-Pesa number', airtel: 'Airtel Money number' };
    const guarantors = Number(settings.loan_guarantors_required || 0);

    const Item = ({ label, children }) => (
        <div className="ui-stat">
            <dt>{label}</dt>
            <dd style={{ fontSize: '1.05rem' }}>{children}</dd>
        </div>
    );

    return (
        <Card title={title} intro="How your group handles payments, loans and contributions." style={{ marginBottom: 20 }}>
            <dl className="ui-stat-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', margin: 0 }}>
                <Item label="Account type">
                    {settings.account_type
                        ? (accountTypeLabel[settings.account_type] || settings.account_type.charAt(0).toUpperCase() + settings.account_type.slice(1))
                        : 'Not set'}
                </Item>
                <Item label="Account number">{settings.account_number || 'Not set'}</Item>
                <Item label="Loan interest">{settings.interest_rate ?? 5}%, {settings.interest_type === 'monthly' ? 'per month' : 'charged once'}</Item>
                <Item label="Savings needed to borrow">KSh {settings.minimum_loan_savings?.toLocaleString() || '500'}</Item>
                <Item label="Guarantors per loan">{guarantors === 0 ? 'None' : guarantors}</Item>

                {cs && (
                    <>
                        {cs.amount && (
                            <Item label="Contribution amount">KSh {cs.amount.toLocaleString()}</Item>
                        )}

                        <Item label="Contribution schedule">
                            {cs.frequency === 'weekly' ? 'Weekly' : 'Monthly'} on{' '}
                            {cs.frequency === 'weekly'
                                ? ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][cs.due_day - 1]
                                : `day ${cs.due_day}`
                            }
                        </Item>

                        {cs.penalty_amount > 0 && (
                            <Item label="Late payment penalty">KSh {cs.penalty_amount.toLocaleString()}</Item>
                        )}

                        {cs.grace_period_days > 0 && (
                            <Item label="Grace period">
                                {cs.grace_period_days} day{cs.grace_period_days !== 1 ? 's' : ''}
                            </Item>
                        )}
                    </>
                )}
            </dl>

            <p style={{ margin: '16px 0 0', fontSize: '0.9rem', color: 'var(--ink-2)', display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                <Info size={16} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2, color: 'var(--ink-3)' }} />
                <span>
                    To borrow, you need at least KSh {settings.minimum_loan_savings?.toLocaleString() || '500'} in savings.
                    Interest is {settings.interest_rate ?? 5}%, {settings.interest_type === 'monthly' ? 'charged for every month of the loan' : 'charged once on the loan'}.
                    {guarantors > 0 && ` Each loan needs ${guarantors} guarantor${guarantors > 1 ? 's' : ''} to accept.`}
                </span>
            </p>
        </Card>
    );
};

export default GroupSettingsView;
