require('dotenv').config();
const express = require('express');
const bcrypt = require('bcryptjs');
const router = express.Router();
const jwt = require('jsonwebtoken');
const Member = require('../models/Member');
const Group = require('../models/Group');
const Milestone = require('../models/Milestone');
const Invitation = require('../models/Invitation');
const { authenticateToken, isAdmin, canManageMember } = require('../middleware/auth');
const brevoEmailService = require('../services/brevoEmailService');
const crypto = require('crypto');

const jwtSecret = process.env.JWT_SECRET;

// Add this at the top of your routes
if (!jwtSecret) {
    console.error('❌ JWT_SECRET is not set in environment variables!');
    process.exit(1);
}

// Update auth.js registration with better normalization
const normalizeGroupName = (name) => {
    return name
        .trim()                    // Remove spaces
        .toLowerCase()             // Convert to lowercase
        .replace(/\s+/g, ' ')     // Replace multiple spaces with single space
        .replace(/[^\w\s]/g, ''); // Remove special characters except spaces
};

// Register route
router.post('/register', async (req, res) => {
    const { full_name, phone, password, group_name, invite_code, role, group_type } = req.body;
    const email = (req.body.email || '').trim().toLowerCase();
    // Someone joining with an invite is always a member
    const useRole = !invite_code && role && role.toLowerCase() === 'admin' ? 'admin' : 'member';

    if (!full_name || !phone || !email || !password || !group_name) {
        return res.status(400).json({ error: 'All fields are required (full_name, phone, email, password, group_name)' });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        return res.status(400).json({ error: 'Invalid email format' });
    }

    try {
        const normalizedGroupName = group_name.trim().toLowerCase().replace(/\s+/g, ' ');

        // Check if member already exists by phone or email
        const existingMember = await Member.findOne({ 
            $or: [{ phone }, { email }] 
        });
        
        if (existingMember) {
            if (existingMember.phone === phone) {
                return res.status(400).json({ error: 'Phone number already registered' });
            }
            if (existingMember.email === email) {
                return res.status(400).json({ error: 'Email already registered' });
            }
        }

        // Find or create group
        let group = await Group.findOne({ group_name: normalizedGroupName });

        if (group && useRole === 'admin') {
            // Never let a new sign-up become admin of a group that already exists
            return res.status(409).json({ error: 'A group with this name already exists. Choose another name, or ask that group\'s admin for an invite link.' });
        }

        if (!group) {
            if (useRole !== 'admin') {
                return res.status(400).json({ error: 'We could not find that group. Check the name with your group admin, or use the invite link they sent you.' });
            }
            
            // Admin creates new group
            group = new Group({ 
                group_name: normalizedGroupName,
                group_type: group_type === 'table_banking' ? 'table_banking' : 'savings_and_loans',
                interest_rate: 5.0,
                minimum_loan_savings: 500.00
            });
            await group.save();
        }

        // Determine status based on role and invite
        let status = 'pending'; // Default: needs approval
        let acceptedInvitation = null;
        
        if (useRole === 'admin') {
            status = 'approved'; // Admins auto-approved
        } else if (invite_code) {
            // Check if valid invitation exists
            // Invites sent by email are tied to that address; shareable links work for anyone, once
            const invitation = await Invitation.findOne({ 
                group_id: group._id, 
                invite_code: String(invite_code).toUpperCase(),
                status: 'pending',
                expires_at: { $gt: new Date() },
                $or: [{ email: email }, { email: null }, { email: '' }, { email: { $exists: false } }]
            }).populate('invited_by');
            
            if (invitation) {
                // Auto-approve if invited by admin, otherwise pending
                const inviter = invitation.invited_by;
                if (inviter && inviter.is_admin) {
                    status = 'approved'; // Admin invitations auto-approved
                } else {
                    status = 'pending'; // Member invitations need admin approval
                }
                acceptedInvitation = invitation;
            }
        }

        // Generate email verification code (6 digits)
        const verificationCode = crypto.randomInt(100000, 999999).toString();
        const verificationExpires = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

        // Create member
        const hashedPassword = await bcrypt.hash(password, 10);
        const newMember = new Member({
            full_name,
            phone,
            email,
            password: hashedPassword,
            group_id: group._id,
            role: useRole,
            is_admin: useRole === 'admin',
            status: status,
            email_verified: false,
            email_verification_code: verificationCode,
            email_verification_expires: verificationExpires
        });

        await newMember.save();

        // Use up the invite only once the account exists
        if (acceptedInvitation) {
            acceptedInvitation.status = 'accepted';
            acceptedInvitation.accepted_member_id = newMember._id;
            await acceptedInvitation.save();

            // Savings the admin recorded before this person joined now belong to them
            if (acceptedInvitation.non_member_id) {
                const Savings = require('../models/Savings');
                await Savings.updateMany(
                    { member_id: acceptedInvitation.non_member_id, is_non_member: true, group_id: group._id },
                    { $set: { member_id: newMember._id, is_non_member: false, matched_member_id: newMember._id, matched_at: new Date() } }
                );
            }
        }

        // Update group admin if this is admin
        if (useRole === 'admin') {
            await Group.findByIdAndUpdate(group._id, { admin_id: newMember._id });
        }

        // Check for non-member savings that can be matched
        try {
            const Savings = require('../models/Savings');
            const nonMemberSavings = await Savings.find({
                is_non_member: true,
                group_id: group._id,
                matched_member_id: null,
                $or: [
                    { non_member_phone: phone },
                    ...(email ? [{ non_member_email: email }] : [])
                ]
            });

            if (nonMemberSavings.length > 0) {
                // Match found! Convert non-member savings to this member
                const updateResult = await Savings.updateMany(
                    {
                        is_non_member: true,
                        group_id: group._id,
                        matched_member_id: null,
                        $or: [
                            { non_member_phone: phone },
                            ...(email ? [{ non_member_email: email }] : [])
                        ]
                    },
                    {
                        $set: {
                            matched_member_id: newMember._id,
                            matched_at: new Date(),
                            member_id: newMember._id, // Update to actual member ID
                            is_non_member: false // Now they're a registered member
                        }
                    }
                );

                console.log(`✅ Auto-matched ${updateResult.modifiedCount} non-member savings to new member ${newMember.full_name}`);
            }
        } catch (matchError) {
            console.error('Error matching non-member savings:', matchError);
            // Don't fail registration if matching fails
        }

        // Send verification email
        try {
            await brevoEmailService.sendVerificationEmail(email, full_name, verificationCode);
        } catch (emailError) {
            console.error('Error sending verification email:', emailError);
            // Don't fail registration if email fails
        }

        res.status(201).json({ 
            message: 'Registration successful! Please check your email to verify your account.',
            status: status,
            emailSent: true,
            memberId: newMember._id
        });

    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Verify email with code
router.post('/verify-email', async (req, res) => {
    const { email, verificationCode } = req.body;

    if (!email || !verificationCode) {
        return res.status(400).json({ error: 'Email and verification code are required' });
    }

    try {
        const member = await Member.findOne({ email });
        
        if (!member) {
            return res.status(404).json({ error: 'Member not found' });
        }

        if (member.email_verified) {
            return res.status(400).json({ error: 'Email already verified' });
        }

        // Check if code expired
        if (new Date() > member.email_verification_expires) {
            return res.status(400).json({ error: 'Verification code expired. Please request a new one.' });
        }

        // Check if code matches
        if (member.email_verification_code !== verificationCode) {
            return res.status(400).json({ error: 'Invalid verification code' });
        }

        // Mark as verified
        member.email_verified = true;
        member.email_verification_code = undefined;
        member.email_verification_expires = undefined;
        await member.save();

        // Send appropriate email based on status
        const group = await Group.findById(member.group_id);
        const groupName = group ? group.group_name : 'your group';
        
        try {
            if (member.status === 'approved') {
                // Send welcome email for approved members
                await brevoEmailService.sendWelcomeEmail(
                    member.email, 
                    member.full_name, 
                    groupName
                );
            } else {
                // Send pending approval email for members awaiting approval
                await brevoEmailService.sendPendingApprovalEmail(
                    member.email,
                    member.full_name,
                    groupName
                );

                // Notify admin about new pending member
                const admin = await Member.findOne({ 
                    group_id: member.group_id, 
                    is_admin: true,
                    email_verified: true 
                });
                
                if (admin && admin.email) {
                    await brevoEmailService.sendAdminApprovalNotification(
                        admin.email,
                        admin.full_name,
                        member.full_name,
                        member.email,
                        groupName
                    );
                }
            }
        } catch (emailError) {
            console.error('Error sending post-verification emails:', emailError);
        }

        res.json({ 
            message: 'Email verified successfully!',
            verified: true,
            status: member.status,
            requiresApproval: member.status === 'pending'
        });

    } catch (error) {
        console.error('Email verification error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Resend verification code
router.post('/resend-verification', async (req, res) => {
    const { email } = req.body;

    if (!email) {
        return res.status(400).json({ error: 'Email is required' });
    }

    try {
        const member = await Member.findOne({ email });
        
        if (!member) {
            return res.status(404).json({ error: 'Member not found' });
        }

        if (member.email_verified) {
            return res.status(400).json({ error: 'Email already verified' });
        }

        // Generate new verification code
        const verificationCode = crypto.randomInt(100000, 999999).toString();
        const verificationExpires = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

        member.email_verification_code = verificationCode;
        member.email_verification_expires = verificationExpires;
        await member.save();

        // Send verification email
        await brevoEmailService.sendVerificationEmail(email, member.full_name, verificationCode);

        res.json({ 
            message: 'Verification code sent to your email',
            emailSent: true
        });

    } catch (error) {
        console.error('Resend verification error:', error);
        res.status(500).json({ error: 'Failed to resend verification code' });
    }
});

// Login route - accepts both phone and email
router.post('/login', async (req, res) => {
    const { emailOrPhone, password } = req.body;

    console.log('🔐 Login attempt:', { emailOrPhone: emailOrPhone?.substring(0, 5) + '***', timestamp: new Date().toISOString() });

    if (!emailOrPhone || !password) {
        console.log('❌ Login failed: Missing credentials');
        return res.status(400).json({ error: 'Email/Phone and password are required' });
    }

    try {
        // Check if input is email or phone
        const isEmail = emailOrPhone.includes('@');
        console.log('🔍 Looking up member by:', isEmail ? 'email' : 'phone');
        
        const member = isEmail 
            ? await Member.findOne({ email: emailOrPhone })
            : await Member.findOne({ phone: emailOrPhone });
        
        if (!member) {
            console.log('❌ Member not found for:', isEmail ? 'email' : 'phone');
            return res.status(400).json({ error: 'Invalid credentials' });
        }

        console.log('✅ Member found:', { 
            id: member._id, 
            phone: member.phone,
            hasEmail: !!member.email,
            emailVerified: member.email_verified,
            status: member.status 
        });

        // Verify password first before checking other conditions
        const isValidPassword = await bcrypt.compare(password, member.password);
        if (!isValidPassword) {
            console.log('❌ Invalid password for member:', member._id);
            return res.status(400).json({ error: 'Invalid credentials' });
        }

        console.log('✅ Password verified for member:', member._id);

        // Check member status
        if (member.status === 'denied') {
            console.log('❌ Login denied - membership denied');
            return res.status(403).json({ 
                error: 'Your membership was denied. Please contact admin or apply to a different group.',
                rejection_reason: member.rejection_reason
            });
        }

        if (member.status === 'pending') {
            console.log('❌ Login denied - membership pending approval');
            return res.status(403).json({ error: 'Your membership is still pending admin approval.' });
        }

        // Check if member has no email or undefined email (needs to add email)
        if (!member.email || member.email.trim() === '') {
            console.log('⚠️ Member needs to add email:', member._id);
            return res.status(403).json({ 
                error: 'Please add an email to your account',
                needsEmail: true,
                phone: member.phone,
                // Proves the password was checked; required by /add-email and /verify-added-email
                addEmailToken: jwt.sign({ id: member._id, purpose: 'add_email' }, process.env.JWT_SECRET, { expiresIn: '15m' })
            });
        }

        // Check if email is verified
        if (!member.email_verified) {
            console.log('⚠️ Email not verified for member:', member._id);
            return res.status(403).json({ 
                error: 'Please verify your email before logging in',
                emailVerified: false,
                email: member.email,
                phone: member.phone
            });
        }

        // Generate and send login OTP for additional security
        console.log('🔐 Generating login OTP for member:', member._id);
        const loginOTP = crypto.randomInt(100000, 999999).toString();
        const otpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

        member.login_otp = loginOTP;
        member.login_otp_expires = otpExpires;
        
        // Track OTP requests for rate limiting
        if (!member.otp_requests) {
            member.otp_requests = [];
        }
        
        // Remove old requests (older than 1 hour)
        const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
        member.otp_requests = member.otp_requests.filter(req => req.timestamp > oneHourAgo);
        
        member.otp_requests.push({
            timestamp: new Date(),
            type: 'login'
        });
        
        await member.save();

        // Send OTP via email
        try {
            await brevoEmailService.sendLoginOTP(member.email, member.full_name, loginOTP);
            console.log('✅ Login OTP sent to:', member.email);
        } catch (emailError) {
            console.error('Failed to send login OTP:', emailError);
            return res.status(500).json({ error: 'Failed to send login OTP' });
        }

        console.log('✅ Login OTP required for:', member.full_name);
        res.json({
            message: 'Login OTP sent to your email',
            requiresOTP: true,
            memberId: member._id,
            email: member.email
        });

    } catch (error) {
        console.error('❌ Login error:', error.message);
        console.error('Stack:', error.stack);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Verify login OTP and complete login
router.post('/verify-login-otp', async (req, res) => {
    const { memberId, otp } = req.body;

    console.log('🔐 Login OTP verification attempt for:', memberId);

    if (!memberId || !otp) {
        return res.status(400).json({ error: 'Member ID and OTP are required' });
    }

    try {
        const member = await Member.findById(memberId);
        
        if (!member) {
            return res.status(404).json({ error: 'Member not found' });
        }

        // Check if OTP is valid and not expired
        if (!member.login_otp || member.login_otp !== otp) {
            console.log('❌ Invalid OTP for member:', member._id);
            member.otp_failed_attempts = (member.otp_failed_attempts || 0) + 1;
            if (member.otp_failed_attempts >= 5) {
                // Too many wrong codes: throw this code away so it cannot be guessed
                member.login_otp = undefined;
                member.login_otp_expires = undefined;
                member.otp_failed_attempts = 0;
                await member.save();
                return res.status(429).json({ error: 'Too many wrong codes. Please log in again to get a new code.' });
            }
            await member.save();
            return res.status(400).json({ error: 'Invalid OTP' });
        }

        if (member.status !== 'approved') {
            return res.status(403).json({ error: 'Your membership is still pending admin approval.' });
        }

        if (new Date() > member.login_otp_expires) {
            console.log('❌ Expired OTP for member:', member._id);
            return res.status(400).json({ error: 'OTP has expired. Please request a new one.' });
        }

        // Clear login OTP
        member.login_otp = undefined;
        member.login_otp_expires = undefined;
        member.otp_failed_attempts = 0;
        await member.save();

        // Generate token for approved members
        console.log('✅ OTP verified, generating token for member:', member._id);
        const token = jwt.sign(
            { id: member._id, phone: member.phone, email: member.email, is_admin: member.is_admin },
            process.env.JWT_SECRET,
            { expiresIn: '24h' }
        );

        console.log('✅ Login successful for:', member.full_name);
        res.json({
            message: 'Login successful',
            token,
            member: {
                id: member._id,
                _id: member._id,
                full_name: member.full_name,
                phone: member.phone,
                email: member.email,
                role: member.role,
                is_admin: member.is_admin,
                group_id: member.group_id,
                group_name: member.group_name
            }
        });

    } catch (error) {
        console.error('❌ Login OTP verification error:', error.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Resend login OTP
router.post('/resend-login-otp', async (req, res) => {
    const { memberId } = req.body;

    if (!memberId) {
        return res.status(400).json({ error: 'Member ID is required' });
    }

    try {
        const member = await Member.findById(memberId);
        
        if (!member) {
            return res.status(404).json({ error: 'Member not found' });
        }

        // Generate new login OTP
        const loginOTP = crypto.randomInt(100000, 999999).toString();
        const otpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

        member.login_otp = loginOTP;
        member.login_otp_expires = otpExpires;
        await member.save();

        // Send OTP via email
        try {
            await brevoEmailService.sendLoginOTP(member.email, member.full_name, loginOTP);
            console.log('✅ Login OTP resent to:', member.email);
        } catch (emailError) {
            console.error('Failed to resend login OTP:', emailError);
            return res.status(500).json({ error: 'Failed to send login OTP' });
        }

        res.json({ 
            message: 'New login OTP sent to your email',
            email: member.email
        });

    } catch (error) {
        console.error('Error resending login OTP:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Request password reset
router.post('/request-password-reset', async (req, res) => {
    const { email } = req.body;
    
    if (!email) {
        return res.status(400).json({ error: 'Email is required' });
    }
    
    try {
        const user = await Member.findOne({ email: String(email).trim().toLowerCase() });
        // Only send reset links to addresses the member has proven they own
        if (!user || !user.email_verified) {
            // Don't reveal if user exists for security
            return res.json({ message: 'If an account with that email exists, a password reset link has been sent.' });
        }

        // Reset tokens are marked with a purpose so a login token cannot be used as one, and carry
        // a fingerprint of the current password so each link stops working once it has been used
        const resetToken = jwt.sign(
            { id: user._id, purpose: 'password_reset', pw: passwordFingerprint(user.password) },
            process.env.JWT_SECRET,
            { expiresIn: '1h' }
        );
        
        // Send password reset email
        try {
            await brevoEmailService.sendPasswordResetEmail(email, user.full_name, resetToken);
        } catch (emailError) {
            console.error('Error sending password reset email:', emailError);
            return res.status(500).json({ error: 'Failed to send password reset email' });
        }

        res.json({ message: 'If an account with that email exists, a password reset link has been sent.' });
    } catch (error) {
        console.error('Error in password reset request:', error);
        res.status(500).json({ error: 'Error processing password reset request' });
    }
});

// Short fingerprint of the stored password hash (changes whenever the password changes)
function passwordFingerprint(hash) {
    return crypto.createHash('sha256').update(String(hash || '')).digest('hex').slice(0, 16);
}

// Reset password
router.post('/reset-password/:token', async (req, res) => {
    const { token } = req.params;
    const { newPassword } = req.body;

    if (!newPassword) {
        return res.status(400).json({ error: 'New password is required' });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        if (decoded.purpose !== 'password_reset' || !decoded.id) {
            return res.status(400).json({ error: 'Invalid or expired token' });
        }
        const member = await Member.findById(decoded.id);
        if (!member || decoded.pw !== passwordFingerprint(member.password)) {
            return res.status(400).json({ error: 'This reset link has already been used or has expired' });
        }

        member.password = await bcrypt.hash(newPassword, 10);
        await member.save();
        
        res.json({ message: 'Password reset successful' });
    } catch (error) {
        console.error('Error resetting password:', error);
        res.status(500).json({ error: 'Invalid or expired token' });
    }
});

// Update member profile
router.put('/update-profile', authenticateToken, async (req, res) => {
    const memberId = req.user.id;
    const { full_name, phone } = req.body;
    
    try {
        await Member.findByIdAndUpdate(memberId, { full_name, phone });
        res.json({ message: 'Profile updated successfully.' });
    } catch (error) {
        res.status(500).json({ error: 'Error updating profile.' });
    }
});

// Update milestone
router.put('/milestone/:id', authenticateToken, async (req, res) => {
    const memberId = req.user.id;
    const milestoneId = req.params.id;
    const { milestone_name, target_amount } = req.body;
    
    try {
        await Milestone.findOneAndUpdate(
            { _id: milestoneId, member_id: memberId },
            { milestone_name, target_amount }
        );
        res.json({ message: 'Milestone updated successfully.' });
    } catch (error) {
        res.status(500).json({ error: 'Error updating milestone.' });
    }
});

// Approve member
router.post('/approve-member', authenticateToken, isAdmin, async (req, res) => {
    const { member_id } = req.body;
    
    try {
        const target = await Member.findById(member_id);
        if (!canManageMember(req.admin, target)) return res.status(403).json({ error: 'Can only approve members of your group.' });
        await Member.findByIdAndUpdate(member_id, { status: 'approved' });
        res.json({ message: 'Member approved.' });
    } catch (error) {
        res.status(500).json({ error: 'Error approving member.' });
    }
});

// Deny member
router.post('/deny-member', authenticateToken, isAdmin, async (req, res) => {
    const { member_id } = req.body;
    
    try {
        const target = await Member.findById(member_id);
        if (!canManageMember(req.admin, target)) return res.status(403).json({ error: 'Can only deny members of your group.' });
        if (target.status === 'approved') return res.status(400).json({ error: 'Member is already approved. Remove them from the members list instead.' });
        await Member.findByIdAndDelete(member_id);
        res.json({ message: 'Member denied and removed.' });
    } catch (error) {
        res.status(500).json({ error: 'Error denying member.' });
    }
});

// Get SMS preferences
router.get('/members/sms-preferences', authenticateToken, async (req, res) => {
    try {
        const member = await Member.findById(req.user.id);
        if (!member) {
            return res.status(404).json({ error: 'Member not found' });
        }
        
        res.json({ 
            smsPreferences: member.sms_preferences || {
                contribution_reminders: true,
                loan_updates: true,
                repayment_reminders: true,
                group_updates: true,
                account_updates: true
            }
        });
    } catch (error) {
        console.error('Error fetching SMS preferences:', error);
        res.status(500).json({ error: 'Failed to fetch SMS preferences' });
    }
});

// Update SMS preferences
router.put('/members/sms-preferences', authenticateToken, async (req, res) => {
    try {
        const { smsPreferences } = req.body;
        
        if (!smsPreferences || typeof smsPreferences !== 'object') {
            return res.status(400).json({ error: 'Invalid SMS preferences data' });
        }
        
        const member = await Member.findById(req.user.id);
        if (!member) {
            return res.status(404).json({ error: 'Member not found' });
        }
        
        // Update SMS preferences
        member.sms_preferences = {
            ...member.sms_preferences,
            ...smsPreferences,
            account_updates: true // Always keep account updates enabled for security
        };
        
        await member.save();
        
        res.json({ 
            message: 'SMS preferences updated successfully',
            smsPreferences: member.sms_preferences
        });
    } catch (error) {
        console.error('Error updating SMS preferences:', error);
        res.status(500).json({ error: 'Failed to update SMS preferences' });
    }
});

// Get notification schedule for member
router.get('/members/notification-schedule', authenticateToken, async (req, res) => {
    try {
        const member = await Member.findById(req.user.id);
        if (!member) return res.status(404).json({ error: 'Member not found' });

        res.json({ notificationSchedule: member.notification_schedule || { day: 'any', time: '09:00', method: 'sms' } });
    } catch (error) {
        console.error('Error fetching notification schedule:', error);
        res.status(500).json({ error: 'Failed to fetch notification schedule' });
    }
});

// Update notification schedule for member
router.put('/members/notification-schedule', authenticateToken, async (req, res) => {
    try {
        const { notificationSchedule } = req.body;
        if (!notificationSchedule || typeof notificationSchedule !== 'object') {
            return res.status(400).json({ error: 'Invalid notification schedule data' });
        }

        const member = await Member.findById(req.user.id);
        if (!member) return res.status(404).json({ error: 'Member not found' });

        member.notification_schedule = {
            ...member.notification_schedule,
            ...notificationSchedule
        };

        await member.save();

        res.json({ message: 'Notification schedule updated', notificationSchedule: member.notification_schedule });
    } catch (error) {
        console.error('Error updating notification schedule:', error);
        res.status(500).json({ error: 'Failed to update notification schedule' });
    }
});

// Add/Update email for existing users (for users who registered without email)
// Checks the one-time pass that login hands out after the password is verified
function checkAddEmailToken(token, member) {
    try {
        const d = jwt.verify(token, process.env.JWT_SECRET);
        return d.purpose === 'add_email' && String(d.id) === String(member._id);
    } catch {
        return false;
    }
}

router.post('/add-email', async (req, res) => {
    const { phone, email, addEmailToken } = req.body;

    console.log('📧 Add email request for phone:', phone?.substring(0, 5) + '***');

    if (!phone || !email) {
        console.log('❌ Missing phone or email');
        return res.status(400).json({ error: 'Phone number and email are required' });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        console.log('❌ Invalid email format');
        return res.status(400).json({ error: 'Invalid email format' });
    }

    try {
        // Find member by phone
        const member = await Member.findOne({ phone });
        
        if (!member) {
            console.log('❌ Member not found for phone');
            return res.status(404).json({ error: 'Member not found with this phone number' });
        }

        console.log('✅ Member found:', member._id);

        if (!checkAddEmailToken(addEmailToken, member)) {
            return res.status(401).json({ error: 'Please log in again with your password first.' });
        }
        if (member.email && member.email_verified) {
            return res.status(400).json({ error: 'This account already has a verified email.' });
        }

        // Check if email is already used by another member
        const emailExists = await Member.findOne({ 
            email: email.toLowerCase(),
            _id: { $ne: member._id } 
        });
        
        if (emailExists) {
            console.log('❌ Email already registered to another account');
            return res.status(400).json({ error: 'This email is already registered to another account' });
        }

        console.log('✅ Email available, generating verification code');

        // Generate email verification code
        const verificationCode = crypto.randomInt(100000, 999999).toString();
        const verificationExpires = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

        // Update member with email and verification code
        member.email = email.toLowerCase();
        member.email_verified = false;
        member.email_verification_code = verificationCode;
        member.email_verification_expires = verificationExpires;
        await member.save();

        console.log('✅ Email added to member account, sending verification email');

        // Send verification email
        try {
            await brevoEmailService.sendVerificationEmail(email, member.full_name, verificationCode);
            console.log('✅ Verification email sent successfully');
        } catch (emailError) {
            console.error('❌ Error sending verification email:', emailError.message);
            return res.status(500).json({ 
                error: 'Failed to send verification email. Please try again.',
                emailAdded: true // Email was added to account but sending failed
            });
        }

        res.json({ 
            message: 'Email added successfully! Please check your email for the verification code.',
            emailSent: true,
            email: email.toLowerCase()
        });

    } catch (error) {
        console.error('❌ Add email error:', error.message);
        console.error('Stack:', error.stack);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Verify email after adding it
router.post('/verify-added-email', async (req, res) => {
    const { phone, email, verificationCode, addEmailToken } = req.body;

    console.log('🔍 Verify email request for phone:', phone?.substring(0, 5) + '***');

    if (!phone || !email || !verificationCode) {
        return res.status(400).json({ error: 'Phone, email, and verification code are required' });
    }

    try {
        // Find member by phone and email
        const member = await Member.findOne({ 
            phone,
            email: email.toLowerCase()
        });
        
        if (!member) {
            return res.status(404).json({ error: 'Member not found or email does not match' });
        }

        if (!checkAddEmailToken(addEmailToken, member)) {
            return res.status(401).json({ error: 'Please log in again with your password first.' });
        }

        if (member.email_verified) {
            return res.status(400).json({ error: 'Email already verified' });
        }

        // Check if code expired
        if (new Date() > member.email_verification_expires) {
            return res.status(400).json({ error: 'Verification code expired. Please request a new one.' });
        }

        // Check if code matches
        if (member.email_verification_code !== verificationCode) {
            return res.status(400).json({ error: 'Invalid verification code' });
        }

        // Mark as verified
        member.email_verified = true;
        member.email_verification_code = undefined;
        member.email_verification_expires = undefined;
        await member.save();

        res.json({ 
            message: 'Email verified successfully! You can now log in with your email.',
            emailVerified: true
        });

    } catch (error) {
        console.error('Email verification error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Delete member
router.delete('/delete-member/:id', authenticateToken, isAdmin, async (req, res) => {
    const memberId = req.params.id;
    
    if (req.user.id == memberId) {
        return res.status(400).json({ error: "You cannot delete your own admin account." });
    }
    
    try {
        const target = await Member.findById(memberId);
        if (!canManageMember(req.admin, target)) return res.status(403).json({ error: 'Can only delete members of your group.' });
        await Member.findByIdAndDelete(memberId);
        res.json({ message: 'Member deleted successfully.' });
    } catch (error) {
        res.status(500).json({ error: 'Error deleting member.' });
    }
});

module.exports = router;