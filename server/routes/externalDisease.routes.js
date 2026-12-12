const router = require("express").Router();
const { body, param, query } = require("express-validator");
const controller = require("../controllers/externalDisease.controller");
const validate = require("../middleware/validateMiddleware");
const { sensitiveLimiter } = require("../middleware/rateLimitMiddleware");

const searchValidators = [
  query("search").isString().trim().isLength({ min: 2, max: 100 }),
  query("limit").optional().isInt({ min: 1, max: 50 }),
  query("offset").optional().isInt({ min: 0, max: 5000 }),
];

const identifierValidator = [param("id").isString().trim().isLength({ min: 4, max: 20 })];

router.get("/status", sensitiveLimiter, controller.getProviderStatus);
router.get("/diseases", sensitiveLimiter, searchValidators, validate, controller.listDiseases);
router.get("/symptoms", sensitiveLimiter, searchValidators, validate, controller.searchPhenotypes);
router.get(
  "/diseases/:id/phenotypes",
  sensitiveLimiter,
  [...identifierValidator, query("limit").optional().isInt({ min: 1, max: 100 }), query("offset").optional().isInt({ min: 0, max: 5000 })],
  validate,
  controller.getDiseasePhenotypes
);
router.get(
  "/symptoms/:id/diseases",
  sensitiveLimiter,
  [...identifierValidator, query("limit").optional().isInt({ min: 1, max: 100 }), query("offset").optional().isInt({ min: 0, max: 5000 })],
  validate,
  controller.getPhenotypeDiseases
);
router.get(
  "/diseases/:id",
  sensitiveLimiter,
  identifierValidator,
  validate,
  controller.getDisease
);
router.post(
  "/disease-mapping",
  sensitiveLimiter,
  [
    body("phenotypeIds").isArray({ min: 1, max: 20 }),
    body("phenotypeIds").custom((ids) => {
      if (!Array.isArray(ids) || ids.some((id) => typeof id !== "string")) return false;
      return new Set(ids.map((id) => id.trim())).size === ids.length;
    }),
    body("limit").optional().isInt({ min: 1, max: 20 }),
  ],
  validate,
  controller.mapPhenotypes
);

module.exports = router;
