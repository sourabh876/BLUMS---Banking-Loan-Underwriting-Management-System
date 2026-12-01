
import { Router } from "express";

const router = Router();

router.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "BLUMS API is running",
    data: {
      service: "BLUMS Backend",
      status: "healthy",
      timestamp: new Date().toISOString(),
    },
  });
});

export default router;
