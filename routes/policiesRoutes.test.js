jest.mock("../models/policies", () => ({
	exists: jest.fn(),
	create: jest.fn(),
	getRenewals: jest.fn(),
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

describe("GET /api/policies/renewals", () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	it("lists upcoming renewals with the authenticated user and default window", async () => {
		const renewals = [{ policy_id: 17, renewal_status: "Upcoming" }];
		Policy.getRenewals.mockResolvedValue(renewals);

		const response = await request(app).get("/renewals?status=upcoming");

		expect(response.status).toBe(200);
		expect(response.body).toEqual({
			success: true,
			count: 1,
			data: renewals,
		});
		expect(Policy.getRenewals).toHaveBeenCalledWith({
			user_id: "user-1",
			status: "upcoming",
			days: 7,
			policy_type_id: undefined,
			limit: 10,
			offset: 0,
		});
	});

	it("rejects unsupported renewal statuses", async () => {
		const response = await request(app).get("/renewals?status=active");

		expect(response.status).toBe(400);
		expect(Policy.getRenewals).not.toHaveBeenCalled();
	});
});
