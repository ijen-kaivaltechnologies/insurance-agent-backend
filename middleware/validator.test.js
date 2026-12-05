const { validationResult } = require("express-validator");
const { clientValidationRules, policyValidationRules } = require("./validator");

const getValidationErrors = async (rules, body) => {
	const req = { body };
	await Promise.all(rules.map((rule) => rule.run(req)));
	return validationResult(req).array();
};

describe("create request validation", () => {
	it("accepts JSON client fields with nullable optional values and numeric zero", async () => {
		const errors = await getValidationErrors(clientValidationRules.create, {
			first_name: "Alex",
			last_name: "Morgan",
			phone: "5550100",
			age: 0,
			height: 0,
			anual_income: 0,
			email: null,
			address: null,
		});

		expect(errors).toHaveLength(0);
	});

	it("accepts JSON policy fields with numeric values", async () => {
		const errors = await getValidationErrors(policyValidationRules.create, {
			client_id: "123e4567-e89b-12d3-a456-426614174000",
			policy_type_id: 1,
			policy_num: 12345,
			sum_insured: 0,
			start_date: "2026-01-01",
		});

		expect(errors).toHaveLength(0);
	});

	it("rejects missing policy IDs and invalid numeric fields", async () => {
		const errors = await getValidationErrors(policyValidationRules.create, {
			client_id: "not-a-uuid",
			policy_type_id: "invalid",
			sum_insured: "invalid",
		});

		expect(errors.map(({ path }) => path)).toEqual(
			expect.arrayContaining(["client_id", "policy_type_id", "sum_insured"])
		);
	});
});
