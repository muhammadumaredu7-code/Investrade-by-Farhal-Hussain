import mongoose from "mongoose";

const accountsOpenSchema = new mongoose.Schema({
    _id: { type: String, default: "account-opening-page" },
    accountOpeningPage: { type: mongoose.Schema.Types.Mixed, required: true }
}, {
    timestamps: true,
    versionKey: false,
    strict: "throw"
});

const AccountsOpenContent = mongoose.models.AccountsOpenContent
    || mongoose.model("AccountsOpenContent", accountsOpenSchema);

export default AccountsOpenContent;