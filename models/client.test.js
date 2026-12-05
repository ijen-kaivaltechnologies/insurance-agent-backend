jest.mock("../config/db", () => ({
	query: jest.fn(),
}));

const db = require("../config/db");
const Client = require("./client");

describe("Client.findAllWithPolicyCounts", () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	it("returns the client list fields with active and inactive policy totals", async () => {
		const rows = [
			{
				id: "client-1",
				name: "Alex Morgan",
				email: "alex@example.com",
				phone: "5550100",
				total_active_policies: 2,
				total_inactive_policies: 1,
			},
		];
		db.query.mockResolvedValue({ rows });

		const result = await Client.findAllWithPolicyCounts("user-1", {
			search: "Alex",
			limit: "10",
			offset: 20,
		});

		expect(result).toBe(rows);
		const [query, params] = db.query.mock.calls[0];
		expect(query).toContain("c.id");
		expect(query).toContain("AS name");
		expect(query).toContain("AS total_active_policies");
		expect(query).toContain("AS total_inactive_policies");
		expect(query).toContain("p.end_date IS NULL OR p.end_date >= CURRENT_DATE");
		expect(query).toContain("p.end_date < CURRENT_DATE");
		expect(query).not.toContain("SELECT c.*");
		expect(params).toEqual(["user-1", "%Alex%", 10, 20]);
	});
});