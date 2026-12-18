import { Request, Response } from "express";
import { asyncHandler } from "../middleware/error.middleware";
import { handleMedicalChat } from "../services/clinical/chatbot.service";
import { generateHealthRecommendations } from "../services/clinical/recommendations.service";

export const chatEndpoint = asyncHandler(async (req: Request, res: Response) => {
  const { message, chat_history } = req.body;
  const response = await handleMedicalChat(
    message,
    chat_history,
    req.user?.userId
  );
  res.status(200).json(response);
});

export const recommendationsEndpoint = asyncHandler(
  async (req: Request, res: Response) => {
    const response = await generateHealthRecommendations(
      req.body,
      req.user?.userId
    );
    res.status(200).json(response);
  }
);
