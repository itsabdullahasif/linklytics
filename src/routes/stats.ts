import { Router } from "express";
import { getLinkById, HttpError } from "../services/linkService";
import { getStats } from "../services/clickService";
import { validate, getValidated } from "../middleware/validate";
import { idParamSchema, statsQuerySchema, StatsQuery } from "../schemas/links";

const router: Router = Router();

router.get(
  "/:id/stats",
  validate(idParamSchema, "params"),
  validate(statsQuerySchema, "query"),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { groupBy } = getValidated<StatsQuery>(req, "query");

      const link = await getLinkById(id);
      if (!link) throw new HttpError(404, "Link not found", "not_found");

      const stats = await getStats(link.id, groupBy, 90);
      res.json(stats);
    } catch (err) {
      next(err);
    }
  },
);

export default router;
