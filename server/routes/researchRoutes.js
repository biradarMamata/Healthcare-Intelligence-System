const router = require("express").Router();
const { body, param } = require("express-validator");
const { authenticate } = require("../middleware/authMiddleware");
const validate = require("../middleware/validateMiddleware");
const controller = require("../controllers/researchController");

router.get("/", authenticate, controller.listResearch);
router.post(
  "/",
  authenticate,
  [
    body("title").isString().trim().isLength({ min: 2, max: 120 }),
    body("type").isIn(["phenotype_mapping", "disease_comparison", "disease_search", "phenotype_search"]),
    body("snapshot").isObject(),
  ],
  validate,
  controller.saveResearch
);
router.delete("/:id", authenticate, param("id").isMongoId(), validate, controller.deleteResearch);

module.exports = router;
