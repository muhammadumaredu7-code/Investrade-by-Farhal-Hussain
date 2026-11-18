import express from "express";
import multer from "multer";
import {
    createProduct,
    deleteProduct,
    getProductById,
    listProducts,
    updateProduct
} from "../controller/Product.js";
import { adminAuth, protect } from "../middleware/Auth.js";

const router = express.Router();
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 }
});

router.get("/", listProducts);
router.get("/:productId", getProductById);

router.use(protect);
router.use(adminAuth);
router.post("/", upload.single("image"), createProduct);
router.patch("/:productId", upload.single("image"), updateProduct);
router.put("/:productId", upload.single("image"), updateProduct);
router.delete("/:productId", deleteProduct);

export default router;