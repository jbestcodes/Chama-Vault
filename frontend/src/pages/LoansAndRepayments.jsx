import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import {
  HandCoins, ShieldCheck, Users, Check, X, Send, Clock, CircleCheck, CircleX, RefreshCw, Banknote,
} from 'lucide-react';
import {
  Page, PageHeader, Card, Button, Badge, Alert, Field, Empty, Loading,
} from '../components/ui';
import { money, shortDate, errorText } from '../lib/format';

const apiUrl = import.meta.env.VITE_API_URL;
const auth = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
const sum = (list, key) => list.reduce((t, x) => t + Number(x[key] || 0), 0);
// Same sum as the server: 'once' charges the rate one time, 'monthly' for every month of the loan
const totalToRepay = (amount, rate, fees, months, type) =>
  Number(amount || 0) * (1 + (Number(rate || 0) / 100) * (type === 'monthly' ? Math.max(1, Number(months) || 1) : 1)) + Number(fees || 0);
const today = () => new Date().toISOString().slice(0, 10);

// What a loan's status means to the person looking at it
function loanState(loan, asAdmin) {
  const gs = loan.guarantors || [];
  switch (loan.status) {
    case 'requested':
      if (gs.some((g) => g.status === 'rejected')) return { tone: 'danger', label: 'A guarantor declined' };
      if (gs.some((g) => g.status === 'pending')) return { tone: 'warn', label: 'Waiting for guarantors' };
      return { tone: 'warn', label: asAdmin ? 'Ready for terms' : 'Waiting for the admin' };
    case 'offered':
      return { tone: 'info', label: asAdmin ? 'Offer sent' : 'Offer to review' };
    case 'active':
      if (!loan.disbursed_at) return { tone: 'warn', label: asAdmin ? 'Not paid out yet' : 'Waiting for payout' };
      return { tone: 'ok', label: 'Repaying' };
    case 'completed':
      return { tone: 'neutral', label: 'Paid off' };
    case 'rejected':
      return { tone: 'neutral', label: 'Declined' };
    default:
      return { tone: 'neutral', label: loan.status };
  }
}

const guarantorTone = { accepted: 'ok', pending: 'warn', rejected: 'danger' };
const guarantorLabel = { accepted: 'Accepted', pending: 'Not answered yet', rejected: 'Declined' };
const repaymentTone = { approved: 'ok', pending: 'warn', rejected: 'danger' };
const repaymentLabel = { approved: 'Approved', pending: 'Waiting for admin', rejected: 'Rejected' };

function Guarantors({ loan, canReplace, members, onReplace }) {
  const [choice, setChoice] = useState({});
  const gs = loan.guarantors || [];
  if (!gs.length) return null;
  const taken = new Set(gs.map((g) => String(g.member_id?._id || g.member_id)));
  return (
    <div style={{ marginTop: 14 }}>
      <div className="ui-label" style={{ marginBottom: 6 }}>Guarantors</div>
      <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 8 }}>
        {gs.map((g) => {
          const id = String(g.member_id?._id || g.member_id);
          return (
            <li key={id} className="ui-row" style={{ justifyContent: 'space-between' }}>
              <span>
                {g.member_id?.full_name || 'Member'}
                <span className="ui-muted"> · holds {money(g.amount)}</span>
              </span>
              <Badge tone={guarantorTone[g.status]}>{guarantorLabel[g.status]}</Badge>
              {canReplace && g.status === 'rejected' && (
                <div className="ui-row" style={{ width: '100%' }}>
                  <label className="ui-muted" htmlFor={`swap-${id}`} style={{ fontSize: '0.875rem' }}>
                    Ask someone else instead
                  </label>
                  <select
                    id={`swap-${id}`}
                    className="ui-input"
                    style={{ maxWidth: 240 }}
                    value={choice[id] || ''}
                    onChange={(e) => setChoice({ ...choice, [id]: e.target.value })}
                  >
                    <option value="">Choose a member</option>
                    {members.filter((m) => !taken.has(String(m._id))).map((m) => (
                      <option key={m._id} value={m._id}>{m.full_name}</option>
                    ))}
                  </select>
                  <Button size="sm" variant="secondary" icon={Send} disabled={!choice[id]} onClick={() => onReplace(loan, id, choice[id])}>
                    Send request
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Terms({ loan }) {
  if (!loan.interest_rate && loan.interest_rate !== 0) return null;
  const perMonth = loan.interest_type === 'monthly';
  const totalOriginal = totalToRepay(loan.amount, loan.interest_rate, loan.fees, loan.installment_number, loan.interest_type);
  return (
    <dl className="ui-stat-row" style={{ marginTop: 14, marginBottom: 0 }}>
      <div className="ui-stat"><dt>Amount</dt><dd>{money(loan.amount)}</dd></div>
      <div className="ui-stat"><dt>{perMonth ? 'Interest per month' : 'Interest (charged once)'}</dt><dd>{loan.interest_rate}%</dd></div>
      <div className="ui-stat"><dt>Total to repay</dt><dd>{money(totalOriginal)}</dd></div>
      <div className="ui-stat">
        <dt>{loan.installment_number > 1 ? `${loan.installment_number} instalments of` : 'Due'}</dt>
        <dd>{loan.installment_number > 1 ? money(loan.installment_amount) : shortDate(loan.due_date)}</dd>
      </div>
    </dl>
  );
}

function RepaymentList({ loan, asAdmin, onApprove, onReject, onRate }) {
  const reps = [...(loan.repayments || [])].sort((a, b) => new Date(b.paid_date) - new Date(a.paid_date));
  if (!reps.length) return null;
  return (
    <div style={{ marginTop: 14 }}>
      <div className="ui-label" style={{ marginBottom: 6 }}>Repayments</div>
      <div className="ui-table-wrap">
        <table className="ui-table">
          <thead>
            <tr>
              <th>Paid on</th>
              <th className="num">Amount</th>
              <th>Status</th>
              {asAdmin && <th>Timing</th>}
              {asAdmin && <th><span className="visually-hidden">Actions</span></th>}
            </tr>
          </thead>
          <tbody>
            {reps.map((r) => (
              <tr key={r.id}>
                <td>{shortDate(r.paid_date)}</td>
                <td className="num">{money(r.amount)}</td>
                <td><Badge tone={repaymentTone[r.status]}>{repaymentLabel[r.status] || r.status}</Badge></td>
                {asAdmin && (
                  <td>
                    {r.status === 'approved' ? (
                      <select
                        className="ui-input"
                        style={{ minHeight: 34, padding: '4px 8px', maxWidth: 140 }}
                        aria-label="Repayment timing"
                        value={r.timing_rating || ''}
                        onChange={(e) => onRate(r, e.target.value)}
                      >
                        <option value="">Not rated</option>
                        <option value="early">Early</option>
                        <option value="on_time">On time</option>
                        <option value="late">Late</option>
                      </select>
                    ) : '—'}
                  </td>
                )}
                {asAdmin && (
                  <td>
                    {r.status === 'pending' && (
                      <div className="ui-row">
                        <Button size="sm" icon={Check} onClick={() => onApprove(r)}>Approve</Button>
                        <Button size="sm" variant="danger" icon={X} onClick={() => onReject(r)}>Reject</Button>
                      </div>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function OfferForm({ loan, defaultRate, interestType, onSubmit, onCancel }) {
  const covered = sum(loan.guarantors || [], 'amount');
  const [form, setForm] = useState({
    amount: loan.amount || '',
    interest_rate: defaultRate ?? '',
    fees: '',
    due_date: '',
    installment_number: 1,
  });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const perMonth = interestType === 'monthly';
  const total = totalToRepay(form.amount, form.interest_rate, form.fees, form.installment_number, interestType);
  const per = Number(form.installment_number) > 0 ? total / Number(form.installment_number) : total;
  const base = `offer-${loan.id}`;
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); onSubmit(loan, form); }}
      style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--line)' }}
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0 14px' }}>
        <Field label="Amount (KSh)" htmlFor={`${base}-amount`} hint={covered ? `Guarantors cover up to ${money(covered)}` : undefined}>
          <input id={`${base}-amount`} className="ui-input" type="number" min="1" max={covered || undefined} required value={form.amount} onChange={set('amount')} />
        </Field>
        <Field label={perMonth ? 'Interest (% per month)' : 'Interest (%)'} htmlFor={`${base}-rate`} hint={perMonth ? 'Charged for every month (group setting)' : 'Charged once on the amount (group setting)'}>
          <input id={`${base}-rate`} className="ui-input" type="number" min="0" step="0.1" required value={form.interest_rate} onChange={set('interest_rate')} />
        </Field>
        <Field label="Fees (KSh)" htmlFor={`${base}-fees`} hint="Optional">
          <input id={`${base}-fees`} className="ui-input" type="number" min="0" value={form.fees} onChange={set('fees')} />
        </Field>
        <Field label="First payment due" htmlFor={`${base}-due`}>
          <input id={`${base}-due`} className="ui-input" type="date" required value={form.due_date} onChange={set('due_date')} />
        </Field>
        <Field label="Monthly instalments" htmlFor={`${base}-n`}>
          <input id={`${base}-n`} className="ui-input" type="number" min="1" max="36" required value={form.installment_number} onChange={set('installment_number')} />
        </Field>
      </div>
      <p className="ui-muted" style={{ margin: '0 0 12px' }}>
        Member repays <strong style={{ color: 'var(--ink)' }}>{money(total)}</strong>
        {Number(form.installment_number) > 1 && <> in {form.installment_number} payments of {money(per)}</>}.
      </p>
      <div className="ui-row">
        <Button type="submit" icon={Send}>Send offer</Button>
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

function PayoutForm({ loan, onSubmit }) {
  const [form, setForm] = useState({ amount: loan.amount, date: today(), note: '' });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const base = `payout-${loan.id}`;
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); onSubmit(loan, form); }}
      style={{ marginTop: 14, padding: 14, background: 'var(--warn-bg)', border: '1px solid #F2DFA6', borderRadius: 8 }}
    >
      <p style={{ margin: '0 0 10px', color: 'var(--ink)' }}>
        <strong>Record the payout.</strong> When you have given the money to {loan.member_id?.full_name || 'the member'}, note it here.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0 14px' }}>
        <Field label="Amount given (KSh)" htmlFor={`${base}-amount`}>
          <input id={`${base}-amount`} className="ui-input" type="number" min="1" max={loan.amount} required value={form.amount} onChange={set('amount')} />
        </Field>
        <Field label="Date given" htmlFor={`${base}-date`}>
          <input id={`${base}-date`} className="ui-input" type="date" max={today()} required value={form.date} onChange={set('date')} />
        </Field>
        <Field label="How it was paid" htmlFor={`${base}-note`} hint="Optional, e.g. M-Pesa code or cash">
          <input id={`${base}-note`} className="ui-input" type="text" maxLength={200} value={form.note} onChange={set('note')} />
        </Field>
      </div>
      <Button type="submit" icon={Banknote}>Record payout</Button>
    </form>
  );
}

function RequestForm({ settings, members, onDone }) {
  const needed = Number(settings?.loan_guarantors_required || 0);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [picks, setPicks] = useState(Array(needed).fill(''));
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { setPicks(Array(needed).fill('')); }, [needed]);

  const share = needed ? Math.floor(Number(amount || 0) / needed) : 0;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await axios.post(`${apiUrl}/api/loans/request`, { amount, reason, guarantor_ids: picks.filter(Boolean) }, auth());
      setAmount(''); setReason(''); setPicks(Array(needed).fill(''));
      onDone(needed ? 'Request sent. Your guarantors have been asked to accept.' : 'Request sent to your group admin.');
    } catch (err) {
      setMsg(errorText(err, 'Could not send the request.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card
      title="Ask for a loan"
      intro={settings?.minimum_loan_savings ? `You need at least ${money(settings.minimum_loan_savings)} in savings to borrow.` : undefined}
    >
      <Alert tone="danger">{msg}</Alert>
      <form onSubmit={submit}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0 14px' }}>
          <Field label="Amount (KSh)" htmlFor="loan-amount">
            <input id="loan-amount" className="ui-input" type="number" min="1" required value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="What is it for?" htmlFor="loan-reason" hint="Optional. Your admin sees this.">
            <input id="loan-reason" className="ui-input" type="text" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        </div>
        {needed > 0 && (
          <fieldset style={{ border: 'none', padding: 0, margin: '0 0 8px' }}>
            <legend className="ui-label" style={{ fontSize: '0.875rem', marginBottom: 4 }}>
              Choose {needed} guarantor{needed > 1 ? 's' : ''}
            </legend>
            <p className="ui-muted" style={{ fontSize: '0.875rem', margin: '0 0 10px' }}>
              Each guarantor gets a notification and can accept or decline.
              {amount > 0 && ` If they accept, ${money(share)} of their savings is held until you repay.`}
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0 14px' }}>
              {picks.map((p, i) => (
                <Field key={i} label={`Guarantor ${i + 1}`} htmlFor={`g-${i}`}>
                  <select
                    id={`g-${i}`}
                    className="ui-input"
                    required
                    value={p}
                    onChange={(e) => setPicks(picks.map((x, j) => (j === i ? e.target.value : x)))}
                  >
                    <option value="">Choose a member</option>
                    {members.filter((m) => m._id === p || !picks.includes(m._id)).map((m) => (
                      <option key={m._id} value={m._id}>{m.full_name}</option>
                    ))}
                  </select>
                </Field>
              ))}
            </div>
            {members.length < needed && (
              <Alert tone="warn">Your group needs {needed} guarantors per loan but has only {members.length} other member{members.length === 1 ? '' : 's'} on the app.</Alert>
            )}
          </fieldset>
        )}
        <Button type="submit" icon={Send} disabled={busy}>{busy ? 'Sending…' : 'Send request'}</Button>
      </form>
    </Card>
  );
}

function GuaranteeRequests({ items, onAnswer }) {
  const open = items.filter((r) => r.my_status === 'pending' && r.loan_status === 'requested');
  const held = items.filter((r) => r.my_status === 'accepted' && ['requested', 'offered', 'active'].includes(r.loan_status));
  if (!open.length && !held.length) return null;
  return (
    <Card
      title="Guarantee requests"
      intro="When you accept, your share is held from your savings until the borrower repays. You cannot withdraw it in the meantime."
    >
      <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 12 }}>
        {open.map((r) => (
          <li key={r.loan_id} className="ui-row" style={{ justifyContent: 'space-between', padding: 12, border: '1px solid var(--line)', borderRadius: 8 }}>
            <div>
              <strong>{r.borrower}</strong> asked you to guarantee a loan of {money(r.loan_amount)}
              <div className="ui-muted" style={{ fontSize: '0.9rem' }}>
                Your share: {money(r.my_share)}{r.reason ? ` · For: ${r.reason}` : ''} · {shortDate(r.requested_at)}
              </div>
            </div>
            <div className="ui-row">
              <Button size="sm" icon={Check} onClick={() => onAnswer(r, 'accept')}>Accept</Button>
              <Button size="sm" variant="secondary" icon={X} onClick={() => onAnswer(r, 'reject')}>Decline</Button>
            </div>
          </li>
        ))}
        {held.map((r) => (
          <li key={r.loan_id} className="ui-row" style={{ justifyContent: 'space-between' }}>
            <span>You guarantee <strong>{r.borrower}</strong>'s loan</span>
            <Badge tone="info" icon={ShieldCheck}>{money(r.my_share)} held</Badge>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function LoanCard({ loan, asAdmin, members, actions }) {
  const state = loanState(loan, asAdmin);
  const allAccepted = (loan.guarantors || []).every((g) => g.status === 'accepted');
  const [offering, setOffering] = useState(false);
  const [repay, setRepay] = useState('');
  const borrower = loan.member_id?.full_name;

  return (
    <article className="ui-card" style={{ boxShadow: 'none' }}>
      <div className="ui-row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div style={{ fontSize: '1.15rem', fontWeight: 700 }}>
            {asAdmin && borrower ? `${borrower} · ` : ''}{money(loan.amount)}
          </div>
          <div className="ui-muted" style={{ fontSize: '0.9rem' }}>
            Asked {shortDate(loan.createdAt)}{loan.reason ? ` · ${loan.reason}` : ''}
          </div>
        </div>
        <Badge tone={state.tone}>{state.label}</Badge>
      </div>

      <Guarantors loan={loan} canReplace={!asAdmin && loan.status === 'requested'} members={members} onReplace={actions.replace} />

      {['offered', 'active', 'completed'].includes(loan.status) && <Terms loan={loan} />}

      {['active', 'completed'].includes(loan.status) && loan.disbursed_at && (
        <p className="ui-row" style={{ margin: '14px 0 0' }}>
          <Banknote size={17} aria-hidden="true" style={{ color: 'var(--brand)' }} />
          <span>
            Paid out {money(loan.disbursed_amount)} on {shortDate(loan.disbursed_at)}
            {loan.disbursement_note && <span className="ui-muted"> · {loan.disbursement_note}</span>}
          </span>
        </p>
      )}
      {loan.status === 'active' && !loan.disbursed_at && !asAdmin && (
        <p className="ui-muted" style={{ margin: '14px 0 0' }}>
          Your admin has not yet recorded handing the money to you. You will get a notification when they do.
        </p>
      )}
      {loan.status === 'active' && !loan.disbursed_at && asAdmin && (
        <PayoutForm loan={loan} onSubmit={actions.disburse} />
      )}

      {loan.status === 'active' && (
        <p style={{ margin: '14px 0 0' }}>
          Balance left: <strong>{money(loan.total_due)}</strong>
          {loan.due_date && <span className="ui-muted"> · first payment due {shortDate(loan.due_date)}</span>}
        </p>
      )}

      {/* Borrower actions */}
      {!asAdmin && loan.status === 'offered' && (
        <div className="ui-row" style={{ marginTop: 14 }}>
          <Button icon={Check} onClick={() => actions.answerOffer(loan, 'accept')}>Accept these terms</Button>
          <Button variant="secondary" icon={X} onClick={() => actions.answerOffer(loan, 'reject')}>Turn down</Button>
        </div>
      )}
      {!asAdmin && loan.status === 'active' && (
        <form
          className="ui-row"
          style={{ marginTop: 14, alignItems: 'flex-end' }}
          onSubmit={(e) => { e.preventDefault(); actions.repay(loan, repay).then((ok) => ok && setRepay('')); }}
        >
          <div className="ui-field" style={{ marginBottom: 0 }}>
            <label htmlFor={`repay-${loan.id}`}>Record a repayment (KSh)</label>
            <input id={`repay-${loan.id}`} className="ui-input" type="number" min="1" max={loan.total_due} required value={repay} onChange={(e) => setRepay(e.target.value)} style={{ maxWidth: 200 }} />
          </div>
          <Button type="submit" variant="secondary" icon={Send}>Send to admin</Button>
        </form>
      )}

      {/* Admin actions */}
      {asAdmin && loan.status === 'requested' && !offering && (
        <div className="ui-row" style={{ marginTop: 14 }}>
          <Button icon={HandCoins} disabled={!allAccepted} onClick={() => setOffering(true)}>Set terms</Button>
          <Button variant="danger" icon={X} onClick={() => actions.decline(loan)}>Decline</Button>
          {!allAccepted && <span className="ui-muted" style={{ fontSize: '0.875rem' }}>Terms open once every guarantor accepts.</span>}
        </div>
      )}
      {asAdmin && loan.status === 'offered' && (
        <div className="ui-row" style={{ marginTop: 14 }}>
          <span className="ui-muted" style={{ fontSize: '0.9rem' }}>Waiting for {borrower || 'the member'} to accept.</span>
          <Button size="sm" variant="danger" onClick={() => actions.decline(loan)}>Withdraw offer</Button>
        </div>
      )}
      {asAdmin && offering && (
        <OfferForm
          loan={loan}
          defaultRate={actions.defaultRate}
          interestType={actions.interestType}
          onCancel={() => setOffering(false)}
          onSubmit={(l, f) => actions.offer(l, f).then((ok) => ok && setOffering(false))}
        />
      )}

      <RepaymentList loan={loan} asAdmin={asAdmin} onApprove={actions.approve} onReject={actions.reject} onRate={actions.rate} />
    </article>
  );
}

export default function LoansAndRepayments() {
  const isAdmin = (localStorage.getItem('role') || '').toLowerCase() === 'admin';
  const myId = localStorage.getItem('memberId');
  const [view, setView] = useState(isAdmin ? 'group' : 'mine');
  const [loans, setLoans] = useState([]);
  const [guarantees, setGuarantees] = useState([]);
  const [members, setMembers] = useState([]);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null);
  const [failure, setFailure] = useState(null);
  const asAdmin = isAdmin && view === 'group';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [loanRes, gRes, mRes, sRes] = await Promise.all([
        axios.get(`${apiUrl}/api/loans/${asAdmin ? 'group' : 'my'}`, auth()),
        axios.get(`${apiUrl}/api/loans/guarantee-requests`, auth()).catch(() => ({ data: [] })),
        axios.get(`${apiUrl}/api/groups/members`, auth()).catch(() => ({ data: { members: [] } })),
        axios.get(`${apiUrl}/api/groups/settings`, auth()).catch(() => ({ data: null })),
      ]);
      setLoans(loanRes.data || []);
      setGuarantees(gRes.data || []);
      setMembers(
        (mRes.data.members || []).filter((m) => (!m.status || m.status === 'approved') && String(m._id) !== String(myId))
      );
      setSettings(sRes.data);
      setFailure(null);
    } catch (err) {
      setFailure(errorText(err, 'Could not load loans. Check your connection and try again.'));
    } finally {
      setLoading(false);
    }
  }, [asAdmin, myId]);

  useEffect(() => { load(); }, [load]);

  // Runs an action, shows the server's message, reloads
  const run = async (fn, success) => {
    setNotice(null);
    try {
      const res = await fn();
      setNotice({ tone: 'ok', text: success || res?.data?.message || 'Done.' });
      await load();
      return true;
    } catch (err) {
      setNotice({ tone: 'danger', text: errorText(err) });
      return false;
    }
  };

  const actions = {
    defaultRate: settings?.interest_rate,
    interestType: settings?.interest_type || 'once',
    disburse: (loan, f) => run(() => axios.post(`${apiUrl}/api/loans/${loan.id}/disburse`, f, auth()), 'Payout recorded. The member was notified.'),
    replace: (loan, oldId, newId) => run(() => axios.post(`${apiUrl}/api/loans/${loan.id}/replace-guarantor`, { old_member_id: oldId, new_member_id: newId }, auth())),
    answerOffer: (loan, action) => run(
      () => axios.post(`${apiUrl}/api/loans/offer-action`, { loan_id: loan.id, action }, auth()),
      action === 'accept' ? 'Loan accepted. Record repayments here as you pay.' : 'You turned down the offer.'
    ),
    repay: (loan, amount) => run(
      () => axios.post(`${apiUrl}/api/repayments`, { loan_id: loan.id, amount, payment_date: new Date().toISOString().slice(0, 10) }, auth()),
      'Repayment sent. It counts once your admin approves it.'
    ),
    decline: (loan) => {
      const reason = window.prompt(`Decline ${loan.member_id?.full_name || 'this'} loan request? You can add a reason for the member (optional).`, '');
      if (reason === null) return Promise.resolve(false);
      return run(() => axios.post(`${apiUrl}/api/loans/${loan.id}/decline`, { reason }, auth()), 'Loan declined. The member and guarantors were notified.');
    },
    offer: (loan, f) => run(() => axios.post(`${apiUrl}/api/loans/offer`, { loan_id: loan.id, ...f }, auth())),
    approve: (r) => run(() => axios.post(`${apiUrl}/api/repayments/approve`, { repayment_id: r.id }, auth())),
    reject: (r) => run(() => axios.post(`${apiUrl}/api/repayments/reject`, { repayment_id: r.id }, auth())),
    rate: (r, timing_rating) => timing_rating && run(() => axios.post(`${apiUrl}/api/repayments/rate-timing/${r.id}`, { timing_rating }, auth()), 'Timing saved.'),
  };

  const answerGuarantee = (r, action) => run(
    () => axios.post(`${apiUrl}/api/loans/${r.loan_id}/guarantee`, { action }, auth())
  );

  const hasOpenLoan = loans.some((l) => ['requested', 'offered', 'active'].includes(l.status));
  const pendingRepayments = useMemo(
    () => loans.flatMap((l) => (l.repayments || []).filter((r) => r.status === 'pending').map((r) => ({ ...r, loan: l }))),
    [loans]
  );

  const groups = asAdmin
    ? [
        { key: 'action', title: 'Needs a decision', list: loans.filter((l) => ['requested', 'offered'].includes(l.status)) },
        { key: 'active', title: 'Being repaid', list: loans.filter((l) => l.status === 'active') },
        { key: 'done', title: 'Finished and declined', list: loans.filter((l) => ['completed', 'rejected'].includes(l.status)) },
      ]
    : [{ key: 'all', title: 'My loans', list: loans }];

  return (
    <Page>
      <PageHeader
        title="Loans"
        intro={asAdmin
          ? 'Requests from your group, offers you have sent, and repayments to check.'
          : 'Ask for a loan, answer guarantee requests and record what you repay.'}
        actions={<Button variant="secondary" size="sm" icon={RefreshCw} onClick={load}>Refresh</Button>}
      />

      {isAdmin && (
        <div className="ui-tabs" role="tablist" aria-label="Whose loans">
          <button type="button" role="tab" className="ui-tab" aria-selected={view === 'group'} onClick={() => setView('group')}>
            <Users size={16} aria-hidden="true" /> Group loans
          </button>
          <button type="button" role="tab" className="ui-tab" aria-selected={view === 'mine'} onClick={() => setView('mine')}>
            <HandCoins size={16} aria-hidden="true" /> My loans
          </button>
        </div>
      )}

      {notice && <Alert tone={notice.tone} onClose={() => setNotice(null)}>{notice.text}</Alert>}
      <Alert tone="danger">{failure}</Alert>

      {loading && !loans.length ? <Loading label="Loading loans" /> : (
        <>
          {asAdmin && (
            <dl className="ui-stat-row">
              <div className="ui-stat"><dt>Waiting on a decision</dt><dd>{groups[0].list.length}</dd></div>
              <div className="ui-stat"><dt>Loans being repaid</dt><dd>{groups[1].list.length}</dd></div>
              <div className="ui-stat"><dt>Owed to the group</dt><dd>{money(sum(groups[1].list, 'total_due'))}</dd></div>
              <div className="ui-stat"><dt>Repayments to check</dt><dd>{pendingRepayments.length}</dd></div>
            </dl>
          )}

          {asAdmin && pendingRepayments.length > 0 && (
            <Card title="Repayments to check" intro="Approve only what you have received. Approving takes it off the balance.">
              <div className="ui-table-wrap">
                <table className="ui-table">
                  <thead>
                    <tr><th>Member</th><th>Paid on</th><th className="num">Amount</th><th className="num">Balance before</th><th><span className="visually-hidden">Actions</span></th></tr>
                  </thead>
                  <tbody>
                    {pendingRepayments.map((r) => (
                      <tr key={r.id}>
                        <td>{r.loan.member_id?.full_name || 'Member'}</td>
                        <td>{shortDate(r.paid_date)}</td>
                        <td className="num">{money(r.amount)}</td>
                        <td className="num">{money(r.loan.total_due)}</td>
                        <td>
                          <div className="ui-row">
                            <Button size="sm" icon={Check} onClick={() => actions.approve(r)}>Approve</Button>
                            <Button size="sm" variant="danger" icon={X} onClick={() => actions.reject(r)}>Reject</Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <GuaranteeRequests items={guarantees} onAnswer={answerGuarantee} />

          {!asAdmin && !hasOpenLoan && (
            <RequestForm settings={settings} members={members} onDone={(text) => { setNotice({ tone: 'ok', text }); load(); }} />
          )}

          {groups.map((g) => (
            <Card key={g.key} title={g.title}>
              {g.list.length === 0 ? (
                <Empty icon={g.key === 'action' ? Clock : g.key === 'active' ? CircleCheck : g.key === 'done' ? CircleX : HandCoins}
                  title={asAdmin ? 'Nothing here' : 'No loans yet'}>
                  {asAdmin
                    ? (g.key === 'action' ? 'New loan requests from members appear here.' : null)
                    : 'When you ask for a loan it shows here with its guarantors, terms and repayments.'}
                </Empty>
              ) : (
                <div style={{ display: 'grid', gap: 12 }}>
                  {g.list.map((l) => <LoanCard key={l.id} loan={l} asAdmin={asAdmin} members={members} actions={actions} />)}
                </div>
              )}
            </Card>
          ))}
        </>
      )}
    </Page>
  );
}
