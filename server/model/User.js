import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
    _id: {
        type: String,
        required: true,
    },
    googleId: {
        type: String,
        unique: true,
        sparse: true
    },
    passwordHash: {
        type: String,
        select: false
    },
    passwordChangeCodeHash: {
        type: String,
        select: false
    },
    passwordChangeCodeAttempts: {
        type: Number,
        default: 0,
        select: false
    },
    passwordChangeCodeLastSentAt: {
        type: Date,
        select: false
    },
    passwordChangeCodeExpiresAt: {
        type: Date,
        select: false
    },
    passwordChangeVerifiedTokenHash: {
        type: String,
        select: false
    },
    passwordChangeVerifiedExpiresAt: {
        type: Date,
        select: false
    },
    name: {
        type: String,
        trim: true,
        default: ''
    },
    email: {
        type: String,
        trim: true,
        lowercase: true,
        default: ''
    },
    image: { type: String, default: '' },
    imagePublicId: {
        type: String,
        select: false
    },
    contact: {
        type: String,
        trim: true,
        default: ''
    },
    username: {
        type: String,
        trim: true,
        maxlength: 50,
        default: ''
    },
    psxAccountNumber: {
        type: String,
        trim: true,
        maxlength: 80,
        default: ''
    },
    mt5Id: {
        type: String,
        trim: true,
        maxlength: 80,
        default: ''
    },
    referralRemarks: {
        type: String,
        trim: true,
        maxlength: 250,
        default: ''
    },
    exnessPartnerLink: {
        type: String,
        trim: true,
        maxlength: 2048,
        default: ''
    },
    exnessPartnerCode: {
        type: String,
        trim: true,
        maxlength: 80,
        default: ''
    },
    country: {
        type: String,
        trim: true,
        default: ''
    },
    role: {
        type: String,
        enum: ['admin', 'vip_client', 'team_member', 'client', 'user'],
        default: 'client'
    },
    responsibility: {
        type: String,
        trim: true,
        maxlength: 500,
        default: ''
    },
    status: {
        type: String,
        enum: ['active', 'inactive', 'suspended', 'closed'],
        default: 'active'
    },
    communityBannedAt: {
        type: Date,
        default: null
    },
    communityBannedBy: {
        type: String,
        default: ''
    }
}, {
    timestamps: true
});

userSchema.index(
    { email: 1 },
    {
        unique: true,
        partialFilterExpression: { email: { $type: 'string', $gt: '' } }
    }
);

const User = mongoose.models.User || mongoose.model('User', userSchema);

export default User;