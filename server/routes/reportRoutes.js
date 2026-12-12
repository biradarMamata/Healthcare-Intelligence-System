const router = require("express").Router();
const controller = require("../controllers/reportController");
const { authenticate, optionalAuthenticate } = require("../middleware/authMiddleware");
const { sensitiveLimiter } = require("../middleware/rateLimitMiddleware");
const validate = require("../middleware/validateMiddleware");
const { param } = require("express-validator");
const { comparisonValidators } = require("../validators/mappingValidators");

router.post("/disease/:slug/pdf", optionalAuthenticate, sensitiveLimiter, controller.diseasePdf);
router.post("/comparison/pdf", optionalAuthenticate, sensitiveLimiter, comparisonValidators, validate, controller.comparisonPdf);
router.get("/saved", authenticate, controller.listReports);
router.get(
  "/saved/:id/pdf",
  authenticate,
  [param("id").isMongoId()],
  validate,
  controller.downloadSavedReport
);
router.delete(
  "/saved/:id",
  authenticate,
  [param("id").isMongoId()],
  validate,
  controller.deleteReport
);

module.exports = router;
