import React, { useState } from 'react';
import axios from 'axios';
import { Mail, MailCheck } from 'lucide-react';
import { Button, Alert, Field } from './ui';

const apiUrl = import.meta.env.VITE_API_URL;

const AddEmail = ({ phone, addEmailToken, onEmailVerified, onCancel }) => {
    const [step, setStep] = useState(1); // 1: Add email, 2: Verify code
    const [email, setEmail] = useState('');
    const [verificationCode, setVerificationCode] = useState('');
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    const handleAddEmail = async (e) => {
        e.preventDefault();
        setError('');
        setSuccess('');
        setIsLoading(true);

        try {
            const response = await axios.post(`${apiUrl}/api/auth/add-email`, {
                phone,
                email,
                addEmailToken
            });

            setSuccess(response.data.message);
            setStep(2); // Move to verification step
        } catch (error) {
            setError(
                error.response?.data?.error ||
                'Could not add this email. Check the address and try again.'
            );
        } finally {
            setIsLoading(false);
        }
    };

    const handleVerifyEmail = async (e) => {
        e.preventDefault();
        setError('');
        setSuccess('');
        setIsLoading(true);

        try {
            const response = await axios.post(`${apiUrl}/api/auth/verify-added-email`, {
                phone,
                email,
                verificationCode,
                addEmailToken
            });

            setSuccess(response.data.message);
            setTimeout(() => {
                onEmailVerified();
            }, 1500);
        } catch (error) {
            setError(
                error.response?.data?.error ||
                'That code did not work. Check it, or send a new code.'
            );
        } finally {
            setIsLoading(false);
        }
    };

    const handleResendCode = async () => {
        setError('');
        setSuccess('');
        setIsLoading(true);

        try {
            const response = await axios.post(`${apiUrl}/api/auth/add-email`, {
                phone,
                email,
                addEmailToken
            });

            setSuccess('A new code is on its way to your email.');
        } catch (error) {
            setError(
                error.response?.data?.error ||
                'Could not send a new code. Please try again.'
            );
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(23, 35, 30, 0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            zIndex: 1000
        }}>
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="add-email-title"
                className="ui-card"
                style={{
                    maxWidth: 440,
                    width: '100%',
                    maxHeight: '90vh',
                    overflow: 'auto',
                    padding: 28
                }}
            >
                {/* Header */}
                <div style={{ marginBottom: 20 }}>
                    <div style={{
                        width: 40, height: 40, borderRadius: '50%', background: 'var(--brand-tint)', color: 'var(--brand)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12
                    }}>
                        {step === 1 ? <Mail size={20} aria-hidden="true" /> : <MailCheck size={20} aria-hidden="true" />}
                    </div>
                    <h2 id="add-email-title" style={{ margin: '0 0 6px', color: 'var(--ink)', fontSize: '1.35rem', fontWeight: 700 }}>
                        {step === 1 ? 'Add an email to your account' : 'Check your email'}
                    </h2>
                    <p style={{ margin: 0, color: 'var(--ink-2)', fontSize: '0.925rem' }}>
                        {step === 1
                            ? 'You need an email address to continue. We use it to send you notifications about your group.'
                            : `Enter the 6-digit code we sent to ${email}.`}
                    </p>
                </div>

                <Alert tone="danger">{error}</Alert>
                <Alert tone="ok">{success}</Alert>

                {step === 1 ? (
                    /* Add Email Form */
                    <form onSubmit={handleAddEmail}>
                        <Field label="Email address" htmlFor="email">
                            <input
                                type="email"
                                id="email"
                                className="ui-input"
                                autoComplete="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="e.g. wanjiru@example.com"
                                required
                            />
                        </Field>

                        <div className="ui-row" style={{ marginTop: 20, flexWrap: 'nowrap' }}>
                            <Button variant="secondary" onClick={onCancel} style={{ flex: 1 }}>
                                Cancel
                            </Button>
                            <button
                                type="submit"
                                className="ui-btn ui-btn-primary"
                                disabled={isLoading || !email}
                                style={{ flex: 2 }}
                            >
                                {isLoading ? 'Sending…' : 'Send code'}
                            </button>
                        </div>
                    </form>
                ) : (
                    /* Verify Email Form */
                    <form onSubmit={handleVerifyEmail}>
                        <Field label="Verification code" htmlFor="verification-code">
                            <input
                                type="text"
                                id="verification-code"
                                className="ui-input"
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                value={verificationCode}
                                onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                placeholder="000000"
                                maxLength="6"
                                required
                                style={{ fontSize: '1.4rem', textAlign: 'center', letterSpacing: '0.4em', fontWeight: 700 }}
                            />
                        </Field>

                        <div className="ui-row" style={{ marginTop: 20, flexWrap: 'nowrap' }}>
                            <Button variant="secondary" onClick={() => setStep(1)} style={{ flex: 1 }}>
                                Back
                            </Button>
                            <button
                                type="submit"
                                className="ui-btn ui-btn-primary"
                                disabled={isLoading || verificationCode.length !== 6}
                                style={{ flex: 2 }}
                            >
                                {isLoading ? 'Checking…' : 'Verify email'}
                            </button>
                        </div>

                        <div style={{ textAlign: 'center', marginTop: 12 }}>
                            <Button variant="ghost" size="sm" onClick={handleResendCode} disabled={isLoading}>
                                Send a new code
                            </Button>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
};

export default AddEmail;
