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

// Loans with their repayments attached (plain objects, so the extra field survives res.json)
async function withRepayments(loans) {
    const plain = loans.map(l => (l.toObject ? l.toObject() : l));
    const reps = await LoanRepayment.find({ loan_id: { $in: plain.map(l => l._id) } }).lean();
    return plain.map(l => ({ ...l, id: String(l._id), repayments: reps.filter(r => String(r.loan_id) === String(l._id)) }));
}

// Create a new loan (admin direct creation)
router.post('/', authenticateToken, isAdmin, async (req, res) => {
    try {
        const { member_id, amount, interest_rate, fees, due_date, installment_number } = req.body;
        if (!member_id || !amount || !interest_rate || !due_date || !installment_number) {
            return res.status(400).json({ message: 'Missing required fields' });
        }

        const borrower = await Member.findById(member_id);
        if (!canManageMember(req.admin, borrower)) {
            return res.status(403).json({ message: 'Can only create loans for members of your group' });
        }

        // Calculate total due
        const total_due = Number(amount) + (Number(amount) * Number(interest_rate) / 100) + (fees ? Number(fees) : 0);

        // Create new loan
        const newLoan = new Loan({
            member_id,
            amount,
            interest_rate,
            fees: fees || 0,
            due_date,
            total_due,
            installment_number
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

        // Create loan request
        const newLoan = new Loan({
            member_id,
            amount: Number(amount),
            status: 'requested',
            reason: reason || null
        });

        await newLoan.save();
        res.status(201).json({ message: 'Loan request sent', loan_id: newLoan._id });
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
        if (!loan_id || !amount || !interest_rate || !due_date || !installment_number) {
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

        const total_due = Number(amount) + (Number(amount) * Number(interest_rate) / 100) + (fees ? Number(fees) : 0);
        const firstDueDate = moment(due_date);
        const lastDueDate = firstDueDate.clone().add(installment_number - 1, 'months').format('YYYY-MM-DD');
        const installment_amount = (Number(total_due) / Number(installment_number)).toFixed(2);
        
        await Loan.findByIdAndUpdate(loan_id, {
            amount,
            interest_rate,
            fees: fees || 0,
            due_date,
            last_due_date: lastDueDate,
            total_due,
            installment_number,
            installment_amount,
            status: 'offered'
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