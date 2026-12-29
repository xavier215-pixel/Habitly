import type { VercelLikeReq, VercelLikeRes } from './_shared.ts';

export default function handler(_req: VercelLikeReq, res: VercelLikeRes) {
  res.status(200).json({ ok: true });
}
