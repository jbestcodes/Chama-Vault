const express = require('express');
const router = express.Router();
const Group = require('../models/Group');
const Member = require('../models/Member');
const Subscription = require('../models/Subscription');
const paystackService = require('../services/paystackService');
const { authenticateToken, isAdmin } = require('../middleware/auth');
const crypto = require('crypto');
const { processStatementPayment } = require('./statements');

// Get available subscription plans
router.get('/plans', (req, res) => {
    const plans = paystackService.getPlans();
    res.json({ plans });
});

// Get member subscription status
router.get('/my-subscription', authenticateToken, async (req, res) => {
    try {
        const subscription = await Subscription.findOne({ member_id: req.user.id });
        
        if (!subscription) {
            return res.json({
                hasSubscription: false,
                isActive: false,
                planType: null,
                features: {
                    sms_notifications: false,
                    ai_access: false,
                    loan_notifications: false,
                    contribution_reminders: false,
                    group_invites: false
                },
                message: 'No subscription found'
            });
        }

        res.json({
            hasSubscription: true,
            isActive: subscription.isActive(),
            planType: subscription.plan_type,
            status: subscription.status,
            features: subscription.features,
            nextPaymentDate: subscription.next_payment_date,
            expiresAt: subscription.expires_at,
            usage: subscription.usage
        });

    } catch (error) {
        console.error('Get subscription error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get subscription status (alias for frontend compatibility)
router.get('/status', authenticateToken, async (req, res) => {
    try {
        const subscription = await Subscription.findOne({ member_id: req.user.id });
        
        if (!subscription || !subscription.isActive()) {
            return res.json({
                hasActiveSubscription: false,
                plan: null,
                frequency: null,
                expiresAt: null,
                usage: null
            });
        }

        res.json({
            hasActiveSubscription: true,
            plan: subscription.plan_type,
            frequency: subscription.billing_frequency,
            expiresAt: subscription.expires_at,
            usage: subscription.usage
        });

    } catch (error) {
        console.error('Get subscription status error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Initialize new subscription for member
router.post('/subscribe', authenticateToken, async (req, res) => {
    try {
        const { planType, customerEmail } = req.body;
        
        if (!planType || !customerEmail) {
            return res.status(400).json({ error: 'Plan type and customer email are required' });
        }

        if (!['monthly', 'weekly'].includes(planType)) {
            return res.status(400).json({ error: 'Invalid plan type. Choose monthly or weekly.' });
        }

        const member = await Member.findById(req.user.id);
        if (!member) {
            return res.status(404).json({ error: 'Member not found' });
        }

        // Check if subscription already exists
        let subscription = await Subscription.findOne({ member_id: req.user.id });
        
        if (subscription && subscription.isActive()) {
            return res.status(400).json({ error: 'You already have an active subscription' });
        }

        // Create Paystack subscription
        const paystackResult = await paystackService.createSubscription(
            req.user.id,
            customerEmail,
            member.phone,
            planType
        );

        if (!paystackResult.success) {
            return res.status(400).json({ error: paystackResult.error });
        }

        // Create or update subscription record
        const planDetails = paystackService.getPlans()[planType];
        const subscriptionData = {
            member_id: req.user.id,
            plan_type: planType,
            status: 'inactive', // Will be activated after payment
            subscription_code: paystackResult.subscription_code,
            authorization_url: paystackResult.authorization_url,
            amount: planDetails.amount,
            currency: 'KES',
            interval: planDetails.interval,
            features: getPlanFeatures(planType)
        };

        if (subscription) {
            Object.assign(subscription, subscriptionData);
            await subscription.save();
        } else {
            subscription = new Subscription(subscriptionData);
            await subscription.save();
        }

        res.json({
            message: 'Subscription initialized',
            authorizationUrl: paystackResult.authorization_url,
            subscriptionCode: paystackResult.subscription_code
        });

    } catch (error) {
        console.error('Subscribe error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});


// Plan that matches what was actually paid. Prices live on the server, never in the request.
function planForPayment(amountKobo, currency) {
    if (currency && currency !== 'KES') return null;
    const plans = paystackService.plans;
    return Object.keys(plans).find(k => plans[k].amount === Number(amountKobo)) || null;
}

// Which member a Paystack payment is for: the member_id we put in metadata, else the customer's email
async function memberForPayment(data) {
    const id = data?.metadata?.member_id;
    if (id) {
        const byId = await Member.findById(id).catch(() => null);
        if (byId) return byId;
    }
    const email = data?.customer?.email;
    return email ? Member.findOne({ email: String(email).toLowerCase() }) : null;
}

// Applies one successful payment to a member's subscription.
// Calling it again with the same reference changes nothing, so a payment can only be used once.
async function applySubscriptionPayment(memberId, tx) {
    const planType = planForPayment(tx.amount, tx.currency);
    if (!planType) {
        return { ok: false, status: 400, error: 'This payment does not match a subscription plan.' };
    }

    const used = await Subscription.findOne({ 'payments.reference': tx.reference });
    if (used) {
        if (String(used.member_id) !== String(memberId)) {
            return { ok: false, status: 403, error: 'This payment belongs to another account.' };
        }
        return { ok: true, subscription: used, duplicate: true };
    }

    const now = new Date();
    let subscription = await Subscription.findOne({ member_id: memberId });
    const days = planType === 'weekly' ? 7 : 30;
    // Paying early adds time on top of what is left
    const base = subscription && subscription.status === 'active' && subscription.expires_at > now
        ? subscription.expires_at : now;
    const expiryDate = new Date(base.getTime() + days * 24 * 60 * 60 * 1000);

    if (!subscription) {
        subscription = new Subscription({ member_id: memberId, amount: tx.amount / 100, payments: [] });
    }
    Object.assign(subscription, {
        plan_type: planType,
        interval: planType,
        status: 'active',
        amount: tx.amount / 100,
        currency: 'KES',
        start_date: subscription.start_date || now,
        expires_at: expiryDate,
        next_payment_date: expiryDate,
        features: getPlanFeatures(planType)
    });
    if (tx.subscription_code) subscription.subscription_code = tx.subscription_code;
    if (tx.customer_code) subscription.customer_code = tx.customer_code;
    subscription.payments.push({ reference: tx.reference, amount: tx.amount / 100, status: 'success', paid_at: now });
    await subscription.save();

    await Member.findByIdAndUpdate(memberId, {
        has_active_subscription: true,
        subscription_plan: planType,
        subscription_expires: expiryDate
    });

    return { ok: true, subscription };
}

// Paystack webhook. Mounted in index.js with express.raw, so req.body is the exact bytes Paystack signed.
// Paystack allows one webhook URL per account, so statement payments are handled here too.
const webhookHandler = async (req, res) => {
    try {
        const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from(typeof req.body === 'string' ? req.body : '');
        const hash = crypto.createHmac('sha512', process.env.PAYSTACK_SECRET_KEY || '').update(raw).digest('hex');
        const signature = req.headers['x-paystack-signature'];

        if (!signature || hash !== signature) {
            return res.status(400).json({ error: 'Invalid signature' });
        }

        const event = JSON.parse(raw.toString('utf8'));
        
        switch (event.event) {
            case 'subscription.create':
                await handleSubscriptionCreated(event.data);
                break;
            case 'charge.success':
                await handleChargeSuccess(event.data);
                break;
            case 'invoice.payment_failed':
                await handlePaymentFailed(event.data);
                break;
            case 'subscription.disable':
                await handleSubscriptionDisabled(event.data);
                break;
            default:
                console.log('Unhandled webhook event:', event.event);
        }
        res.status(200).json({ received: true });
    } catch (error) {
        console.error('Webhook error:', error);
        res.status(400).json({ error: 'Webhook processing failed' });
    }
};

// Confirm a payment after the Paystack popup closes, and activate the plan it paid for
router.post('/verify/:reference', authenticateToken, async (req, res) => {
    try {
        const { reference } = req.params;

        if (String(reference).startsWith('STMT-')) {
            return res.status(400).json({ error: 'That reference is for an account statement, not a subscription.' });
        }

        const verification = await paystackService.verifySubscription(reference);
        if (!verification.success) {
            return res.status(400).json({ error: 'Payment verification failed' });
        }

        // The payment must be this member's: our member_id in metadata, or their own email
        const member = await Member.findById(req.user.id);
        const metaId = verification.metadata?.member_id;
        const ownEmail = member?.email && verification.customer?.email &&
            verification.customer.email.toLowerCase() === member.email.toLowerCase();
        if (!member || (metaId ? String(metaId) !== String(req.user.id) : !ownEmail)) {
            return res.status(403).json({ error: 'This payment does not belong to your account' });
        }

        const result = await applySubscriptionPayment(member._id, {
            reference: verification.reference,
            amount: verification.amount,
            currency: verification.currency,
            subscription_code: verification.subscription?.subscription_code,
            customer_code: verification.customer?.customer_code
        });
        if (!result.ok) {
            return res.status(result.status).json({ error: result.error });
        }

        const subscription = result.subscription;
        res.json({
            message: result.duplicate ? 'This payment was already applied' : 'Subscription activated successfully',
            subscription: {
                planType: subscription.plan_type,
                status: subscription.status,
                expiresAt: subscription.expires_at,
                features: subscription.features
            }
        });

    } catch (error) {
        console.error('Verify payment error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Cancel subscription
router.post('/cancel', authenticateToken, async (req, res) => {
    try {
        const subscription = await Subscription.findOne({ member_id: req.user.id });
        
        if (!subscription) {
            return res.status(404).json({ error: 'No subscription found' });
        }

        // Cancel with Paystack
        const cancelResult = await paystackService.cancelSubscription(
            subscription.subscription_code,
            subscription.email_token
        );

        if (cancelResult.success) {
            subscription.status = 'cancelled';
            subscription.cancelled_at = new Date();
            await subscription.save();

            // Update member status
            await Member.findByIdAndUpdate(req.user.id, {
                has_active_subscription: false,
                subscription_plan: null,
                subscription_expires: null
            });
            
            res.json({ message: 'Subscription cancelled successfully' });
        } else {
            res.status(400).json({ error: 'Failed to cancel subscription' });
        }

    } catch (error) {
        console.error('Cancel subscription error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Helper methods
function getPlanFeatures(planType) {
    const features = {
        monthly: {
            sms_notifications: true,
            ai_access: true,
            loan_notifications: true,
            contribution_reminders: true,
            group_invites: true
        },
        weekly: {
            sms_notifications: true,
            ai_access: true,
            loan_notifications: true,
            contribution_reminders: true,
            group_invites: true
        }
    };
    
    return features[planType] || {
        sms_notifications: false,
        ai_access: false,
        loan_notifications: false,
        contribution_reminders: false,
        group_invites: false
    };
}

async function handleSubscriptionCreated(data) {
    // Keep the codes Paystack needs later to cancel the recurring plan
    try {
        const member = await memberForPayment(data);
        if (!member) {
            console.error('subscription.create: no matching member');
            return;
        }
        await Subscription.updateOne(
            { member_id: member._id },
            {
                subscription_code: data.subscription_code,
                email_token: data.email_token,
                customer_code: data.customer?.customer_code
            }
        );
    } catch (error) {
        console.error('Error handling subscription created:', error);
    }
}

async function handlePaymentFailed(data) {
    try {
        console.log('Processing payment failed webhook:', data);

        const { subscription_code } = data;

        if (!subscription_code) {
            console.error('No subscription_code in payment failed data');
            return;
        }

        // Find subscription and mark as suspended or handle failed payment
        const subscription = await Subscription.findOne({ subscription_code });

        if (subscription) {
            // You might want to suspend features or send notifications
            console.log(`Payment failed for subscription ${subscription_code}, member ${subscription.member_id}`);
            // Could update status to 'suspended' or send notification
        }

    } catch (error) {
        console.error('Error handling payment failed:', error);
    }
}

async function handleSubscriptionDisabled(data) {
    try {
        console.log('Processing subscription disabled webhook:', data);

        const { subscription_code } = data;

        if (!subscription_code) {
            console.error('No subscription_code in subscription disabled data');
            return;
        }

        // Update subscription status to cancelled
        const subscription = await Subscription.findOneAndUpdate(
            { subscription_code },
            {
                status: 'cancelled',
                cancelled_at: new Date(),
                updated_at: new Date()
            },
            { new: true }
        );

        // Update member's subscription status if subscription found
        if (subscription) {
            await Member.findByIdAndUpdate(subscription.member_id, {
                has_active_subscription: false,
                subscription_plan: null,
                subscription_expires: null
            });
        }

        console.log(`Subscription ${subscription_code} cancelled`);

    } catch (error) {
        console.error('Error handling subscription disabled:', error);
    }
}

async function handleChargeSuccess(data) {
    try {
        // Account statement payments
        if (data?.metadata?.purpose === 'Account Statement' || String(data?.reference || '').startsWith('STMT-')) {
            await processStatementPayment(data);
            return;
        }

        // Subscription payments, first ones and renewals
        const member = await memberForPayment(data);
        if (!member) {
            console.error('charge.success: no matching member for', data?.reference);
            return;
        }
        const result = await applySubscriptionPayment(member._id, {
            reference: data.reference,
            amount: data.amount,
            currency: data.currency,
            subscription_code: data.subscription?.subscription_code || data.subscription_code,
            customer_code: data.customer?.customer_code
        });
        if (!result.ok) console.error('charge.success not applied:', data.reference, result.error);
    } catch (error) {
        console.error('Error handling charge success:', error);
    }
}

module.exports = { router, webhookHandler, applySubscriptionPayment };