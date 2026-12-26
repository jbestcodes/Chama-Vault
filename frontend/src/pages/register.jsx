import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import useSEO from '../hooks/useSEO';
import { Users, ArrowLeft, RefreshCw } from 'lucide-react';
import { Alert } from '../components/ui';

const apiUrl = import.meta.env.VITE_API_URL;

const Register = () => {
    const [full_name, setFullName] = useState('');
    const [phone, setPhone] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [group_name, setGroupName] = useState('');
    const [group_type, setGroupType] = useState('savings_and_loans');
    const [role, setRole] = useState('member');
    const [verificationCode, setVerificationCode] = useState('');
    const [agreed, setAgreed] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [step, setStep] = useState(1); // 1: registration, 2: email verification
    const [memberId, setMemberId] = useState('');
    const [invite, setInvite] = useState(null); // { code, groupName, inviterName }
    const [inviteError, setInviteError] = useState('');
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();

    // Invite links (/join/CODE) land here with ?inviteCode=CODE: look it up and fill in the group
    useEffect(() => {
        const code = searchParams.get('inviteCode');
        if (!code) return;
        axios.post(`${apiUrl}/api/invites/verify-invite`, { inviteCode: code })
            .then(({ data }) => {
                setInvite({ code: code.toUpperCase(), groupName: data.groupName, inviterName: data.inviterName });
                setGroupName(data.groupName);
                setRole('member');
                if (data.recipientName) setFullName(data.recipientName);
                if (data.email) setEmail(data.email);
            })
            .catch(() => setInviteError('This invite link is invalid or has expired. Ask your group for a new one.'));
    }, [searchParams]);

    // SEO optimization for registration page
    useSEO({
        title: "Create an account - Jaza Nyumba",
        description: "Create a Jaza Nyumba account to keep your chama savings, loans and merry-go-round records in one place.",
        keywords: "register, signup, create account, Chama registration, group savings registration, join Chama platform",
        url: "https://jazanyumba.vercel.app/register",
        type: "website"
    });

    const handleRegister = async (e) => {
        e.preventDefault();
        setError('');
        setSuccess('');

        if (password !== confirmPassword) {
            setError('The two passwords do not match. Type the same password in both boxes.');
            return;
        }

        if (!agreed) {
            setError('Tick the box to agree to the Terms and Privacy Policy before you continue.');
            return;
        }

        try {
            const response = await axios.post(`${apiUrl}/api/auth/register`, {
                full_name,
                phone,
                email,
                password,
                group_name,
                group_type,
                role: invite ? 'member' : role,
                ...(invite ? { invite_code: invite.code } : {})
            });

            setMemberId(response.data.memberId);
            setSuccess(response.data.message);
            setStep(2); // Move to email verification step
        } catch (error) {
            setError(error.response?.data?.error || 'We could not create your account. Check your details and try again.');
        }
    };

    const handleEmailVerification = async (e) => {
        e.preventDefault();
        setError('');

        if (!verificationCode || verificationCode.length !== 6) {
            setError('Enter the 6-digit code from your email.');
            return;
        }

        try {
            const response = await axios.post(`${apiUrl}/api/auth/verify-email`, {
                email,
                verificationCode
            });

            const { status, requiresApproval } = response.data;

            if (requiresApproval) {
                setSuccess('Your email is verified. Your group admin still needs to approve you; we will email you when they do.');
            } else {
                setSuccess('Your email is verified. Taking you to log in...');
            }
            
            // Redirect to login after successful verification
            setTimeout(() => {
                navigate('/login');
            }, 3000);
        } catch (error) {
            setError(error.response?.data?.error || 'That code did not work. Check it, or send a new code.');
        }
    };

    const resendVerification = async () => {
        setError('');
        try {
            await axios.post(`${apiUrl}/api/auth/resend-verification`, {
                email
            });
            setSuccess('We sent a new code to your email.');
        } catch (error) {
            setError('We could not send a new code. Try again in a minute.');
        }
    };

    // A bordered option row for radio choices; the selected one gets the brand tint
    const optionStyle = (selected) => ({
        display: 'flex',
        alignItems: 'flex-start',
        gap: 10,
        padding: '12px 14px',
        border: `1px solid ${selected ? 'var(--brand)' : 'var(--line-strong)'}`,
        borderRadius: 'var(--radius-sm)',
        background: selected ? 'var(--brand-tint)' : 'var(--panel)',
        cursor: 'pointer',
        flex: 1,
        minWidth: 0
    });

    return (
        <main className="ui-page" style={{ maxWidth: 472 }}>
            <section className="ui-card" style={{ marginTop: 24 }}>
                <h1 style={{ fontSize: '1.5rem', fontWeight: 700, margin: '0 0 6px' }}>
                    {step === 1 ? 'Create your account' : 'Verify your email'}
                </h1>
                <p style={{ color: 'var(--ink-2)', margin: '0 0 20px' }}>
                    {step === 1
                        ? 'Set up your group as its admin, or join a group you belong to. Free during early access.'
                        : 'Enter the 6-digit code we sent to your email.'}
                </p>

                <Alert tone="danger">{error}</Alert>
                <Alert tone="ok">{success}</Alert>

                {step === 1 ? (
                    <form onSubmit={handleRegister}>
                        {invite && (
                            <div className="ui-alert ui-alert-ok" role="status">
                                <Users size={18} aria-hidden="true" />
                                <div>
                                    You have been invited to join <strong style={{ textTransform: 'capitalize' }}>{invite.groupName}</strong>
                                    {invite.inviterName ? <> by {invite.inviterName}</> : null}.
                                </div>
                            </div>
                        )}
                        <Alert tone="danger">{inviteError}</Alert>

                        <div className="ui-field">
                            <label htmlFor="full_name">Full name</label>
                            <input
                                type="text"
                                id="full_name"
                                className="ui-input"
                                autoComplete="name"
                                value={full_name}
                                onChange={(e) => setFullName(e.target.value)}
                                placeholder="e.g. Julie Achon"
                                required
                            />
                        </div>

                        <div className="ui-field">
                            <label htmlFor="phone">Phone number</label>
                            <input
                                type="tel"
                                id="phone"
                                className="ui-input"
                                autoComplete="tel"
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                placeholder="e.g. 0712345678 or +254712345678"
                                required
                            />
                        </div>

                        <div className="ui-field">
                            <label htmlFor="email">Email</label>
                            <input
                                type="email"
                                id="email"
                                className="ui-input"
                                autoComplete="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="name@example.com"
                                required
                            />
                            <span className="ui-hint">We send your verification and login codes here.</span>
                        </div>

                        <div className="ui-field">
                            <label htmlFor="password">Password</label>
                            <input
                                type="password"
                                id="password"
                                className="ui-input"
                                autoComplete="new-password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                                minLength="6"
                            />
                            <span className="ui-hint">At least 6 characters.</span>
                        </div>

                        <div className="ui-field">
                            <label htmlFor="confirmPassword">Confirm password</label>
                            <input
                                type="password"
                                id="confirmPassword"
                                className="ui-input"
                                autoComplete="new-password"
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                required
                                minLength="6"
                            />
                        </div>

                        <div className="ui-field">
                            <label htmlFor="group_name">Group name</label>
                            <input
                                type="text"
                                id="group_name"
                                className="ui-input"
                                value={group_name}
                                readOnly={!!invite}
                                onChange={(e) => setGroupName(e.target.value)}
                                placeholder="e.g. Umoja Women Group"
                                required
                                style={invite ? { background: 'var(--panel-2)' } : undefined}
                            />
                            {!invite && (
                                <span className="ui-hint">Joining a group? Use the name your admin set it up with. Capital letters do not matter.</span>
                            )}
                        </div>

                        {/* Role selection (hidden when joining by invite: invitees are members) */}
                        <fieldset style={{ border: 0, padding: 0, margin: '0 0 14px', display: invite ? 'none' : 'block' }}>
                            <legend className="ui-label" style={{ marginBottom: 6, float: 'none', fontSize: '0.875rem' }}>I am</legend>
                            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                                <label style={optionStyle(role === 'admin')}>
                                    <input
                                        type="radio"
                                        name="role"
                                        value="admin"
                                        checked={role === 'admin'}
                                        onChange={() => setRole('admin')}
                                        required
                                        style={{ marginTop: 3 }}
                                    />
                                    <span>
                                        <strong style={{ display: 'block', color: 'var(--ink)' }}>The group admin</strong>
                                        <span style={{ fontSize: '0.85rem', color: 'var(--ink-2)' }}>I am setting up the group</span>
                                    </span>
                                </label>
                                <label style={optionStyle(role === 'member')}>
                                    <input
                                        type="radio"
                                        name="role"
                                        value="member"
                                        checked={role === 'member'}
                                        onChange={() => setRole('member')}
                                        required
                                        style={{ marginTop: 3 }}
                                    />
                                    <span>
                                        <strong style={{ display: 'block', color: 'var(--ink)' }}>A member</strong>
                                        <span style={{ fontSize: '0.85rem', color: 'var(--ink-2)' }}>My group is already here</span>
                                    </span>
                                </label>
                            </div>
                        </fieldset>

                        {/* Group type: only for admins */}
                        {role === 'admin' && (
                            <fieldset style={{ border: 0, padding: 0, margin: '0 0 14px' }}>
                                <legend className="ui-label" style={{ marginBottom: 6, float: 'none', fontSize: '0.875rem' }}>Group type</legend>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                                    <label style={optionStyle(group_type === 'savings_and_loans')}>
                                        <input
                                            type="radio"
                                            name="group_type"
                                            value="savings_and_loans"
                                            checked={group_type === 'savings_and_loans'}
                                            onChange={() => setGroupType('savings_and_loans')}
                                            style={{ marginTop: 3 }}
                                        />
                                        <span>
                                            <strong style={{ display: 'block', color: 'var(--ink)' }}>Savings and loans</strong>
                                            <span style={{ fontSize: '0.85rem', color: 'var(--ink-2)' }}>
                                                Members save regularly and can borrow from the group.
                                            </span>
                                        </span>
                                    </label>
                                    <label style={optionStyle(group_type === 'table_banking')}>
                                        <input
                                            type="radio"
                                            name="group_type"
                                            value="table_banking"
                                            checked={group_type === 'table_banking'}
                                            onChange={() => setGroupType('table_banking')}
                                            style={{ marginTop: 3 }}
                                        />
                                        <span>
                                            <strong style={{ display: 'block', color: 'var(--ink)' }}>Merry-go-round</strong>
                                            <span style={{ fontSize: '0.85rem', color: 'var(--ink-2)' }}>
                                                Members contribute each round and take turns receiving the pot.
                                            </span>
                                        </span>
                                    </label>
                                </div>
                            </fieldset>
                        )}

                        <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, margin: '4px 0 18px', cursor: 'pointer', fontSize: '0.95rem', color: 'var(--ink-2)' }}>
                            <input
                                type="checkbox"
                                checked={agreed}
                                onChange={() => setAgreed(!agreed)}
                                required
                                style={{ marginTop: 3, width: 16, height: 16, flexShrink: 0 }}
                            />
                            <span>
                                I agree to the <Link to="/terms" target="_blank">Terms and Conditions</Link> and the{' '}
                                <Link to="/privacy" target="_blank">Privacy Policy</Link>.
                            </span>
                        </label>

                        <button type="submit" className="ui-btn ui-btn-primary" disabled={!agreed} style={{ width: '100%' }}>
                            Create account
                        </button>
                        <p className="ui-hint" style={{ textAlign: 'center', margin: '8px 0 0', fontSize: '0.85rem', color: 'var(--ink-3)' }}>
                            We will email you a code to confirm your address.
                        </p>
                    </form>
                ) : (
                    <form onSubmit={handleEmailVerification}>
                        <p style={{ margin: '0 0 16px', color: 'var(--ink-2)' }}>
                            Code sent to <strong style={{ color: 'var(--ink)', overflowWrap: 'anywhere' }}>{email}</strong>
                        </p>

                        <div className="ui-field">
                            <label htmlFor="verificationCode">Verification code</label>
                            <input
                                type="text"
                                id="verificationCode"
                                className="ui-input"
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                value={verificationCode}
                                onChange={(e) => setVerificationCode(e.target.value)}
                                placeholder="123456"
                                maxLength="6"
                                required
                                style={{ fontSize: '1.25rem', letterSpacing: '0.3em', textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}
                            />
                        </div>

                        <button type="submit" className="ui-btn ui-btn-primary" style={{ width: '100%' }}>
                            Verify email
                        </button>

                        <div className="ui-row" style={{ justifyContent: 'space-between', marginTop: 12 }}>
                            <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" onClick={() => setStep(1)}>
                                <ArrowLeft size={15} aria-hidden="true" />
                                Back to the form
                            </button>
                            <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" onClick={resendVerification}>
                                <RefreshCw size={15} aria-hidden="true" />
                                Send a new code
                            </button>
                        </div>
                    </form>
                )}

                <p style={{ margin: '20px 0 0', textAlign: 'center', fontSize: '0.95rem', color: 'var(--ink-2)' }}>
                    Already have an account? <Link to="/login">Log in</Link>
                </p>
            </section>
        </main>
    );
};

export default Register;
