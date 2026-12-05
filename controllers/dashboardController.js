const db = require("../config/db");
const User = require("../models/user");
const { logger } = require("../utils/logger");

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const PERIODS = ["Today", "This_Month", "This_Year"];

/**
 * Validate optional start_date and end_date query parameters (YYYY-MM-DD).
 */
function parseDateBounds(startDateParam, endDateParam) {
	const startDate = startDateParam ? String(startDateParam).trim() : null;
	const endDate = endDateParam ? String(endDateParam).trim() : null;

	if (startDate && !isValidDate(startDate)) {
		return { error: "'start_date' must be in YYYY-MM-DD format" };
	}

	if (endDate && !isValidDate(endDate)) {
		return { error: "'end_date' must be in YYYY-MM-DD format" };
	}

	if (Boolean(startDate) !== Boolean(endDate)) {
		return { error: "'start_date' and 'end_date' must be provided together" };
	}

	if (startDate && endDate && startDate > endDate) {
		return { error: "'start_date' cannot be after 'end_date'" };
	}

	return { startDate, endDate };
}

function isValidDate(value) {
	if (!DATE_REGEX.test(value)) {
		return false;
	}

	const date = new Date(`${value}T00:00:00.000Z`);
	return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function normalizePeriod(periodParam) {
	const period = periodParam ? String(periodParam).trim().replace(/ /g, "_") : "Today";
	const match = PERIODS.find((option) => option.toLowerCase() === period.toLowerCase());
	return match
		? { period: match }
		: { error: "'period' must be Today, This_Month, or This_Year" };
}

function getPeriodBounds(period, today) {
	switch (period) {
		case "This_Month":
			return { startDate: `${today.slice(0, 7)}-01`, endDate: today };
		case "This_Year":
			return { startDate: `${today.slice(0, 4)}-01-01`, endDate: today };
		default:
			return { startDate: today, endDate: today };
	}
}

async function resolvePeriodFilter(query) {
	const { startDate, endDate, error } = parseDateBounds(
		query.start_date,
		query.end_date
	);
	if (error) {
		return { error };
	}

	const normalizedPeriod = normalizePeriod(query.period);
	if (normalizedPeriod.error) {
		return { error: normalizedPeriod.error };
	}

	const todayRes = await db.query("SELECT CURRENT_DATE::text AS today");
	const today = todayRes.rows[0].today;
	const period = startDate || endDate ? "Custom" : normalizedPeriod.period;
	const bounds =
		startDate || endDate
			? { startDate, endDate }
			: getPeriodBounds(period, today);

	return {
		period,
		startDate: bounds.startDate,
		endDate: bounds.endDate,
	};
}

/**
 * Build a SQL date range expression against a column expression using $2 (startDate) and $3 (endDate).
 */
function dateRangeClause(columnExpr) {
	return `($2::date IS NULL OR ${columnExpr} >= $2::date) AND ($3::date IS NULL OR ${columnExpr} <= $3::date)`;
}

/**
 * Fetch commission summary, breakdown by policy type, and paginated recent commissions.
 */
async function fetchCommissionBreakdown(userId, startDate, endDate, limit = 10, offset = 0) {
	const effectiveDateExpr = "COALESCE(commission_date, start_date, created_at::date)";
	const joinedEffectiveDateExpr = "COALESCE(p.commission_date, p.start_date, p.created_at::date)";
	const rangeCheck = dateRangeClause(effectiveDateExpr);
	const joinedRangeCheck = dateRangeClause(joinedEffectiveDateExpr);

	const summaryQuery = `
		SELECT
			COALESCE(SUM(CASE
				WHEN ${rangeCheck}
				THEN COALESCE(commission_received, 0)
				ELSE 0
			END), 0)::numeric AS received,
			COALESCE(SUM(CASE
				WHEN ${rangeCheck}
				THEN COALESCE(commission_received, 0)
				ELSE 0
			END), 0)::numeric AS total_collected,
			COALESCE(SUM(CASE
				WHEN ${rangeCheck}
				THEN GREATEST(COALESCE(commission_amount, 0) - COALESCE(commission_received, 0), 0)
				ELSE 0
			END), 0)::numeric AS pending,
			COALESCE(SUM(CASE
				WHEN ${rangeCheck}
				THEN COALESCE(commission_amount, 0)
				ELSE 0
			END), 0)::numeric AS total_expected
		FROM policies
		WHERE user_id = $1
	`;

	const byPolicyQuery = `
		SELECT
			pt.id AS policy_type_id,
			pt.name AS policy_type_name,
			COUNT(p.id)::int AS policy_count,
			COALESCE(SUM(COALESCE(p.commission_received, 0)), 0)::numeric AS received,
			COALESCE(SUM(COALESCE(p.commission_amount, 0)), 0)::numeric AS expected,
			COALESCE(SUM(GREATEST(COALESCE(p.commission_amount, 0) - COALESCE(p.commission_received, 0), 0)), 0)::numeric AS pending
		FROM policy_types pt
		LEFT JOIN policies p
			ON p.policy_type_id = pt.id
			AND p.user_id = $1
			AND ${joinedRangeCheck}
		GROUP BY pt.id, pt.name
		ORDER BY pt.id ASC
	`;

	const recentQuery = `
		SELECT
			p.id AS policy_id,
			p.policy_num,
			p.insured_name,
			c.first_name || ' ' || c.last_name AS client_name,
			p.insurance_company_name,
			p.policy_type_id,
			COALESCE(pt.name, p.policy_type) AS policy_type,
			COALESCE(p.total_premium, 0)::numeric AS total_premium,
			COALESCE(p.commission_amount, 0)::numeric AS commission_amount,
			COALESCE(p.commission_received, 0)::numeric AS commission_received,
			GREATEST(COALESCE(p.commission_amount, 0) - COALESCE(p.commission_received, 0), 0)::numeric AS commission_pending,
			CASE
				WHEN p.end_date IS NULL OR p.end_date >= CURRENT_DATE THEN 'Active'
				ELSE 'Expired'
			END AS status,
			${joinedEffectiveDateExpr} AS effective_date,
			p.start_date,
			p.end_date
		FROM policies p
		INNER JOIN clients c ON p.client_id = c.id
		LEFT JOIN policy_types pt ON p.policy_type_id = pt.id
		WHERE p.user_id = $1
		AND ${joinedRangeCheck}
		ORDER BY effective_date DESC, p.id DESC
		LIMIT $4 OFFSET $5
	`;

	const [summaryRes, byPolicyRes, recentRes] = await Promise.all([
		db.query(summaryQuery, [userId, startDate, endDate]),
		db.query(byPolicyQuery, [userId, startDate, endDate]),
		db.query(recentQuery, [userId, startDate, endDate, limit, offset]),
	]);

	const summaryRow = summaryRes.rows[0];
	const totalByPolicyReceived = byPolicyRes.rows.reduce(
		(acc, row) => acc + Number(row.received),
		0
	);

	const commission_by_policy = byPolicyRes.rows.map((row) => {
		const amount = Number(row.received);
		const percentage =
			totalByPolicyReceived > 0
				? Math.round((amount / totalByPolicyReceived) * 100)
				: 0;
		return {
			policy_type_id: row.policy_type_id,
			policy_type_name: row.policy_type_name,
			label: `${row.policy_type_name} Policy`,
			amount,
			expected: Number(row.expected),
			pending: Number(row.pending),
			percentage,
			policy_count: row.policy_count,
		};
	});

	const recent_commissions = recentRes.rows.map((row) => ({
		...row,
		total_premium: Number(row.total_premium),
		commission_amount: Number(row.commission_amount),
		commission_received: Number(row.commission_received),
		commission_pending: Number(row.commission_pending),
	}));

	return {
		summary: {
			received: Number(summaryRow.received),
			total_collected: Number(summaryRow.total_collected),
			pending: Number(summaryRow.pending),
			total_expected: Number(summaryRow.total_expected),
		},
		commission_by_policy,
		recent_commissions,
	};
}

/**
 * GET /api/dashboard
 * Returns Home Dashboard summary, Commission Tracker breakdown & recent list, and Premium Collection
 * filtered optionally by start_date and end_date across all components.
 */
exports.getDashboardData = async (req, res) => {
	try {
		const userId = req.user.id;
		const recentLimitRaw =
			req.query.recent_limit !== undefined ? req.query.recent_limit : req.query.limit;
		const recentPageRaw =
			req.query.recent_page !== undefined ? req.query.recent_page : req.query.page;

		const recentLimit =
			recentLimitRaw !== undefined ? parseInt(recentLimitRaw, 10) : 10;
		const recentPage =
			recentPageRaw !== undefined ? parseInt(recentPageRaw, 10) : 0;

		if (isNaN(recentLimit) || recentLimit <= 0 || isNaN(recentPage) || recentPage < 0) {
			return res.status(400).json({
				success: false,
				message: "Invalid pagination parameters for recent_limit / recent_page",
			});
		}

		const periodFilter = await resolvePeriodFilter(req.query);
		if (periodFilter.error) {
			return res.status(400).json({ success: false, message: periodFilter.error });
		}
		const { period, startDate: effectiveStartDate, endDate: effectiveEndDate } =
			periodFilter;

		const user = await User.findById(userId);
		const clientDateCheck = dateRangeClause("created_at::date");
		const policyDateCheck = dateRangeClause("COALESCE(start_date, created_at::date)");
		const renewalDateCheck = dateRangeClause("end_date");

		const summaryQuery = `
			SELECT
				(
					SELECT COUNT(*)::int FROM clients
					WHERE user_id = $1
					AND ${clientDateCheck}
				) AS total_clients,
				(
					SELECT COUNT(*)::int FROM policies
					WHERE user_id = $1
					AND ${policyDateCheck}
				) AS total_policies,
				(
					SELECT COUNT(*)::int FROM policies
					WHERE user_id = $1
					AND ${renewalDateCheck}
				) AS total_renewals,
				(
					SELECT COUNT(*)::int FROM policies
					WHERE user_id = $1
					AND end_date = CURRENT_DATE
					AND ${renewalDateCheck}
				) AS due_today
		`;

		const collectionQuery = `
			SELECT
				COALESCE(SUM(CASE
					WHEN COALESCE(start_date, created_at::date) = CURRENT_DATE
						AND ${policyDateCheck}
					THEN COALESCE(total_premium, 0)
					ELSE 0
				END), 0)::numeric AS today_collected,
				COALESCE(SUM(CASE
					WHEN ${policyDateCheck}
					THEN COALESCE(total_premium, 0)
					ELSE 0
				END), 0)::numeric AS period_collected,
				COALESCE(SUM(CASE
					WHEN ${policyDateCheck}
					THEN COALESCE(total_premium, 0)
					ELSE 0
				END), 0)::numeric AS total_collected
			FROM policies
			WHERE user_id = $1
		`;

		const offset = recentPage * recentLimit;
		const summaryParams = [userId, effectiveStartDate, effectiveEndDate];

		const [summaryRes, commissionData, collectionRes] = await Promise.all([
			db.query(summaryQuery, summaryParams),
			fetchCommissionBreakdown(
				userId,
				effectiveStartDate,
				effectiveEndDate,
				recentLimit,
				offset
			),
			db.query(collectionQuery, summaryParams),
		]);

		const summaryRow = summaryRes.rows[0];
		const collectionRow = collectionRes.rows[0];

		return res.json({
			success: true,
			data: {
				user: user
					? {
							id: user.id,
							name: user.name,
							company_name: user.company_name || null,
					  }
					: null,
				filters: {
					period,
					start_date: effectiveStartDate,
					end_date: effectiveEndDate,
				},
				summary: {
					total_clients: summaryRow.total_clients,
					total_policies: summaryRow.total_policies,
					total_renewals: summaryRow.total_renewals,
					due_today: summaryRow.due_today,
				},
				commissions: {
					...commissionData.summary,
					by_policy: commissionData.commission_by_policy,
					recent_count: commissionData.recent_commissions.length,
					recent: commissionData.recent_commissions,
				},
				premium_collection: {
					today_collected: Number(collectionRow.today_collected),
					period_collected: Number(collectionRow.period_collected),
					total_collected: Number(collectionRow.total_collected),
				},
			},
		});
	} catch (error) {
		logger.error(`Get dashboard data error: ${error.message}`);
		return res.status(500).json({
			success: false,
			message: "Failed to fetch dashboard data",
			error: error.message,
		});
	}
};

/**
 * GET /api/dashboard/policies
 * Returns policy counts by type plus a date-filtered policy overview for the signed-in user.
 */
exports.getPolicyDashboardData = async (req, res) => {
	try {
		const userId = req.user.id;
		const periodFilter = await resolvePeriodFilter(req.query);
		if (periodFilter.error) {
			return res.status(400).json({ success: false, message: periodFilter.error });
		}

		const { period, startDate, endDate } = periodFilter;
		const summaryQuery = `
			SELECT
				COUNT(*)::int AS total_policies,
				COUNT(*) FILTER (
					WHERE end_date IS NULL OR end_date >= CURRENT_DATE
				)::int AS active_policies
			FROM policies
			WHERE user_id = $1
		`;

		const periodOverviewQuery = `
			SELECT
				COUNT(*) FILTER (
					WHERE COALESCE(start_date, created_at::date)
						BETWEEN $2::date AND $3::date
				)::int AS new_policies,
				COUNT(*) FILTER (
					WHERE end_date BETWEEN $2::date AND $3::date
				)::int AS renewals
			FROM policies
			WHERE user_id = $1
		`;

		const byPolicyTypeQuery = `
			SELECT
				pt.id AS policy_type_id,
				pt.name AS policy_type_name,
				COUNT(p.id)::int AS policy_count,
				COUNT(DISTINCT p.client_id)::int AS client_count,
				COALESCE(SUM(COALESCE(p.sum_insured, 0)), 0)::numeric AS total_sum_insured
			FROM policy_types pt
			LEFT JOIN policies p
				ON p.policy_type_id = pt.id
				AND p.user_id = $1
			GROUP BY pt.id, pt.name
			ORDER BY pt.id ASC
		`;

		const [summaryRes, periodOverviewRes, byPolicyTypeRes] = await Promise.all([
			db.query(summaryQuery, [userId]),
			db.query(periodOverviewQuery, [userId, startDate, endDate]),
			db.query(byPolicyTypeQuery, [userId]),
		]);

		const summary = summaryRes.rows[0];
		const periodOverview = periodOverviewRes.rows[0];

		return res.json({
			success: true,
			data: {
				filters: {
					period,
					start_date: startDate,
					end_date: endDate,
				},
				summary: {
					total_policies: summary.total_policies,
					active_policies: summary.active_policies,
					category_count: byPolicyTypeRes.rows.length,
				},
				period_overview: {
					new_policies: periodOverview.new_policies,
					renewals: periodOverview.renewals,
					claims: null,
					cancelled: null,
				},
				by_policy_type: byPolicyTypeRes.rows.map((row) => ({
					policy_type_id: row.policy_type_id,
					policy_type_name: row.policy_type_name,
					policy_count: row.policy_count,
					client_count: row.client_count,
					total_sum_insured: Number(row.total_sum_insured),
				})),
			},
		});
	} catch (error) {
		logger.error(`Get policy dashboard data error: ${error.message}`);
		return res.status(500).json({
			success: false,
			message: "Failed to fetch policy dashboard data",
			error: error.message,
		});
	}
};
