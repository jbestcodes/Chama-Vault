import React, { useState, useEffect } from 'react';
import { PaystackButton } from 'react-paystack';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, LogIn } from 'lucide-react';
import { Page, PageHeader, Card, Button, Alert, Field, Loading } from '../components/ui';

const apiUrl = import.meta.env.VITE_API_URL;

function Subscribe() {
    const navigate = useNavigate();
    const [user, setUser] = useState(null);
    const [selectedPlan, setSelectedPlan] = useState('monthly');
    const [loading, setLoading] = useState(true);
    const [processing, setProcessing] = useState(false);
    const [showManualVerify, setShowManualVerify] = useState(false);
    const [transactionRef, setTransactionRef] = useState('');

    useEffect(() => {
        document.title = "Plans - Jaza Nyumba";
    }, []);

    // Paystack configuration
    const publicKey = import.meta.env.VITE_PAYSTACK_PUBLIC_KEY;
    
    const plans = {
        monthly: {
            name: 'Monthly',
            price: 10000, // KES 100 in kobo
            planCode: 'PLN_sdxjk0g1ufsv7xa',
            description: 'The assistant and reminders for one month.',
            features: [
                'Assistant tips and deadline reminders',
                'Email and in-app notifications',
                'Group leaderboard with member ratings',
                'Reports on group savings',
                'Member payment history',
                'Faster support replies',
                'Any number of groups'
            ]
        },
        weekly: {
            name: 'Weekly',
            price: 3000, // KES 30 in kobo
            planCode: 'PLN_s35pjg5h2wxi5rx',
            description: 'The assistant and reminders for one week.',
            features: [
                'Assistant tips',
                'Email and in-app notifications',
                'Group leaderboard',
                'Basic reports',
                'Member payment history',
                'Standard support',
                'Up to 3 groups'
            ]
        }
    };

    useEffect(() => {
        fetchUserProfile();
    }, []);

    const fetchUserProfile = async () => {
        try {
            const token = localStorage.getItem('token');
            
            // Allow viewing plans without being logged in
            if (!token) {
                console.log('No token found, allowing guest access to view plans');
                setUser({
                    id: 'guest',
                    full_name: 'Guest',
                    phone: '254700000000',
                    phoneNumber: '254700000000',
                    email: 'guest@chama.app'
                });
                setLoading(false);
                return;
            }

            // Get user info from localStorage instead of API call
            const memberData = localStorage.getItem('member');
            if (memberData) {
                const member = JSON.parse(memberData);
                setUser({
                    id: member._id || member.id,
                    full_name: member.full_name,
                    phone: member.phone,
                    phoneNumber: member.phone,
                    email: member.email || member.phone + '@chama.app'
                });
            } else {
                // Fallback: use basic info from localStorage
                const phone = localStorage.getItem('phone') || '254700000000';
                setUser({
                    id: localStorage.getItem('memberId'),
                    full_name: localStorage.getItem('full_name') || 'User',
                    phone: phone,
                    phoneNumber: phone,
                    email: phone + '@chama.app'
                });
            }
            setLoading(false);
        } catch (error) {
            console.error('Error loading user profile:', error);
            // Don't redirect on error, just use localStorage data
            const phone = localStorage.getItem('phone') || '254700000000';
            setUser({
                id: localStorage.getItem('memberId'),
                full_name: localStorage.getItem('full_name') || 'User',
                phone: phone,
                phoneNumber: phone,
                email: phone + '@chama.app'
            });
            setLoading(false);
        }
    };

    const handlePaymentSuccess = async (reference) => {
        setProcessing(true);
        try {
            const token = localStorage.getItem('token');
            const response = await fetch(`${apiUrl}/api/subscriptions/verify/${reference.reference}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    plan: selectedPlan
                })
            });

            if (response.ok) {
                const data = await response.json();
                alert('Subscription activated.');
                // Update localStorage to reflect premium status
                const memberData = localStorage.getItem('member');
                if (memberData) {
                    const member = JSON.parse(memberData);
                    member.has_active_subscription = true;
                    member.subscription_plan = selectedPlan;
                    member.subscription_expires = data.subscription.expiresAt;
                    localStorage.setItem('member', JSON.stringify(member));
                }
                navigate('/dashboard');
            } else {
                const errorData = await response.json();
                alert(`We could not confirm your payment: ${errorData.error || 'Contact support and include your payment reference.'}`);
            }
        } catch (error) {
            console.error('Error verifying payment:', error);
            alert('We could not check your payment. Contact support and include your payment reference.');
        } finally {
            setProcessing(false);
        }
    };

    const handleManualVerification = async () => {
        if (!transactionRef.trim()) {
            alert('Enter the transaction reference from your Paystack email, then try again.');
            return;
        }

        setProcessing(true);
        try {
            const token = localStorage.getItem('token');
            const response = await fetch(`${apiUrl}/api/subscriptions/verify/${transactionRef.trim()}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    plan: selectedPlan
                })
            });

            if (response.ok) {
                const data = await response.json();
                alert('Subscription activated.');
                // Update localStorage to reflect premium status
                const memberData = localStorage.getItem('member');
                if (memberData) {
                    const member = JSON.parse(memberData);
                    member.has_active_subscription = true;
                    member.subscription_plan = selectedPlan;
                    member.subscription_expires = data.subscription.expiresAt;
                    localStorage.setItem('member', JSON.stringify(member));
                }
                navigate('/dashboard');
            } else {
                const errorData = await response.json();
                alert(`We could not confirm your payment: ${errorData.error || 'Please check your transaction reference and try again.'}`);
            }
        } catch (error) {
            console.error('Error verifying payment:', error);
            alert('We could not check your payment. Check the transaction reference and try again.');
        } finally {
            setProcessing(false);
        }
    };

    const handlePaymentClose = () => {
        setProcessing(false);
    };

    if (loading) {
        return (
            <Page narrow>
                <Loading label="Loading plans" />
            </Page>
        );
    }

    if (!publicKey) {
        return (
            <Page narrow>
                <PageHeader title="Plans" />
                <Alert tone="warn">
                    Jaza Nyumba is free during early access, so there is nothing to pay. Paid plans are not active yet.
                </Alert>
                <Button variant="secondary" icon={ArrowLeft} onClick={() => navigate('/dashboard')}>
                    Back to dashboard
                </Button>
            </Page>
        );
    }

    const componentProps = {
        email: user?.email || `${user?.phoneNumber}@Jaza Nyumba.com`,
        amount: plans[selectedPlan].price,
        publicKey,
        text: `Pay KSh ${plans[selectedPlan].price / 100}`,
        onSuccess: handlePaymentSuccess,
        onClose: handlePaymentClose,
        currency: 'KES',
        plan: selectedPlan === 'monthly' ? 'PLN_sdxjk0g1ufsv7xa' : 'PLN_s35pjg5h2wxi5rx',

metadata : {
    member_id: String (user?.id),
    plan_type: selectedPlan
}
    };

    return (
        <Page>
            <PageHeader
                title="Plans"
                intro="Plans for groups that want the assistant and extra reports."
            />

            <Alert tone="ok">
                Jaza Nyumba is free during early access. Every feature works without paying, and paid plans are not active yet.
                You do not need to subscribe. The plans below show what we expect to offer later.
            </Alert>

            {/* Plan selection */}
            <div
                role="radiogroup"
                aria-label="Plan"
                style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 16, marginBottom: 16 }}
            >
                {Object.entries(plans).map(([key, plan]) => {
                    const selected = selectedPlan === key;
                    return (
                        <label
                            key={key}
                            htmlFor={`plan-${key}`}
                            className="ui-card"
                            style={{
                                cursor: 'pointer',
                                margin: 0,
                                borderColor: selected ? 'var(--brand)' : 'var(--line)',
                                background: selected ? 'var(--brand-tint)' : 'var(--panel)',
                            }}
                        >
                            <div className="ui-row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
                                <span style={{ fontSize: '1.1rem', fontWeight: 700 }}>{plan.name}</span>
                                <input
                                    id={`plan-${key}`}
                                    type="radio"
                                    name="plan"
                                    checked={selected}
                                    onChange={() => setSelectedPlan(key)}
                                    style={{ width: 18, height: 18, accentColor: 'var(--brand)' }}
                                />
                            </div>

                            <div style={{ marginBottom: 10 }}>
                                <span style={{ fontSize: '1.6rem', fontWeight: 700 }}>KSh {plan.price / 100}</span>
                                <span className="ui-muted"> per {key === 'monthly' ? 'month' : 'week'}</span>
                            </div>

                            <p style={{ color: 'var(--ink-2)', margin: '0 0 12px' }}>{plan.description}</p>

                            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 6 }}>
                                {plan.features.map((feature, index) => (
                                    <li key={index} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: '0.925rem' }}>
                                        <Check size={16} aria-hidden="true" style={{ color: 'var(--brand)', flexShrink: 0, marginTop: 3 }} />
                                        {feature}
                                    </li>
                                ))}
                            </ul>
                        </label>
                    );
                })}
            </div>

            {/* Payment section */}
            <Card title="Payment">
                <dl className="ui-stat-row">
                    <div className="ui-stat"><dt>Selected plan</dt><dd style={{ fontSize: '1.1rem' }}>{plans[selectedPlan].name}</dd></div>
                    <div className="ui-stat"><dt>Amount</dt><dd style={{ fontSize: '1.1rem' }}>KSh {plans[selectedPlan].price / 100}</dd></div>
                </dl>

                <div className="ui-row">
                    {!processing ? (
                        user?.id === 'guest' ? (
                            <Button icon={LogIn} onClick={() => navigate('/login', { state: { from: '/subscribe' } })}>
                                Log in to subscribe
                            </Button>
                        ) : (
                            <PaystackButton
                                {...componentProps}
                                className="ui-btn ui-btn-primary"
                            />
                        )
                    ) : (
                        <Button disabled>Processing payment…</Button>
                    )}

                    <Button
                        variant="secondary"
                        onClick={() => navigate(user?.id === 'guest' ? '/' : '/dashboard')}
                    >
                        {user?.id === 'guest' ? 'Back to home' : 'Cancel'}
                    </Button>
                </div>

                <div style={{ marginTop: 16, fontSize: '0.9rem', color: 'var(--ink-2)' }}>
                    <p style={{ margin: '0 0 4px' }}>Payments are handled by Paystack.</p>
                    <p style={{ margin: '0 0 8px' }}>A subscription renews on its own until you cancel it.</p>
                    <Button
                        variant="ghost"
                        size="sm"
                        aria-expanded={showManualVerify}
                        onClick={() => setShowManualVerify(!showManualVerify)}
                    >
                        Already paid? Check a payment with its reference
                    </Button>
                </div>

                {/* Manual verification */}
                {showManualVerify && (
                    <div style={{ marginTop: 16, padding: 16, border: '1px solid var(--line)', borderRadius: 'var(--radius-sm)', background: 'var(--panel-2)' }}>
                        <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: '0 0 6px' }}>Check a payment by reference</h3>
                        <p style={{ fontSize: '0.9rem', color: 'var(--ink-2)', margin: '0 0 12px' }}>
                            If you paid but your subscription did not switch on, enter the transaction reference and we will check it.
                        </p>
                        <Field
                            label="Transaction reference"
                            htmlFor="txn-ref"
                            hint="It starts with T and is in the payment confirmation email from Paystack."
                        >
                            <div style={{ display: 'flex', gap: 8 }}>
                                <input
                                    id="txn-ref"
                                    type="text"
                                    className="ui-input"
                                    style={{ flex: 1, minWidth: 0 }}
                                    value={transactionRef}
                                    onChange={(e) => setTransactionRef(e.target.value)}
                                    placeholder="T1234567890"
                                    disabled={processing}
                                />
                                <Button
                                    onClick={handleManualVerification}
                                    disabled={processing || !transactionRef.trim()}
                                >
                                    {processing ? 'Checking…' : 'Check payment'}
                                </Button>
                            </div>
                        </Field>
                    </div>
                )}
            </Card>
        </Page>
    );
}

export default Subscribe;
