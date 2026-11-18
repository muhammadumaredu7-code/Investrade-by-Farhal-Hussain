import cloudinary from "../config/cloudinary.js";
import AccountManagement from "../model/accountManagment.js";

const marketNames = {
    forex: "Forex",
    psx: "Pakistan Stock Exchange (PSX)"
};
const statuses = ["PENDING", "REVIEWING", "APPROVED", "REJECTED"];
const accountSelection = "+signedForm.publicId +signedForm.resourceType";

const validateEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const parseBoolean = (value) => value === true || value === "true" || value === "1" || value === 1;

const getFields = (body = {}, existing = null, routeMarketId = null) => {
    const marketId = String(routeMarketId ?? body.marketId ?? body.selectedMarketId ?? existing?.marketId ?? "")
        .trim()
        .toLowerCase();
    const fullName = String(body.fullName ?? existing?.fullName ?? "").trim();
    const email = String(body.email ?? existing?.email ?? "").trim().toLowerCase();
    const phone = String(body.phone ?? existing?.phone ?? "").trim();
    const accountNumber = String(body.accountNumber ?? existing?.accountNumber ?? "").trim();
    const termsAccepted = body.termsAccepted === undefined
        ? Boolean(existing?.termsAccepted)
        : parseBoolean(body.termsAccepted);

    if (!marketNames[marketId]) throw new Error("marketId must be forex or psx");
    if (fullName.length < 2) throw new Error("A valid fullName is required");
    if (!validateEmail(email)) throw new Error("A valid email is required");
    if (phone.length < 7) throw new Error("A valid phone number is required");
    if (!accountNumber) throw new Error("accountNumber is required");
    if (!termsAccepted) throw new Error("Terms must be accepted");

    const payload = {
        marketId,
        market: marketNames[marketId],
        fullName,
        email,
        phone,
        accountNumber,
        termsAccepted
    };

    if (body.status !== undefined) {
        const status = String(body.status).trim().toUpperCase();
        if (!statuses.includes(status)) throw new Error("Invalid account management status");
        payload.status = status;
    } else if (existing) {
        payload.status = existing.status;
    } else {
        payload.status = "PENDING";
    }

    if (body.reviewNote !== undefined) {
        payload.reviewNote = String(body.reviewNote).trim();
    } else if (existing) {
        payload.reviewNote = existing.reviewNote;
    }

    return payload;
};

const uploadSignedForm = (file, marketId) => new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
        folder: `investrade/account-management/${marketId}`,
        resource_type: "auto",
        type: "authenticated",
        use_filename: false,
        unique_filename: true
    }, (error, result) => {
        if (error) return reject(error);
        if (!result) return reject(new Error("File upload did not return a result"));
        return resolve({
            publicId: result.public_id,
            resourceType: result.resource_type,
            format: result.format || "",
            originalName: file.originalname,
            bytes: file.size
        });
    });
    stream.end(file.buffer);
});

const deleteSignedForm = async (signedForm) => {
    if (!signedForm?.publicId || !signedForm?.resourceType) return;
    await cloudinary.uploader.destroy(signedForm.publicId, {
        resource_type: signedForm.resourceType,
        type: "authenticated"
    });
};

const formatRequest = (request) => {
    const result = request.toJSON();
    if (request.signedForm?.publicId && request.signedForm?.resourceType) {
        result.signedForm = {
            originalName: request.signedForm.originalName,
            bytes: request.signedForm.bytes,
            format: request.signedForm.format,
            url: cloudinary.url(request.signedForm.publicId, {
                resource_type: request.signedForm.resourceType,
                type: "authenticated",
                secure: true,
                sign_url: true,
                format: request.signedForm.format || undefined
            })
        };
    }
    return result;
};

const isBadRequest = (error) => (
    error.name === "ValidationError"
    || error.message.startsWith("marketId ")
    || error.message.startsWith("A valid ")
    || error.message.startsWith("accountNumber ")
    || error.message.startsWith("A signed agreement form")
    || error.message.startsWith("Terms ")
    || error.message.startsWith("Invalid account management status")
);

const findRequestById = (requestId) => (
    AccountManagement.findById(requestId).select(accountSelection)
);

export const createAccountManagement = async (req, res) => {
    let uploadedForm;
    try {
        const payload = getFields(req.body, null, req.params.marketId);
        if (!req.file) throw new Error("A signed agreement form is required");
        uploadedForm = await uploadSignedForm(req.file, payload.marketId);

        const request = await AccountManagement.create({
            ...payload,
            signedForm: uploadedForm,
            status: "PENDING",
            reviewNote: ""
        });
        return res.status(201).json({
            success: true,
            message: "Account management request submitted successfully",
            request: {
                id: request.id,
                marketId: request.marketId,
                status: request.status,
                requestedAt: request.createdAt
            }
        });
    } catch (error) {
        if (uploadedForm) {
            try {
                await deleteSignedForm(uploadedForm);
            } catch (cleanupError) {
                console.error("Account management upload cleanup failed:", cleanupError.message);
            }
        }
        return res.status(isBadRequest(error) ? 400 : 500).json({
            success: false,
            message: error.message
        });
    }
};

export const listAccountManagementRequests = async (req, res) => {
    try {
        const filter = {};
        if (req.query.marketId) {
            const marketId = String(req.query.marketId).trim().toLowerCase();
            if (!marketNames[marketId]) {
                return res.status(400).json({ success: false, message: "Invalid account management marketId" });
            }
            filter.marketId = marketId;
        }
        if (req.query.status) {
            const status = String(req.query.status).trim().toUpperCase();
            if (!statuses.includes(status)) {
                return res.status(400).json({ success: false, message: "Invalid account management status" });
            }
            filter.status = status;
        }
        if (req.query.search) {
            const search = String(req.query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            if (search) {
                filter.$or = [
                    { fullName: new RegExp(search, "i") },
                    { email: new RegExp(search, "i") },
                    { phone: new RegExp(search, "i") },
                    { accountNumber: new RegExp(search, "i") }
                ];
            }
        }

        const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
        const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
        const [requests, total] = await Promise.all([
            AccountManagement.find(filter)
                .select(accountSelection)
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit),
            AccountManagement.countDocuments(filter)
        ]);
        return res.status(200).json({
            success: true,
            count: requests.length,
            total,
            page,
            pages: Math.ceil(total / limit),
            requests: requests.map(formatRequest)
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const getAccountManagementRequest = async (req, res) => {
    try {
        const request = await findRequestById(req.params.requestId);
        if (!request) {
            return res.status(404).json({ success: false, message: "Account management request not found" });
        }
        return res.status(200).json({ success: true, request: formatRequest(request) });
    } catch (error) {
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Account management request not found" });
        }
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const updateAccountManagementRequest = async (req, res) => {
    let uploadedForm;
    try {
        const request = await findRequestById(req.params.requestId);
        if (!request) {
            return res.status(404).json({ success: false, message: "Account management request not found" });
        }

        const previousForm = request.signedForm;
        const payload = getFields(req.body, request);
        if (req.file) uploadedForm = await uploadSignedForm(req.file, payload.marketId);

        Object.assign(request, payload);
        if (uploadedForm) request.signedForm = uploadedForm;
        await request.save();

        if (uploadedForm) {
            try {
                await deleteSignedForm(previousForm);
            } catch (cleanupError) {
                console.error("Previous account management form cleanup failed:", cleanupError.message);
                return res.status(500).json({
                    success: false,
                    message: "Request updated, but the previous signed form could not be deleted"
                });
            }
        }

        return res.status(200).json({
            success: true,
            message: "Account management request updated successfully",
            request: formatRequest(request)
        });
    } catch (error) {
        if (uploadedForm) {
            try {
                await deleteSignedForm(uploadedForm);
            } catch (cleanupError) {
                console.error("Account management replacement upload cleanup failed:", cleanupError.message);
            }
        }
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Account management request not found" });
        }
        return res.status(isBadRequest(error) ? 400 : 500).json({
            success: false,
            message: error.message
        });
    }
};

export const deleteAccountManagementRequest = async (req, res) => {
    try {
        const request = await findRequestById(req.params.requestId);
        if (!request) {
            return res.status(404).json({ success: false, message: "Account management request not found" });
        }

        await request.deleteOne();
        try {
            await deleteSignedForm(request.signedForm);
        } catch (cleanupError) {
            console.error("Deleted account management form cleanup failed:", cleanupError.message);
            return res.status(500).json({
                success: false,
                message: "Request deleted, but its signed form could not be deleted"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Account management request deleted successfully"
        });
    } catch (error) {
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Account management request not found" });
        }
        return res.status(500).json({ success: false, message: error.message });
    }
};