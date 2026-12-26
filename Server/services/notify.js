// Create in-app notifications, and email them when the member has a verified email.
const Notification = require('../models/Notification');
const Member = require('../models/Member');
const brevoEmailService = require('./brevoEmailService');

async function notify(memberIds, { type, title, body, link, loan_id, email = false }) {
    const ids = [...new Set((Array.isArray(memberIds) ? memberIds : [memberIds]).map(String))];
    if (!ids.length) return;
    await Notification.insertMany(ids.map(id => ({ member_id: id, type, title, body, link, loan_id })));

    if (email && typeof brevoEmailService.sendNotificationEmail === 'function') {
        const people = await Member.find({ _id: { $in: ids }, email_verified: true, email: { $ne: null } }).select('email full_name').lean();
        for (const p of people) {
            try {
                await brevoEmailService.sendNotificationEmail(p.email, p.full_name, title, body, link);
            } catch (e) {
                console.error('Notification email failed:', e.message);
            }
        }
    }
}

module.exports = { notify };
