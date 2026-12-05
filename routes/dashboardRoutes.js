const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const dashboardController = require("../controllers/dashboardController");

router.use(auth);

router.get("/policies", dashboardController.getPolicyDashboardData);
router.get("/", dashboardController.getDashboardData);

module.exports = router;
