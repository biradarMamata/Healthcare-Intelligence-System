const router = require("express").Router();
const controller = require("../controllers/symptomController");
const validate = require("../middleware/validateMiddleware");
const { listValidators, identifierValidator } = require("../validators/diseaseValidators");

router.get("/", listValidators, validate, controller.listSymptoms);
router.get("/:identifier", identifierValidator, validate, controller.getSymptom);

module.exports = router;
