import { Router } from "express";
import {
  changePassword,
  deleteUser,
  getAllUsers,
  getUserById,
  updateImage,
  updateUser,
} from "../controllers/user.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";
import { avatarUpload } from "../middleware/upload.middleware";
import { validate } from "../middleware/validate.middleware";
import {
  changePasswordSchema,
  objectIdParamSchema,
  updateUserSchema,
} from "../schemas/auth.schema";

const router = Router();

router.get("/", requireAuth, requireRole("Admin"), getAllUsers);

router.put(
  "/changepassword/:id",
  requireAuth,
  validate(objectIdParamSchema, "params"),
  validate(changePasswordSchema),
  changePassword
);

router.get(
  "/:id",
  requireAuth,
  validate(objectIdParamSchema, "params"),
  getUserById
);

router.patch(
  "/:id",
  requireAuth,
  validate(objectIdParamSchema, "params"),
  validate(updateUserSchema),
  updateUser
);

router.put(
  "/:id",
  requireAuth,
  validate(objectIdParamSchema, "params"),
  avatarUpload.single("profileImage"),
  updateImage
);

router.delete(
  "/:id",
  requireAuth,
  requireRole("Admin"),
  validate(objectIdParamSchema, "params"),
  deleteUser
);

export default router;
