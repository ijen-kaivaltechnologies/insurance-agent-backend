jest.mock("../models/policies", () => ({
	exists: jest.fn(),
	create: jest.fn(),
}));

jest.mock("../middleware/auth", () => (req, res, next) => {
	req.user = { id: "user-1" };
	next();
});

jest.mock("../utils/fileUpload", () => ({
	single: jest.fn(() => (req, res, next) => next()),
}));

const express = require("express");
const request = require("supertest");
const Policy = require("../models/policies");
const policiesRoutes = require("./policiesRoutes");

const app = express();
app.use(express.json());
app.use("/", policiesRoutes);

describe("POST /api/policies JSON body", () => {
	beforeEach(() => {
		jest.clearAllMocks();
		Policy.exists.mockResolvedValue(false);
	});

	it("creates a policy from a JSON object", async () => {
		const policy = { id: 1, client_id: "123e4567-e89b-12d3-a456-426614174000" };
		Policy.create.mockResolvedValue(policy);

		const response = await request(app)
			.post("/")
			.send({
				client_id: policy.client_id,
				policy_type_id: 1,
				policy_num: 12345,
				sum_insured: 250000,
				plan_name: "  Example plan  ",
			});

		expect(response.status).toBe(201);
		expect(Policy.create).toHaveBeenCalledWith(
			expect.objectContaining({
				client_id: policy.client_id,
				policy_type_id: 1,
				policy_num: 12345,
				sum_insured: 250000,
				plan_name: "Example plan",
				user_id: "user-1",
			})
		);
	});

	it("rejects invalid JSON body fields before creating a policy", async () => {
		const response = await request(app)
			.post("/")
			.send({ client_id: "invalid", policy_type_id: "not-an-integer" });

		expect(response.status).toBe(422);
		expect(Policy.create).not.toHaveBeenCalled();
	});
});
