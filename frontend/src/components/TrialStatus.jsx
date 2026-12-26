import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Sparkles, Clock, BadgeCheck } from 'lucide-react';
import { Button, Alert } from './ui';

const apiUrl = import.meta.env.VITE_API_URL;

const TrialStatus = () => {
    const navigate = useNavigate();
    const [trialInfo, setTrialInfo] = useState(null);
    const [subscriptionInfo, setSubscriptionInfo] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        fetchTrialAndSubscriptionStatus();
    }, []);

    const fetchTrialAndSubscriptionStatus = async () => {
        try {
            const token = localStorage.getItem('token');
            
            // Check localStorage first for immediate UI update
            const memberData = localStorage.getItem('member');
            if (memberData) {
                const member = JSON.parse(memberData);
                if (member.has_active_subscription && new Date() < new Date(member.subscription_expires)) {
                    setSubscriptionInfo({
                        hasActiveSubscription: true,
                        plan: member.subscription_plan || 'premium',
                        frequency: member.subscription_plan === 'weekly' ? 'weekly' : 'monthly',
                        expiresAt: member.subscription_expires
                    });
                }
            }
            
            // Try to get AI trial status
            try {
                const trialResponse = await axios.get(`${apiUrl}/api/ai/trial-status`, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                setTrialInfo(trialResponse.data);
            } catch (trialError) {
                // If trial endpoint doesn't exist, create local trial info from localStorage
                const storedTrialInfo = localStorage.getItem('aiTrialInfo');
                if (storedTrialInfo) {
                    setTrialInfo(JSON.parse(storedTrialInfo));
                }
            }

            // Get subscription info from API (this will override localStorage if API is available)
            try {
                const subResponse = await axios.get(`${apiUrl}/api/subscriptions/status`, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                setSubscriptionInfo(subResponse.data);
            } catch (subError) {
                // Keep localStorage data if API fails
                console.log('Using localStorage subscription data');
            }

        } catch (error) {
            console.error('Error fetching trial/subscription status:', error);
            setError('Could not load your plan details. Refresh the page to try again.');
        } finally {
            setLoading(false);
        }
    };

    const box = (tone) => ({
        background: tone === 'warn' ? 'var(--warn-bg)' : tone === 'danger' ? 'var(--danger-bg)' : tone === 'ok' ? 'var(--brand-tint)' : 'var(--panel)',
        border: `1px solid ${tone === 'ok' ? 'var(--brand-tint-2)' : 'var(--line)'}`,
        borderRadius: 'var(--radius)',
        padding: 16,
        marginBottom: 16,
        color: 'var(--ink)'
    });
    const heading = { margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--ink)' };

    if (loading) {
        return (
            <div style={box()} role="status" aria-live="polite">
                <span className="ui-muted">Checking your plan…</span>
            </div>
        );
    }

    if (error) {
        return <Alert tone="danger">{error}</Alert>;
    }

    // Show AI trial status if user is in trial
    if (trialInfo?.inTrial) {
        return (
            <div style={box()}>
                <div className="ui-row" style={{ marginBottom: 6 }}>
                    <Sparkles size={18} aria-hidden="true" style={{ color: 'var(--brand)' }} />
                    <h3 style={heading}>AI assistant trial</h3>
                </div>
                <p style={{ margin: '0 0 10px', color: 'var(--ink-2)', fontSize: '0.925rem' }}>
                    You have the AI assistant free for two weeks.
                </p>
                <div className="ui-row" style={{ justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '0.9rem', color: 'var(--ink-2)' }}>
                        {trialInfo.daysLeft} days left
                    </span>
                    <Button size="sm" variant="secondary" onClick={() => window.open('/subscribe', '_blank')}>
                        See plans
                    </Button>
                </div>
                {trialInfo.daysLeft <= 3 && (
                    <div className="ui-alert ui-alert-warn" style={{ marginTop: 12, marginBottom: 0, fontSize: '0.875rem' }}>
                        <Clock size={16} aria-hidden="true" />
                        <div>Your trial ends soon. Subscribe to keep using the AI assistant.</div>
                    </div>
                )}
            </div>
        );
    }

    // Show subscription status if user has active subscription
    if (subscriptionInfo?.hasActiveSubscription) {
        return (
            <div style={box('ok')}>
                <div className="ui-row" style={{ marginBottom: 6 }}>
                    <BadgeCheck size={18} aria-hidden="true" style={{ color: 'var(--brand)' }} />
                    <h3 style={heading}>Premium is active</h3>
                </div>
                <p style={{ margin: '0 0 4px', color: 'var(--ink-2)', fontSize: '0.925rem' }}>
                    Plan: {subscriptionInfo.plan} ({subscriptionInfo.frequency})
                </p>
                <div style={{ fontSize: '0.9rem', color: 'var(--ink-2)' }}>
                    <p style={{ margin: 0 }}>Paid until {new Date(subscriptionInfo.expiresAt).toLocaleDateString('en-KE')}</p>
                    {subscriptionInfo.usage && (
                        <p style={{ margin: '4px 0 0' }}>
                            SMS sent this month: {subscriptionInfo.usage.sms_sent_this_month}/{subscriptionInfo.usage.sms_limit}
                        </p>
                    )}
                </div>
            </div>
        );
    }

    // Show upgrade prompt if no trial or subscription
    return (
        <div style={box()}>
            <div className="ui-row" style={{ marginBottom: 6 }}>
                <Sparkles size={18} aria-hidden="true" style={{ color: 'var(--brand)' }} />
                <h3 style={heading}>AI assistant</h3>
            </div>
            <p style={{ margin: '0 0 12px', color: 'var(--ink-2)', fontSize: '0.925rem' }}>
                Premium adds the AI assistant and its savings insights.
            </p>
            <div className="ui-row">
                <Button size="sm" onClick={() => navigate('/subscribe')}>
                    See plans
                </Button>
                <Button size="sm" variant="secondary" onClick={() => navigate('/ai-dashboard')}>
                    Try the AI assistant
                </Button>
            </div>
        </div>
    );
};

export default TrialStatus;
