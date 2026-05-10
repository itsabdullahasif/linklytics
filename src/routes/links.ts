import { Router } from "express";
import {
  buildShortUrl,
  createLink,
  deleteLinkById,
  getLinkById,
  HttpError,
} from "../services/linkService";
import { rateLimitCreate } from "../middleware/rateLimit";
import { requireApiKey } from "../middleware/apiKey";
import { validate, getValidated } from "../middleware/validate";
import {
  createLinkSchema,
  CreateLinkInput,
  idParamSchema,
} from "../schemas/links";

const router: Router = Router();

router.post(
  "/",
  rateLimitCreate({ windowSeconds: 60 * 60, maxRequests: 30 }),
  requireApiKey,
  validate(createLinkSchema, "body"),
  async (req, res, next) => {
    try {
      const body = getValidated<CreateLinkInput>(req, "body");
      const link = await createLink(body);
      res.status(201).json({
        id: link.id,
        slug: link.slug,
        shortUrl: buildShortUrl(link.slug),
        url: link.url,
        expiresAt: link.expiresAt,
        createdAt: link.createdAt,
        passwordProtected: Boolean(link.passwordHash),
      });
    } catch (err) {
      next(err);
    }
  },
);

router.get("/:id", validate(idParamSchema, "params"), async (req, res, next) => {
  try {
    const { id } = req.params;
    const link = await getLinkById(id);
    if (!link) throw new HttpError(404, "Link not found", "not_found");
    res.json({
      id: link.id,
      slug: link.slug,
      shortUrl: buildShortUrl(link.slug),
      url: link.url,
      expiresAt: link.expiresAt,
      createdAt: link.createdAt,
      updatedAt: link.updatedAt,
      passwordProtected: Boolean(link.passwordHash),
    });
  } catch (err) {
    next(err);
  }
});

router.delete(
  "/:id",
  requireApiKey,
  validate(idParamSchema, "params"),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const link = await deleteLinkById(id);
      if (!link) throw new HttpError(404, "Link not found", "not_found");
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  },
);

export default router;
