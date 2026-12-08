jest.mock("../config/db", () => ({
	query: jest.fn().mockResolvedValue({ rows: [] }),
}));

jest.mock("../models/client", () => ({
	findById: jest.fn(),
	exists: jest.fn(),
	create: jest.fn(),
}));

jest.mock("../models/policies", () => ({
	getByClientId: jest.fn(),
}));

const Client = require("../models/client");
const Policy = require("../models/policies");
const { createClient, getClientById } = require("./clientController");

describe("client controller responses", () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	it("creates a client from JSON values, including zeroes and document paths", async () => {
		Client.exists.mockResolvedValue(false);
		Client.create.mockResolvedValue({ id: "client-1" });
		const res = {
			status: jest.fn().mockReturnThis(),
			json: jest.fn(),
		};

		await createClient(
			{
				body: {
					first_name: "Alex",
					last_name: "Morgan",
					phone: "5550100",
					age: 0,
					height: 0,
					weight: 0,
					anual_income: 0,
					adhar_card: "uploads/client-1/adhar.pdf",
				},
				user: { id: "user-1" },
			},
			res,
			jest.fn()
		);

		expect(Client.create).toHaveBeenCalledWith(
			expect.objectContaining({
				age: 0,
				height: 0,
				weight: 0,
				anual_income: 0,
				adhar_card: "uploads/client-1/adhar.pdf",
				user_id: "user-1",
			})
		);
		expect(res.status).toHaveBeenCalledWith(201);
	});

	it("returns client, policy, renewal, and document details once in their sections", async () => {
		Client.findById.mockResolvedValue({
			id: "client-1",
			user_id: "user-1",
			first_name: "Alex",
			middle_name: null,
			last_name: "Morgan",
			email: "alex@example.com",
			phone: "5550100",
			adhar_card: "uploads/client-id.pdf",
			created_at: "2026-01-01",
		});
		Policy.getByClientId.mockResolvedValue([
			{
				id: 3,
				policy_record_id: 17,
				client_id: "client-1",
				user_id: "user-1",
				policy_type_id: 3,
				policy_type: "Auto",
				policy_type_name: "Auto",
				payment_mode: "Annual",
				policy_num: "A-100",
				sum_insured: "1000",
				start_date: "2025-01-01",
				end_date: "2099-12-31",
				commission_amount: "100",
				commission_received: "40",
				commission_date: "2026-01-01",
				registration_rto: "MH01",
				term_rider_amount: "10",
				policy_doc_path: "uploads/policy.pdf",
			},
		]);

		const res = {
			status: jest.fn().mockReturnThis(),
			json: jest.fn(),
		};

		await getClientById(
			{
				params: { id: "client-1" },
				query: { renewal_days: "50000" },
				user: { id: "user-1" },
			},
			res,
			jest.fn()
		);

		const { data } = res.json.mock.calls[0][0];
		expect(data).toHaveProperty("id", "client-1");
		expect(data).toHaveProperty("status", "Active");
		expect(data).not.toHaveProperty("email");
		expect(data).not.toHaveProperty("full_name");
		expect(data.overview.personal_information).toHaveProperty(
			"full_name",
			"Alex Morgan"
		);
		expect(data.overview).not.toHaveProperty("uploaded_documents");
		expect(data.documents.profile_documents).toHaveLength(1);
		expect(data.documents.policy_documents).toHaveLength(1);
		expect(data.documents).not.toHaveProperty("all_documents");

		const [policy] = data.policies;
		expect(policy).toEqual({
			id: 17,
			policy_type_id: 3,
			payment_mode: "Annual",
			status: "Active",
			policy_num: "A-100",
			sum_insured: 1000,
			start_date: "2025-01-01",
			end_date: "2099-12-31",
		});
		expect(data.renewals.upcoming).toEqual([policy]);
		expect(data.documents.policy_documents[0]).not.toHaveProperty("policy_num");
		expect(data.documents.policy_documents[0]).not.toHaveProperty("plan_name");
		expect(data.renewals.overdue).toEqual([]);
		expect(data.renewals.renewal_days).toBe(50000);
	});

	it("defaults to a 90-day renewal window and marks clients without active policies inactive", async () => {
		Client.findById.mockResolvedValue({
			id: "client-1",
			first_name: "Alex",
			last_name: "Morgan",
		});
		Policy.getByClientId.mockResolvedValue([]);

		const res = {
			status: jest.fn().mockReturnThis(),
			json: jest.fn(),
		};

		await getClientById(
			{
				params: { id: "client-1" },
				query: {},
				user: { id: "user-1" },
			},
			res,
			jest.fn()
		);

		const { data } = res.json.mock.calls[0][0];
		expect(data.renewals.renewal_days).toBe(90);
		expect(data).toHaveProperty("status", "Inactive");
	});
});
