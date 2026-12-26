import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { FileText, Download, MailCheck, CreditCard, CircleX, Clock } from 'lucide-react';
import { Card, Button, Badge, Alert, Loading } from './ui';

const AccountStatement = () => {
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');
    const [messageOk, setMessageOk] = useState(false);
    const [history, setHistory] = useState([]);
    const [loadingHistory, setLoadingHistory] = useState(false);

    useEffect(() => {
        fetchHistory();
    }, []);

    const fetchHistory = async () => {
        setLoadingHistory(true);
        try {
            const token = localStorage.getItem('token');
            const response = await axios.get(
                `${import.meta.env.VITE_API_URL}/api/statements/history`,
                {
                    headers: { Authorization: `Bearer ${token}` }
                }
            );
            setHistory(response.data.statements || []);
        } catch (error) {
            console.error('Error fetching history:', error);
        } finally {
            setLoadingHistory(false);
        }
    };

    const handleRequestStatement = async () => {
        if (!window.confirm('A statement costs KSh 10. You will go to the payment page next. Continue?')) {
            return;
        }

        setLoading(true);
        setMessage('');

        try {
            const token = localStorage.getItem('token');
            const response = await axios.post(
                `${import.meta.env.VITE_API_URL}/api/statements/request`,
                {},
                {
                    headers: { Authorization: `Bearer ${token}` }
                }
            );

            if (response.data.success) {
                // Redirect to Paystack payment page
                window.location.href = response.data.payment_url;
            } else {
                setMessageOk(false);
                setMessage('Could not open the payment page. Please try again.');
            }
        } catch (error) {
            console.error('Error requesting statement:', error);
            setMessageOk(false);
            setMessage(error.response?.data?.error || 'Could not request your statement. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    // Check for payment callback
    useEffect(() => {
        const urlParams = new URLSearchParams(window.location.search);
        const statementPayment = urlParams.get('statement_payment');
        const reference = urlParams.get('reference');

        if (statementPayment === 'success' && reference) {
            verifyPayment(reference);
            // Clean up URL
            window.history.replaceState({}, document.title, window.location.pathname);
        }
    }, []);

    const verifyPayment = async (reference) => {
        try {
            const token = localStorage.getItem('token');
            const response = await axios.get(
                `${import.meta.env.VITE_API_URL}/api/statements/verify/${reference}`,
                {
                    headers: { Authorization: `Bearer ${token}` }
                }
            );

            if (response.data.success) {
                setMessageOk(true);
                setMessage(response.data.message);
                fetchHistory(); // Refresh history
            } else {
                setMessageOk(false);
                setMessage('We could not confirm your payment. If you were charged, contact support and include your payment message.');
            }
        } catch (error) {
            console.error('Error verifying payment:', error);
            setMessageOk(false);
            setMessage(error.response?.data?.error || 'We could not confirm your payment. If you were charged, contact support and include your payment message.');
        }
    };

    const statusBadge = {
        sent: { tone: 'ok', label: 'Sent', icon: MailCheck },
        paid: { tone: 'info', label: 'Paid', icon: CreditCard },
        failed: { tone: 'danger', label: 'Failed', icon: CircleX },
    };

    return (
        <Card
            title={<span className="ui-row"><FileText size={18} aria-hidden="true" />Account statement</span>}
            intro="A full record of your account, sent to your email."
            style={{ marginBottom: 20 }}
        >
            <div style={{
                background: 'var(--panel-2)',
                border: '1px solid var(--line)',
                borderRadius: 'var(--radius-sm)',
                padding: '14px 16px',
                marginBottom: '20px'
            }}>
                <h3 className="ui-label" style={{ margin: 0, fontSize: '0.95rem' }}>What the statement includes</h3>
                <ul style={{ margin: '8px 0 0', paddingLeft: '20px', lineHeight: 1.8, color: 'var(--ink)' }}>
                    <li>Your full savings history</li>
                    <li>All loans and repayments</li>
                    <li>Progress towards your savings milestones</li>
                    <li>An account health score from 0 to 100</li>
                    <li>A summary of your finances</li>
                </ul>
                <p style={{ margin: '10px 0 0 0', fontSize: '0.875rem', color: 'var(--ink-2)' }}>
                    We send it to the email address on your account.
                </p>
            </div>

            <div className="ui-row" style={{ justifyContent: 'space-between', gap: 16, marginBottom: 20 }}>
                <div>
                    <p style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--ink)' }}>
                        Cost: KSh 10
                    </p>
                    <p style={{ margin: '2px 0 0 0', fontSize: '0.875rem', color: 'var(--ink-2)' }}>
                        One payment by M-Pesa
                    </p>
                </div>
                <Button icon={Download} onClick={handleRequestStatement} disabled={loading}>
                    {loading ? 'Opening payment…' : 'Request statement'}
                </Button>
            </div>

            {message && <Alert tone={messageOk ? 'ok' : 'danger'}>{message}</Alert>}

            {/* Statement History */}
            <div style={{ marginTop: 8, borderTop: '1px solid var(--line)', paddingTop: 18 }}>
                <h3 style={{ margin: '0 0 12px 0', fontSize: '1rem', fontWeight: 700, color: 'var(--ink)' }}>Recent statements</h3>

                {loadingHistory ? (
                    <Loading label="Loading your statements" />
                ) : history.length === 0 ? (
                    <p className="ui-muted" style={{ margin: 0 }}>You have not requested a statement yet.</p>
                ) : (
                    <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
                        {history.map((stmt) => {
                            const badge = statusBadge[stmt.payment_status] || { tone: 'warn', label: 'Pending', icon: Clock };
                            return (
                                <li
                                    key={stmt.id}
                                    style={{
                                        padding: '12px 14px',
                                        borderRadius: 'var(--radius-sm)',
                                        border: '1px solid var(--line)',
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        flexWrap: 'wrap',
                                        gap: '8px'
                                    }}
                                >
                                    <div style={{ minWidth: 0 }}>
                                        <p style={{ margin: 0, fontSize: '0.9rem', fontWeight: 600, color: 'var(--ink)' }}>
                                            {new Date(stmt.request_date).toLocaleDateString('en-KE', {
                                                year: 'numeric',
                                                month: 'short',
                                                day: 'numeric',
                                                hour: '2-digit',
                                                minute: '2-digit'
                                            })}
                                        </p>
                                        {stmt.email_sent_to && (
                                            <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: 'var(--ink-3)', overflowWrap: 'anywhere' }}>
                                                Sent to {stmt.email_sent_to}
                                            </p>
                                        )}
                                    </div>
                                    <div className="ui-row" style={{ gap: 12 }}>
                                        <Badge tone={badge.tone} icon={badge.icon}>{badge.label}</Badge>
                                        <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
                                            KSh {Number(stmt.amount || 0).toFixed(2)}
                                        </span>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>
        </Card>
    );
};

export default AccountStatement;
