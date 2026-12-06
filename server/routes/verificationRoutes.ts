import express from 'express';
const router = express.Router();
// Do not accept documents or send simulated verification confirmations.
router.use((_req, res) => res.status(503).json({ message: 'Verification is not yet available' }));
export default router;
