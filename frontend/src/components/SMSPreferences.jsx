import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { MessageSquare, Info } from 'lucide-react';
import { Card, Alert, Loading } from './ui';

const apiUrl = import.meta.env.VITE_API_URL;

const SMSPreferences = () => {
    const [preferences, setPreferences] = useState({
        contribution_reminders: true,
        loan_updates: true,
        repayment_reminders: true,
        group_updates: true,
        account_updates: true
    });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    useEffect(() => {
        fetchPreferences();
    }, []);

    const fetchPreferences = async () => {
        try {
            const token = localStorage.getItem('token');
            const response = await axios.get(`${apiUrl}/api/auth/members/sms-preferences`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setPreferences(response.data.smsPreferences || preferences);
        } catch (error) {
            console.error('Error fetching SMS preferences:', error);
            setError('Could not load your SMS choices. Refresh the page to try again.');
        } finally {
            setLoading(false);
        }
    };

    const updatePreferences = async (newPreferences) => {
        setSaving(true);
        setError('');
        setSuccess('');
        
        try {
            const token = localStorage.getItem('token');
            await axios.put(`${apiUrl}/api/auth/members/sms-preferences`, {
                smsPreferences: newPreferences
            }, {
                headers: { Authorization: `Bearer ${token}` }
            });
            
            setPreferences(newPreferences);
            setSuccess('Your choices are saved.');
            
            // Clear success message after 3 seconds
            setTimeout(() => setSuccess(''), 3000);
        } catch (error) {
            console.error('Error updating SMS preferences:', error);
            setError(error.response?.data?.error || 'Could not save your choices. Please try again.');
        } finally {
            setSaving(false);
        }
    };

    const handlePreferenceChange = (key) => {
        const newPreferences = {
            ...preferences,
            [key]: !preferences[key]
        };
        updatePreferences(newPreferences);
    };

    const title = <span className="ui-row"><MessageSquare size={18} aria-hidden="true" />SMS messages</span>;
    const notice = (
        <div className="ui-alert ui-alert-warn">
            <Info size={18} aria-hidden="true" />
            <div>
                <strong>SMS is not available yet.</strong> No text messages are sent for now. You can still choose what
                you would like to get by SMS once it is switched on. Until then, notifications reach you by email and in the app.
            </div>
        </div>
    );

    if (loading) {
        return (
            <Card title={title}>
                {notice}
                <Loading label="Loading your SMS choices" />
            </Card>
        );
    }

    const preferenceOptions = [
        {
            key: 'contribution_reminders',
            label: 'Contribution reminders',
            description: 'Before a contribution is due'
        },
        {
            key: 'loan_updates',
            label: 'Loan updates',
            description: 'When a loan is approved or declined'
        },
        {
            key: 'repayment_reminders',
            label: 'Repayment reminders',
            description: 'Before a loan repayment is due'
        },
        {
            key: 'group_updates',
            label: 'Group updates',
            description: 'General announcements from your group'
        },
        {
            key: 'account_updates',
            label: 'Account updates',
            description: 'Changes to your account and security'
        }
    ];

    return (
        <Card title={title} intro="Choose what you would like to get by SMS once it is available.">
            {notice}

            <Alert tone="danger">{error}</Alert>
            <Alert tone="ok">{success}</Alert>

            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }}>
                {preferenceOptions.map(option => (
                    <li key={option.key}>
                        <label
                            htmlFor={`pref-${option.key}`}
                            style={{
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: 12,
                                padding: '12px 14px',
                                border: '1px solid var(--line)',
                                borderRadius: 'var(--radius-sm)',
                                cursor: saving ? 'not-allowed' : 'pointer',
                                background: 'var(--panel)'
                            }}
                        >
                            <input
                                type="checkbox"
                                checked={!!preferences[option.key]}
                                onChange={() => handlePreferenceChange(option.key)}
                                disabled={saving}
                                id={`pref-${option.key}`}
                                style={{ width: 18, height: 18, marginTop: 2, accentColor: 'var(--brand)', flexShrink: 0 }}
                            />
                            <span>
                                <span style={{ display: 'block', fontWeight: 600, color: 'var(--ink)' }}>{option.label}</span>
                                <span style={{ display: 'block', fontSize: '0.875rem', color: 'var(--ink-3)' }}>{option.description}</span>
                            </span>
                        </label>
                    </li>
                ))}
            </ul>

            {saving && (
                <p role="status" className="ui-muted" style={{ margin: '10px 0 0', fontSize: '0.875rem' }}>
                    Saving your choices…
                </p>
            )}
        </Card>
    );
};

export default SMSPreferences;
