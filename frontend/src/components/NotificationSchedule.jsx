import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Bell, Save } from 'lucide-react';
import { Card, Button, Alert, Field, Loading } from './ui';

const apiUrl = import.meta.env.VITE_API_URL;

const NotificationSchedule = () => {
    const [schedule, setSchedule] = useState({ day: 'any', time: '09:00', method: 'sms' });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    useEffect(() => {
        fetchSchedule();
    }, []);

    const fetchSchedule = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${apiUrl}/api/auth/members/notification-schedule`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (res.data && res.data.notificationSchedule) {
                setSchedule(res.data.notificationSchedule);
            }
        } catch (err) {
            console.error('Error fetching notification schedule:', err);
            setError('Could not load your reminder schedule. Refresh the page to try again.');
        } finally {
            setLoading(false);
        }
    };

    const saveSchedule = async (newSchedule) => {
        setSaving(true);
        setError('');
        setSuccess('');
        try {
            const token = localStorage.getItem('token');
            const res = await axios.put(`${apiUrl}/api/auth/members/notification-schedule`, { notificationSchedule: newSchedule }, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setSchedule(res.data.notificationSchedule || newSchedule);
            setSuccess('Schedule saved.');
            setTimeout(() => setSuccess(''), 3000);
        } catch (err) {
            console.error('Error saving schedule:', err);
            setError(err.response?.data?.error || 'Could not save your schedule. Please try again.');
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <Card><Loading label="Loading schedule" /></Card>;

    const radio = (value, label, disabled) => (
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: disabled ? 'var(--ink-3)' : 'var(--ink)' }}>
            <input
                type="radio"
                name="method"
                checked={schedule.method === value}
                disabled={disabled}
                onChange={() => setSchedule({ ...schedule, method: value })}
            />
            {label}
        </label>
    );

    return (
        <Card
            title={<span className="ui-row"><Bell size={18} aria-hidden="true" />Reminder schedule</span>}
            intro="When you would like to get reminders about contributions."
        >
            <Alert tone="danger">{error}</Alert>
            <Alert tone="ok">{success}</Alert>

            <Field label="Preferred day" htmlFor="ns-day">
                <select id="ns-day" className="ui-input" value={schedule.day} onChange={(e) => setSchedule({ ...schedule, day: e.target.value })}>
                    <option value="any">Any day</option>
                    <option value="monday">Monday</option>
                    <option value="tuesday">Tuesday</option>
                    <option value="wednesday">Wednesday</option>
                    <option value="thursday">Thursday</option>
                    <option value="friday">Friday</option>
                    <option value="saturday">Saturday</option>
                    <option value="sunday">Sunday</option>
                </select>
            </Field>

            <Field label="Preferred time" htmlFor="ns-time">
                <input id="ns-time" type="time" className="ui-input" value={schedule.time} onChange={(e) => setSchedule({ ...schedule, time: e.target.value })} />
            </Field>

            <fieldset className="ui-field" style={{ border: 0, padding: 0, margin: '0 0 14px' }}>
                <legend className="ui-label" style={{ marginBottom: 6, float: 'none', fontSize: '0.875rem' }}>How to send them</legend>
                <div className="ui-row" style={{ gap: 16 }}>
                    {radio('email', 'Email')}
                    {radio('sms', 'SMS (not available yet)', true)}
                    {radio('both', 'Email and SMS (not available yet)', true)}
                </div>
            </fieldset>

            <Button icon={Save} disabled={saving} onClick={() => saveSchedule(schedule)}>
                {saving ? 'Saving…' : 'Save schedule'}
            </Button>
        </Card>
    );
};

export default NotificationSchedule;
