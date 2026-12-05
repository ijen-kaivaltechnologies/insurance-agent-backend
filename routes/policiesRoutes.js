const express = require("express");
const router = express.Router();
const { body, param, validationResult } = require("express-validator");
const Policy = require("../models/policies");
const auth = require("../middleware/auth");
const upload = require("../utils/fileUpload");
const policyController = require("../controllers/policyController");
const { policyValidationRules, validate } = require("../middleware/validator");
const path = require("path");
const fs = require("fs");

const env = require("../config/env");

const handleValidationErrors = (req, res, next) => {
	const errors = validationResult(req);
	if (!errors.isEmpty()) {
		return res.status(400).json({ errors: errors.array() });
	}
	next();
};

const normalizePolicyBody = (req, res, next) => {
	if (req.body && typeof req.body === "object" && !Array.isArray(req.body)) {
		for (const [key, value] of Object.entries(req.body)) {
			if (typeof value !== "string") continue;
			const trimmedValue = value.trim();
			req.body[key] = trimmedValue === "" ? null : trimmedValue;
		}
	}
	next();
};

// Create new policy
router.post(
	"/",
	auth,
	normalizePolicyBody,
	policyValidationRules.create,
	validate,
	async (req, res) => {
		try {
			const userId = req.user.id;

			// check if policy already exists
			const exists = await Policy.exists({
				where: {
					policy_num: req.body.policy_num,
					client_id: req.body.client_id,
				},
			});
			if (exists) {
				return res.status(400).json({
					success: false,
					message: "Policy with this policy number already exists",
				});
			}

			// check if client with same policy id exists
			const clientExists = await Policy.exists({
				where: {
					policy_type_id: req.body.policy_type_id,
					client_id: req.body.client_id,
				},
			});
			if (clientExists) {
				return res.status(400).json({
					success: false,
					message: "Client with this policy type id already exists",
				});
			}

			const policy = await Policy.create({
				...req.body,
				user_id: userId,
			});

			res.status(201).json(policy);
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	}
);

// Get policy renewals
router.get("/renewals", auth, async (req, res) => {
	try {
		const status = String(req.query.status || "all").toLowerCase();
		if (!["all", "upcoming", "overdue"].includes(status)) {
			return res.status(400).json({
				success: false,
				message: "Status must be all, upcoming, or overdue",
			});
		}

		const days = req.query.days === undefined ? 7 : Number(req.query.days);
		if (!Number.isInteger(days) || days < 0) {
			return res.status(400).json({
				success: false,
				message: "Days must be a non-negative integer",
			});
		}

		const policyTypeId =
			req.query.policy_type_id === undefined
				? undefined
				: Number(req.query.policy_type_id);
		if (
			policyTypeId !== undefined &&
			(!Number.isInteger(policyTypeId) || policyTypeId <= 0)
		) {
			return res.status(400).json({
				success: false,
				message: "Policy type ID must be a positive integer",
			});
		}

		const limit = req.query.limit === undefined ? 10 : Number(req.query.limit);
		const page = req.query.page === undefined ? 0 : Number(req.query.page);
		if (!Number.isInteger(limit) || limit <= 0 || !Number.isInteger(page) || page < 0) {
			return res.status(400).json({
				success: false,
				message: "Limit must be a positive integer and page must be a non-negative integer",
			});
		}

		const renewals = await Policy.getRenewals({
			user_id: req.user.id,
			status,
			days,
			policy_type_id: policyTypeId,
			limit,
			offset: page * limit,
		});
		return res.status(200).json({
			success: true,
			count: renewals.length,
			data: renewals,
		});
	} catch (error) {
		return res.status(500).json({ error: error.message });
	}
});

// Get all policies
router.get("/", auth, async (req, res) => {
	try {
		const filters = req.query;

		let limit = filters.limit ? parseInt(filters.limit, 10) : 10;
		let page = filters.page ? parseInt(filters.page, 10) : 0;
		let q = filters.q ? filters.q.trim() : "";

		filters.offset = page * limit;

		filters.user_id = req.user.id;

		const policies = await Policy.getAll(filters);
		res.json(policies);
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Get all policies
router.get("/expiring", auth, async (req, res) => {
	try {

		let intervalInDays = parseInt(req.query.interval) //in days
		let policyTypeId = req.query.policy_type_id
			? parseInt(req.query.policy_type_id)
			: null;

		const userId = req.user.id;

		if (isNaN(intervalInDays)) {
			intervalInDays = 30;
		}

		if (policyTypeId && isNaN(policyTypeId)) {
			return res
				.status(400)
				.json({ error: "Invalid policy_type_id parameter" });
		}

		const policies = await Policy.getExpiringPoliciesOfUser(
			userId,
			policyTypeId,
			intervalInDays
		);
		res.json(policies);
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});


// Get policy by ID
router.get(
	"/:id",
	auth,
	param("id").notEmpty().withMessage("Policy ID is required"),
	handleValidationErrors,
	async (req, res) => {
		try {
			const policy = await Policy.getById(req.params.id);
			if (!policy) {
				return res.status(404).json({ message: "Policy not found" });
			}
			res.json(policy);
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	}
);

// Update policy
router.put(
	"/:id",
	auth,
	param("id").notEmpty().withMessage("Policy ID is required"),
	handleValidationErrors,
	async (req, res) => {
		try {
			const existingPolicy = await Policy.getById(req.params.id);

			if (!existingPolicy) {
				return res.status(404).json({ message: "Policy not found" });
			}

			for (const key of Object.keys(req.body)) {
				if (typeof req.body[key] !== "string") {
					continue;
				}
				if (req.body[key].trim() === "") {
					req.body[key] = null;
				} else {
					req.body[key] = req.body[key].trim();
				}
			}

			const policy = await Policy.update(req.params.id, req.body);

			res.json(policy);
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	}
);

// Delete policy
router.delete(
	"/:id",
	auth,
	param("id").notEmpty().withMessage("Policy ID is required"),
	handleValidationErrors,
	async (req, res) => {
		try {
			const result = await Policy.delete(req.params.id);
			if (!result) {
				return res.status(404).json({ message: "Policy not found" });
			}
			res.json({ message: "Policy deleted successfully" });
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	}
);

// Import policies from CSV
router.post(
	"/import-csv/:policy_type_id",
	auth,
	upload.single("csv"),
	policyController.importPoliciesFromCsv
);

module.exports = router;
