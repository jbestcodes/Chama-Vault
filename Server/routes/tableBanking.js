const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const { authenticateToken, isAdmin } = require('../middleware/auth');
const Group = require('../models/Group');
const Member = require('../models/Member');
const TableBankingCycle = require('../models/TableBankingCycle');
const Contribution = require('../models/Contribution');
const GroupRule = require('../models/GroupRule');

// Get admin dashboard data
router.get('/admin-dashboard', authenticateToken, isAdmin, async (req, res) => {
    try {
        const group = await Group.findOne({ _id: req.admin.group_id, group_type: 'table_banking' });
        if (!group) {
            return res.status(404).json({ error: 'Merry-go-round group not found' });
        }

        // Current active cycle
        const currentCycle = await TableBankingCycle.findOne({
            group_id: group._id,
            status: 'active'
        }).sort({ cycle_number: -1 });

        // Members with performance (only safe fields: never password hashes or codes)
        const members = await Member.find({ group_id: group._id, status: 'approved' })
            .select('full_name phone is_admin')
            .lean();
        for (const m of members) {
            m.performance = await Contribution.getMemberPerformance(m._id, group._id);
        }

        let contributions = [];
        let roundSummary = null;
        if (currentCycle) {
            contributions = await Contribution.find({
                group_id: group._id,
                cycle_id: currentCycle._id
            }).populate('member_id', 'full_name phone')
              .sort({ round: -1, due_date: -1 })
              .lean();

            // What has come in for the current turn
            const round = currentCycle.current_recipient_position;
            const thisRound = contributions.filter(c => (c.round || 1) === round);
            const recipient = currentCycle.member_order.find(o => o.position === round);
            roundSummary = {
                round,
                expected: thisRound.reduce((t, c) => t + Number(c.expected_amount || 0), 0),
                collected: thisRound.reduce((t, c) => t + Number(c.paid_amount || 0), 0),
                paid_count: thisRound.filter(c => Number(c.paid_amount || 0) >= Number(c.expected_amount || 0)).length,
                member_count: thisRound.length,
                recipient_id: recipient ? recipient.member_id : null
            };
        }

        res.json({ group, currentCycle, members, contributions, roundSummary });

    } catch (error) {
        console.error('Merry-go-round dashboard error:', error);
        res.status(500).json({ error: 'Failed to fetch dashboard data' });
    }
});

// Date of a given turn: turn 1 is the start date, then one week or one month apart
function turnDate(start, frequency, position) {
    const d = new Date(start);
    if (frequency === 'weekly') d.setDate(d.getDate() + 7 * (position - 1));
    else d.setMonth(d.getMonth() + (position - 1));
    return d;
}

// One contribution row per member for a turn
async function createRoundContributions(cycle, round) {
    const due = turnDate(cycle.start_date, cycle.frequency, round);
    const rows = cycle.member_order.map(o => ({
        group_id: cycle.group_id,
        cycle_id: cycle._id,
        member_id: o.member_id,
        round,
        expected_amount: cycle.contribution_amount,
        due_date: due,
        status: 'pending'
    }));
    await Contribution.insertMany(rows);
}

// Change who gets which of the remaining turns. Turns already paid out stay as they are;
// payout dates stay with the turn number.
router.post('/reorder', authenticateToken, isAdmin, async (req, res) => {
    try {
        const { cycleId, order } = req.body;
        const cycle = await TableBankingCycle.findById(cycleId);
        if (!cycle || cycle.status !== 'active' || String(cycle.group_id) !== String(req.admin.group_id)) {
            return res.status(404).json({ error: 'Active cycle not found' });
        }

        const current = cycle.current_recipient_position;
        const sorted = [...cycle.member_order].sort((a, b) => a.position - b.position);
        const done = sorted.filter(o => o.position < current);
        const remaining = sorted.filter(o => o.position >= current);

        const remainingIds = remaining.map(o => String(o.member_id));
        const ids = Array.isArray(order) ? order.map(String) : [];
        if (ids.length !== remainingIds.length || new Set(ids).size !== ids.length || !ids.every(id => remainingIds.includes(id))) {
            return res.status(400).json({ error: 'The new order must list every member who has not received yet, once' });
        }

        const newOrder = [
            ...done.map(o => o.toObject()),
            ...ids.map((id, i) => {
                const slot = remaining[i]; // keeps the position and payout date of that turn
                return {
                    member_id: id,
                    position: slot.position,
                    payout_date: slot.payout_date,
                    has_received: false,
                    amount_received: 0
                };
            })
        ];

        // Only save if no payout happened in the meantime
        const updated = await TableBankingCycle.findOneAndUpdate(
            { _id: cycle._id, status: 'active', current_recipient_position: current },
            { $set: { member_order: newOrder } },
            { new: true }
        );
        if (!updated) {
            return res.status(409).json({ error: 'A payout happened while you were editing. Reload and try again.' });
        }
        res.json({ message: 'Order saved', cycle: updated });
    } catch (error) {
        console.error('Reorder error:', error);
        res.status(500).json({ error: 'Failed to change the order' });
    }
});

// Start new cycle
router.post('/start-cycle', authenticateToken, isAdmin, async (req, res) => {
    try {
        const { contributionAmount, frequency, startDate, orderMode, memberOrder: chosenOrder } = req.body;
        const amount = Number(contributionAmount);

        if (!(amount > 0)) {
            return res.status(400).json({ error: 'Enter a contribution amount above 0' });
        }
        if (!['weekly', 'monthly'].includes(frequency)) {
            return res.status(400).json({ error: 'Frequency must be weekly or monthly' });
        }
        if (!startDate || isNaN(new Date(startDate))) {
            return res.status(400).json({ error: 'Choose a start date' });
        }

        const group = await Group.findOne({ _id: req.admin.group_id, group_type: 'table_banking' });
        if (!group) {
            return res.status(404).json({ error: 'Merry-go-round group not found' });
        }

        const existingCycle = await TableBankingCycle.findOne({ group_id: group._id, status: 'active' });
        if (existingCycle) {
            return res.status(400).json({ error: 'An active cycle already exists' });
        }

        let approved = await Member.find({ group_id: group._id, status: 'approved' });
        if (approved.length < 2) {
            return res.status(400).json({ error: 'You need at least 2 approved members to start a rotation' });
        }

        if (orderMode === 'manual') {
            // The admin's order must list every approved member exactly once
            const byId = new Map(approved.map(m => [String(m._id), m]));
            const ids = Array.isArray(chosenOrder) ? chosenOrder.map(String) : [];
            if (ids.length !== approved.length || new Set(ids).size !== ids.length || !ids.every(id => byId.has(id))) {
                return res.status(400).json({ error: 'The order must list every approved member once' });
            }
            approved = ids.map(id => byId.get(id));
        } else {
            // Random order (Fisher-Yates shuffle)
            for (let i = approved.length - 1; i > 0; i--) {
                const j = crypto.randomInt(i + 1);
                [approved[i], approved[j]] = [approved[j], approved[i]];
            }
        }

        const memberOrder = approved.map((m, index) => ({
            member_id: m._id,
            position: index + 1,
            payout_date: turnDate(startDate, frequency, index + 1),
            has_received: false,
            amount_received: 0
        }));

        const lastCycle = await TableBankingCycle.findOne({ group_id: group._id }).sort({ cycle_number: -1 });
        const cycleNumber = lastCycle ? lastCycle.cycle_number + 1 : 1;

        const newCycle = new TableBankingCycle({
            group_id: group._id,
            cycle_number: cycleNumber,
            contribution_amount: amount,
            frequency,
            start_date: new Date(startDate),
            member_order: memberOrder,
            status: 'active',
            current_recipient_position: 1,
            total_expected_per_round: amount * approved.length
        });
        await newCycle.save();

        await createRoundContributions(newCycle, 1);

        res.json({
            message: 'New merry-go-round cycle started successfully',
            cycle: newCycle
        });

    } catch (error) {
        console.error('Start cycle error:', error);
        res.status(500).json({ error: 'Failed to start new cycle' });
    }
});

// Record a member's payment for the current turn (partial payments add up)
router.post('/record-contribution', authenticateToken, isAdmin, async (req, res) => {
    try {
        const { memberId, amount, cycleId, notes } = req.body;
        const admin = req.admin;

        if (!(Number(amount) > 0)) {
            return res.status(400).json({ error: 'Enter an amount above 0' });
        }

        const cycle = await TableBankingCycle.findById(cycleId);
        if (!cycle || cycle.status !== 'active' || String(cycle.group_id) !== String(admin.group_id)) {
            return res.status(404).json({ error: 'Active cycle not found' });
        }

        const contribution = await Contribution.findOne({
            member_id: memberId,
            cycle_id: cycle._id,
            $or: [{ round: cycle.current_recipient_position }, ...(cycle.current_recipient_position === 1 ? [{ round: { $exists: false } }] : [])]
        });
        if (!contribution) {
            return res.status(404).json({ error: 'Contribution record not found' });
        }
        if (Number(contribution.paid_amount || 0) >= Number(contribution.expected_amount || 0)) {
            return res.status(400).json({ error: 'This member has already paid in full for this turn' });
        }

        contribution.paid_amount = Number(contribution.paid_amount || 0) + Number(amount);
        contribution.paid_date = new Date();
        // status (paid, late or partially_paid) and the timing rating are set by the model
        if (notes) contribution.notes = notes;
        contribution.recorded_by = admin._id;
        await contribution.save();

        res.json({
            message: contribution.paid_amount >= contribution.expected_amount
                ? (contribution.days_late > 0 ? `Payment recorded: paid in full, ${contribution.days_late} day(s) late` : 'Payment recorded: paid in full')
                : `Payment recorded: KSh ${(contribution.expected_amount - contribution.paid_amount).toLocaleString()} still due`,
            contribution
        });

    } catch (error) {
        console.error('Record contribution error:', error);
        res.status(500).json({ error: 'Failed to record contribution' });
    }
});

router.get('/member-dashboard', authenticateToken, async (req, res) => {
    try {
        const member = await Member.findById(req.user.id);
        if (!member) {
            return res.status(404).json({ error: 'Member not found' });
        }

        const group = await Group.findOne({ 
            _id: member.group_id, 
            group_type: 'table_banking' 
        });
        
        if (!group) {
            return res.status(404).json({ error: 'Merry-go-round group not found' });
        }

        // Get current cycle
        const currentCycle = await TableBankingCycle.findOne({
            group_id: group._id,
            status: 'active'
        });

        if (!currentCycle) {
            return res.json({
                group,
                currentCycle: null,
                message: 'No active cycle'
            });
        }

        // Get member's position in the cycle
        const memberOrder = currentCycle.member_order.find(
            order => order.member_id.toString() === member._id.toString()
        );

        // Get member's contribution history
        const contributions = await Contribution.find({
            member_id: member._id,
            group_id: group._id
        }).sort({ due_date: -1 });

        // Get member performance
        const performance = await Contribution.getMemberPerformance(member._id, group._id);

        // Get all members with masked phone numbers
        const allMembers = await Member.find({ group_id: group._id })
            .select('full_name phone');
        
        const membersWithMaskedPhones = allMembers.map(m => ({
            _id: m._id,
            full_name: m.full_name,
            phone: m.phone.slice(0, 3) + '*'.repeat(m.phone.length - 6) + m.phone.slice(-3)
        }));

        res.json({
            group,
            currentCycle,
            memberOrder,
            contributions,
            performance,
            members: membersWithMaskedPhones
        });

    } catch (error) {
        console.error('Member dashboard error:', error);
        res.status(500).json({ error: 'Failed to fetch member dashboard data' });
    }
});

// Pay out this turn's pot to the member whose turn it is, then move to the next turn
router.post('/progress-cycle', authenticateToken, isAdmin, async (req, res) => {
    try {
        const { cycleId } = req.body;
        const admin = req.admin;

        const cycle = await TableBankingCycle.findById(cycleId);
        if (!cycle || cycle.status !== 'active' || String(cycle.group_id) !== String(admin.group_id)) {
            return res.status(404).json({ error: 'Active cycle not found' });
        }

        const round = cycle.current_recipient_position;
        const recipient = cycle.member_order.find(o => o.position === round);
        if (!recipient) {
            return res.status(400).json({ error: 'No member has this turn' });
        }

        // The pot is what was actually paid in for this turn
        const thisRound = await Contribution.find({
            cycle_id: cycle._id,
            $or: [{ round }, ...(round === 1 ? [{ round: { $exists: false } }] : [])]
        });
        const collected = thisRound.reduce((t, c) => t + Number(c.paid_amount || 0), 0);
        if (collected <= 0) {
            return res.status(400).json({ error: 'Nothing has been collected for this turn yet' });
        }

        // Move on only if nobody else already did (stops a double payout)
        const next = round + 1;
        const done = next > cycle.member_order.length;
        const updated = await TableBankingCycle.findOneAndUpdate(
            { _id: cycle._id, status: 'active', current_recipient_position: round },
            {
                $set: {
                    'member_order.$[r].has_received': true,
                    'member_order.$[r].amount_received': collected,
                    current_recipient_position: next,
                    ...(done ? { status: 'completed', end_date: new Date() } : {})
                }
            },
            { new: true, arrayFilters: [{ 'r.position': round }] }
        );
        if (!updated) {
            return res.status(409).json({ error: 'This turn was already paid out' });
        }

        if (!done) {
            await createRoundContributions(updated, next);
        }

        const recipientMember = await Member.findById(recipient.member_id).select('full_name');
        res.json({
            message: done
                ? `Paid KSh ${collected.toLocaleString()} to ${recipientMember?.full_name}. The rotation is complete.`
                : `Paid KSh ${collected.toLocaleString()} to ${recipientMember?.full_name}. Turn ${next} has started.`,
            cycle: updated
        });

    } catch (error) {
        console.error('Progress cycle error:', error);
        res.status(500).json({ error: 'Failed to progress cycle' });
    }
});

// Rate contribution timing (Admin only)
router.post('/contributions/:contributionId/rate-timing', authenticateToken, async (req, res) => {
    try {
        const { contributionId } = req.params;
        const { timing_rating, rating_notes } = req.body;
        
        // Validate rating
        if (!['early', 'on_time', 'late'].includes(timing_rating)) {
            return res.status(400).json({ error: 'Invalid timing rating. Must be: early, on_time, or late' });
        }
        
        const member = await Member.findById(req.user.id);
        if (!member) {
            return res.status(404).json({ error: 'Member not found' });
        }
        
        // Find the contribution
        const contribution = await Contribution.findById(contributionId).populate('group_id');
        if (!contribution) {
            return res.status(404).json({ error: 'Contribution not found' });
        }
        
        // Check if user is admin of the group
        if (contribution.group_id._id.toString() !== member.group_id.toString() || (!member.is_admin && member.role !== 'admin')) {
            return res.status(403).json({ error: 'Admin access required for this group' });
        }
        
        // Update the contribution with timing rating
        contribution.timing_rating = timing_rating;
        contribution.rating_notes = rating_notes;
        contribution.rating_date = new Date();
        contribution.rated_by = member._id;
        
        await contribution.save();
        
        res.json({
            message: 'Contribution timing rated successfully',
            contribution: {
                _id: contribution._id,
                timing_rating: contribution.timing_rating,
                rating_notes: contribution.rating_notes,
                rating_date: contribution.rating_date
            }
        });
        
    } catch (error) {
        console.error('Rate contribution timing error:', error);
        res.status(500).json({ error: 'Failed to rate contribution timing' });
    }
});

// Get timing analytics for a group/cycle
router.get('/timing-analytics/:groupId', authenticateToken, async (req, res) => {
    try {
        const { groupId } = req.params;
        const { cycle_id } = req.query;
        
        const member = await Member.findById(req.user.id);
        if (!member) {
            return res.status(404).json({ error: 'Member not found' });
        }
        
        // Check if user belongs to this group and is admin
        if (member.group_id.toString() !== groupId || (!member.is_admin && member.role !== 'admin')) {
            return res.status(403).json({ error: 'Admin access required for this group' });
        }
        
        // Get timing analytics
        const analytics = await Contribution.getTimingAnalytics(groupId, cycle_id);
        
        res.json({
            success: true,
            analytics
        });
        
    } catch (error) {
        console.error('Get timing analytics error:', error);
        res.status(500).json({ error: 'Failed to get timing analytics' });
    }
});

// Get member timing performance
router.get('/member-timing-performance/:memberId', authenticateToken, async (req, res) => {
    try {
        const { memberId } = req.params;
        
        const requestingMember = await Member.findById(req.user.id);
        if (!requestingMember) {
            return res.status(404).json({ error: 'Member not found' });
        }
        
        const targetMember = await Member.findById(memberId);
        if (!targetMember) {
            return res.status(404).json({ error: 'Target member not found' });
        }
        
        // Check if requesting member is admin of the same group or requesting their own data
        if (requestingMember._id.toString() !== memberId && 
            (requestingMember.group_id.toString() !== targetMember.group_id.toString() || 
             (!requestingMember.is_admin && requestingMember.role !== 'admin'))) {
            return res.status(403).json({ error: 'Access denied' });
        }
        
        // Get member timing performance
        const performance = await Contribution.getMemberTimingPerformance(memberId, targetMember.group_id);
        
        res.json({
            success: true,
            member: {
                _id: targetMember._id,
                name: targetMember.full_name
            },
            performance
        });
        
    } catch (error) {
        console.error('Get member timing performance error:', error);
        res.status(500).json({ error: 'Failed to get member timing performance' });
    }
});

module.exports = router;