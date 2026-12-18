import { Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt, { SignOptions } from "jsonwebtoken";
import { User } from "../models/user.model";
import { connectDB } from "../config/db";
import { env, requireJwtSecret } from "../config/env";
import { AppError } from "../utils/AppError";
import { asyncHandler } from "../middleware/error.middleware";

const BCRYPT_ROUNDS = 12;

function sanitizeUser(user: { toObject: () => Record<string, unknown> }) {
  const obj = user.toObject();
  delete obj.password;
  delete obj.__v;
  return obj;
}

export const register = asyncHandler(async (req: Request, res: Response) => {
  await connectDB();

  const { username, email, gender, password } = req.body as {
    username: string;
    email: string;
    gender: "Male" | "Female";
    password: string;
  };

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    throw AppError.create(400, "Email already exists");
  }

  const hashedPassword = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const defaultAvatar = gender === "Male" ? "Male.jpeg" : "Female.jpeg";

  const user = await User.create({
    username,
    email,
    gender,
    password: hashedPassword,
    profileImage: defaultAvatar,
  });

  res.status(201).json({
    Status: "Success",
    data: { user: sanitizeUser(user) },
  });
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  await connectDB();

  const { email, password } = req.body as { email: string; password: string };

  const user = await User.findOne({ email }).select("+password");
  if (!user) {
    throw AppError.create(401, "Email or password incorrect");
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw AppError.create(401, "Email or password incorrect");
  }

  const secret = requireJwtSecret();
  const signOptions: SignOptions = {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions["expiresIn"],
  };

  const token = jwt.sign(
    {
      userId: String(user._id),
      email: user.email,
      Role: user.Role,
    },
    secret,
    signOptions
  );

  const expirationDate = new Date(Date.now() + 24 * 60 * 60 * 1000);

  res.status(200).json({
    Status: "Success",
    Data: {
      id: user._id,
      token,
      expirationDate,
    },
  });
});
