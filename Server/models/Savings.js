const mongoose = require('mongoose');

const SavingsSchema = new mongoose.Schema({
  member_id: { type: mongoose.Schema.Types.Mixed, required: true }, // Allow both ObjectId and string for non-members
  week_number: { type: Number, required: true },
  amount: { type: Number, required: true },
  member_name: { type: String }, // For non-members who don't have accounts
  is_non_member: { type: Boolean, default: false }, // Flag to identify non-member savings
  group_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Group' }, // For non-member tracking
  non_member_phone: { type: String }, // Phone for future matching
  non_member_email: { type: String }, // Email for future matching
  matched_member_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Member' }, // If matched later
  matched_at: { type: Date }, // When matching occurred
  createdAt: { type: Date, default: Date.now }
});

// member_id is Mixed (non-members use text ids), and older code saved real member ids
// sometimes as text and sometimes as ObjectId. Save real ids as ObjectId, and make every
// lookup match both forms so balances agree everywhere.
const HEX24 = /^[0-9a-fA-F]{24}$/;
const bothForms = (v) => {
    const str = String(v);
    return HEX24.test(str) ? [new mongoose.Types.ObjectId(str), str] : [v];
};
const widenMemberFilter = (cond) => {
    if (cond === undefined || cond === null) return cond;
    if (typeof cond === 'object' && !(cond instanceof mongoose.Types.ObjectId)) {
        if (Array.isArray(cond.$in)) return { ...cond, $in: cond.$in.flatMap(bothForms) };
        return cond;
    }
    return { $in: bothForms(cond) };
};
SavingsSchema.pre('save', function () {
    if (typeof this.member_id === 'string' && HEX24.test(this.member_id)) {
        this.member_id = new mongoose.Types.ObjectId(this.member_id);
    }
});
['find', 'findOne', 'countDocuments', 'updateMany', 'updateOne', 'deleteMany', 'deleteOne', 'findOneAndUpdate', 'findOneAndDelete'].forEach((op) => {
    SavingsSchema.pre(op, function () {
        const f = this.getFilter();
        if (f && Object.prototype.hasOwnProperty.call(f, 'member_id')) {
            this.setQuery({ ...f, member_id: widenMemberFilter(f.member_id) });
        }
    });
});

// Ensure one savings entry per member per week
SavingsSchema.index({ member_id: 1, week_number: 1 }, { unique: true });

module.exports = mongoose.model('Savings', SavingsSchema);