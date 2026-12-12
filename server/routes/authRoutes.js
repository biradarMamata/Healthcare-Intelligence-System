const router = require("express").Router();
const controller = require("../controllers/authController");
const { authenticate } = require("../middleware/authMiddleware");
const { authLimiter } = require("../middleware/rateLimitMiddleware");
const validate = require("../middleware/validateMiddleware");
const { registerValidators, loginValidators } = require("../validators/authValidators");

router.post("/register", authLimiter, registerValidators, validate, controller.register);
router.post("/login", authLimiter, loginValidators, validate, controller.login);
router.get("/me", authenticate, controller.currentUser);
router.post("/logout", authenticate, controller.logout);

module.exports = router;
