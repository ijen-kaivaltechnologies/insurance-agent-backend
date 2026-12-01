const db = require("../config/db");
const User = require("../models/user");
const { logger } = require("../utils/logger");

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validate optional start_date and end_date query parameters (YYYY-MM-DD).
 */
function parseDateBounds(startDateParam, endDateParam) {
	const startDate = startDateParam ? String(startDateParam).trim() : null;
	const endDate = endDateParam ? String(endDateParam).trim() : null;

	if (startDate && !DATE_REGEX.test(startDate)) {
		return { error: "'start_date' must be in YYYY-MM-DD format" };
	}

	if (endDate && !DATE_REGEX.test(endDate)) {
		return { error: "'end_date' must be in YYYY-MM-DD format" };
	}

	if (startDate && endDate && startDate > endDate) {
		return { error: "'start_date' cannot be after 'end_date'" };
	}

	return { startDate, endDate };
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
			COALESCE(SUM(COALESCE(commission_received, 0)), 0)::numeric AS total_collected,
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
		const renewalDays =
			req.query.renewal_days !== undefined
				? parseInt(req.query.renewal_days, 10)
				: 30;
		const recentLimitRaw =
			req.query.recent_limit !== undefined ? req.query.recent_limit : req.query.limit;
		const recentPageRaw =
			req.query.recent_page !== undefined ? req.query.recent_page : req.query.page;

		const recentLimit =
			recentLimitRaw !== undefined ? parseInt(recentLimitRaw, 10) : 10;
		const recentPage =
			recentPageRaw !== undefined ? parseInt(recentPageRaw, 10) : 0;

		if (isNaN(renewalDays) || renewalDays < 0) {
			return res.status(400).json({
				success: false,
				message: "renewal_days must be a non-negative integer",
			});
		}

		if (isNaN(recentLimit) || recentLimit <= 0 || isNaN(recentPage) || recentPage < 0) {
			return res.status(400).json({
				success: false,
				message: "Invalid pagination parameters for recent_limit / recent_page",
			});
		}

		const { startDate, endDate, error } = parseDateBounds(
			req.query.start_date,
			req.query.end_date
		);
		if (error) {
			return res.status(400).json({ success: false, message: error });
		}

		const user = await User.findById(userId);
		const clientDateCheck = dateRangeClause("created_at::date");
		const policyDateCheck = dateRangeClause("COALESCE(start_date, created_at::date)");
		const renewalDateCheck =
			startDate || endDate
				? dateRangeClause("end_date")
				: "end_date BETWEEN CURRENT_DATE AND CURRENT_DATE + ($4 || ' days')::INTERVAL";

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
				) AS due_today
		`;

		const collectionQuery = `
			SELECT
				COALESCE(SUM(CASE
					WHEN COALESCE(start_date, created_at::date) = CURRENT_DATE
					THEN COALESCE(total_premium, 0)
					ELSE 0
				END), 0)::numeric AS today_collected,
				COALESCE(SUM(CASE
					WHEN ${policyDateCheck}
					THEN COALESCE(total_premium, 0)
					ELSE 0
				END), 0)::numeric AS period_collected,
				COALESCE(SUM(COALESCE(total_premium, 0)), 0)::numeric AS total_collected
			FROM policies
			WHERE user_id = $1
		`;

		const offset = recentPage * recentLimit;
		const summaryParams =
			startDate || endDate
				? [userId, startDate, endDate]
				: [userId, startDate, endDate, renewalDays];

		const [summaryRes, commissionData, collectionRes] = await Promise.all([
			db.query(summaryQuery, summaryParams),
			fetchCommissionBreakdown(userId, startDate, endDate, recentLimit, offset),
			db.query(collectionQuery, [userId, startDate, endDate]),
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
					start_date: startDate,
					end_date: endDate,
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
