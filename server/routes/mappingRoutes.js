const router = require("express").Router();
const controller = require("../controllers/mappingController");
const validate = require("../middleware/validateMiddleware");
const { sensitiveLimiter } = require("../middleware/rateLimitMiddleware");
const { mappingValidators } = require("../validators/mappingValidators");

router.post("/symptoms", sensitiveLimiter, mappingValidators, validate, controller.mapSymptoms);

module.exports = router;
