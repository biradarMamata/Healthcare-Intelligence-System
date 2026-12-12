const router = require("express").Router();
const controller = require("../controllers/comparisonController");
const validate = require("../middleware/validateMiddleware");
const { comparisonValidators } = require("../validators/mappingValidators");

router.post("/", comparisonValidators, validate, controller.compareDiseases);

module.exports = router;
