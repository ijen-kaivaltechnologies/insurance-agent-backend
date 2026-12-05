jest.mock("../config/db", () => ({
	query: jest.fn(),
}));

jest.mock("../models/user", () => ({
	findById: jest.fn(),
}));

const db = require("../config/db");
const User = require("../models/user");
const {
	getDashboardData,
	getPolicyDashboardData,
} = require("./dashboardController");

function createResponse() {
	return {
		status: jest.fn().mockReturnThis(),
		json: jest.fn().mockReturnThis(),
	};
}

function mockDashboardQueries(today) {
	db.query.mockImplementation((query) => {
		if (query.includes("SELECT CURRENT_DATE")) {
			return Promise.resolve({ rows: [{ today }] });
		}
		if (query.includes("AS total_clients")) {
			return Promise.resolve({
				rows: [
					{
						total_clients: 0,
						total_policies: 0,
						total_renewals: 0,
						due_today: 0,
					},
				],
			});
		}
		if (query.includes("AS today_collected")) {
			return Promise.resolve({
				rows: [
					{
						today_collected: 0,
						period_collected: 0,
						total_collected: 0,
					},
				],
			});
		}
		if (query.includes("AS total_expected")) {
			return Promise.resolve({
				rows: [{ received: 0, total_collected: 0, pending: 0, total_expected: 0 }],
			});
		}
		if (query.includes("AS policy_type_id")) {
			return Promise.resolve({ rows: [] });
		}
		return Promise.resolve({ rows: [] });
	});
}

function mockPolicyDashboardQueries(today) {
	db.query.mockImplementation((query) => {
		if (query.includes("SELECT CURRENT_DATE")) {
			return Promise.resolve({ rows: [{ today }] });
		}
		if (query.includes("AS active_policies")) {
			return Promise.resolve({
				rows: [{ total_policies: 360, active_policies: 272 }],
			});
		}
		if (query.includes("AS new_policies")) {
			return Promise.resolve({
				rows: [{ new_policies: 10, renewals: 24 }],
			});
		}
		if (query.includes("AS policy_type_name")) {
			return Promise.resolve({
				rows: [
					{
						policy_type_id: 1,
						policy_type_name: "Health",
						policy_count: 120,
						client_count: 98,
						total_sum_insured: "1389000",
					},
				],
			});
		}
		return Promise.resolve({ rows: [] });
	});
}

describe("getDashboardData date filters", () => {
	beforeEach(() => {
		jest.clearAllMocks();
		User.findById.mockResolvedValue({
			id: "user-1",
			name: "Test User",
			company_name: null,
		});
	});

	describe("getPolicyDashboardData", () => {
		beforeEach(() => {
			jest.clearAllMocks();
		});

		it("defaults to Today", async () => {
			mockPolicyDashboardQueries("2026-07-14");
			const res = createResponse();

			await getPolicyDashboardData(
				{ user: { id: "user-1" }, query: {} },
				res
			);

			expect(res.json.mock.calls[0][0].data.filters).toEqual({
				period: "Today",
				start_date: "2026-07-14",
				end_date: "2026-07-14",
			});
		});

		it.each([
			["Today", "2026-07-14", "2026-07-14"],
			["This_Month", "2026-07-01", "2026-07-14"],
			["This_Year", "2026-01-01", "2026-07-14"],
		])("uses the %s range for period overview and returns category totals", async (
			period,
			start,
			end
		) => {
			mockPolicyDashboardQueries("2026-07-14");
			const res = createResponse();

			await getPolicyDashboardData(
				{ user: { id: "user-1" }, query: { period } },
				res
			);

			const response = res.json.mock.calls[0][0];
			expect(response.data.filters).toEqual({
				period,
				start_date: start,
				end_date: end,
			});
			expect(response.data.summary).toEqual({
				total_policies: 360,
				active_policies: 272,
				category_count: 1,
			});
			expect(response.data.period_overview).toEqual({
				new_policies: 10,
				renewals: 24,
				claims: null,
				cancelled: null,
			});
			expect(response.data.by_policy_type[0]).toEqual({
				policy_type_id: 1,
				policy_type_name: "Health",
				policy_count: 120,
				client_count: 98,
				total_sum_insured: 1389000,
			});
			expect(db.query).toHaveBeenCalledWith(
				expect.stringContaining("AS new_policies"),
				["user-1", start, end]
			);
		});
	});

	it.each([
		["Today", "2026-07-14", "2026-07-14"],
		["This_Month", "2026-07-01", "2026-07-14"],
		["This_Year", "2026-01-01", "2026-07-14"],
	])("uses the %s date bounds across dashboard queries", async (period, start, end) => {
		mockDashboardQueries("2026-07-14");
		const res = createResponse();

		await getDashboardData(
			{ user: { id: "user-1" }, query: { period } },
			res
		);

		expect(res.json).toHaveBeenCalledTimes(1);
		const response = res.json.mock.calls[0][0];
		expect(response.data.filters).toEqual({
			period,
			start_date: start,
			end_date: end,
		});
		expect(db.query).toHaveBeenCalledWith(
			expect.stringContaining("AS total_clients"),
			["user-1", start, end]
		);
		expect(db.query).toHaveBeenCalledWith(
			expect.stringContaining("AS today_collected"),
			["user-1", start, end]
		);
		for (const [query, params] of db.query.mock.calls) {
			if (!query.includes("SELECT CURRENT_DATE")) {
				expect(params.slice(0, 3)).toEqual(["user-1", start, end]);
			}
		}
	});

	it("uses an explicitly requested date range instead of the period", async () => {
		mockDashboardQueries("2026-07-14");
		const res = createResponse();

		await getDashboardData(
			{
				user: { id: "user-1" },
				query: {
					period: "This_Year",
					start_date: "2026-03-01",
					end_date: "2026-03-31",
				},
			},
			res
		);

		const response = res.json.mock.calls[0][0];
		expect(response.data.filters).toEqual({
			period: "Custom",
			start_date: "2026-03-01",
			end_date: "2026-03-31",
		});
		expect(db.query).toHaveBeenCalledWith(
			expect.stringContaining("AS total_clients"),
			["user-1", "2026-03-01", "2026-03-31"]
		);
	});

	it("rejects unsupported periods", async () => {
		const res = createResponse();

		await getDashboardData(
			{ user: { id: "user-1" }, query: { period: "Last_Week" } },
			res
		);

		expect(res.status).toHaveBeenCalledWith(400);
		expect(db.query).not.toHaveBeenCalled();
	});
});
