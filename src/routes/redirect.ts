import { Router } from "express";
import {
  getLinkBySlugCached,
  HttpError,
  verifyLinkPassword,
} from "../services/linkService";
import { enqueueClick } from "../services/clickService";
import { lookupCountry } from "../services/geoService";
import { validate } from "../middleware/validate";
import { slugParamSchema } from "../schemas/links";

const router: Router = Router();

router.get("/:slug", validate(slugParamSchema, "params"), async (req, res, next) => {
  try {
    const slug = req.params.slug;
    const link = await getLinkBySlugCached(slug);
    if (!link) throw new HttpError(404, "Link not found", "not_found");

    if (link.expiresAt && new Date(link.expiresAt).getTime() < Date.now()) {
      throw new HttpError(410, "Link has expired", "expired");
    }

    if (link.passwordProtected) {
      const attempt = (req.query.password as string | undefined) ?? "";
      if (!attempt || !link.passwordHash) {
        throw new HttpError(401, "Password required", "password_required");
      }
      const ok = await verifyLinkPassword(link.passwordHash, attempt);
      if (!ok) {
        throw new HttpError(401, "Incorrect password", "wrong_password");
      }
    }

    // Fire-and-forget click event.
    void enqueueClick({
      linkId: link.id,
      occurredAt: new Date().toISOString(),
      country: lookupCountry(req),
      referrer: req.header("referer") ?? null,
      userAgent: req.header("user-agent") ?? null,
    });

    res.redirect(302, link.url);
  } catch (err) {
    next(err);
  }
});

export default router;
