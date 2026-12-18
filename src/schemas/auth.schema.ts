import { z } from "zod";

const strongPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters long")
  .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
  .regex(/[0-9]/, "Password must contain at least one number");

export const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters long")
    .max(60, "Username cannot exceed 60 characters"),
  email: z.string().trim().email("Please provide a valid email address").toLowerCase(),
  gender: z.enum(["Male", "Female"], {
    errorMap: () => ({ message: "Gender should be Male or Female" }),
  }),
  password: strongPasswordSchema,
});

export const loginSchema = z.object({
  email: z.string().trim().email("Please provide a valid email address").toLowerCase(),
  password: z.string().min(1, "Please fill email and password fields"),
});

export const updateUserSchema = z
  .object({
    username: z
      .string()
      .trim()
      .min(3, "Username must be at least 3 characters long")
      .max(60)
      .optional(),
    email: z.string().trim().email("Please provide a valid email address").toLowerCase().optional(),
    bio: z.string().trim().max(500, "Bio cannot exceed 500 characters").optional(),
  })
  .refine(
    (data) =>
      data.username !== undefined ||
      data.email !== undefined ||
      data.bio !== undefined,
    { message: "Provide at least one field to update (username, email, or bio)" }
  );

export const changePasswordSchema = z
  .object({
    CurrentPassword: z.string().min(1, "Please fill all fields"),
    NewPassword: strongPasswordSchema,
    ConfirmPassword: z.string().min(1, "Please fill all fields"),
  })
  .refine((data) => data.NewPassword === data.ConfirmPassword, {
    message: "New password and Confirm password don't match",
    path: ["ConfirmPassword"],
  });

export const objectIdParamSchema = z.object({
  id: z.string().regex(/^[a-fA-F0-9]{24}$/, "Invalid resource ID"),
});
