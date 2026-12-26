import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Alert } from '../components/ui';

const apiUrl = import.meta.env.VITE_API_URL;

function ResetPassword() {
    const [searchParams] = useSearchParams();
    const token = searchParams.get('token');

    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [saving, setSaving] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setMessage('');

        if (newPassword !== confirmPassword) {
            setError('The two passwords do not match. Type the same password in both boxes.');
            return;
        }
        setSaving(true);
        try {
            const response = await fetch(`${apiUrl}/api/auth/reset-password/${token}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ newPassword }),
            });
            const data = await response.json();

            if (response.ok) {
                setMessage(data.message || 'Your password has been changed. You can now log in with it.');
            } else {
                setError(data.error || data.message || 'We could not change your password. The link may have expired; request a new one.');
            }
        } catch (err) {
            setError('We could not reach the server. Check your connection and try again.');
            console.error('Error resetting password:', err);
        } finally {
            setSaving(false);
        }
    };

    return (
        <main className="ui-page" style={{ maxWidth: 472 }}>
            <section className="ui-card" style={{ marginTop: 24 }}>
                <h1 style={{ fontSize: '1.5rem', fontWeight: 700, margin: '0 0 6px' }}>Choose a new password</h1>
                <p style={{ color: 'var(--ink-2)', margin: '0 0 20px' }}>
                    Type your new password twice so we know it is right.
                </p>
                {!token && (
                    <Alert tone="warn">
                        This page needs the link from your reset email. <Link to="/request-password-reset">Request a new link</Link>.
                    </Alert>
                )}
                <Alert tone="ok">
                    {message && (<>{message} <Link to="/login">Log in</Link></>)}
                </Alert>
                <Alert tone="danger">{error}</Alert>
                <form onSubmit={handleSubmit}>
                    <div className="ui-field">
                        <label htmlFor="new-password">New password</label>
                        <input
                            id="new-password"
                            className="ui-input"
                            type="password"
                            autoComplete="new-password"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            required
                        />
                    </div>
                    <div className="ui-field">
                        <label htmlFor="confirm-password">Confirm new password</label>
                        <input
                            id="confirm-password"
                            className="ui-input"
                            type="password"
                            autoComplete="new-password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            required
                        />
                    </div>
                    <button type="submit" className="ui-btn ui-btn-primary" style={{ width: '100%' }} disabled={saving}>
                        {saving ? 'Saving...' : 'Save new password'}
                    </button>
                </form>
            </section>
        </main>
    );
}

export default ResetPassword;
