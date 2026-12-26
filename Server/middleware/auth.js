const jwt = require('jsonwebtoken');
const Member = require('../models/Member');
require('dotenv').config();


function authenticateToken(req, res, next) {
    const token = req.headers['authorization'] && req.headers['authorization'].split(' ')[1];
    if (!token) return res.sendStatus(401);

    jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
        if (err) return res.sendStatus(403);
        // Special-purpose tokens (such as password reset links) are not logins
        if (user.purpose) return res.sendStatus(403);
        req.user = user;
        next();
    });
}

// Check if user is admin.
// Reads the member from the database instead of trusting the token, so removing
// someone's admin role takes effect at once. The loaded member is put on req.admin.
async function isAdmin(req, res, next) {
    try {
        if (!req.user || !req.user.id) {
            return res.status(403).json({ error: 'Access denied. Admin required.' });
        }
        const admin = await Member.findById(req.user.id);
        if (!admin || adminGroupIds(admin).length === 0) {
            return res.status(403).json({ error: 'Access denied. Admin required.' });
        }
        req.admin = admin;
        next();
    } catch (error) {
        console.error('Admin check failed:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
}

// Groups this member is an admin of (legacy single-group fields plus group_memberships).
function adminGroupIds(member) {
    const ids = new Set();
    if (member.is_admin && member.group_id) ids.add(String(member.group_id));
    for (const m of member.group_memberships || []) {
        if (m.role === 'admin' || m.is_admin) ids.add(String(m.group_id));
    }
    return [...ids];
}

// Groups this member belongs to.
function memberGroupIds(member) {
    const ids = new Set();
    if (member.group_id) ids.add(String(member.group_id));
    for (const m of member.group_memberships || []) ids.add(String(m.group_id));
    return [...ids];
}

// True when admin is an admin of a group the target member belongs to.
function canManageMember(admin, target) {
    if (!admin || !target) return false;
    const allowed = adminGroupIds(admin);
    return memberGroupIds(target).some(id => allowed.includes(id));
}

module.exports = {
    authenticateToken,
    isAdmin,
    adminGroupIds,
    canManageMember
};

// Ids of every member in the groups this admin runs.
async function managedMemberIds(admin) {
    const groupIds = adminGroupIds(admin);
    const members = await Member.find({
        $or: [
            { group_id: { $in: groupIds } },
            { 'group_memberships.group_id': { $in: groupIds } }
        ]
    }).select('_id');
    return members.map(m => m._id);
}

// True when admin runs a group the loan's borrower belongs to.
async function canManageLoan(admin, loan) {
    if (!loan) return false;
    const borrower = await Member.findById(loan.member_id);
    return canManageMember(admin, borrower);
}

// An admin acting on their own loan, repayment or withdrawal: allowed only when they are
// the group's only admin. Once a co-admin exists, the other admin must approve it.
async function blockSelfApproval(admin, targetMemberId) {
    if (String(admin._id) !== String(targetMemberId)) return false;
    const groupIds = adminGroupIds(admin);
    const otherAdmins = await Member.countDocuments({
        _id: { $ne: admin._id },
        $or: [
            { group_id: { $in: groupIds }, is_admin: true },
            { group_memberships: { $elemMatch: { group_id: { $in: groupIds }, $or: [{ role: 'admin' }, { is_admin: true }] } } }
        ]
    });
    return otherAdmins > 0;
}

module.exports.managedMemberIds = managedMemberIds;
module.exports.blockSelfApproval = blockSelfApproval;
module.exports.canManageLoan = canManageLoan;
