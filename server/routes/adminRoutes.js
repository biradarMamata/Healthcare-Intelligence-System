const router = require("express").Router();
const { body, param, query } = require("express-validator");
const controller = require("../controllers/adminController");
const { authenticate } = require("../middleware/authMiddleware");
const requireAdmin = require("../middleware/adminMiddleware");
const validate = require("../middleware/validateMiddleware");
const { sensitiveLimiter } = require("../middleware/rateLimitMiddleware");

router.use(authenticate, requireAdmin, sensitiveLimiter);

const reviewValidation = [
  param("id").isMongoId(),
  body("reviewStatus").isIn(["draft", "under_review", "reviewed", "published"]),
];
const simpleReviewValidation = [
  param("id").isMongoId(),
  body("reviewStatus").isIn(["draft", "reviewed"]),
];

router.get(
  "/diseases",
  [
    query("reviewStatus").optional().isIn(["draft", "under_review", "reviewed", "published"]),
    query("search").optional().isString().trim().isLength({ max: 100 }),
  ],
  validate,
  controller.listKnowledge(require("../models/Disease"), "Diseases")
);
router.post("/diseases", controller.createDisease);
router.patch("/diseases/:id", [param("id").isMongoId()], validate, controller.updateDisease);
router.patch("/diseases/:id/review", reviewValidation, validate, controller.reviewDisease);

router.get(
  "/symptoms",
  [
    query("reviewStatus").optional().isIn(["draft", "under_review", "reviewed", "published"]),
    query("search").optional().isString().trim().isLength({ max: 100 }),
  ],
  validate,
  controller.listKnowledge(require("../models/Symptom"), "Symptoms")
);
router.post("/symptoms", controller.createSymptom);
router.patch("/symptoms/:id", [param("id").isMongoId()], validate, controller.updateSymptom);
router.patch("/symptoms/:id/review", reviewValidation, validate, controller.reviewSymptom);

router.get("/associations", [query("reviewStatus").optional().isIn(["draft", "reviewed"])], validate, controller.listKnowledge(require("../models/DiseaseSymptom"), "Associations"));
router.post("/associations", controller.createAssociation);
router.patch("/associations/:id", [param("id").isMongoId()], validate, controller.updateAssociation);
router.patch("/associations/:id/review", simpleReviewValidation, validate, controller.reviewAssociation);

router.get("/treatments", [query("reviewStatus").optional().isIn(["draft", "reviewed"])], validate, controller.listKnowledge(require("../models/Treatment"), "Management information"));
router.post("/treatments", controller.createTreatment);
router.patch("/treatments/:id", [param("id").isMongoId()], validate, controller.updateTreatment);
router.patch("/treatments/:id/review", simpleReviewValidation, validate, controller.reviewTreatment);

module.exports = router;
