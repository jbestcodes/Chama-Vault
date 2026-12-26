import React, { useState, useEffect } from 'react';
import { Settings, Landmark, HandCoins, CalendarDays, Save } from 'lucide-react';
import { Card, Field, Alert } from './ui';

const SAVED_MESSAGE = 'Settings saved.';

const GroupSettings = () => {
    const [settings, setSettings] = useState({
        interest_rate: 5.0,
        interest_type: 'once',
        minimum_loan_savings: 500.00,
        loan_guarantors_required: 0,
        contribution_settings: {
            amount: 1000,
            frequency: 'monthly',
            due_day: 1,
            reminder_days_before: 1,
            penalty_amount: 0,
            grace_period_days: 0,
            auto_reminders: true
        }
    });
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');
    const [, setGroupId] = useState(null);
    const [settingsSaved, setSettingsSaved] = useState(false);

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
            setGroupId(userGroupId);
            fetchGroupSettings(userGroupId);
        } else {
            setMessage('Could not find your group. Please log out and log in again.');
        }
    }, []);

    const fetchGroupSettings = async () => {
        try {
            const token = localStorage.getItem('token');
            // Backend doesn't need group ID in URL - it gets it from the JWT token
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
                console.error('Error fetching settings:', errorData);
                setMessage(`${errorData.error || 'Could not load the settings.'}`);
            }
        } catch (error) {
            console.error('Error fetching settings:', error);
            setMessage('Could not load the settings. Refresh the page to try again.');
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        setLoading(true);
        setMessage('');

        try {
            const token = localStorage.getItem('token');
            // Backend doesn't need group ID in URL - it gets it from the JWT token
            const response = await fetch(`${import.meta.env.VITE_API_URL}/api/groups/settings`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(settings)
            });

            if (response.ok) {
                const data = await response.json();
                setMessage(SAVED_MESSAGE);
                setSettingsSaved(true);
                // Update local settings with confirmed values
                if (data.interest_rate !== undefined) {
                    setSettings(prev => ({ ...prev, interest_rate: data.interest_rate }));
                }
                if (data.minimum_loan_savings !== undefined) {
                    setSettings(prev => ({ ...prev, minimum_loan_savings: data.minimum_loan_savings }));
                }
                setTimeout(() => setMessage(''), 3000);
            } else {
                const error = await response.json();
                setMessage(error.error || 'Could not save the settings. Please try again.');
            }
        } catch (error) {
            console.error('Error updating settings:', error);
            setMessage('Could not save the settings. Check your connection and try again.');
        } finally {
            setLoading(false);
        }
    };

    const grid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0 16px' };
    const setContribution = (patch) => setSettings({
        ...settings,
        contribution_settings: { ...settings.contribution_settings, ...patch }
    });
    const isSaved = message === SAVED_MESSAGE;

    return (
        <Card
            title={<span className="ui-row"><Settings size={18} aria-hidden="true" />Group money settings</span>}
            intro="Where members pay, loan rules and the contribution schedule."
            style={{ marginBottom: 20 }}
        >
            <form onSubmit={handleSubmit}>
                <h3 className="ui-label" style={{ fontSize: '0.95rem', margin: '0 0 10px', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Landmark size={16} aria-hidden="true" />Group account
                </h3>
                <div style={grid}>
                    <Field label="Account type" htmlFor="gs-account-type">
                        <select
                            id="gs-account-type"
                            className="ui-input"
                            value={settings.account_type || ''}
                            onChange={e => setSettings({...settings, account_type: e.target.value})}
                        >
                            <option value="">Choose a type</option>
                            <option value="paybill">Paybill</option>
                            <option value="account">Account number</option>
                            <option value="mpesa">M-Pesa number</option>
                            <option value="airtel">Airtel Money number</option>
                        </select>
                    </Field>

                    <Field label="Account, paybill or phone number" htmlFor="gs-account-number">
                        <input
                            id="gs-account-number"
                            type="text"
                            className="ui-input"
                            value={settings.account_number || ''}
                            onChange={e => setSettings({...settings, account_number: e.target.value})}
                            placeholder="e.g. 522522"
                        />
                    </Field>
                </div>

                <h3 className="ui-label" style={{ fontSize: '0.95rem', margin: '10px 0 10px', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <HandCoins size={16} aria-hidden="true" />Loans
                </h3>
                <div style={grid}>
                    <Field
                        label="How interest is charged"
                        htmlFor="gs-interest-type"
                        hint={settings.interest_type === 'monthly'
                            ? 'Example: KSh 10,000 at 2% over 3 months = KSh 10,600'
                            : 'Example: KSh 10,000 at 2% = KSh 10,200, however long it takes'}
                    >
                        <select
                            id="gs-interest-type"
                            className="ui-input"
                            value={settings.interest_type || 'once'}
                            onChange={(e) => setSettings({ ...settings, interest_type: e.target.value })}
                        >
                            <option value="once">Once, on the amount borrowed</option>
                            <option value="monthly">Every month of the loan</option>
                        </select>
                    </Field>

                    <Field label={settings.interest_type === 'monthly' ? 'Loan interest (% per month)' : 'Loan interest (%)'} htmlFor="gs-interest">
                        <input
                            id="gs-interest"
                            type="number"
                            className="ui-input"
                            step="0.1"
                            min="0"
                            max="100"
                            value={settings.interest_rate}
                            onChange={(e) => setSettings({...settings, interest_rate: parseFloat(e.target.value)})}
                        />
                    </Field>

                    <Field label="Savings needed to borrow (KSh)" htmlFor="gs-min-savings">
                        <input
                            id="gs-min-savings"
                            type="number"
                            className="ui-input"
                            min="0"
                            step="50"
                            value={settings.minimum_loan_savings}
                            onChange={(e) => setSettings({...settings, minimum_loan_savings: parseFloat(e.target.value)})}
                        />
                    </Field>

                    <Field
                        label="Guarantors needed per loan"
                        htmlFor="guarantors-required"
                        hint="Each guarantor must accept, and their share is held from their savings until the loan is repaid."
                    >
                        <select
                            id="guarantors-required"
                            className="ui-input"
                            value={settings.loan_guarantors_required ?? 0}
                            onChange={(e) => setSettings({ ...settings, loan_guarantors_required: Number(e.target.value) })}
                        >
                            <option value={0}>None</option>
                            <option value={1}>1 guarantor</option>
                            <option value={2}>2 guarantors</option>
                            <option value={3}>3 guarantors</option>
                        </select>
                    </Field>
                </div>

                <h3 className="ui-label" style={{ fontSize: '0.95rem', margin: '10px 0 10px', paddingTop: 16, borderTop: '1px solid var(--line)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <CalendarDays size={16} aria-hidden="true" />Contribution schedule
                </h3>
                <div style={grid}>
                    <Field label="Contribution amount (KSh, optional)" htmlFor="gs-amount">
                        <input
                            id="gs-amount"
                            type="number"
                            className="ui-input"
                            min="0"
                            step="50"
                            placeholder="e.g. 1000"
                            value={settings.contribution_settings?.amount || ''}
                            onChange={(e) => setContribution({ amount: e.target.value ? parseFloat(e.target.value) : undefined })}
                        />
                    </Field>

                    <Field label="How often" htmlFor="gs-frequency">
                        <select
                            id="gs-frequency"
                            className="ui-input"
                            value={settings.contribution_settings?.frequency || 'monthly'}
                            onChange={(e) => setContribution({
                                frequency: e.target.value,
                                due_day: e.target.value === 'monthly' ? 1 : 1 // Reset to default
                            })}
                        >
                            <option value="weekly">Weekly</option>
                            <option value="monthly">Monthly</option>
                        </select>
                    </Field>

                    <Field
                        label={settings.contribution_settings?.frequency === 'weekly' ? 'Day of the week' : 'Day of the month'}
                        htmlFor="gs-due-day"
                    >
                        <select
                            id="gs-due-day"
                            className="ui-input"
                            value={settings.contribution_settings?.due_day || 1}
                            onChange={(e) => setContribution({ due_day: parseInt(e.target.value) })}
                        >
                            {settings.contribution_settings?.frequency === 'weekly' ? (
                                <>
                                    <option value={1}>Monday</option>
                                    <option value={2}>Tuesday</option>
                                    <option value={3}>Wednesday</option>
                                    <option value={4}>Thursday</option>
                                    <option value={5}>Friday</option>
                                    <option value={6}>Saturday</option>
                                    <option value={7}>Sunday</option>
                                </>
                            ) : (
                                Array.from({ length: 31 }, (_, i) => i + 1).map(day => (
                                    <option key={day} value={day}>{day}</option>
                                ))
                            )}
                        </select>
                    </Field>

                    <Field label="Remind this many days before" htmlFor="gs-remind">
                        <input
                            id="gs-remind"
                            type="number"
                            className="ui-input"
                            min="0"
                            max="7"
                            value={settings.contribution_settings?.reminder_days_before || 1}
                            onChange={(e) => setContribution({ reminder_days_before: parseInt(e.target.value) })}
                        />
                    </Field>

                    <Field label="Late payment penalty (KSh)" htmlFor="gs-penalty">
                        <input
                            id="gs-penalty"
                            type="number"
                            className="ui-input"
                            min="0"
                            step="10"
                            value={settings.contribution_settings?.penalty_amount || 0}
                            onChange={(e) => setContribution({ penalty_amount: parseFloat(e.target.value) })}
                        />
                    </Field>

                    <Field label="Grace period (days)" htmlFor="gs-grace">
                        <input
                            id="gs-grace"
                            type="number"
                            className="ui-input"
                            min="0"
                            max="30"
                            value={settings.contribution_settings?.grace_period_days || 0}
                            onChange={(e) => setContribution({ grace_period_days: parseInt(e.target.value) })}
                        />
                    </Field>
                </div>

                <p className="ui-muted" style={{ fontSize: '0.875rem', margin: '4px 0 16px' }}>
                    Members need KSh {settings.minimum_loan_savings?.toLocaleString() || '0'} in savings to borrow, at {settings.interest_rate ?? 5}% interest {settings.interest_type === 'monthly' ? 'per month' : 'charged once'}.
                </p>

                {message && <Alert tone={isSaved ? 'ok' : 'danger'}>{message}</Alert>}

                <button type="submit" className="ui-btn ui-btn-primary" disabled={loading}>
                    <Save size={17} aria-hidden="true" />
                    {loading ? 'Saving…' : (settingsSaved ? 'Save changes' : 'Save settings')}
                </button>
            </form>
        </Card>
    );
};

export default GroupSettings;
