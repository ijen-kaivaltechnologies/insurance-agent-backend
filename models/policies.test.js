jest.mock("../config/db", () => ({
	query: jest.fn(),
}));

const db = require("../config/db");
const Policy = require("./policies");

describe("Policy.getAll", () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	it("returns the policy-list projection with client and renewal display fields", async () => {
		const rows = [
			{
				policy_id: 17,
				policy_num: "LIC123",
				client_name: "Alex Morgan",
				phone: "5550100",
				status: "Active",
				renewal_label: "50 Days Left",
			},
		];
		db.query.mockResolvedValue({ rows });

		const result = await Policy.getAll({
			user_id: "user-1",
			client_id: "client-1",
			policy_type_id: 2,
			search: "Alex",
			limit: "10",
			offset: 20,
		});

		expect(result).toBe(rows);
		const [query, params] = db.query.mock.calls[0];
		expect(query).toContain("p.id AS policy_id");
		expect(query).toContain("AS policy_type_name");
		expect(query).toContain("AS client_name");
		expect(query).toContain("c.phone");
		expect(query).toContain("AS total_premium");
		expect(query).toContain("AS status");
		expect(query).toContain("AS days_remaining");
		expect(query).toContain("AS renewal_label");
		expect(query).not.toContain("SELECT policies.id as policy_id, *");
		expect(params).toEqual([
			"user-1",
			"client-1",
			2,
			"%Alex%",
			10,
			20,
		]);
	});
});

describe("Policy.getRenewals", () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	it("returns upcoming policies with renewal display and client fields", async () => {
		const rows = [{ policy_id: 17, renewal_status: "Upcoming" }];
		db.query.mockResolvedValue({ rows });

		const result = await Policy.getRenewals({
			user_id: "user-1",
			status: "upcoming",
			days: 7,
			policy_type_id: 2,
			limit: 10,
			offset: 20,
		});

		expect(result).toBe(rows);
		const [query, params] = db.query.mock.calls[0];
		expect(query).toContain("AS policy_id");
		expect(query).toContain("AS client_name");
		expect(query).toContain("AS total_premium");
		expect(query).toContain("AS renewal_status");
		expect(query).toContain("AS renewal_label");
		expect(query).toContain(
			"p.end_date BETWEEN CURRENT_DATE AND CURRENT_DATE + $2::integer"
		);
		expect(params).toEqual(["user-1", 7, 2, 10, 20]);
	});

	it("returns overdue policies without applying the upcoming window", async () => {
		db.query.mockResolvedValue({ rows: [] });

		await Policy.getRenewals({
			user_id: "user-1",
			status: "overdue",
		});

		const [query, params] = db.query.mock.calls[0];
		expect(query).toContain("p.end_date < CURRENT_DATE");
		expect(query).not.toContain("p.end_date BETWEEN CURRENT_DATE");
		expect(params).toEqual(["user-1", 10, 0]);
	});
});
