const mongoose = require('mongoose');

// In-app notifications (the bell in the top bar)
const notificationSchema = new mongoose.Schema({
    member_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Member', required: true, index: true },
    type: { type: String, required: true }, // e.g. guarantor_request, guarantor_response, loan_ready_for_terms
    title: { type: String, required: true },
    body: { type: String },
    link: { type: String }, // page to open, e.g. /loans
    loan_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Loan' },
    read_at: { type: Date, default: null },
    created_at: { type: Date, default: Date.now }
});

notificationSchema.index({ member_id: 1, created_at: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
