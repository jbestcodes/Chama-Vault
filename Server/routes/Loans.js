//routes/loans.js
const express = require('express');
const router = express.Router();
const moment = require('moment');
const Loan = require('../models/Loan');
const LoanRepayment = require('../models/LoanRepayment');
const Member = require('../models/Member');
const { authenticateToken, isAdmin, canManageMember, canManageLoan, managedMemberIds, blockSelfApproval } = require('../middleware/auth');
const Group = require('../models/Group');
const Savings = require('../models/Savings');
const { availableSavings, splitShares } = require('../services/guarantees');
const { notify } = require('../services/notify');

// Total to repay. 'once': rate charged one time. 'monthly': rate charged for each month of the loan.
const loanTotal = (amount, rate, fees, months, type) => {
    const a = Number(amount) || 0, r = Number(rate) || 0, n = Math.max(1, Number(months) || 1);
    const interest = a * r / 100 * (type === 'monthly' ? n : 1);
    return Math.round((a + interest + (Number(fees) || 0)) * 100) / 100;
};
const groupOf = async (memberId) => {
    const m = await Member.findById(memberId).select('group_id');
    return m?.group_id ? Group.findById(m.group_id).select('interest_type') : null;
};

const allGuarantorsAccepted = (loan) => (loan.guarantors || []).every(g => g.status === 'accepted');
const groupAdminIds = async (groupId) =>
    (await Member.find({ group_id: groupId, is_admin: true, status: 'approved' }).select('_id').lean()).map(m => m._id);

// Loans with their repayments attached (plain objects, so the extra field survives res.json)
async function withRepayments(loans) {
    await Loan.populate(loans, { path: 'guarantors.member_id', select: 'full_name' });
    const plain = loans.map(l => (l.toObject ? l.toObject() : l));
    const reps = await LoanRepayment.find({ loan_id: { $in: plain.map(l => l._id) } }).lean();
    return plain.map(l => ({
        ...l,
        id: String(l._id),
        repayments: reps.filter(r => String(r.loan_id) === String(l._id)).map(r => ({ ...r, id: String(r._id) }))
    }));
}

// Create a new loan (admin direct creation)
router.post('/', authenticateToken, isAdmin, async (req, res) => {
    try {
        const { member_id, amount, interest_rate, fees, due_date, installment_number } = req.body;
        if (!member_id || !amount || interest_rate === undefined || interest_rate === '' || !due_date || !installment_number) {
            return res.status(400).json({ message: 'Missing required fields' });
        }

        const borrower = await Member.findById(member_id);
        if (!canManageMember(req.admin, borrower)) {
            return res.status(403).json({ message: 'Can only create loans for members of your group' });
        }

        const interest_type = (await groupOf(member_id))?.interest_type || 'once';
        const total_due = loanTotal(amount, interest_rate, fees, installment_number, interest_type);

        // Create new loan
        const newLoan = new Loan({
            member_id,
            amount,
            interest_rate,
            interest_type,
            installment_amount: Math.round(total_due / Number(installment_number) * 100) / 100,
            fees: fees || 0,
            due_date,
            total_due,
            installment_number,
            status: 'offered' // the member accepts or rejects these terms, like any offer
        });

        await newLoan.save();

        res.status(201).json({
            message: 'Loan created successfully',
            loan: {
                id: newLoan._id,
                member_id,
                amount,
                interest_rate,
                fees,
                due_date,
                total_due,
                installment_number
            }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Member requests a loan (status: 'requested')
router.post('/request', authenticateToken, async (req, res) => {
    try {
        const member_id = req.user.id;
        const { amount, reason } = req.body;
        const guarantorIds = [...new Set((req.body.guarantor_ids || []).map(String))];
        if (!(Number(amount) > 0)) {
            return res.status(400).json({ message: 'Enter a loan amount above 0' });
        }

        const member = await Member.findById(member_id);
        if (!member || member.status !== 'approved') {
            return res.status(403).json({ message: 'Your membership must be approved before you can borrow' });
        }

        // One open loan at a time
        const open = await Loan.findOne({ member_id, status: { $in: ['requested', 'offered', 'active'] } });
        if (open) {
            return res.status(400).json({ message: 'You already have a loan request or an active loan' });
        }

        // Group rule: minimum savings before borrowing
        const group = member.group_id ? await Group.findById(member.group_id) : null;
        const minimum = Number(group?.minimum_loan_savings || 0);
        if (minimum > 0) {
            const saved = (await Savings.find({ member_id })).reduce((sum, s) => sum + Number(s.amount || 0), 0);
            if (saved < minimum) {
                return res.status(400).json({ message: `You need at least KSh ${minimum.toLocaleString()} in savings to request a loan. You have KSh ${saved.toLocaleString()}.` });
            }
        }

        // Guarantors: the group decides how many each loan needs
        const needed = Number(group?.loan_guarantors_required || 0);
        let guarantors = [];
        if (needed > 0) {
            if (guarantorIds.length !== needed) {
                return res.status(400).json({ message: `Choose ${needed} guarantor${needed > 1 ? 's' : ''} from your group` });
            }
            if (guarantorIds.includes(String(member_id))) {
                return res.status(400).json({ message: 'You cannot guarantee your own loan' });
            }
            const people = await Member.find({ _id: { $in: guarantorIds }, group_id: member.group_id, status: 'approved' }).select('_id');
            if (people.length !== needed) {
                return res.status(400).json({ message: 'Guarantors must be approved members of your group' });
            }
            const shares = splitShares(Number(amount), needed);
            guarantors = guarantorIds.map((id, i) => ({ member_id: id, amount: shares[i], status: 'pending' }));
        }

        // Create loan request
        const newLoan = new Loan({
            member_id,
            amount: Number(amount),
            status: 'requested',
            reason: reason || null,
            guarantors
        });

        await newLoan.save();

        if (guarantors.length) {
            for (const g of guarantors) {
                await notify(g.member_id, {
                    type: 'guarantor_request',
                    title: `${member.full_name} asked you to guarantee a loan`,
                    body: `Loan of KSh ${Number(amount).toLocaleString()}. Your share is KSh ${g.amount.toLocaleString()}, which is held from your savings until the loan is repaid. Accept or reject on the Loans page.`,
                    link: '/loans',
                    loan_id: newLoan._id,
                    email: true
                });
            }
        } else {
            await notify(await groupAdminIds(member.group_id), {
                type: 'loan_request', title: `New loan request from ${member.full_name}`,
                body: `KSh ${Number(amount).toLocaleString()}. Set the terms on the Loans page.`, link: '/loans', loan_id: newLoan._id
            });
        }

        res.status(201).json({
            message: guarantors.length ? 'Loan request sent. Your guarantors have been asked to accept.' : 'Loan request sent',
            loan_id: newLoan._id
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Get all loans for the logged-in member
router.get('/my', authenticateToken, async (req, res) => {
    try {
        const memberId = req.user.id;
        const loans = await Loan.find({ member_id: memberId }).sort({ createdAt: -1 });
        res.json(await withRepayments(loans));
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Get all loans for the admin's group (with populate)
router.get('/group', authenticateToken, isAdmin, async (req, res) => {
    try {
        // Members of the groups this admin runs, then their loans
        const memberIds = await managedMemberIds(req.admin);

        // Only the fields the admin screen needs (never password hashes or codes)
        const loans = await Loan.find({ member_id: { $in: memberIds } })
            .populate('member_id', 'full_name phone')
            .sort({ createdAt: -1 });
        res.json(await withRepayments(loans));
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Admin offers loan terms (status: 'offered')
router.post('/offer', authenticateToken, isAdmin, async (req, res) => {
    try {
        const { loan_id, amount, interest_rate, fees, due_date, installment_number } = req.body;
        if (!loan_id || !amount || interest_rate === undefined || interest_rate === '' || !due_date || !installment_number) {
            return res.status(400).json({ message: 'Missing required fields' });
        }

        // Check loan status before offering
        const loan = await Loan.findById(loan_id);
        if (!loan || !(await canManageLoan(req.admin, loan))) {
            return res.status(404).json({ message: 'Loan not found' });
        }
        if (await blockSelfApproval(req.admin, loan.member_id)) {
            return res.status(403).json({ message: 'Another admin must set the terms for your own loan.' });
        }

        if (["active", "rejected", "completed"].includes(loan.status)) {
            return res.status(400).json({ message: 'Cannot offer terms on an already accepted or rejected loan.' });
        }
        if (loan.guarantors?.length) {
            if (!allGuarantorsAccepted(loan)) {
                return res.status(400).json({ message: 'Wait until every guarantor has accepted before setting terms.' });
            }
            const covered = loan.guarantors.reduce((t, g) => t + Number(g.amount || 0), 0);
            if (Number(amount) > covered) {
                return res.status(400).json({ message: `The guarantors covered KSh ${covered.toLocaleString()}. Offer that amount or less.` });
            }
        }

        const interest_type = (await groupOf(loan.member_id))?.interest_type || 'once';
        const total_due = loanTotal(amount, interest_rate, fees, installment_number, interest_type);
        const firstDueDate = moment(due_date);
        const lastDueDate = firstDueDate.clone().add(installment_number - 1, 'months').format('YYYY-MM-DD');
        const installment_amount = (Number(total_due) / Number(installment_number)).toFixed(2);

        await Loan.findByIdAndUpdate(loan_id, {
            amount,
            interest_rate,
            interest_type,
            fees: fees || 0,
            due_date,
            last_due_date: lastDueDate,
            total_due,
            installment_number,
            installment_amount,
            status: 'offered'
        });

        await notify(loan.member_id, {
            type: 'loan_offer', title: 'Your loan terms are ready',
            body: `KSh ${Number(amount).toLocaleString()} at ${interest_rate}% interest ${interest_type === 'monthly' ? 'per month' : 'charged once'}, total to repay KSh ${Number(total_due).toLocaleString()}. Accept or reject on the Loans page.`,
            link: '/loans', loan_id: loan._id, email: true
        });
        res.json({ message: 'Loan offer sent to member' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Member accepts or rejects the loan offer
router.post('/offer-action', authenticateToken, async (req, res) => {
    try {
        const member_id = req.user.id;
        const { loan_id, action } = req.body; // action: 'accept' or 'reject'
        if (!loan_id || !['accept', 'reject'].includes(action)) {
            return res.status(400).json({ message: 'Invalid request' });
        }

        // Only allow the member who requested the loan to accept/reject
        const loan = await Loan.findOne({ _id: loan_id, member_id: member_id });
        if (!loan) {
            return res.status(403).json({ message: 'Not authorized' });
        }
        if (loan.status !== 'offered') {
            return res.status(400).json({ message: 'You can only accept or reject a loan after the admin has offered terms.' });
        }

        const newStatus = action === 'accept' ? 'active' : 'rejected';
        // Conditional update so a double click cannot apply twice
        const updated = await Loan.findOneAndUpdate({ _id: loan_id, status: 'offered' }, { status: newStatus }, { new: true });
        if (!updated) {
            return res.status(409).json({ message: 'This offer was already answered.' });
        }

        res.json({ message: `Loan ${action}ed` });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Admin declines a loan request (or withdraws an offer the member has not answered)
router.post('/:id/decline', authenticateToken, isAdmin, async (req, res) => {
    try {
        const reason = String(req.body.reason || '').trim().slice(0, 300);
        const loan = await Loan.findById(req.params.id).catch(() => null);
        if (!loan || !(await canManageLoan(req.admin, loan))) {
            return res.status(404).json({ message: 'Loan not found' });
        }
        if (await blockSelfApproval(req.admin, loan.member_id)) {
            return res.status(403).json({ message: 'Another admin must decide on your own loan.' });
        }
        const updated = await Loan.findOneAndUpdate(
            { _id: loan._id, status: { $in: ['requested', 'offered'] } },
            { $set: { status: 'rejected', reason: loan.reason } },
            { new: true }
        );
        if (!updated) {
            return res.status(400).json({ message: 'Only a request or an unanswered offer can be declined.' });
        }
        await notify(loan.member_id, {
            type: 'loan_declined', title: 'Your loan request was declined',
            body: reason ? `Reason: ${reason}` : 'Talk to your group admin for details.',
            link: '/loans', loan_id: loan._id, email: true
        });
        // guarantors are released automatically (holds only apply to open loans); tell them
        const accepted = (loan.guarantors || []).filter(g => g.status !== 'rejected').map(g => g.member_id);
        if (accepted.length) {
            await notify(accepted, {
                type: 'guarantee_released', title: 'A loan you were guaranteeing was declined',
                body: 'Your savings are no longer held for it.', link: '/loans', loan_id: loan._id
            });
        }
        res.json({ message: 'Loan request declined' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Loans I have been asked to guarantee
router.get('/guarantee-requests', authenticateToken, async (req, res) => {
    try {
        const loans = await Loan.find({ 'guarantors.member_id': req.user.id })
            .populate('member_id', 'full_name')
            .sort({ createdAt: -1 })
            .lean();
        res.json(loans.map(l => {
            const mine = l.guarantors.find(g => String(g.member_id) === String(req.user.id));
            return {
                loan_id: String(l._id),
                borrower: l.member_id?.full_name || 'Member',
                loan_amount: l.amount,
                reason: l.reason,
                loan_status: l.status,
                my_share: mine.amount,
                my_status: mine.status,
                requested_at: l.createdAt
            };
        }));
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// A guarantor accepts or rejects
router.post('/:id/guarantee', authenticateToken, async (req, res) => {
    try {
        const { action } = req.body;
        if (!['accept', 'reject'].includes(action)) {
            return res.status(400).json({ message: 'Choose accept or reject' });
        }
        const loan = await Loan.findById(req.params.id).catch(() => null);
        const mine = loan?.guarantors?.find(g => String(g.member_id) === String(req.user.id));
        if (!loan || !mine) {
            return res.status(404).json({ message: 'Guarantee request not found' });
        }
        if (loan.status !== 'requested' || mine.status !== 'pending') {
            return res.status(400).json({ message: 'This request has already been answered or the loan has moved on' });
        }

        if (action === 'accept') {
            const { available } = await availableSavings(req.user.id);
            if (available < mine.amount) {
                return res.status(400).json({ message: `You need KSh ${mine.amount.toLocaleString()} free in savings to guarantee this. You have KSh ${Math.max(0, available).toLocaleString()} free.` });
            }
        }

        // Only answer once, even with a double click
        const updated = await Loan.findOneAndUpdate(
            { _id: loan._id, status: 'requested', guarantors: { $elemMatch: { member_id: req.user.id, status: 'pending' } } },
            { $set: { 'guarantors.$.status': action === 'accept' ? 'accepted' : 'rejected', 'guarantors.$.responded_at': new Date() } },
            { new: true }
        );
        if (!updated) {
            return res.status(409).json({ message: 'This request was already answered' });
        }

        const me = await Member.findById(req.user.id).select('full_name group_id');
        await notify(loan.member_id, {
            type: 'guarantor_response',
            title: action === 'accept' ? `${me.full_name} agreed to guarantee your loan` : `${me.full_name} declined to guarantee your loan`,
            body: action === 'accept' ? 'Thank you, they will be listed on your loan.' : 'Choose someone else as guarantor on the Loans page.',
            link: '/loans', loan_id: loan._id, email: action === 'reject'
        });
        if (action === 'accept' && allGuarantorsAccepted(updated)) {
            const borrower = await Member.findById(loan.member_id).select('full_name group_id');
            await notify(await groupAdminIds(borrower.group_id), {
                type: 'loan_ready_for_terms', title: `${borrower.full_name}'s loan request is ready`,
                body: `All guarantors accepted. Set the terms for KSh ${loan.amount.toLocaleString()} on the Loans page.`,
                link: '/loans', loan_id: loan._id
            });
        }

        res.json({ message: action === 'accept' ? 'You are now a guarantor for this loan' : 'You declined this request' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// The borrower swaps a guarantor who declined for someone else
router.post('/:id/replace-guarantor', authenticateToken, async (req, res) => {
    try {
        const { old_member_id, new_member_id } = req.body;
        const loan = await Loan.findOne({ _id: req.params.id, member_id: req.user.id }).catch(() => null);
        if (!loan || loan.status !== 'requested') {
            return res.status(404).json({ message: 'Loan request not found' });
        }
        const slot = loan.guarantors.find(g => String(g.member_id) === String(old_member_id) && g.status === 'rejected');
        if (!slot) {
            return res.status(400).json({ message: 'Only a guarantor who declined can be replaced' });
        }
        if (String(new_member_id) === String(req.user.id) || loan.guarantors.some(g => String(g.member_id) === String(new_member_id))) {
            return res.status(400).json({ message: 'Choose someone who is not already on this loan' });
        }
        const me = await Member.findById(req.user.id).select('full_name group_id');
        const person = await Member.findOne({ _id: new_member_id, group_id: me.group_id, status: 'approved' }).catch(() => null);
        if (!person) {
            return res.status(400).json({ message: 'Guarantors must be approved members of your group' });
        }
        slot.member_id = person._id;
        slot.status = 'pending';
        slot.responded_at = undefined;
        await loan.save();
        await notify(person._id, {
            type: 'guarantor_request',
            title: `${me.full_name} asked you to guarantee a loan`,
            body: `Loan of KSh ${loan.amount.toLocaleString()}. Your share is KSh ${slot.amount.toLocaleString()}, which is held from your savings until the loan is repaid. Accept or reject on the Loans page.`,
            link: '/loans', loan_id: loan._id, email: true
        });
        res.json({ message: `${person.full_name} has been asked to guarantee your loan` });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Admin records that the loan money was handed to the borrower
router.post('/:id/disburse', authenticateToken, isAdmin, async (req, res) => {
    try {
        const loan = await Loan.findById(req.params.id).catch(() => null);
        if (!loan || !(await canManageLoan(req.admin, loan))) {
            return res.status(404).json({ message: 'Loan not found' });
        }
        if (await blockSelfApproval(req.admin, loan.member_id)) {
            return res.status(403).json({ message: 'Another admin must record the payout of your own loan.' });
        }
        if (loan.status !== 'active') {
            return res.status(400).json({ message: 'Record the payout after the member has accepted the loan terms.' });
        }
        const amount = req.body.amount === undefined || req.body.amount === '' ? loan.amount : Number(req.body.amount);
        if (!(amount > 0) || amount > loan.amount) {
            return res.status(400).json({ message: `Enter an amount between 1 and ${loan.amount.toLocaleString()}` });
        }
        const date = req.body.date ? new Date(req.body.date) : new Date();
        if (Number.isNaN(date.getTime()) || date > new Date(Date.now() + 86400000)) {
            return res.status(400).json({ message: 'Enter the date the money was handed over (not in the future)' });
        }
        // Only once, even with a double click
        const updated = await Loan.findOneAndUpdate(
            { _id: loan._id, status: 'active', disbursed_at: null },
            { $set: {
                disbursed_at: date,
                disbursed_amount: amount,
                disbursement_note: String(req.body.note || '').trim().slice(0, 200),
                disbursed_by: req.admin._id
            } },
            { new: true }
        );
        if (!updated) {
            return res.status(409).json({ message: 'The payout for this loan is already recorded.' });
        }
        await notify(loan.member_id, {
            type: 'loan_disbursed', title: 'Your loan has been paid out',
            body: `The admin recorded KSh ${amount.toLocaleString()} given to you on ${date.toLocaleDateString('en-KE')}. Record your repayments on the Loans page.`,
            link: '/loans', loan_id: loan._id
        });
        res.json({ message: 'Payout recorded' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Get loan details (admin or member who requested the loan)
router.get('/:id', authenticateToken, async (req, res) => {
    try {
        const loanId = req.params.id;
        const memberId = req.user.id;

        // The borrower can view their own loan; an admin can view loans in groups they run
        const loan = await Loan.findById(loanId);
        let allowed = !!loan && String(loan.member_id) === String(memberId);
        if (loan && !allowed) {
            const requester = await Member.findById(memberId);
            allowed = await canManageLoan(requester, loan);
        }

        if (!allowed) {
            return res.status(404).json({ message: 'Loan not found' });
        }

        res.json((await withRepayments([loan]))[0]);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Update loan details (admin only)
router.put('/:id', authenticateToken, isAdmin, async (req, res) => {
    try {
        const loanId = req.params.id;
        const { amount, interest_rate, fees, due_date, installment_number, status } = req.body;
        if (!amount || !interest_rate || !due_date || !installment_number || !status) {
            return res.status(400).json({ message: 'Missing required fields' });
        }

        const existing = await Loan.findById(loanId);
        if (!existing || !(await canManageLoan(req.admin, existing))) {
            return res.status(404).json({ message: 'Loan not found' });
        }
        if (await blockSelfApproval(req.admin, existing.member_id)) {
            return res.status(403).json({ message: 'Another admin must change your own loan.' });
        }
        const allowed = ['requested', 'offered', 'active', 'rejected', 'completed'];
        if (!allowed.includes(status)) {
            return res.status(400).json({ message: `Status must be one of: ${allowed.join(', ')}` });
        }
        // A loan becomes active only when the member accepts the offer
        if (status === 'active' && existing.status !== 'active') {
            return res.status(400).json({ message: 'A loan becomes active when the member accepts the offer. Use Offer terms instead.' });
        }

        const total_due = Number(amount) + (Number(amount) * Number(interest_rate) / 100) + (fees ? Number(fees) : 0);

        await Loan.findByIdAndUpdate(loanId, {
            amount,
            interest_rate,
            fees: fees || 0,
            due_date,
            total_due,
            installment_number,
            status
        });

        res.json({ message: 'Loan updated successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Delete a loan (admin only)
router.delete('/:id', authenticateToken, isAdmin, async (req, res) => {
    try {
        const loanId = req.params.id;

        const loan = await Loan.findById(loanId);
        if (!loan || !(await canManageLoan(req.admin, loan))) {
            return res.status(404).json({ message: 'Loan not found' });
        }

        // First, delete all repayments associated with the loan
        await LoanRepayment.deleteMany({ loan_id: loanId });

        // Then, delete the loan itself
        await Loan.findByIdAndDelete(loanId);

        res.json({ message: 'Loan deleted successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

module.exports = router;