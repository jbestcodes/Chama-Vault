const express = require('express');
const router = express.Router();
const Member = require('../models/Member');
const Group = require('../models/Group');
const Invitation = require('../models/Invitation');
const brevoEmailService = require('../services/brevoEmailService');
const { authenticateToken, isAdmin, adminGroupIds } = require('../middleware/auth');
const Savings = require('../models/Savings');
const crypto = require('crypto');

// 8-character invite code from a secure random source.
// No 0/O/1/I so codes read clearly when typed from a phone.
const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const generateInviteCode = () => {
    let code = '';
    for (let i = 0; i < 8; i++) code += INVITE_ALPHABET[crypto.randomInt(INVITE_ALPHABET.length)];
    return code;
};

// Short link that opens the sign-up page with the invite filled in
const inviteLinkFor = (code) => `${process.env.FRONTEND_URL || 'https://chama-vault-aiid.vercel.app'}/join/${code}`;

// Create an invitation (any approved member can invite; people invited by an admin are approved on sign-up).
// With an email, the link is also emailed. Without one, the app returns a short link to copy or share on WhatsApp.
router.post('/send-invite', authenticateToken, async (req, res) => {
    try {
        const recipientName = (req.body.recipientName || '').trim();
        const email = (req.body.email || '').trim().toLowerCase();
        
        if (!recipientName) {
            return res.status(400).json({ error: "Enter the person's name" });
        }

        if (email) {
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(email)) {
                return res.status(400).json({ error: 'Invalid email format' });
            }
        }

        const inviter = await Member.findById(req.user.id).populate('group_id');
        if (!inviter || !inviter.group_id) {
            return res.status(404).json({ error: 'Group not found' });
        }
        if (inviter.status !== 'approved') {
            return res.status(403).json({ error: 'Only approved members can invite people' });
        }

        // Inviting someone whose savings were recorded before they joined: their savings
        // move to their account when they sign up with this link. Admins only.
        const nonMemberId = (req.body.nonMemberId || '').trim();
        if (nonMemberId) {
            const groupId = String(inviter.group_id._id);
            // group_id is populated here, so pass the plain id to the helper
            const isGroupAdmin = adminGroupIds({ ...inviter.toObject(), group_id: inviter.group_id._id }).includes(groupId);
            const hasSavings = isGroupAdmin && nonMemberId.startsWith(`non-member-${groupId}-`) &&
                await Savings.exists({ member_id: nonMemberId, is_non_member: true, group_id: inviter.group_id._id });
            if (!hasSavings) {
                return res.status(400).json({ error: 'That person was not found in your group' });
            }
            const waiting = await Invitation.findOne({ non_member_id: nonMemberId, status: 'pending', expires_at: { $gt: new Date() } });
            if (waiting) {
                return res.json({
                    message: 'This person already has an invite. You can share the same link again.',
                    inviteCode: waiting.invite_code,
                    expiresAt: waiting.expires_at,
                    inviteLink: inviteLinkFor(waiting.invite_code),
                    groupName: inviter.group_id.group_name
                });
            }
        }

        if (email) {
            const existingMember = await Member.findOne({ email });
            if (existingMember) {
                return res.status(400).json({ error: 'This person is already registered on Jaza Nyumba' });
            }

            const existingInvite = await Invitation.findOne({
                email,
                group_id: inviter.group_id._id,
                status: 'pending',
                expires_at: { $gt: new Date() }
            });
            if (existingInvite) {
                return res.json({
                    message: 'This person already has an invite. You can share the same link again.',
                    inviteCode: existingInvite.invite_code,
                    expiresAt: existingInvite.expires_at,
                    inviteLink: inviteLinkFor(existingInvite.invite_code),
                    groupName: inviter.group_id.group_name
                });
            }
        }

        // Generate invite code
        const inviteCode = generateInviteCode();

        // Create invitation
        const invitation = new Invitation({
            group_id: inviter.group_id._id,
            invited_by: inviter._id,
            email: email || undefined,
            recipient_name: recipientName,
            non_member_id: nonMemberId || undefined,
            invite_code: inviteCode,
            status: 'pending',
            expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days
        });

        await invitation.save();

        const inviteLink = inviteLinkFor(inviteCode);
        const linkResponse = {
            inviteCode,
            expiresAt: invitation.expires_at,
            inviteLink,
            groupName: inviter.group_id.group_name
        };

        if (!email) {
            return res.json({ message: 'Invite link ready. Copy it or share it on WhatsApp.', ...linkResponse });
        }

        // Send email invitation
        try {
            await brevoEmailService.sendGroupInvitationEmail(
                email,
                recipientName,
                inviter.group_id.group_name,
                inviteCode,
                inviter.full_name,
                inviteLink
            );

            res.json({ message: 'Invitation emailed. You can also share the link below.', ...linkResponse });
        } catch (emailError) {
            // Delete the invitation if email failed to send
            await Invitation.findByIdAndDelete(invitation._id);
            res.status(500).json({ error: 'Failed to send invitation email' });
        }

    } catch (error) {
        console.error('Send invite error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Admin: everyone invited to the groups this admin runs, and whether they have joined
router.get('/group', authenticateToken, isAdmin, async (req, res) => {
    try {
        const groupIds = adminGroupIds(req.admin);
        const invites = await Invitation.find({ group_id: { $in: groupIds } })
            .populate('invited_by', 'full_name')
            .populate('accepted_member_id', 'full_name')
            .sort({ created_at: -1 })
            .limit(200)
            .lean();
        const now = new Date();
        res.json({
            invites: invites.map(i => {
                const state = i.status === 'accepted' ? 'joined'
                    : i.status === 'cancelled' ? 'cancelled'
                    : (i.status === 'expired' || new Date(i.expires_at) < now) ? 'expired'
                    : 'waiting';
                return {
                    id: String(i._id),
                    name: i.recipient_name,
                    email: i.email || null,
                    state,
                    sent_at: i.created_at,
                    expires_at: i.expires_at,
                    invited_by: i.invited_by?.full_name || null,
                    joined_as: i.accepted_member_id?.full_name || null,
                    for_unregistered_savings: !!i.non_member_id,
                    // the link is only useful while it still works
                    invite_link: state === 'waiting' ? inviteLinkFor(i.invite_code) : null
                };
            })
        });
    } catch (error) {
        console.error('Group invites error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get sent invitations
router.get('/my-invites', authenticateToken, async (req, res) => {
    try {
        const invitations = await Invitation.find({ 
            invited_by: req.user.id 
        }).sort({ created_at: -1 });

        res.json({ invitations });

    } catch (error) {
        console.error('Get invites error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Cancel invitation
router.delete('/cancel-invite/:inviteId', authenticateToken, async (req, res) => {
    try {
        const { inviteId } = req.params;
        
        const invitation = await Invitation.findOne({ _id: inviteId, status: 'pending' }).catch(() => null);
        let allowed = invitation && String(invitation.invited_by) === String(req.user.id);
        if (invitation && !allowed) {
            const me = await Member.findById(req.user.id);
            allowed = !!me && adminGroupIds(me).includes(String(invitation.group_id));
        }

        if (!invitation || !allowed) {
            return res.status(404).json({ error: 'Invitation not found or already processed' });
        }

        invitation.status = 'cancelled';
        await invitation.save();

        res.json({ message: 'Invitation cancelled successfully' });

    } catch (error) {
        console.error('Cancel invite error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Verify invite code (used during registration)
router.post('/verify-invite', async (req, res) => {
    try {
        const { inviteCode, email } = req.body;
        
        if (!inviteCode) {
            return res.status(400).json({ error: 'Invite code is required' });
        }

        // If email is provided, match both; otherwise just match code
        const query = {
            invite_code: inviteCode.toUpperCase(),
            status: 'pending',
            expires_at: { $gt: new Date() }
        };
        
        if (email) {
            query.$or = [{ email: email.toLowerCase() }, { email: null }, { email: { $exists: false } }];
        }

        const invitation = await Invitation.findOne(query).populate('group_id').populate('invited_by', 'full_name');

        if (!invitation) {
            return res.status(404).json({ error: 'Invalid or expired invitation code' });
        }

        res.json({
            valid: true,
            groupName: invitation.group_id.group_name,
            recipientName: invitation.recipient_name,
            email: invitation.email || null,
            inviterName: invitation.invited_by?.full_name,
            expiresAt: invitation.expires_at
        });

    } catch (error) {
        console.error('Verify invite error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get group's invitation stats (admin only)
router.get('/group-stats', authenticateToken, async (req, res) => {
    try {
        const member = await Member.findById(req.user.id);
        if (!member.is_admin) {
            return res.status(403).json({ error: 'Admin access required' });
        }

        const stats = await Invitation.aggregate([
            { $match: { group_id: member.group_id } },
            {
                $group: {
                    _id: '$status',
                    count: { $sum: 1 }
                }
            }
        ]);

        const formattedStats = {
            pending: 0,
            accepted: 0,
            cancelled: 0,
            expired: 0
        };

        stats.forEach(stat => {
            formattedStats[stat._id] = stat.count;
        });

        res.json({ stats: formattedStats });

    } catch (error) {
        console.error('Group stats error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

module.exports = router;