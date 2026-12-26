// Permission tests against a real MongoDB engine running in memory.
// Two chamas (A and B) are created; each test checks that people in one
// chama cannot read or change the other's members, loans or repayments.
// Run with: npm test
process.env.JWT_SECRET = 'test-secret';
process.env.BREVO_API_KEY = process.env.BREVO_API_KEY || 'test';
process.env.OPENAI_API_KEY = process.env.OPENAI_API_KEY || 'test';
process.env.PAYSTACK_SECRET_KEY = 'sk_test_local';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const crypto = require('crypto');

const Member = require('../models/Member');
const Group = require('../models/Group');
const Loan = require('../models/Loan');
const LoanRepayment = require('../models/LoanRepayment');
const brevoEmailService = require('../services/brevoEmailService');
const Savings = require('../models/Savings');
const Invitation = require('../models/Invitation');
const WithdrawalRequest = require('../models/WithdrawalRequest');
const Subscription = require('../models/Subscription');
const paystackService = require('../services/paystackService');

let mongo, app, db = {};
let lastResetToken = null;

// Same token shape routes/auth.js issues at login
const loginToken = (m) => jwt.sign(
    { id: m._id, phone: m.phone, email: m.email, is_admin: m.is_admin },
    process.env.JWT_SECRET,
    { expiresIn: '24h' }
);
const auth = (m) => ({ Authorization: `Bearer ${loginToken(m)}` });

before(async () => {
    // A one-node replica set, because withdrawals use transactions (as on Atlas)
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(mongo.getUri());

    // Capture reset links instead of emailing them
    brevoEmailService.sendPasswordResetEmail = async (email, name, token) => { lastResetToken = token; };
    brevoEmailService.sendVerificationEmail = async () => {};
    brevoEmailService.sendGroupInvitationEmail = async () => {};
    brevoEmailService.sendNewMemberNotification = async () => {};
    brevoEmailService.sendAdminNotification = async () => {};
    brevoEmailService.sendNotificationEmail = async () => {};

    const subs = require('../routes/subscriptions');
    app = express();
    app.post('/api/subscriptions/webhook', express.raw({ type: 'application/json' }), subs.webhookHandler);
    app.use(express.json());
    app.use('/api/subscriptions', subs.router);
    app.use('/api/invites', require('../routes/invites'));
    app.use('/api/groups', require('../routes/groups'));
    app.use('/api/withdrawals', require('../routes/withdrawals'));
    app.use('/api/auth', require('../routes/auth'));
    app.use('/api/loans', require('../routes/Loans'));
    app.use('/api/notifications', require('../routes/notifications'));
    app.use('/api/repayments', require('../routes/repayments'));
    app.use('/api/savings', require('../routes/savings'));
    app.use('/api/table-banking', require('../routes/tableBanking'));

    const groupA = await Group.create({ group_name: 'chama a' });
    const groupB = await Group.create({ group_name: 'chama b' });
    const mk = (o) => Member.create({ password: 'x', status: 'approved', ...o });

    db.groupA = groupA; db.groupB = groupB;
    db.adminA = await mk({ full_name: 'Admin A', phone: '254700000001', email: 'a@test.local', group_id: groupA._id, role: 'admin', is_admin: true });
    db.memberA = await mk({ full_name: 'Member A', phone: '254700000002', email: 'ma@test.local', email_verified: true, group_id: groupA._id });
    db.pendingA = await mk({ full_name: 'Pending A', phone: '254700000003', group_id: groupA._id, status: 'pending' });
    db.adminB = await mk({ full_name: 'Admin B', phone: '254700000004', group_id: groupB._id, role: 'admin', is_admin: true });
    db.memberB = await mk({ full_name: 'Member B', phone: '254700000005', group_id: groupB._id }); // no email

    db.loanA = await Loan.create({ member_id: db.memberA._id, amount: 1000, total_due: 1100, status: 'active' });
    db.loanB = await Loan.create({ member_id: db.memberB._id, amount: 2000, total_due: 2200, status: 'active' });
    db.repA = await LoanRepayment.create({ loan_id: db.loanA._id, amount: 100, paid_date: new Date(), status: 'pending' });
    db.repB = await LoanRepayment.create({ loan_id: db.loanB._id, amount: 200, paid_date: new Date(), status: 'pending' });
});

after(async () => {
    await mongoose.disconnect();
    await mongo.stop();
});

const newLoan = (member) => ({ member_id: member._id, amount: 500, interest_rate: 10, due_date: '2027-01-31', installment_number: 1 });

test('creating a loan needs a login', async () => {
    await request(app).post('/api/loans').send(newLoan(db.memberA)).expect(401);
});

test('a member cannot create loans', async () => {
    await request(app).post('/api/loans').set(auth(db.memberA)).send(newLoan(db.memberA)).expect(403);
});

test('an admin can create a loan only for their own chama', async () => {
    await request(app).post('/api/loans').set(auth(db.adminA)).send(newLoan(db.memberB)).expect(403);
    await request(app).post('/api/loans').set(auth(db.adminA)).send(newLoan(db.memberA)).expect(201);
});

test("an admin's group loan list only shows their chama", async () => {
    const res = await request(app).get('/api/loans/group').set(auth(db.adminA)).expect(200);
    const owners = res.body.map(l => String(l.member_id._id || l.member_id));
    assert.ok(owners.length > 0);
    assert.ok(owners.every(id => id === String(db.memberA._id)));
});

test("an admin cannot change or delete another chama's loan", async () => {
    const body = { amount: 1, interest_rate: 1, due_date: '2027-01-01', installment_number: 1, status: 'active' };
    await request(app).put(`/api/loans/${db.loanB._id}`).set(auth(db.adminA)).send(body).expect(404);
    await request(app).delete(`/api/loans/${db.loanB._id}`).set(auth(db.adminA)).expect(404);
    await request(app).post('/api/loans/offer').set(auth(db.adminA))
        .send({ loan_id: db.loanB._id, amount: 1, interest_rate: 1, due_date: '2027-01-01', installment_number: 1 }).expect(404);
    const still = await Loan.findById(db.loanB._id);
    assert.equal(still.amount, 2000);
});

test('loan details: borrower and their admin yes, others no', async () => {
    await request(app).get(`/api/loans/${db.loanA._id}`).set(auth(db.memberA)).expect(200);
    await request(app).get(`/api/loans/${db.loanA._id}`).set(auth(db.adminA)).expect(200);
    await request(app).get(`/api/loans/${db.loanB._id}`).set(auth(db.memberA)).expect(404);
    await request(app).get(`/api/loans/${db.loanB._id}`).set(auth(db.adminA)).expect(404);
});

test('a member cannot deny or delete other accounts', async () => {
    await request(app).post('/api/auth/deny-member').set(auth(db.memberA)).send({ member_id: db.memberB._id }).expect(403);
    await request(app).delete(`/api/auth/delete-member/${db.memberB._id}`).set(auth(db.memberA)).expect(403);
    assert.ok(await Member.findById(db.memberB._id));
});

test("an admin cannot approve, deny, edit or delete another chama's members", async () => {
    await request(app).post('/api/auth/approve-member').set(auth(db.adminA)).send({ member_id: db.memberB._id }).expect(403);
    await request(app).post('/api/auth/deny-member').set(auth(db.adminA)).send({ member_id: db.memberB._id }).expect(403);
    await request(app).delete(`/api/auth/delete-member/${db.memberB._id}`).set(auth(db.adminA)).expect(403);
    await request(app).post('/api/savings/edit').set(auth(db.adminA)).send({ member_id: db.memberB._id, full_name: 'Hacked', phone: '1' }).expect(403);
    await request(app).post('/api/savings/remove').set(auth(db.adminA)).send({ member_id: db.memberB._id }).expect(403);
    const b = await Member.findById(db.memberB._id);
    assert.equal(b.full_name, 'Member B');
});

test('an admin can still approve and deny in their own chama', async () => {
    await request(app).post('/api/auth/approve-member').set(auth(db.adminA)).send({ member_id: db.pendingA._id }).expect(200);
    await Member.updateOne({ _id: db.pendingA._id }, { status: 'pending' });
    await request(app).post('/api/auth/deny-member').set(auth(db.adminA)).send({ member_id: db.pendingA._id }).expect(200);
    assert.equal(await Member.findById(db.pendingA._id), null);
});

test('repayments: admins only see and act on their own chama', async () => {
    const res = await request(app).get('/api/repayments/pending').set(auth(db.adminA)).expect(200);
    assert.deepEqual(res.body.map(r => String(r.id)), [String(db.repA._id)]);
    await request(app).post('/api/repayments/approve').set(auth(db.adminA)).send({ repayment_id: db.repB._id }).expect(404);
    await request(app).post('/api/repayments/reject').set(auth(db.adminA)).send({ repayment_id: db.repB._id }).expect(404);
    assert.equal((await LoanRepayment.findById(db.repB._id)).status, 'pending');
});

test("a member cannot submit a repayment on someone else's loan", async () => {
    await request(app).post('/api/repayments').set(auth(db.memberA)).send({ loan_id: db.loanB._id, amount: 50, payment_date: '2027-01-01' }).expect(404);
    await request(app).post('/api/repayments').set(auth(db.memberA)).send({ loan_id: db.loanA._id, amount: 50, payment_date: '2027-01-01' }).expect(201);
});

test('removing an admin role takes effect without waiting for the token to expire', async () => {
    const demoted = await Member.create({ full_name: 'Ex Admin', phone: '254700000009', password: 'x', group_id: db.groupA._id, is_admin: true, status: 'approved' });
    const token = { Authorization: `Bearer ${loginToken(demoted)}` }; // token says is_admin: true
    await request(app).get('/api/loans/group').set(token).expect(200);
    await Member.updateOne({ _id: demoted._id }, { is_admin: false, role: 'member' });
    await request(app).get('/api/loans/group').set(token).expect(403);
});

test('a login token cannot be used as a password reset link', async () => {
    const before = await Member.findOne().sort({ _id: 1 });
    await request(app).post(`/api/auth/reset-password/${loginToken(db.memberB)}`).send({ newPassword: 'pwned123' }).expect(400);
    const afterReset = await Member.findById(before._id);
    assert.equal(afterReset.password, before.password);
});

test('a reset link works once and is not a login', async () => {
    lastResetToken = null;
    await request(app).post('/api/auth/request-password-reset').send({ email: 'ma@test.local' }).expect(200);
    assert.ok(lastResetToken);
    await request(app).get('/api/loans/my').set({ Authorization: `Bearer ${lastResetToken}` }).expect(403);
    await request(app).post(`/api/auth/reset-password/${lastResetToken}`).send({ newPassword: 'newpass123' }).expect(200);
    await request(app).post(`/api/auth/reset-password/${lastResetToken}`).send({ newPassword: 'again123' }).expect(400);
});

// ---------- joining ----------

test('signing up as admin with an existing group name is refused', async () => {
    const res = await request(app).post('/api/auth/register').send({
        full_name: 'Intruder', phone: '254711111111', email: 'x@test.local', password: 'pass1234', group_name: 'Chama A', role: 'admin'
    });
    assert.equal(res.status, 409);
    const group = await Group.findById(db.groupA._id);
    assert.notEqual(String(group.admin_id || ''), 'intruder');
    assert.equal(await Member.findOne({ phone: '254711111111' }), null);
});

test('add-email needs the one-time pass from a password login', async () => {
    const res = await request(app).post('/api/auth/add-email').send({ phone: db.memberB.phone, email: 'attacker@test.local' });
    assert.equal(res.status, 401);
    const b = await Member.findById(db.memberB._id);
    assert.ok(!b.email);
});

test('invite link: created without email, joins the right group, approved, works once', async () => {
    const created = await request(app).post('/api/invites/send-invite').set(auth(db.adminA)).send({ recipientName: 'Jane' }).expect(200);
    assert.match(created.body.inviteLink, /\/join\/[A-Z2-9]{8}$/);
    const code = created.body.inviteCode;

    const check = await request(app).post('/api/invites/verify-invite').send({ inviteCode: code }).expect(200);
    assert.equal(check.body.groupName, 'chama a');

    const reg = { full_name: 'Jane', phone: '254722222222', email: 'jane@test.local', password: 'pass1234', group_name: 'chama a', invite_code: code, role: 'admin' };
    await request(app).post('/api/auth/register').send(reg).expect(201);
    const jane = await Member.findOne({ phone: '254722222222' });
    assert.equal(jane.status, 'approved');      // invited by an admin
    assert.equal(jane.is_admin, false);          // invite never makes you admin
    assert.equal(String(jane.group_id), String(db.groupA._id));

    await request(app).post('/api/invites/verify-invite').send({ inviteCode: code }).expect(404); // used up
});

// ---------- money ----------

test("savings: an admin cannot record, change or delete another chama's savings, or record negatives", async () => {
    await request(app).post('/api/savings/admin/add').set(auth(db.adminA)).send({ member_id: db.memberB._id, week_number: 1, amount: 500 }).expect(403);
    await request(app).post('/api/savings/admin/add').set(auth(db.adminA)).send({ member_id: db.memberA._id, week_number: 1, amount: -500 }).expect(400);
    await request(app).post('/api/savings/admin/add').set(auth(db.adminA)).send({ member_id: String(db.memberA._id), week_number: 1, amount: 500 }).expect(201);
    await Savings.create({ member_id: db.memberB._id, week_number: 1, amount: 700 });
    await request(app).post('/api/savings/admin/update').set(auth(db.adminA)).send({ member_id: db.memberB._id, week_number: 1, amount: 1 }).expect(403);
    await request(app).post('/api/savings/admin/delete').set(auth(db.adminA)).send({ member_id: db.memberB._id, week_number: 1 }).expect(403);
    assert.equal((await Savings.findOne({ member_id: db.memberB._id, week_number: 1 })).amount, 700);
});

test('savings saved as text or as ObjectId are both found', async () => {
    await Savings.collection.insertOne({ member_id: String(db.memberA._id), week_number: 2, amount: 300 }); // old-style text id
    const rows = await Savings.find({ member_id: db.memberA._id });
    assert.equal(rows.reduce((t, r) => t + r.amount, 0), 800); // 500 (week 1) + 300 (week 2)
});

test('a member cannot accept a loan that has not been offered', async () => {
    const loan = await Loan.create({ member_id: db.memberA._id, amount: 300, status: 'requested' });
    await request(app).post('/api/loans/offer-action').set(auth(db.memberA)).send({ loan_id: loan._id, action: 'accept' }).expect(400);
    assert.equal((await Loan.findById(loan._id)).status, 'requested');
    await Loan.deleteOne({ _id: loan._id });
});

test('approving a repayment twice only counts once, and a paid-off loan becomes completed', async () => {
    const loan = await Loan.create({ member_id: db.memberA._id, amount: 100, total_due: 100, status: 'active' });
    const rep = await LoanRepayment.create({ loan_id: loan._id, amount: 100, paid_date: new Date(), status: 'pending' });
    const [r1, r2] = await Promise.all([
        request(app).post('/api/repayments/approve').set(auth(db.adminA)).send({ repayment_id: rep._id }),
        request(app).post('/api/repayments/approve').set(auth(db.adminA)).send({ repayment_id: rep._id })
    ]);
    assert.deepEqual([r1.status, r2.status].sort(), [200, 409]);
    const after = await Loan.findById(loan._id);
    assert.equal(after.total_due, 0);
    assert.equal(after.status, 'completed');
    await request(app).post('/api/repayments/reject').set(auth(db.adminA)).send({ repayment_id: rep._id }).expect(409);
});

test('withdrawals: other chamas cannot approve, and pending requests count against the balance', async () => {
    // memberA has 800 saved
    await request(app).post('/api/withdrawals/request').set(auth(db.memberA)).send({ amount: 600, reason: 'school fees', request_type: 'emergency' }).expect(200);
    await request(app).post('/api/withdrawals/request').set(auth(db.memberA)).send({ amount: 600, reason: 'again', request_type: 'emergency' }).expect(400);
    const wr = await WithdrawalRequest.findOne({ member_id: db.memberA._id, status: 'pending' });
    await request(app).put(`/api/withdrawals/admin/process/${wr._id}`).set(auth(db.adminB)).send({ status: 'approved' }).expect(404);
    await request(app).put(`/api/withdrawals/admin/process/${wr._id}`).set(auth(db.adminA)).send({ status: 'approved' }).expect(200);
    await request(app).put(`/api/withdrawals/admin/process/${wr._id}`).set(auth(db.adminA)).send({ status: 'approved' }).expect(404);
    const rows = await Savings.find({ member_id: db.memberA._id });
    assert.equal(rows.reduce((t, r) => t + r.amount, 0), 200);
});

test('with a co-admin, an admin cannot approve their own repayment', async () => {
    await request(app).post(`/api/groups/make-admin/${db.memberA._id}`).set(auth(db.adminA)).expect(200);
    const own = await Loan.create({ member_id: db.adminA._id, amount: 50, total_due: 50, status: 'active' });
    const rep = await LoanRepayment.create({ loan_id: own._id, amount: 50, paid_date: new Date(), status: 'pending' });
    await request(app).post('/api/repayments/approve').set(auth(db.adminA)).send({ repayment_id: rep._id }).expect(403);
    const coAdmin = await Member.findById(db.memberA._id);
    await request(app).post('/api/repayments/approve').set(auth(coAdmin)).send({ repayment_id: rep._id }).expect(200);
});

test('members only see names of others; admins see contact details', async () => {
    const asMember = await request(app).get('/api/groups/members').set(auth(db.memberB)).expect(200);
    assert.ok(asMember.body.members.every(m => m.phone === undefined && m.email === undefined));
    const asAdmin = await request(app).get('/api/groups/members').set(auth(db.adminB)).expect(200);
    assert.ok(asAdmin.body.members.some(m => m.phone));
});

test('admin loan list never includes password hashes or codes', async () => {
    const res = await request(app).get('/api/loans/group').set(auth(db.adminA)).expect(200);
    const text = JSON.stringify(res.body);
    assert.ok(!text.includes('password') && !text.includes('otp') && !text.includes('verification_code'));
});

// ---------- payments ----------

const fakePaystack = (over) => { paystackService.verifySubscription = async (reference) => ({ success: true, reference, currency: 'KES', customer: { email: 'b@x' }, ...over }); };

test('subscription: paying less than the plan price activates nothing', async () => {
    fakePaystack({ amount: 100, metadata: { member_id: String(db.memberB._id) } }); // KSh 1
    await request(app).post('/api/subscriptions/verify/REF-CHEAP').set(auth(db.memberB)).send({ plan: 'monthly' }).expect(400);
    assert.equal(await Subscription.findOne({ member_id: db.memberB._id }), null);
});

test("subscription: a payment can't be reused or claimed by someone else", async () => {
    fakePaystack({ amount: 10000, metadata: { member_id: String(db.memberB._id) } }); // KSh 100 = monthly
    await request(app).post('/api/subscriptions/verify/REF-OK').set(auth(db.memberB)).send({}).expect(200);
    const first = (await Subscription.findOne({ member_id: db.memberB._id })).expires_at.getTime();
    await request(app).post('/api/subscriptions/verify/REF-OK').set(auth(db.memberB)).send({}).expect(200);
    const second = (await Subscription.findOne({ member_id: db.memberB._id })).expires_at.getTime();
    assert.equal(second, first); // not extended again
    await request(app).post('/api/subscriptions/verify/REF-OK').set(auth(db.memberA)).send({}).expect(403);
    await request(app).post('/api/subscriptions/verify/STMT-123').set(auth(db.memberB)).send({}).expect(400);
});

test('webhook: accepts correctly signed raw bodies and rejects bad signatures', async () => {
    const body = JSON.stringify({ event: 'charge.success', data: { reference: 'REF-HOOK', amount: 3000, currency: 'KES', metadata: { member_id: String(db.adminB._id) }, customer: { email: 'none@x' } } });
    const sig = crypto.createHmac('sha512', process.env.PAYSTACK_SECRET_KEY).update(body).digest('hex');
    await request(app).post('/api/subscriptions/webhook').set('Content-Type', 'application/json').set('x-paystack-signature', 'bad').send(body).expect(400);
    await request(app).post('/api/subscriptions/webhook').set('Content-Type', 'application/json').set('x-paystack-signature', sig).send(body).expect(200);
    const sub = await Subscription.findOne({ member_id: db.adminB._id });
    assert.equal(sub.plan_type, 'weekly');
});

test('merry-go-round: payments add up per turn, payout moves the turn once, other chamas are refused', async () => {
    const Contribution = require('../models/Contribution');
    const group = await Group.create({ group_name: 'mgr chama', group_type: 'table_banking' });
    const mk = (o) => Member.create({ password: 'x', status: 'approved', group_id: group._id, ...o });
    const admin = await mk({ full_name: 'MGR Admin', phone: '254711000001', role: 'admin', is_admin: true });
    const m1 = await mk({ full_name: 'MGR One', phone: '254711000002' });
    const m2 = await mk({ full_name: 'MGR Two', phone: '254711000003' });
    await mk({ full_name: 'MGR Pending', phone: '254711000004', status: 'pending' });

    // Only admins start, and the amount must be positive
    await request(app).post('/api/table-banking/start-cycle').set(auth(m1)).send({ contributionAmount: 500, frequency: 'monthly', startDate: '2027-01-01' }).expect(403);
    await request(app).post('/api/table-banking/start-cycle').set(auth(admin)).send({ contributionAmount: -5, frequency: 'monthly', startDate: '2027-01-01' }).expect(400);
    const start = await request(app).post('/api/table-banking/start-cycle').set(auth(admin)).send({ contributionAmount: 500, frequency: 'monthly', startDate: '2027-01-01' }).expect(200);
    const cycle = start.body.cycle;
    assert.equal(cycle.member_order.length, 3, 'pending members are left out of the rotation');
    assert.equal(cycle.total_expected_per_round, 1500);
    assert.equal(await Contribution.countDocuments({ cycle_id: cycle._id, round: 1 }), 3);

    // Another chama's admin can't record or pay out
    await request(app).post('/api/table-banking/record-contribution').set(auth(db.adminA)).send({ memberId: m1._id, amount: 500, cycleId: cycle._id }).expect(404);
    await request(app).post('/api/table-banking/progress-cycle').set(auth(db.adminA)).send({ cycleId: cycle._id }).expect(404);
    // Nothing collected yet: no payout
    await request(app).post('/api/table-banking/progress-cycle').set(auth(admin)).send({ cycleId: cycle._id }).expect(400);

    // Partial payments add up, and a full payment can't be recorded twice
    const part = await request(app).post('/api/table-banking/record-contribution').set(auth(admin)).send({ memberId: m1._id, amount: 200, cycleId: cycle._id }).expect(200);
    assert.equal(part.body.contribution.status, 'partially_paid');
    const full = await request(app).post('/api/table-banking/record-contribution').set(auth(admin)).send({ memberId: m1._id, amount: 300, cycleId: cycle._id }).expect(200);
    assert.equal(full.body.contribution.status, 'paid');
    assert.equal(full.body.contribution.paid_amount, 500);
    await request(app).post('/api/table-banking/record-contribution').set(auth(admin)).send({ memberId: m1._id, amount: 100, cycleId: cycle._id }).expect(400);
    await request(app).post('/api/table-banking/record-contribution').set(auth(admin)).send({ memberId: m2._id, amount: 500, cycleId: cycle._id }).expect(200);

    // The admin page shows this turn's totals
    const dash = await request(app).get('/api/table-banking/admin-dashboard').set(auth(admin)).expect(200);
    assert.equal(dash.body.roundSummary.round, 1);
    assert.equal(dash.body.roundSummary.collected, 1000);
    assert.equal(dash.body.roundSummary.paid_count, 2);

    // Two payouts at the same moment: only one goes through
    const [p1, p2] = await Promise.all([
        request(app).post('/api/table-banking/progress-cycle').set(auth(admin)).send({ cycleId: cycle._id }),
        request(app).post('/api/table-banking/progress-cycle').set(auth(admin)).send({ cycleId: cycle._id }),
    ]);
    assert.deepEqual([p1.status, p2.status].sort(), [200, 409]);

    const TableBankingCycle = require('../models/TableBankingCycle');
    const after1 = await TableBankingCycle.findById(cycle._id).lean();
    assert.equal(after1.current_recipient_position, 2);
    const first = after1.member_order.find(o => o.position === 1);
    assert.equal(first.has_received, true);
    assert.equal(first.amount_received, 1000);
    assert.equal(await Contribution.countDocuments({ cycle_id: cycle._id, round: 2 }), 3, 'turn 2 gets fresh rows');

    // Payments now go to turn 2, not the old rows
    const r2 = await request(app).post('/api/table-banking/record-contribution').set(auth(admin)).send({ memberId: m1._id, amount: 500, cycleId: cycle._id }).expect(200);
    assert.equal(r2.body.contribution.round, 2);

    // Finish turns 2 and 3; the cycle completes
    await request(app).post('/api/table-banking/progress-cycle').set(auth(admin)).send({ cycleId: cycle._id }).expect(200);
    await request(app).post('/api/table-banking/record-contribution').set(auth(admin)).send({ memberId: m2._id, amount: 500, cycleId: cycle._id }).expect(200);
    const last = await request(app).post('/api/table-banking/progress-cycle').set(auth(admin)).send({ cycleId: cycle._id }).expect(200);
    assert.equal(last.body.cycle.status, 'completed');
    await request(app).post('/api/table-banking/record-contribution').set(auth(admin)).send({ memberId: m2._id, amount: 500, cycleId: cycle._id }).expect(404);
});

test('statement: loans received, repayments and balance use the real loan fields', async () => {
    const statementService = require('../services/statementService');
    const group = await Group.create({ group_name: 'statement chama' });
    const m = await Member.create({ full_name: 'Stmt Member', phone: '254722000001', password: 'x', status: 'approved', group_id: group._id });
    const open = await Loan.create({ member_id: m._id, amount: 1000, total_due: 700, status: 'active', due_date: new Date(Date.now() - 86400000) });
    const done = await Loan.create({ member_id: m._id, amount: 500, total_due: 0, status: 'completed' });
    await Loan.create({ member_id: m._id, amount: 9000, status: 'requested' });
    await LoanRepayment.create({ loan_id: open._id, amount: 400, paid_date: new Date(), status: 'approved' });
    await LoanRepayment.create({ loan_id: done._id, amount: 550, paid_date: new Date(), status: 'approved' });
    await LoanRepayment.create({ loan_id: open._id, amount: 999, paid_date: new Date(), status: 'pending' });

    const st = await statementService.generateStatement(m._id);
    assert.equal(st.summary.total_loans_received, 1500, 'requested loans are not counted');
    assert.equal(st.summary.total_repayments, 950, 'pending repayments are not counted');
    assert.equal(st.summary.outstanding_balance, 700);
    assert.equal(st.summary.active_loans, 1);
    assert.equal(st.summary.overdue_loans, 1);
});

test('merry-go-round: admin can set or change the order; on time or late is the admin\'s rating', async () => {
    const Contribution = require('../models/Contribution');
    const TableBankingCycle = require('../models/TableBankingCycle');
    const group = await Group.create({ group_name: 'order chama', group_type: 'table_banking' });
    const mk = (o) => Member.create({ password: 'x', status: 'approved', group_id: group._id, ...o });
    const admin = await mk({ full_name: 'Ord Admin', phone: '254733000001', role: 'admin', is_admin: true });
    const a = await mk({ full_name: 'Ord A', phone: '254733000002' });
    const b = await mk({ full_name: 'Ord B', phone: '254733000003' });
    const ids = [b, admin, a].map(m => String(m._id));
    const past = new Date(Date.now() - 10 * 86400000).toISOString().slice(0, 10); // turn 1 was due 10 days ago

    // A manual order must list every approved member once
    await request(app).post('/api/table-banking/start-cycle').set(auth(admin))
        .send({ contributionAmount: 100, frequency: 'weekly', startDate: past, orderMode: 'manual', memberOrder: [ids[0], ids[0], ids[2]] }).expect(400);
    const start = await request(app).post('/api/table-banking/start-cycle').set(auth(admin))
        .send({ contributionAmount: 100, frequency: 'weekly', startDate: past, orderMode: 'manual', memberOrder: ids }).expect(200);
    const cycleId = start.body.cycle._id;
    assert.deepEqual(start.body.cycle.member_order.map(o => String(o.member_id)), ids);

    // Recording is done after the fact, so the app does not judge timing itself
    const rec = await request(app).post('/api/table-banking/record-contribution').set(auth(admin)).send({ memberId: a._id, amount: 100, cycleId }).expect(200);
    assert.equal(rec.body.contribution.status, 'paid');
    assert.equal(rec.body.contribution.timing_rating, 'not_rated');

    // The admin rates it late: it shows as paid late, still counts as paid, can't be recorded again
    const row = await Contribution.findOne({ cycle_id: cycleId, member_id: a._id, round: 1 });
    await request(app).post(`/api/table-banking/contributions/${row._id}/rate-timing`).set(auth(admin)).send({ timing_rating: 'late' }).expect(200);
    assert.equal((await Contribution.findById(row._id)).status, 'late');
    await request(app).post('/api/table-banking/record-contribution').set(auth(admin)).send({ memberId: a._id, amount: 100, cycleId }).expect(400);
    const dash = await request(app).get('/api/table-banking/admin-dashboard').set(auth(admin)).expect(200);
    assert.equal(dash.body.roundSummary.paid_count, 1, 'a late full payment still counts as paid');
    const perf = dash.body.members.find(m => String(m._id) === String(a._id)).performance;
    assert.equal(perf.latePayments, 1);
    assert.equal(perf.percentage, 0);

    // Changing the rating back updates the status and is kept on later saves
    await request(app).post(`/api/table-banking/contributions/${row._id}/rate-timing`).set(auth(admin)).send({ timing_rating: 'on_time', rating_notes: 'M-Pesa was down' }).expect(200);
    const again = await Contribution.findById(row._id); again.notes = 'touched'; await again.save();
    const fin = await Contribution.findById(row._id);
    assert.equal(fin.timing_rating, 'on_time');
    assert.equal(fin.status, 'paid');

    // Pay out turn 1 (B), then swap the remaining turns
    await request(app).post('/api/table-banking/progress-cycle').set(auth(admin)).send({ cycleId }).expect(200);
    // Turn 1 is done, so B can't be moved
    await request(app).post('/api/table-banking/reorder').set(auth(admin)).send({ cycleId, order: [ids[0], ids[2]] }).expect(400);
    await request(app).post('/api/table-banking/reorder').set(auth(db.adminA)).send({ cycleId, order: [ids[2], ids[1]] }).expect(404);
    await request(app).post('/api/table-banking/reorder').set(auth(a)).send({ cycleId, order: [ids[2], ids[1]] }).expect(403);
    await request(app).post('/api/table-banking/reorder').set(auth(admin)).send({ cycleId, order: [ids[2], ids[1]] }).expect(200);

    const c = await TableBankingCycle.findById(cycleId).lean();
    const byPos = Object.fromEntries(c.member_order.map(o => [o.position, String(o.member_id)]));
    assert.deepEqual([byPos[1], byPos[2], byPos[3]], [ids[0], ids[2], ids[1]]);
    assert.equal(c.member_order.find(o => o.position === 1).has_received, true, 'paid-out turn untouched');
});

test('loan lists carry an id and the borrower name, so the loans page can act on them', async () => {
    const res = await request(app).get('/api/loans/group').set(auth(db.adminA)).expect(200);
    assert.ok(res.body.length > 0);
    for (const l of res.body) {
        assert.equal(l.id, String(l._id));
        assert.equal(typeof l.member_id.full_name, 'string');
    }
    const mine = await request(app).get('/api/loans/my').set(auth(db.memberA)).expect(200);
    assert.ok(mine.body.every(l => l.id === String(l._id)));
});

test('someone not on the app: admin records any number of weeks, invites them, and their savings move to them on sign-up', async () => {
    const plain = await Member.create({ full_name: 'Plain Member', phone: '254799000333', password: 'x', status: 'approved', group_id: db.groupA._id });
    const add = (body, who = db.adminA) => request(app).post('/api/savings/non-members/add').set(auth(who)).send(body);
    await add({ full_name: 'Grace Akinyi', phone: '254799000111', week_number: 1, amount: 300 }).expect(200);
    // a second week for the same person used to be refused
    await add({ full_name: 'Grace Akinyi', week_number: 2, amount: 400 }).expect(200);
    await add({ full_name: 'Grace Akinyi', week_number: 2, amount: 400 }).expect(400); // same week twice

    const nmId = `non-member-${db.groupA._id}-grace-akinyi`;
    // picking her from the member list also records
    await request(app).post('/api/savings/admin/add').set(auth(db.adminA)).send({ member_id: nmId, week_number: 3, amount: 500 }).expect(201);
    // another chama's admin cannot
    await request(app).post('/api/savings/admin/add').set(auth(db.adminB)).send({ member_id: nmId, week_number: 4, amount: 500 }).expect(404);
    assert.equal(await Savings.countDocuments({ member_id: nmId, is_non_member: true }), 3);

    // invite linked to her savings; only her group's admin can make it
    await request(app).post('/api/invites/send-invite').set(auth(db.adminB)).send({ recipientName: 'Grace', nonMemberId: nmId }).expect(400);
    await request(app).post('/api/invites/send-invite').set(auth(plain)).send({ recipientName: 'Grace', nonMemberId: nmId }).expect(400);
    const inv = await request(app).post('/api/invites/send-invite').set(auth(db.adminA)).send({ recipientName: 'Grace Akinyi', nonMemberId: nmId }).expect(200);
    const again = await request(app).post('/api/invites/send-invite').set(auth(db.adminA)).send({ recipientName: 'Grace Akinyi', nonMemberId: nmId }).expect(200);
    assert.equal(again.body.inviteCode, inv.body.inviteCode, 'same link reused');

    // the admin sees her as invited, not joined yet; other chamas do not see it
    let list = await request(app).get('/api/invites/group').set(auth(db.adminA)).expect(200);
    let row = list.body.invites.find(i => i.name === 'Grace Akinyi');
    assert.equal(row.state, 'waiting');
    assert.ok(row.invite_link);
    const listB = await request(app).get('/api/invites/group').set(auth(db.adminB)).expect(200);
    assert.ok(!listB.body.invites.some(i => i.name === 'Grace Akinyi'));
    await request(app).get('/api/invites/group').set(auth(plain)).expect(403);

    // she signs up with the link (different phone, so only the invite can link her)
    await request(app).post('/api/auth/register').send({
        full_name: 'Grace A.', phone: '254799000222', email: 'grace@test.local', password: 'Passw0rd!x',
        group_name: 'chama a', invite_code: inv.body.inviteCode
    }).expect(r => assert.ok(r.status < 300, `register ${r.status} ${JSON.stringify(r.body)}`));
    const grace = await Member.findOne({ email: 'grace@test.local' });
    assert.equal(await Savings.countDocuments({ member_id: grace._id }), 3, 'her recorded savings are now hers');
    assert.equal(await Savings.countDocuments({ member_id: nmId }), 0);

    list = await request(app).get('/api/invites/group').set(auth(db.adminA)).expect(200);
    row = list.body.invites.find(i => i.name === 'Grace Akinyi');
    assert.equal(row.state, 'joined');
    assert.equal(row.joined_as, 'Grace A.');
    assert.equal(row.invite_link, null);
});

test('admins can cancel invites for their chama; others cannot', async () => {
    const inv = await request(app).post('/api/invites/send-invite').set(auth(db.memberA)).send({ recipientName: 'Cousin Tom' }).expect(200);
    const invite = await Invitation.findOne({ invite_code: inv.body.inviteCode });
    await request(app).delete(`/api/invites/cancel-invite/${invite._id}`).set(auth(db.adminB)).expect(404);
    await request(app).delete(`/api/invites/cancel-invite/${invite._id}`).set(auth(db.adminA)).expect(200);
    const list = await request(app).get('/api/invites/group').set(auth(db.adminA)).expect(200);
    assert.equal(list.body.invites.find(i => i.id === String(invite._id)).state, 'cancelled');
});

test('guarantors: group setting, notifications, accept/reject/replace, savings held until repaid', async () => {
    const Notification = require('../models/Notification');
    const group = await Group.create({ group_name: 'guarantee chama', minimum_loan_savings: 0 });
    const mk = (o) => Member.create({ password: 'x', status: 'approved', group_id: group._id, ...o });
    const admin = await mk({ full_name: 'G Admin', phone: '254744000001', role: 'admin', is_admin: true });
    group.admin_id = admin._id; await group.save();
    const borrower = await mk({ full_name: 'Borrower B', phone: '254744000002' });
    const g1 = await mk({ full_name: 'Guarantor One', phone: '254744000003' });
    const g2 = await mk({ full_name: 'Guarantor Two', phone: '254744000004' });
    const g3 = await mk({ full_name: 'Guarantor Three', phone: '254744000005' });
    for (const [m, amt] of [[g1, 3000], [g2, 3000], [g3, 200]]) await Savings.create({ member_id: m._id, week_number: 1, amount: amt });

    // members cannot change the rule; admins can
    await request(app).put('/api/groups/settings').set(auth(borrower)).send({ loan_guarantors_required: 2 }).expect(403);
    await request(app).put('/api/groups/settings').set(auth(admin)).send({ loan_guarantors_required: 5 }).expect(400);
    await request(app).put('/api/groups/settings').set(auth(admin)).send({ loan_guarantors_required: 2 }).expect(200);

    const ask = (body) => request(app).post('/api/loans/request').set(auth(borrower)).send(body);
    await ask({ amount: 4000 }).expect(400);
    await ask({ amount: 4000, guarantor_ids: [borrower._id, g1._id] }).expect(400);
    await ask({ amount: 4000, guarantor_ids: [g1._id, db.memberB._id] }).expect(400); // other chama
    const req1 = await ask({ amount: 4000, guarantor_ids: [g1._id, g2._id] }).expect(201);
    const loanId = req1.body.loan_id;

    // both guarantors are notified; shares split the loan
    assert.equal(await Notification.countDocuments({ member_id: g1._id, type: 'guarantor_request' }), 1);
    const reqs = await request(app).get('/api/loans/guarantee-requests').set(auth(g1)).expect(200);
    assert.equal(reqs.body[0].my_share, 2000);
    assert.equal(reqs.body[0].borrower, 'Borrower B');

    const offer = (amount) => request(app).post('/api/loans/offer').set(auth(admin))
        .send({ loan_id: loanId, amount, interest_rate: 10, due_date: '2027-03-01', installment_number: 2 });
    await offer(4000).expect(400); // not everyone accepted yet

    await request(app).post(`/api/loans/${loanId}/guarantee`).set(auth(g3)).send({ action: 'accept' }).expect(404); // not asked
    await request(app).post(`/api/loans/${loanId}/guarantee`).set(auth(g1)).send({ action: 'accept' }).expect(200);
    await request(app).post(`/api/loans/${loanId}/guarantee`).set(auth(g1)).send({ action: 'accept' }).expect(400); // already answered
    await request(app).post(`/api/loans/${loanId}/guarantee`).set(auth(g2)).send({ action: 'reject' }).expect(200);
    assert.equal(await Notification.countDocuments({ member_id: borrower._id, type: 'guarantor_response' }), 2);

    // the borrower replaces the one who declined
    await request(app).post(`/api/loans/${loanId}/replace-guarantor`).set(auth(borrower)).send({ old_member_id: g1._id, new_member_id: g3._id }).expect(400); // g1 accepted
    await request(app).post(`/api/loans/${loanId}/replace-guarantor`).set(auth(borrower)).send({ old_member_id: g2._id, new_member_id: g3._id }).expect(200);
    // g3 has only KSh 200 free, so cannot cover KSh 2,000
    await request(app).post(`/api/loans/${loanId}/guarantee`).set(auth(g3)).send({ action: 'accept' }).expect(400);
    await Savings.create({ member_id: g3._id, week_number: 2, amount: 2500 });
    await request(app).post(`/api/loans/${loanId}/guarantee`).set(auth(g3)).send({ action: 'accept' }).expect(200);
    assert.equal(await Notification.countDocuments({ member_id: admin._id, type: 'loan_ready_for_terms' }), 1);

    await offer(5000).expect(400); // more than the guarantors covered
    await offer(4000).expect(200);

    // g1 has 3000 saved with 2000 held: can take out 1000, not 1500
    const wd = (amt) => request(app).post('/api/withdrawals/request').set(auth(g1)).send({ amount: amt, reason: 'school fees', request_type: 'emergency' });
    const tooMuch = await wd(1500);
    assert.equal(tooMuch.status, 400);
    assert.match(tooMuch.body.message, /held for loans you guarantee/);
    const ok = await wd(1000);
    assert.ok(ok.status < 300, JSON.stringify(ok.body));

    // repaid: the hold is released
    await Loan.updateOne({ _id: loanId }, { status: 'completed' });
    const { availableSavings } = require('../services/guarantees');
    assert.equal((await availableSavings(g3._id)).locked, 0);

    // the bell: list and mark read
    const bell = await request(app).get('/api/notifications').set(auth(borrower)).expect(200);
    assert.ok(bell.body.unread >= 2);
    await request(app).post('/api/notifications/read').set(auth(borrower)).send({}).expect(200);
    assert.equal((await request(app).get('/api/notifications').set(auth(borrower))).body.unread, 0);

    // an admin cannot jump a loan straight to active
    const other = await Loan.create({ member_id: borrower._id, amount: 100, status: 'requested' });
    await request(app).put(`/api/loans/${other._id}`).set(auth(admin)).send({ amount: 100, interest_rate: 5, due_date: '2027-01-01', installment_number: 1, status: 'active' }).expect(400);
    await request(app).put(`/api/loans/${other._id}`).set(auth(admin)).send({ amount: 100, interest_rate: 5, due_date: '2027-01-01', installment_number: 1, status: 'approved' }).expect(400);
});

test('admin can decline a loan request; repayments carry an id', async () => {
    const loan = await Loan.create({ member_id: db.memberB._id, amount: 700, status: 'requested' });
    await request(app).post(`/api/loans/${loan._id}/decline`).set(auth(db.adminA)).send({ reason: 'x' }).expect(404); // other chama
    await request(app).post(`/api/loans/${loan._id}/decline`).set(auth(db.adminB)).send({ reason: 'Savings too low' }).expect(200);
    assert.equal((await Loan.findById(loan._id)).status, 'rejected');
    await request(app).post(`/api/loans/${loan._id}/decline`).set(auth(db.adminB)).send({}).expect(400); // already declined

    const list = await request(app).get('/api/loans/group').set(auth(db.adminA)).expect(200);
    const withReps = list.body.find(l => l.repayments.length);
    assert.ok(withReps, 'a loan with repayments');
    assert.ok(withReps.repayments.every(r => r.id === String(r._id)));
});

test('interest is a group setting: once or per month; the admin records the payout once', async () => {
    const group = await Group.create({ group_name: 'interest chama' });
    const mk = (o) => Member.create({ password: 'x', status: 'approved', group_id: group._id, ...o });
    const admin = await mk({ full_name: 'Int Admin', phone: '254711100001', role: 'admin', is_admin: true });
    const borrower = await mk({ full_name: 'Int Borrower', phone: '254711100002' });

    // setting: only 'once' or 'monthly'
    await request(app).put('/api/groups/settings').set(auth(admin)).send({ interest_type: 'yearly' }).expect(400);
    await request(app).put('/api/groups/settings').set(auth(admin)).send({ interest_type: 'monthly', interest_rate: 2 }).expect(200);
    const s = await request(app).get('/api/groups/settings').set(auth(borrower)).expect(200);
    assert.equal(s.body.interest_type, 'monthly');

    // 10,000 at 2% per month over 3 months = 10,600
    const loan = await Loan.create({ member_id: borrower._id, amount: 10000, status: 'requested' });
    await request(app).post('/api/loans/offer').set(auth(admin))
        .send({ loan_id: loan._id, amount: 10000, interest_rate: 2, due_date: '2027-02-01', installment_number: 3 }).expect(200);
    let l = await Loan.findById(loan._id);
    assert.equal(l.total_due, 10600);
    assert.equal(l.interest_type, 'monthly');

    // charged once: 10,000 at 2% over 3 months = 10,200; 0% is allowed
    await Group.updateOne({ _id: group._id }, { interest_type: 'once' });
    const loan2 = await Loan.create({ member_id: borrower._id, amount: 10000, status: 'requested' });
    await request(app).post('/api/loans/offer').set(auth(admin))
        .send({ loan_id: loan2._id, amount: 10000, interest_rate: 2, due_date: '2027-02-01', installment_number: 3 }).expect(200);
    assert.equal((await Loan.findById(loan2._id)).total_due, 10200);
    const loan3 = await Loan.create({ member_id: borrower._id, amount: 5000, status: 'requested' });
    await request(app).post('/api/loans/offer').set(auth(admin))
        .send({ loan_id: loan3._id, amount: 5000, interest_rate: 0, due_date: '2027-02-01', installment_number: 1 }).expect(200);
    assert.equal((await Loan.findById(loan3._id)).total_due, 5000);

    // payout: not before the member accepts, not by another chama, only once, not above the amount
    await request(app).post(`/api/loans/${loan._id}/disburse`).set(auth(admin)).send({}).expect(400);
    await request(app).post('/api/loans/offer-action').set(auth(borrower)).send({ loan_id: loan._id, action: 'accept' }).expect(200);
    await request(app).post(`/api/loans/${loan._id}/disburse`).set(auth(db.adminA)).send({}).expect(404);
    await request(app).post(`/api/loans/${loan._id}/disburse`).set(auth(admin)).send({ amount: 20000 }).expect(400);
    await request(app).post(`/api/loans/${loan._id}/disburse`).set(auth(admin)).send({ date: '2026-12-20', note: 'M-Pesa QX12' }).expect(200);
    await request(app).post(`/api/loans/${loan._id}/disburse`).set(auth(admin)).send({}).expect(409);
    l = await Loan.findById(loan._id);
    assert.equal(l.disbursed_amount, 10000);
    assert.equal(l.disbursement_note, 'M-Pesa QX12');
    const Notification = require('../models/Notification');
    assert.ok(await Notification.findOne({ member_id: borrower._id, type: 'loan_disbursed' }));
});

test('statement price is KSh 4, and a request started at the old price is still accepted', async () => {
    const StatementRequest = require('../models/StatementRequest');
    const { processStatementPayment } = require('../routes/statements');
    const sent = [];
    brevoEmailService.sendAccountStatement = async (email) => { sent.push(email); };
    const old = await StatementRequest.create({ member_id: db.memberA._id, amount: 10, payment_status: 'pending', payment_reference: 'STMT-old' });
    await processStatementPayment({ reference: 'STMT-old', amount: 1000, currency: 'KES' });
    assert.equal((await StatementRequest.findById(old._id)).payment_status, 'sent');
    const cheap = await StatementRequest.create({ member_id: db.memberA._id, amount: 4, payment_status: 'pending', payment_reference: 'STMT-new' });
    await processStatementPayment({ reference: 'STMT-new', amount: 100, currency: 'KES' }); // underpaid
    assert.equal((await StatementRequest.findById(cheap._id)).payment_status, 'pending');
    await processStatementPayment({ reference: 'STMT-new', amount: 400, currency: 'KES' });
    assert.equal((await StatementRequest.findById(cheap._id)).payment_status, 'sent');
});

test('the server database connection works with the installed driver', async () => {
    // db.js runs on Render at start-up; old driver options there would stop the server
    process.env.MONGO_URI = mongo.getUri();
    const realExit = process.exit;
    process.exit = (code) => { throw new Error(`db.js tried to exit with ${code}`); };
    try {
        await require('../db')();
    } finally {
        process.exit = realExit;
    }
    assert.equal(mongoose.connection.readyState, 1);
});
