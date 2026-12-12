const router = require("express").Router();
const { authenticate } = require("../middleware/authMiddleware");
const controller = require("../controllers/userController");

router.get("/reports", authenticate, controller.listSavedReports);

module.exports = router;
