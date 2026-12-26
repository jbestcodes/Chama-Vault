import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import AddEmail from '../components/AddEmail';
import useSEO from '../hooks/useSEO';
import { Eye, EyeOff, MailCheck, ArrowLeft, RefreshCw } from 'lucide-react';
import { Alert } from '../components/ui';

const apiUrl = import.meta.env.VITE_API_URL;

const Login = () => {
    const [emailOrPhone, setEmailOrPhone] = useState('');
    const [password, setPassword] = useState('');
    const [otp, setOtp] = useState('');
    const [verificationCode, setVerificationCode] = useState('');
    const [showVerificationModal, setShowVerificationModal] = useState(false);
    const [showAddEmailModal, setShowAddEmailModal] = useState(false);
    const [userPhone, setUserPhone] = useState('');
    const [addEmailToken, setAddEmailToken] = useState('');
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [step, setStep] = useState(1); // 1: credentials, 2: OTP verification or email verification
    const [memberId, setMemberId] = useState('');
    const navigate = useNavigate();
    const location = useLocation();

    // SEO optimization for login page
    useSEO({
        title: "Log in - Jaza Nyumba",
        description: "Log in to Jaza Nyumba to see your chama savings, loans and merry-go-round.",
        keywords: "login, Chama login, group savings login, secure login, two-factor authentication, account access",
        url: "https://jazanyumba.vercel.app/login",
        type: "website"
    });

    // Show auto-logout message if redirected from auto-logout
    useEffect(() => {
        if (location.state?.message) {
            setError(location.state.message);
            // Clear the message after showing it
            window.history.replaceState({}, document.title);
        }
    }, [location]);

    const handleLogin = async (e) => {
        e.preventDefault();
        setError('');
        setSuccess('');
        setIsLoading(true);
        
        try {
            // Try email/phone login first
            const response = await axios.post(`${apiUrl}/api/auth/login`, {
                emailOrPhone,
                password
            });
            
            // Check if OTP is required
            if (response.data.requiresOTP) {
                setMemberId(response.data.memberId);
                setStep(2); // Move to OTP verification step
                setSuccess(response.data.message || 'Check your email for your login code.');
                setIsLoading(false);
                return;
            }
            
            // Direct login successful (shouldn't happen now, but keep for backwards compatibility)
            if (response.data.token) {
                const memberData = response.data.member;
                
                localStorage.setItem('token', response.data.token);
                localStorage.setItem('role', memberData.is_admin ? 'admin' : (memberData.role || 'member').toLowerCase());
                localStorage.setItem('full_name', memberData.full_name);
                localStorage.setItem('memberId', memberData._id || memberData.id);
                localStorage.setItem('member', JSON.stringify(memberData));
                
                // Store group information
                if (memberData.group_id) {
                    localStorage.setItem('group_id', memberData.group_id);
                }
                if (memberData.group_name) {
                    localStorage.setItem('group_name', memberData.group_name);
                }
                if (memberData.email) {
                    localStorage.setItem('email', memberData.email);
                }
                
                setSuccess('Logged in. Opening your dashboard...');
                setTimeout(() => {
                    navigate('/dashboard');
                }, 500);
            }
        } catch (error) {
            if (error.response?.data?.needsEmail) {
                // User needs to add email
                setUserPhone(error.response.data.phone);
                setAddEmailToken(error.response.data.addEmailToken || '');
                setShowAddEmailModal(true);
                setError('');
            } else if (error.response?.data?.emailVerified === false) {
                // Email not verified
                setError(
                    <div>
                        {error.response.data.error}
                        <br />
                        <span style={{ fontSize: '0.875rem' }}>Check your email for the verification code.</span>
                    </div>
                );
            } else {
                setError(
                    error.response?.data?.error ||
                    error.response?.data?.message ||
                    'We could not log you in. Check your email or phone and password, then try again.'
                );
            }
        } finally {
            setIsLoading(false);
        }
    };

    const handleOTPVerification = async (e) => {
        e.preventDefault();
        setError('');
        setIsLoading(true);
        
        try {
            // Try email OTP verification first (new system)
            const response = await axios.post(`${apiUrl}/api/auth/verify-login-otp`, {
                memberId,
                otp
            });
            
            if (response.data.token) {
                const memberData = response.data.member;
                
                localStorage.setItem('token', response.data.token);
                localStorage.setItem('role', memberData.is_admin ? 'admin' : (memberData.role || 'member').toLowerCase());
                localStorage.setItem('full_name', memberData.full_name);
                localStorage.setItem('memberId', memberData._id || memberData.id);
                localStorage.setItem('member', JSON.stringify(memberData));
                
                // Store group information
                if (memberData.group_id) {
                    localStorage.setItem('group_id', memberData.group_id);
                }
                if (memberData.group_name) {
                    localStorage.setItem('group_name', memberData.group_name);
                }
                if (memberData.email) {
                    localStorage.setItem('email', memberData.email);
                }

                // Check AI trial status if available
                if (response.data.trialInfo) {
                    localStorage.setItem('aiTrialInfo', JSON.stringify(response.data.trialInfo));
                }

                setSuccess('Logged in. Opening your dashboard...');
                setTimeout(() => {
                    navigate('/dashboard');
                }, 500);
            }
        } catch (error) {
            setError(
                error.response?.data?.error ||
                error.response?.data?.message ||
                'That code did not work. Check it, or send a new code.'
            );
        } finally {
            setIsLoading(false);
        }
    };

    const resendOTP = async () => {
        setError('');
        setSuccess('');
        setIsLoading(true);
        
        try {
            const response = await axios.post(`${apiUrl}/api/auth/resend-login-otp`, {
                memberId
            });
            
            setSuccess(response.data.message || 'We sent a new code to your email.');
        } catch (error) {
            setError(
                error.response?.data?.error ||
                'We could not send a new code. Try again in a minute.'
            );
        } finally {
            setIsLoading(false);
        }
    };

    const resendEmailVerification = async () => {
        setError('');
        setIsLoading(true);
        
        try {
            const response = await axios.post(`${apiUrl}/api/auth/resend-verification`, {
                email: emailOrPhone
            });
            setSuccess(response.data.message || 'Verification code sent to your email');
            setShowVerificationModal(true);
        } catch (error) {
            setError(
                error.response?.data?.error ||
                'We could not send the verification email. Check the email address and try again.'
            );
        } finally {
            setIsLoading(false);
        }
    };

    const submitVerificationCode = async () => {
        if (!verificationCode || verificationCode.length !== 6) {
            setError('Enter the 6-digit code from your email.');
            return;
        }

        setError('');
        setIsLoading(true);
        
        try {
            const response = await axios.post(`${apiUrl}/api/auth/verify-email`, {
                email: emailOrPhone,
                verificationCode: verificationCode
            });
            
            setSuccess('Your email is verified. You can now log in.');
            setShowVerificationModal(false);
            setVerificationCode('');
        } catch (error) {
            setError(
                error.response?.data?.error ||
                'That code did not work. Check it and try again.'
            );
        } finally {
            setIsLoading(false);
        }
    };

    const togglePasswordVisibility = () => {
        setShowPassword(!showPassword);
    };

    const handleEmailVerified = () => {
        setShowAddEmailModal(false);
        setSuccess('Your email is verified. Log in again to continue.');
        setPassword(''); // Clear password for security
    };

    const handleCancelAddEmail = () => {
        setShowAddEmailModal(false);
        setError('You need to add an email to your account to log in.');
    };

    // Errors that mean the account still needs its email verified (error can be a string or a small JSX block)
    const needsVerification = typeof error === 'string' && (
        error.includes('verify your email') ||
        error.includes('email first') ||
        error.includes('Please verify your email') ||
        error.includes('pending admin approval') ||
        error.includes('membership is pending')
    );

    return (
        <main className="ui-page" style={{ maxWidth: 472 }}>
            <section className="ui-card" style={{ marginTop: 24 }}>
                <h1 style={{ fontSize: '1.5rem', fontWeight: 700, margin: '0 0 6px' }}>
                    {step === 1 ? 'Log in' : 'Enter your login code'}
                </h1>
                <p style={{ color: 'var(--ink-2)', margin: '0 0 20px' }}>
                    {step === 1
                        ? 'Log in to your Jaza Nyumba account. We will email you a 6-digit code to finish.'
                        : 'We sent a 6-digit code to your email. It may take a minute to arrive.'}
                </p>

                {error && (
                    <Alert tone="danger">
                        {error}
                        {needsVerification && (
                            <div style={{ marginTop: 10 }}>
                                <button
                                    type="button"
                                    className="ui-btn ui-btn-secondary ui-btn-sm"
                                    onClick={resendEmailVerification}
                                    disabled={isLoading}
                                >
                                    <MailCheck size={15} aria-hidden="true" />
                                    Resend verification email
                                </button>
                            </div>
                        )}
                    </Alert>
                )}
                <Alert tone="ok">{success}</Alert>

                {step === 1 ? (
                    <form onSubmit={handleLogin}>
                        <div className="ui-field">
                            <label htmlFor="emailOrPhone">Email or phone number</label>
                            <input
                                type="text"
                                id="emailOrPhone"
                                className="ui-input"
                                autoComplete="username"
                                value={emailOrPhone}
                                onChange={(e) => setEmailOrPhone(e.target.value)}
                                placeholder="name@example.com or 0712345678"
                                required
                            />
                        </div>

                        <div className="ui-field">
                            <label htmlFor="password">Password</label>
                            <div style={{ position: 'relative' }}>
                                <input
                                    type={showPassword ? 'text' : 'password'}
                                    id="password"
                                    className="ui-input"
                                    autoComplete="current-password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    required
                                    style={{ paddingRight: 48 }}
                                />
                                <button
                                    type="button"
                                    className="ui-btn ui-btn-ghost ui-btn-sm"
                                    onClick={togglePasswordVisibility}
                                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                                    aria-pressed={showPassword}
                                    style={{ position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)', padding: '0 8px', color: 'var(--ink-2)' }}
                                >
                                    {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                                </button>
                            </div>
                        </div>

                        <button type="submit" className="ui-btn ui-btn-primary" disabled={isLoading} style={{ width: '100%', marginTop: 4 }}>
                            {isLoading ? 'Sending code...' : 'Send login code'}
                        </button>

                        <p style={{ textAlign: 'center', margin: '16px 0 0', fontSize: '0.95rem' }}>
                            <Link to="/request-password-reset">Forgot your password?</Link>
                        </p>
                    </form>
                ) : (
                    <form onSubmit={handleOTPVerification}>
                        <div className="ui-field">
                            <label htmlFor="otp">Login code</label>
                            <input
                                type="text"
                                id="otp"
                                className="ui-input"
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                value={otp}
                                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                placeholder="123456"
                                maxLength="6"
                                required
                                style={{ fontSize: '1.25rem', letterSpacing: '0.3em', textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}
                            />
                        </div>

                        <button type="submit" className="ui-btn ui-btn-primary" disabled={isLoading} style={{ width: '100%', marginTop: 4 }}>
                            {isLoading ? 'Checking code...' : 'Log in'}
                        </button>

                        <div className="ui-row" style={{ justifyContent: 'space-between', marginTop: 12 }}>
                            <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" onClick={() => setStep(1)}>
                                <ArrowLeft size={15} aria-hidden="true" />
                                Back
                            </button>
                            <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" onClick={resendOTP} disabled={isLoading}>
                                <RefreshCw size={15} aria-hidden="true" />
                                Send a new code
                            </button>
                        </div>
                    </form>
                )}

                <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--line)' }}>
                    <p style={{ margin: '0 0 8px', fontSize: '0.9rem', color: 'var(--ink-2)' }}>
                        Never got your verification email? Enter your email above, then:
                    </p>
                    <button
                        type="button"
                        className="ui-btn ui-btn-secondary ui-btn-sm"
                        onClick={resendEmailVerification}
                        disabled={isLoading || !emailOrPhone}
                    >
                        <MailCheck size={15} aria-hidden="true" />
                        Resend verification email
                    </button>
                </div>

                <p style={{ margin: '20px 0 0', textAlign: 'center', fontSize: '0.95rem', color: 'var(--ink-2)' }}>
                    New to Jaza Nyumba? <Link to="/register">Create an account</Link>
                </p>
            </section>

            {/* Verification Code Modal */}
            {showVerificationModal && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="verify-email-title"
                    style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'rgba(23, 35, 30, 0.5)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 16,
                        zIndex: 1000
                    }}
                >
                    <div className="ui-card" style={{ maxWidth: 420, width: '100%', maxHeight: '90vh', overflow: 'auto' }}>
                        <h2 id="verify-email-title" style={{ fontSize: '1.25rem', fontWeight: 700, margin: '0 0 6px' }}>
                            Verify your email
                        </h2>
                        <p style={{ color: 'var(--ink-2)', margin: '0 0 16px' }}>
                            Enter the 6-digit code we sent to your email.
                        </p>

                        <Alert tone="danger">{error}</Alert>
                        <Alert tone="ok">{success}</Alert>

                        <div className="ui-field">
                            <label htmlFor="email-verification-code">Verification code</label>
                            <input
                                id="email-verification-code"
                                type="text"
                                className="ui-input"
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                value={verificationCode}
                                onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                placeholder="123456"
                                maxLength="6"
                                style={{ fontSize: '1.25rem', letterSpacing: '0.3em', textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}
                            />
                        </div>

                        <div className="ui-row" style={{ justifyContent: 'flex-end' }}>
                            <button
                                type="button"
                                className="ui-btn ui-btn-secondary"
                                onClick={() => {
                                    setShowVerificationModal(false);
                                    setVerificationCode('');
                                    setError('');
                                }}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                className="ui-btn ui-btn-primary"
                                onClick={submitVerificationCode}
                                disabled={isLoading || verificationCode.length !== 6}
                            >
                                {isLoading ? 'Verifying...' : 'Verify email'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Add Email Modal */}
            {showAddEmailModal && (
                <AddEmail
                    phone={userPhone}
                    addEmailToken={addEmailToken}
                    onEmailVerified={handleEmailVerified}
                    onCancel={handleCancelAddEmail}
                />
            )}
        </main>
    );
};

export default Login;
