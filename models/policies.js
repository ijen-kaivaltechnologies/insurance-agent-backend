const db = require("../config/db");
const { v4: uuidv4 } = require("uuid");

/**
 * Policy model for managing insurance policies
 */
class Policy {
	// Primary Keys and Foreign Keys
	id; // Primary Key
	client_id; // Foreign Key
	user_id; // Foreign Key
	policy_type_id; // Foreign Key

	// Basic Policy Information
	insured_name;
	sum_insured;
	policy_num;
	start_date;
	end_date;
	term_year;
	premium_pay_term;
	plan_name;
	payment_mode;
	insurance_company_name;
	policy_type;

	// Premium and GST Details
	net_primium;
	gst_percent;
	gst_2nd_year_percent;
	gst_3rd_year_percent;
	total_premium;
	gst_amount;

	// Document Fields
	policy_doc_path;
	adhar_card;
	pan_card;
	driving_licence;
	mediclaim;
	rc_book;
	other_file;

	// Additional Information
	refer_name;
	note;

	// Vehicle Insurance Specific Fields
	registration_rto;
	vehicle_type;
	engine_number;
	chassis_number;
	vehical_class;
	insurance_type;
	tp_premium;
	cng_value;
	manufacture_year;
	ncb;
	model_variant;

	// Rider Information
	term_rider_amount;
	term_rider_note;
	critical_rider_amount;
	critical_rider_note;
	accident_rider_amount;
	accident_rider_note;
	pwb_rider_amount;
	pwb_rider_note;
	other_rider_amount;
	other_rider_note;
	other_policy_type;

	// Commission Information
	commission_amount;
	commission_received;
	commission_date;

	// Timestamps
	created_at;

	/**
	 * Create a new policy
	 * @param {Object} policyData - Policy data
	 * @returns {Promise} - Promise with new policy data
	 */
	static async create(policyData) {
		const {
			client_id,
			user_id,
			policy_type_id,
			insured_name,
			sum_insured,
			policy_num,
			start_date,
			end_date,
			term_year,
			premium_pay_term,
			plan_name,
			payment_mode,
			insurance_company_name,
			policy_type,
			net_primium,
			gst_percent,
			gst_2nd_year_percent,
			gst_3rd_year_percent,
			total_premium,
			policy_doc_path,
			refer_name,
			note,
			adhar_card,
			pan_card,
			driving_licence,
			mediclaim,
			rc_book,
			other_file,
			term_rider_amount,
			term_rider_note,
			critical_rider_amount,
			critical_rider_note,
			accident_rider_amount,
			accident_rider_note,
			pwb_rider_amount,
			pwb_rider_note,
			other_rider_amount,
			other_rider_note,
			registration_rto,
			vehicle_type,
			engine_number,
			chassis_number,
			vehical_class,
			insurance_type,
			tp_premium,
			gst_amount,
			cng_value,
			manufacture_year,
			ncb,
			model_variant,
			commission_amount = 0,
			commission_received = 0,
			commission_date = null,
		} = policyData;

		const query = `
      INSERT INTO policies (
        client_id, user_id, policy_type_id, insured_name, sum_insured,
        policy_num, start_date, end_date, term_year, premium_pay_term,
        plan_name, payment_mode, insurance_company_name, policy_type,
        net_primium, gst_percent, gst_2nd_year_percent, gst_3rd_year_percent,
        total_premium, policy_doc_path, refer_name, note,
        registration_rto, vehicle_type, engine_number, chassis_number, vehical_class, insurance_type, tp_premium, gst_amount, cng_value, manufacture_year, ncb, model_variant, 
        adhar_card, pan_card, driving_licence, mediclaim, rc_book, other_file,
        term_rider_amount, term_rider_note, critical_rider_amount, critical_rider_note,
        accident_rider_amount, accident_rider_note, pwb_rider_amount, pwb_rider_note,
        other_rider_amount, other_rider_note,
        commission_amount, commission_received, commission_date
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, 
                $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28,
                $29, $30, $31, $32, $33, $34, $35, $36, $37, $38, $39, $40, $41, $42, $43, $44, $45, $46, $47, $48, $49, $50, $51, $52, $53)
      RETURNING *
    `;

		const values = [
			client_id,
			user_id,
			policy_type_id,
			insured_name,
			sum_insured,
			policy_num,
			start_date,
			end_date,
			term_year,
			premium_pay_term,
			plan_name,
			payment_mode,
			insurance_company_name,
			policy_type,
			net_primium,
			gst_percent,
			gst_2nd_year_percent,
			gst_3rd_year_percent,
			total_premium,
			policy_doc_path,
			refer_name,
			note,
			registration_rto,
			vehicle_type,
			engine_number,
			chassis_number,
			vehical_class,
			insurance_type,
			tp_premium,
			gst_amount,
			cng_value,
			manufacture_year,
			ncb,
			model_variant,
			adhar_card,
			pan_card,
			driving_licence,
			mediclaim,
			rc_book,
			other_file,
			term_rider_amount,
			term_rider_note,
			critical_rider_amount,
			critical_rider_note,
			accident_rider_amount,
			accident_rider_note,
			pwb_rider_amount,
			pwb_rider_note,
			other_rider_amount,
			other_rider_note,
			commission_amount,
			commission_received,
			commission_date,
		];

		try {
			const result = await db.query(query, values);
			return result.rows[0];
		} catch (error) {
			throw error;
		}
	}

	/**
	 * Get all policies
	 * @returns {Promise} - Promise with arra y of policies
	 */
	static async getAll(filters = {}) {
		const user_id = filters.user_id;
		const client_id = filters.client_id;
		const policy_type_id = filters.policy_type_id;
		const search = filters.search;
		const limit = filters.limit ? parseInt(filters.limit, 10) : 10;
		const offset = filters.offset ? parseInt(filters.offset, 10) : 0;

		let query = `
			SELECT
				p.id AS policy_id,
				p.policy_type_id,
				pt.name AS policy_type_name,
				p.policy_num,
				p.start_date,
				p.end_date,
				p.term_year,
				p.insured_name,
				CONCAT_WS(
					' ',
					NULLIF(BTRIM(c.first_name), ''),
					NULLIF(BTRIM(c.middle_name), ''),
					NULLIF(BTRIM(c.last_name), '')
				) AS client_name,
				c.phone,
				p.plan_name,
				COALESCE(p.sum_insured, 0)::numeric AS sum_insured,
				COALESCE(p.total_premium, 0)::numeric AS total_premium,
				p.payment_mode,
				CASE
					WHEN p.end_date IS NULL OR p.end_date >= CURRENT_DATE THEN 'Active'
					ELSE 'Expired'
				END AS status,
				CASE
					WHEN p.end_date IS NULL THEN NULL
					ELSE p.end_date - CURRENT_DATE
				END AS days_remaining,
				CASE
					WHEN p.end_date IS NULL THEN NULL
					WHEN p.end_date < CURRENT_DATE THEN
						'Overdue by ' || (CURRENT_DATE - p.end_date)::text ||
						CASE WHEN CURRENT_DATE - p.end_date = 1 THEN ' Day' ELSE ' Days' END
					WHEN p.end_date = CURRENT_DATE THEN 'Due Today'
					ELSE (p.end_date - CURRENT_DATE)::text ||
						CASE WHEN p.end_date - CURRENT_DATE = 1 THEN ' Day Left' ELSE ' Days Left' END
				END AS renewal_label
			FROM policies p
			INNER JOIN clients c ON p.client_id = c.id
			LEFT JOIN policy_types pt ON p.policy_type_id = pt.id
		`;

		let params = [];
		let conditions = [];
		let paramCount = 1;

		if (user_id) {
			conditions.push(`p.user_id = $${paramCount}`);
			params.push(user_id);
			paramCount++;
		}

		if (client_id) {
			conditions.push(`c.id = $${paramCount}`);
			params.push(client_id);
			paramCount++;
		}

		if (policy_type_id) {
			conditions.push(`p.policy_type_id = $${paramCount}`);
			params.push(policy_type_id);
			paramCount++;
		}

		if (search) {
			conditions.push(`(
                p.insured_name ILIKE $${paramCount} OR
                CAST(p.policy_num AS TEXT) ILIKE $${paramCount} OR
                p.plan_name ILIKE $${paramCount} OR
                p.insurance_company_name ILIKE $${paramCount} OR
                p.policy_type ILIKE $${paramCount} OR
                p.registration_rto ILIKE $${paramCount} OR
                p.vehicle_type ILIKE $${paramCount} OR
                p.engine_number ILIKE $${paramCount} OR
                p.chassis_number ILIKE $${paramCount} OR
                p.model_variant ILIKE $${paramCount} OR
                p.refer_name ILIKE $${paramCount} OR
                c.first_name ILIKE $${paramCount} OR
                c.middle_name ILIKE $${paramCount} OR
                c.last_name ILIKE $${paramCount} OR
                c.phone ILIKE $${paramCount}
            )`);
			params.push(`%${search}%`);
			paramCount++;
		}

		if (conditions.length > 0) {
			query += " WHERE " + conditions.join(" AND ");
		}

		query += " ORDER BY p.created_at DESC, p.id DESC";
		query += ` LIMIT $${paramCount} OFFSET $${paramCount + 1}`;
		params.push(limit, offset);

		try {
			const result = await db.query(query, params);
			return result.rows;
		} catch (error) {
			throw error;
		}
	}

	/**
	 * Get upcoming and overdue policy renewals for a user.
	 * @param {Object} filters - User, renewal status, policy type, date window, and pagination filters
	 * @returns {Promise<Array>} Renewal list rows
	 */
	static async getRenewals(filters = {}) {
		const {
			user_id,
			status = "all",
			policy_type_id,
		} = filters;
		const parsedDays = Number.parseInt(filters.days, 10);
		const days = Number.isInteger(parsedDays) ? parsedDays : 7;
		const limit = Number.parseInt(filters.limit, 10) || 10;
		const offset = Number.parseInt(filters.offset, 10) || 0;

		const conditions = [
			"p.user_id = $1",
			"p.end_date IS NOT NULL",
		];
		const params = [user_id];
		let paramCount = 2;

		if (status === "upcoming") {
			conditions.push(
				`p.end_date BETWEEN CURRENT_DATE AND CURRENT_DATE + $${paramCount}::integer`
			);
			params.push(days);
			paramCount++;
		} else if (status === "overdue") {
			conditions.push("p.end_date < CURRENT_DATE");
		} else {
			conditions.push(
				`p.end_date <= CURRENT_DATE + $${paramCount}::integer`
			);
			params.push(days);
			paramCount++;
		}

		if (policy_type_id) {
			conditions.push(`p.policy_type_id = $${paramCount}`);
			params.push(policy_type_id);
			paramCount++;
		}

		const query = `
			SELECT
				p.id AS policy_id,
				p.policy_type_id,
				pt.name AS policy_type_name,
				p.policy_num,
				p.start_date,
				p.end_date,
				p.insured_name,
				CONCAT_WS(
					' ',
					NULLIF(BTRIM(c.first_name), ''),
					NULLIF(BTRIM(c.middle_name), ''),
					NULLIF(BTRIM(c.last_name), '')
				) AS client_name,
				c.phone,
				p.plan_name,
				COALESCE(p.total_premium, 0)::numeric AS total_premium,
				CASE
					WHEN p.end_date >= CURRENT_DATE THEN 'Active'
					ELSE 'Expired'
				END AS status,
				CASE
					WHEN p.end_date < CURRENT_DATE THEN 'Overdue'
					ELSE 'Upcoming'
				END AS renewal_status,
				p.end_date - CURRENT_DATE AS days_remaining,
				CASE
					WHEN p.end_date < CURRENT_DATE THEN
						'Overdue by ' || (CURRENT_DATE - p.end_date)::text ||
						CASE WHEN CURRENT_DATE - p.end_date = 1 THEN ' Day' ELSE ' Days' END
					WHEN p.end_date = CURRENT_DATE THEN 'Due Today'
					ELSE (p.end_date - CURRENT_DATE)::text ||
						CASE WHEN p.end_date - CURRENT_DATE = 1 THEN ' Day Left' ELSE ' Days Left' END
				END AS renewal_label
			FROM policies p
			INNER JOIN clients c ON p.client_id = c.id
			LEFT JOIN policy_types pt ON p.policy_type_id = pt.id
			WHERE ${conditions.join(" AND ")}
			ORDER BY p.end_date ASC, p.id DESC
			LIMIT $${paramCount} OFFSET $${paramCount + 1}
		`;

		params.push(limit, offset);
		const result = await db.query(query, params);
		return result.rows;
	}

	/**
	 * Get policy by ID
	 * @param {number} id - Policy ID
	 * @returns {Promise} - Promise with policy data
	 */
	static async getById(id) {
		const query = "SELECT * FROM policies WHERE id = $1";
		try {
			const result = await db.query(query, [id]);
			return result.rows[0];
		} catch (error) {
			throw error;
		}
	}

	/**
	 * Get policies by client ID (with policy_type_name and optional user isolation)
	 * @param {string} clientId - Client UUID
	 * @param {string|null} userId - Optional User ID
	 * @returns {Promise} - Promise with array of policies
	 */
	static async getByClientId(clientId, userId = null) {
		const params = [clientId];
		let query = `
			SELECT p.id AS policy_record_id, p.*, pt.name AS policy_type_name
			FROM policies p
			LEFT JOIN policy_types pt ON p.policy_type_id = pt.id
			WHERE p.client_id = $1
		`;

		if (userId) {
			query += " AND p.user_id = $2";
			params.push(userId);
		}

		query += " ORDER BY p.created_at DESC, p.id DESC";

		try {
			const result = await db.query(query, params);
			return result.rows;
		} catch (error) {
			throw error;
		}
	}

	/**
	 * Update policy
	 * @param {number} id - Policy ID
	 * @param {Object} updateData - Updated policy data
	 * @returns {Promise} - Promise with updated policy data
	 */
	static async update(id, updateData) {
		const fields = Object.keys(updateData)
			.map((key, index) => `${key} = $${index + 2}`)
			.join(", ");

		const values = Object.values(updateData);
		const query = `
      UPDATE policies 
      SET ${fields}
      WHERE id = $1
      RETURNING *
    `;

		try {
			const result = await db.query(query, [id, ...values]);
			return result.rows[0];
		} catch (error) {
			throw error;
		}
	}

	/**
	 * Delete policy
	 * @param {number} id - Policy ID
	 * @returns {Promise} - Promise with deleted policy data
	 */
	static async delete(id) {
		const query = "DELETE FROM policies WHERE id = $1 RETURNING *";
		try {
			const result = await db.query(query, [id]);
			return result.rows[0];
		} catch (error) {
			throw error;
		}
	}

	static async exists({ where }) {
		const whereClause = Object.keys(where)
			.map((key) => `${key} = $${Object.keys(where).indexOf(key) + 1}`)
			.join(" AND ");
		const query = `SELECT EXISTS (SELECT 1 FROM policies WHERE ${whereClause})`;
		try {
			const result = await db.query(query, Object.values(where));
			return result.rows[0].exists;
		} catch (error) {
			throw error;
		}
	}

	static async getExpiringPoliciesOfUser(user_id="", policyTypeId=0, days = 30) {
		const nDays = parseInt(days);
		
		const q = ` SELECT * FROM policies 
					WHERE 
						end_date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '${nDays} ${
			nDays > 1 ? "days" : "day"
		}' 
					AND 
						user_id=$1
					AND
						policy_type_id = $2
					ORDER BY end_date DESC`;
		try {
			const result = await db.query(q, [user_id, policyTypeId]);
			return result.rows;
		} catch (error) {
			throw error;
		}
	}
}

module.exports = Policy;
