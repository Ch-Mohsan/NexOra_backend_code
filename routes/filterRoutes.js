const express = require("express");
const router = express.Router();

const { protect } = require("../middleware/authMiddleware");
const { filterQuerySchema } = require("../validators/filterValidator");
const { getFilteredLeads } = require("../controllers/filterController");

router.use(protect);

const validateFilterQuery = (req, res, next) => {
	const result = filterQuerySchema.safeParse(req.query);

	if (!result.success) {
		const issueList = result.error.issues || result.error.errors || [];
		const errors = issueList.map((err) => ({
			field: err.path.join("."),
			message: err.message,
		}));

		return res.status(400).json({
			success: false,
			message: "Validation failed",
			errors,
		});
	}

	req.validatedQuery = result.data;
	next();
};

router.get("/filter", validateFilterQuery, getFilteredLeads);

module.exports = router;