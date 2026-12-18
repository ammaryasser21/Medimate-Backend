import { Request, Response } from "express";
import bcrypt from "bcryptjs";
import { User } from "../models/user.model";
import { History } from "../models/history.model";
import { connectDB } from "../config/db";
import {
  deleteProfileAvatarIfBlob,
  uploadProfileAvatar,
} from "../config/storage";
import { AppError } from "../utils/AppError";
import { asyncHandler } from "../middleware/error.middleware";

const BCRYPT_ROUNDS = 12;

export const getAllUsers = asyncHandler(async (_req: Request, res: Response) => {
  await connectDB();
  const users = await User.find().select("-password -__v").lean();
  res.status(200).json({ Status: "Success", Data: users });
});

export const getUserById = asyncHandler(async (req: Request, res: Response) => {
  await connectDB();
  const targetId = String(req.params.id);

  if (req.user?.userId !== targetId && req.user?.Role !== "Admin") {
    throw AppError.create(403, "You can only access your own profile");
  }

  const user = await User.findById(targetId).select("-password -__v").lean();
  if (!user) {
    throw AppError.create(404, "User not found");
  }

  res.status(200).json({ Status: "Success", Data: user });
});

export const updateUser = asyncHandler(async (req: Request, res: Response) => {
  await connectDB();
  const targetId = String(req.params.id);

  if (req.user?.userId !== targetId) {
    throw AppError.create(403, "You can't update this profile");
  }

  const { username, email, bio } = req.body as {
    username?: string;
    email?: string;
    bio?: string;
  };

  const updateFields: Record<string, string> = {};
  if (username !== undefined) updateFields.username = username;
  if (email !== undefined) updateFields.email = email;
  if (bio !== undefined) updateFields.bio = bio;

  const updatedUser = await User.findByIdAndUpdate(targetId, updateFields, {
    new: true,
    runValidators: true,
  })
    .select("-password -__v")
    .lean();

  if (!updatedUser) {
    throw AppError.create(404, "User not found");
  }

  res.status(200).json({ Status: "Success", Data: updatedUser });
});

export const updateImage = asyncHandler(async (req: Request, res: Response) => {
  await connectDB();
  const targetId = String(req.params.id);

  if (req.user?.userId !== targetId) {
    throw AppError.create(403, "You can't update this profile");
  }

  if (!req.file) {
    throw AppError.create(400, "Please upload image");
  }

  const existingUser = await User.findById(targetId);
  if (!existingUser) {
    throw AppError.create(404, "User not found");
  }

  const previousImage = existingUser.profileImage;
  const uploaded = await uploadProfileAvatar(targetId, req.file);

  const updatedUser = await User.findByIdAndUpdate(
    targetId,
    { profileImage: uploaded.url },
    { new: true }
  )
    .select("-password -__v")
    .lean();

  await deleteProfileAvatarIfBlob(previousImage);

  res.status(200).json({ Status: "Success", Data: updatedUser });
});

export const changePassword = asyncHandler(
  async (req: Request, res: Response) => {
    await connectDB();
    const targetId = String(req.params.id);

    if (req.user?.userId !== targetId) {
      throw AppError.create(403, "You can't update this profile");
    }

    const { CurrentPassword, NewPassword } = req.body as {
      CurrentPassword: string;
      NewPassword: string;
    };

    const user = await User.findById(targetId).select("+password");
    if (!user) {
      throw AppError.create(404, "User not found");
    }

    const isMatch = await user.comparePassword(CurrentPassword);
    if (!isMatch) {
      throw AppError.create(400, "Current password is incorrect");
    }

    const hashedPassword = await bcrypt.hash(NewPassword, BCRYPT_ROUNDS);
    user.password = hashedPassword;
    await user.save();

    res.status(200).json({
      Status: "Success",
      message: "Password updated successfully",
    });
  }
);

export const deleteUser = asyncHandler(async (req: Request, res: Response) => {
  await connectDB();
  const targetId = String(req.params.id);

  const user = await User.findByIdAndDelete(targetId);
  if (!user) {
    throw AppError.create(404, "User not found");
  }

  await Promise.all([
    History.deleteMany({ userId: user._id }),
    deleteProfileAvatarIfBlob(user.profileImage),
  ]);

  res.status(200).json({
    Status: "Success",
    message: "User deleted successfully",
  });
});
