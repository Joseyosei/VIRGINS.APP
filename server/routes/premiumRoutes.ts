import express from 'express';
const router = express.Router();
router.use((_req, res) => res.status(503).json({ message: 'Subscriptions are not yet available' }));
export default router;
