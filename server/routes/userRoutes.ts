import express from 'express';
const router = express.Router();
// Fail closed: previous registration accepted arbitrary fields and logged verification tokens.
// Discovery and AI are gated until server-owned identity, consent and projections are implemented.
router.use((_req, res) => res.status(503).json({ message: 'Membership services are not available during infrastructure development' }));
export default router;
