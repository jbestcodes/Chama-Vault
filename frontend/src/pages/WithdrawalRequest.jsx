import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Banknote, HandCoins, Clock, Send, FileText } from 'lucide-react';
import {
  Page, PageHeader, Card, Button, Badge, Field, Empty,
} from '../components/ui';
import { money } from '../lib/format';
const apiUrl = import.meta.env.VITE_API_URL;

function WithdrawalRequest() {
    const [formData, setFormData] = useState({
        amount: '',
        reason: '',
        request_type: 'cash_withdrawal',
        loan_id: ''
    });
    const [loading, setLoading] = useState(false);
    const [totalSavings, setTotalSavings] = useState(0);
    const [loans, setLoans] = useState([]);
    const [requests, setRequests] = useState([]);

    useEffect(() => {
        fetchMemberData();
        fetchRequests();
        fetchLoans();
    }, []);

    const fetchMemberData = async () => {
        try {
            const token = localStorage.getItem('token');
            const headers = { Authorization: `Bearer ${token}` };

            const response = await axios.get(`${apiUrl}/api/savings/dashboard`, { headers });
            setTotalSavings(response.data.totalSavings || 0);
        } catch (error) {
            console.error('Error fetching member data:', error);
        }
    };

    const fetchLoans = async () => {
        try {
            const token = localStorage.getItem('token');
            const response = await axios.get(`${apiUrl}/api/withdrawals/my-loans`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setLoans(response.data.loans || []);
        } catch (error) {
            console.error('Error fetching loans:', error);
        }
    };

    const fetchRequests = async () => {
        try {
            const token = localStorage.getItem('token');
            const response = await axios.get(`${apiUrl}/api/withdrawals/my-requests`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setRequests(response.data.requests || []);
        } catch (error) {
            console.error('Error fetching requests:', error);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);

        try {
            const token = localStorage.getItem('token');
            await axios.post(`${apiUrl}/api/withdrawals/request`, formData, {
                headers: { Authorization: `Bearer ${token}` }
            });

            alert('Request sent. Your group admin will approve or reject it.');
            setFormData({
                amount: '',
                reason: '',
                request_type: 'cash_withdrawal',
                loan_id: ''
            });
            fetchRequests();
            fetchMemberData();

        } catch (error) {
            alert(error.response?.data?.message || 'Could not send the request. Check the amount and try again.');
        } finally {
            setLoading(false);
        }
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => {
            const newData = { ...prev, [name]: value };
            // Reset loan_id when changing request type
            if (name === 'request_type' && value === 'cash_withdrawal') {
                newData.loan_id = '';
            }
            return newData;
        });
    };

    const selectedLoan = loans.find(loan => loan.id == formData.loan_id);

    const maxAmount = formData.request_type === 'loan_payment' && selectedLoan
        ? Math.min(totalSavings, selectedLoan.total_due)
        : totalSavings;

    const statusBadge = (status) => {
        if (status === 'approved') return <Badge tone="ok">Approved</Badge>;
        if (status === 'rejected') return <Badge tone="danger">Rejected</Badge>;
        return <Badge tone="warn">Waiting for admin</Badge>;
    };

    return (
        <Page>
            <PageHeader
                title="Withdraw from savings"
                intro="Ask your group admin to pay out part of your savings, or to use your savings to pay off a loan."
            />

            <dl className="ui-stat-row">
                <div className="ui-stat">
                    <dt className="ui-row" style={{ gap: 6 }}><Banknote size={16} aria-hidden="true" />Available savings</dt>
                    <dd>{money(totalSavings)}</dd>
                </div>
                <div className="ui-stat">
                    <dt className="ui-row" style={{ gap: 6 }}><HandCoins size={16} aria-hidden="true" />Active loans</dt>
                    <dd>{loans.length}</dd>
                </div>
                <div className="ui-stat">
                    <dt className="ui-row" style={{ gap: 6 }}><Clock size={16} aria-hidden="true" />Waiting for admin</dt>
                    <dd>{requests.filter(r => r.status === 'pending').length}</dd>
                </div>
            </dl>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: 16, alignItems: 'start' }}>

                {/* Request form */}
                <Card title="New request" style={{ marginTop: 0 }}>
                    <form onSubmit={handleSubmit}>
                        <Field label="What is it for?" htmlFor="wr-type">
                            <select
                                id="wr-type"
                                name="request_type"
                                value={formData.request_type}
                                onChange={handleChange}
                                className="ui-input"
                                required
                            >
                                <option value="cash_withdrawal">Cash withdrawal</option>
                                <option value="loan_payment">Loan payment</option>
                            </select>
                        </Field>

                        {formData.request_type === 'loan_payment' && (
                            <Field label="Loan to pay" htmlFor="wr-loan">
                                {loans.length === 0 ? (
                                    <p className="ui-muted" style={{ margin: 0 }}>You have no active loans.</p>
                                ) : (
                                    <select
                                        id="wr-loan"
                                        name="loan_id"
                                        value={formData.loan_id}
                                        onChange={handleChange}
                                        className="ui-input"
                                        required={formData.request_type === 'loan_payment'}
                                    >
                                        <option value="">Choose a loan</option>
                                        {loans.map(loan => (
                                            <option key={loan.id} value={loan.id}>
                                                Loan #{loan.id}: {money(loan.total_due)} left
                                                {loan.days_until_due !== null && (
                                                    `, due in ${loan.days_until_due} days`
                                                )}
                                            </option>
                                        ))}
                                    </select>
                                )}

                                {selectedLoan && (
                                    <dl style={{ margin: '8px 0 0', padding: 12, background: 'var(--panel-2)', border: '1px solid var(--line)', borderRadius: 'var(--radius-sm)', fontSize: '0.9rem', display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 12px' }}>
                                        <dt style={{ color: 'var(--ink-2)' }}>Borrowed</dt><dd style={{ margin: 0 }}>{money(selectedLoan.amount)}</dd>
                                        <dt style={{ color: 'var(--ink-2)' }}>Left to pay</dt><dd style={{ margin: 0 }}>{money(selectedLoan.total_due)}</dd>
                                        <dt style={{ color: 'var(--ink-2)' }}>Monthly payment</dt><dd style={{ margin: 0 }}>{money(selectedLoan.monthly_payment)}</dd>
                                    </dl>
                                )}
                            </Field>
                        )}

                        <Field label="Amount (KSh)" htmlFor="wr-amount" hint={`Most you can request: ${money(maxAmount)}`}>
                            <input
                                id="wr-amount"
                                type="number"
                                inputMode="decimal"
                                name="amount"
                                value={formData.amount}
                                onChange={handleChange}
                                step="0.01"
                                min="0.01"
                                max={maxAmount}
                                className="ui-input"
                                placeholder="1000"
                                required
                            />
                        </Field>

                        <Field
                            label={formData.request_type === 'cash_withdrawal' ? 'Reason' : 'Note (optional)'}
                            htmlFor="wr-reason"
                        >
                            <textarea
                                id="wr-reason"
                                name="reason"
                                value={formData.reason}
                                onChange={handleChange}
                                rows="4"
                                className="ui-input"
                                style={{ resize: 'vertical' }}
                                placeholder={formData.request_type === 'cash_withdrawal'
                                    ? 'For example: school fees for next term'
                                    : 'Anything the admin should know'
                                }
                                required={formData.request_type === 'cash_withdrawal'}
                            />
                        </Field>

                        <Button
                            type="submit"
                            icon={Send}
                            disabled={loading || !formData.amount || (formData.request_type === 'cash_withdrawal' && !formData.reason)}
                        >
                            {loading ? 'Sending…' :
                             formData.request_type === 'cash_withdrawal' ? 'Send withdrawal request' : 'Send loan payment request'
                            }
                        </Button>
                    </form>
                </Card>

                {/* Request history */}
                <Card title="Your requests" style={{ marginTop: 0 }}>
                    <div style={{ display: 'grid', gap: 12, maxHeight: 520, overflowY: 'auto' }}>
                        {requests.length === 0 ? (
                            <Empty icon={FileText} title="No requests yet">
                                Requests you send will show here with their status.
                            </Empty>
                        ) : (
                            requests.map(request => (
                                <div key={request.id} style={{ border: '1px solid var(--line)', borderRadius: 'var(--radius-sm)', padding: 14 }}>
                                    <div className="ui-row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                                        <span className="ui-row" style={{ gap: 8, fontWeight: 700, fontSize: '1.05rem' }}>
                                            {request.request_type === 'cash_withdrawal'
                                                ? <Banknote size={18} aria-hidden="true" style={{ color: 'var(--ink-3)' }} />
                                                : <HandCoins size={18} aria-hidden="true" style={{ color: 'var(--ink-3)' }} />}
                                            {money(request.amount)}
                                        </span>
                                        {statusBadge(request.status)}
                                    </div>

                                    <div style={{ fontSize: '0.9rem', color: 'var(--ink-2)', display: 'grid', gap: 4 }}>
                                        <p style={{ margin: 0 }}>
                                            <strong style={{ color: 'var(--ink)' }}>Type:</strong> {request.request_type === 'cash_withdrawal' ? 'Cash withdrawal' : 'Loan payment'}
                                        </p>
                                        {request.reason && (
                                            <p style={{ margin: 0 }}>
                                                <strong style={{ color: 'var(--ink)' }}>Reason:</strong> {request.reason}
                                            </p>
                                        )}
                                        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--ink-3)' }}>
                                            Sent {new Date(request.created_at).toLocaleDateString()} at {new Date(request.created_at).toLocaleTimeString()}
                                        </p>
                                    </div>

                                    {request.admin_notes && (
                                        <div style={{ marginTop: 10, padding: 10, background: 'var(--panel-2)', border: '1px solid var(--line)', borderRadius: 'var(--radius-sm)', fontSize: '0.9rem' }}>
                                            <strong>Note from the admin</strong>
                                            <p style={{ margin: '2px 0 0', color: 'var(--ink-2)' }}>{request.admin_notes}</p>
                                            {request.processed_by_name && (
                                                <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--ink-3)' }}>
                                                    Handled by {request.processed_by_name}
                                                </p>
                                            )}
                                        </div>
                                    )}
                                </div>
                            ))
                        )}
                    </div>
                </Card>
            </div>
        </Page>
    );
}

export default WithdrawalRequest;
