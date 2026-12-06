import express from 'express';
const router = express.Router();
// Stage 4 must implement real eligible accounts, reciprocal preferences and safe projections.
router.use((_req, res) => res.status(503).json({ message: 'Matching is not yet available' }));
export default router;
