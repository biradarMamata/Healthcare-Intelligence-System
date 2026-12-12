const router = require("express").Router();
const controller = require("../controllers/diseaseController");
const validate = require("../middleware/validateMiddleware");
const { listValidators, identifierValidator } = require("../validators/diseaseValidators");

router.get("/", listValidators, validate, controller.listDiseases);
router.get("/:identifier", identifierValidator, validate, controller.getDisease);

module.exports = router;
