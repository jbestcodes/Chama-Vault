// Guarantees and how they lock savings.
// A guarantor's share is held from withdrawals while the loan is open
// (requested, offered or active) and released when it is completed or rejected.
const Loan = require('../models/Loan');
const Savings = require('../models/Savings');
const WithdrawalRequest = require('../models/WithdrawalRequest');

const OPEN = ['requested', 'offered', 'active'];

// Total this member has guaranteed (accepted) on open loans
async function lockedByGuarantees(memberId, { excludeLoanId } = {}) {
    const loans = await Loan.find({
        status: { $in: OPEN },
        guarantors: { $elemMatch: { member_id: memberId, status: 'accepted' } },
        ...(excludeLoanId ? { _id: { $ne: excludeLoanId } } : {})
    }).select('guarantors').lean();
    let total = 0;
    for (const l of loans) {
        for (const g of l.guarantors || []) {
            if (String(g.member_id) === String(memberId) && g.status === 'accepted') total += Number(g.amount || 0);
        }
    }
    return total;
}

// Savings the member can still use: savings - pending withdrawals - locked guarantees
async function availableSavings(memberId, opts = {}) {
    const saved = (await Savings.find({ member_id: memberId })).reduce((t, s) => t + Number(s.amount || 0), 0);
    const pending = opts.includePending === false ? 0
        : (await WithdrawalRequest.find({ member_id: memberId, status: 'pending' })).reduce((t, r) => t + Number(r.amount || 0), 0);
    const locked = await lockedByGuarantees(memberId, opts);
    return { saved, pending, locked, available: saved - pending - locked };
}

// Split a loan amount evenly between n guarantors (the last one takes any remainder)
function splitShares(amount, n) {
    const base = Math.floor(Number(amount) / n);
    return Array.from({ length: n }, (_, i) => (i === n - 1 ? Number(amount) - base * (n - 1) : base));
}

module.exports = { lockedByGuarantees, availableSavings, splitShares, OPEN };
