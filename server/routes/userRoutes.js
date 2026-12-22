import express from 'express';
import multer from 'multer';
import {
    deleteCurrentUser,
    deleteCurrentUserImage,
    deleteUserById,
    changeCurrentUserPassword,
    getCurrentUser,
    getForexReferralDetails,
    getUserById,
    listPublicTeamMembers,
    listUsers,
    requestCurrentUserPasswordCode,
    requestAccountDeletionCode,
    uploadCurrentUserImage,
    updateCurrentUser,
    updateUserById,
    verifyCurrentUserPasswordCode
} from '../controller/userController.js';
import { adminAuth, optionalProtect, userAuth } from '../middleware/Auth.js';

const router = express.Router();
const profileImageUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, callback) => {
        const supportedTypes = ['image/jpeg', 'image/png', 'image/webp'];
        if (!supportedTypes.includes(file.mimetype)) {
            return callback(new Error('Upload a PNG, JPG, or WebP profile image.'));
        }
        return callback(null, true);
    }
});
const profileImage = (req, res, next) => profileImageUpload.single('image')(
    req,
    res,
    (error) => {
        if (error?.code === 'LIMIT_FILE_SIZE') {
            return res.status(413).json({ success: false, message: 'Profile images must be 5 MB or smaller.' });
        }
        if (error) return res.status(400).json({ success: false, message: error.message });
        return next();
    }
);

router.get('/me', optionalProtect, getCurrentUser);
router.get('/team-members', listPublicTeamMembers);
router.get('/referrals/:userId/forex', getForexReferralDetails);

router.use(userAuth);

router.patch('/me', updateCurrentUser);
router.post('/me/password-code', requestCurrentUserPasswordCode);
router.post('/me/password-code/verify', verifyCurrentUserPasswordCode);
router.patch('/me/password', changeCurrentUserPassword);
router.post('/me/image', profileImage, uploadCurrentUserImage);
router.delete('/me/image', deleteCurrentUserImage);
router.post('/me/delete-code', requestAccountDeletionCode);
router.delete('/me', deleteCurrentUser);

router.get('/', adminAuth, listUsers);
router.get('/:userId', adminAuth, getUserById);
router.patch('/:userId', adminAuth, updateUserById);
router.delete('/:userId', adminAuth, deleteUserById);

export default router;