import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '../components/ui';

const apiUrl = import.meta.env.VITE_API_URL;

function RequestPasswordReset() {
    const [email, setEmail] = useState('');
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [sending, setSending] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setMessage('');
        setSending(true);

        try {
            const response = await fetch(`${apiUrl}/api/auth/request-password-reset`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ email }),
            });
            const data = await response.json();

            if (response.ok) {
                setMessage(data.message || 'If that email belongs to an account, a reset link is on its way. Check your inbox and spam folder.');
            } else {
                setError(data.error || data.message || 'We could not send the reset link. Check the email address and try again.');
            }
        } catch (err) {
            setError('We could not reach the server. Check your connection and try again.');
            console.error('Error requesting password reset:', err);
        } finally {
            setSending(false);
        }
    };

    return (
        <main className="ui-page" style={{ maxWidth: 472 }}>
            <section className="ui-card" style={{ marginTop: 24 }}>
                <h1 style={{ fontSize: '1.5rem', fontWeight: 700, margin: '0 0 6px' }}>Reset your password</h1>
                <p style={{ color: 'var(--ink-2)', margin: '0 0 20px' }}>
                    Enter the email you signed up with. We will email you a link to choose a new password.
                </p>
                <Alert tone="ok">{message}</Alert>
                <Alert tone="danger">{error}</Alert>
                <form onSubmit={handleSubmit}>
                    <div className="ui-field">
                        <label htmlFor="reset-email">Email</label>
                        <input
                            id="reset-email"
                            className="ui-input"
                            type="email"
                            autoComplete="email"
                            placeholder="name@example.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                        />
                    </div>
                    <button type="submit" className="ui-btn ui-btn-primary" style={{ width: '100%' }} disabled={sending}>
                        {sending ? 'Sending link...' : 'Send reset link'}
                    </button>
                </form>
                <p style={{ margin: '16px 0 0', textAlign: 'center', fontSize: '0.95rem' }}>
                    <Link to="/login">Back to log in</Link>
                </p>
            </section>
        </main>
    );
}

export default RequestPasswordReset;
