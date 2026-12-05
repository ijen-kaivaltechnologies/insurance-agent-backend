const db = require("../config/db");
const { v4: uuidv4 } = require("uuid");

/**
 * Client model for managing insurance clients
 */
class Client {
	// Primary Keys and Foreign Keys
	id; // UUID Primary Key
	user_id; // Foreign Key

	// Personal Information
	first_name;
	middle_name;
	last_name;
	gender;
	dob; // Date of Birth
	age;
	height;
	weight;
	education;
	birth_place;

	// Professional Information
	business_job_name;
	type_of_duty;
	anual_income;

	// Identification
	pan_no;

	// Contact Information
	marital_status;
	phone;
	email;
	address;

	// Additional Information
	additional_info;

	// Document Fields
	adhar_card;
	pan_card;
	driving_licence;
	mediclaim;
	rc_book;
	other_file;

	// Timestamps
	created_at;
	updated_at;

	/**
	 * Create a new client
	 * @param {Object} clientData - Client data including user_id
	 * @returns {Promise} - Promise with new client data
	 */
	static async create(clientData) {
		const {
			user_id,
			first_name,
			middle_name,
			last_name,
			gender,
			dob,
			age,
			height,
			weight,
			education,
			birth_place,
			business_job_name,
			type_of_duty,
			anual_income,
			pan_no,
			marital_status,
			phone,
			email,
			address,
			additional_info,
			adhar_card,
			pan_card,
			driving_licence,
			mediclaim,
			rc_book,
			other_file,
		} = clientData;

		// Generate UUID
		const id = uuidv4();

		const query = `
      INSERT INTO clients (
        id, user_id, first_name, middle_name, last_name, gender,
        dob, age, height, weight, education, birth_place, business_job_name, 
        type_of_duty, anual_income, pan_no, marital_status, phone,
        email, address, additional_info, adhar_card, pan_card, 
        driving_licence, mediclaim, rc_book, other_file
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27)
      RETURNING *
    `;

		const values = [
			id,
			user_id,
			first_name,
			middle_name,
			last_name,
			gender,
			dob,
			age,
			height,
			weight,
			education,
			birth_place,
			business_job_name,
			type_of_duty,
			anual_income,
			pan_no,
			marital_status,
			phone,
			email,
			address,
			additional_info,
			adhar_card,
			pan_card,
			driving_licence,
			mediclaim,
			rc_book,
			other_file,
		];

		const result = await db.query(query, values);
		return result.rows[0];
	}

	/**
	 * Find client by ID (respecting user isolation when userId is provided)
	 * @param {string} id - Client ID
	 * @param {string|null} userId - Optional User ID
	 * @returns {Promise} - Promise with client data or null
	 */
	static async findById(id, userId = null) {
		const params = [id];
		let query = `
      SELECT c.*
      FROM clients c
      WHERE c.id = $1
    `;

		if (userId) {
			query += " AND c.user_id = $2";
			params.push(userId);
		}

		const result = await db.query(query, params);
		return result.rows[0] || null;
	}

	/**
	 * Find all clients for a user with optional filters
	 * @param {string} userId - User ID
	 * @param {Object} filters - Optional filters (search)
	 * @returns {Promise} - Promise with array of clients
	 */
	static async findAll(userId, filters = {}) {
		const { search, limit, offset } = filters;

		let query = `
      SELECT c.*
      FROM clients c
      WHERE c.user_id = $1
    `;

		const queryParams = [userId];

		// Add search filter if provided
		if (search) {
			query += ` AND (
            c.first_name ILIKE $${queryParams.length + 1} 
            OR c.last_name ILIKE $${queryParams.length + 1}
            OR c.email ILIKE $${queryParams.length + 1}
            OR c.phone ILIKE $${queryParams.length + 1}
        )`;
			queryParams.push(`%${search}%`);
		}

		query += " ORDER BY c.created_at DESC";

		// Add pagination
		const pageLimit = limit ? parseInt(limit, 10) : 10;
		const pageOffset = offset ? parseInt(offset, 10) : 0;
		query += ` LIMIT $${queryParams.length + 1} OFFSET $${queryParams.length + 2}`;
		queryParams.push(pageLimit, pageOffset);

		const result = await db.query(query, queryParams);
		return result.rows;
	}

	/**
	 * Find a user's clients with only list fields and active/inactive policy totals.
	 */
	static async findAllWithPolicyCounts(userId, filters = {}) {
		const { search, status, limit, offset } = filters;

		let query = `
			SELECT
				c.id,
				CONCAT_WS(
					' ',
					NULLIF(BTRIM(c.first_name), ''),
					NULLIF(BTRIM(c.middle_name), ''),
					NULLIF(BTRIM(c.last_name), '')
				) AS name,
				c.email,
				c.phone,
				COALESCE(policy_counts.total_active_policies, 0)::int AS total_active_policies,
				COALESCE(policy_counts.total_inactive_policies, 0)::int AS total_inactive_policies,
				CASE
					WHEN COALESCE(policy_counts.total_active_policies, 0) > 0 THEN 'Active'
					ELSE 'Inactive'
				END AS status
			FROM clients c
			LEFT JOIN (
				SELECT
					p.client_id,
					COUNT(*) FILTER (
						WHERE p.end_date IS NULL OR p.end_date >= CURRENT_DATE
					)::int AS total_active_policies,
					COUNT(*) FILTER (
						WHERE p.end_date < CURRENT_DATE
					)::int AS total_inactive_policies
				FROM policies p
				WHERE p.user_id = $1
				GROUP BY p.client_id
			) policy_counts ON policy_counts.client_id = c.id
			WHERE c.user_id = $1
		`;

		const queryParams = [userId];
		if (search) {
			query += ` AND (
				c.first_name ILIKE $${queryParams.length + 1}
				OR c.middle_name ILIKE $${queryParams.length + 1}
				OR c.last_name ILIKE $${queryParams.length + 1}
				OR c.email ILIKE $${queryParams.length + 1}
				OR c.phone ILIKE $${queryParams.length + 1}
			)`;
			queryParams.push(`%${search}%`);
		}

		if (status === "active") {
			query += " AND COALESCE(policy_counts.total_active_policies, 0) > 0";
		} else if (status === "inactive") {
			query += " AND COALESCE(policy_counts.total_active_policies, 0) = 0";
		}

		query += " ORDER BY c.created_at DESC";

		const pageLimit = limit ? parseInt(limit, 10) : 10;
		const pageOffset = offset ? parseInt(offset, 10) : 0;
		query += ` LIMIT $${queryParams.length + 1} OFFSET $${queryParams.length + 2}`;
		queryParams.push(pageLimit, pageOffset);

		const result = await db.query(query, queryParams);
		return result.rows;
	}

	/**
	 * Update client
	 * @param {string} id - Client ID
	 * @param {Object} updateData - Data to update
	 * @returns {Promise} - Promise with updated client data
	 */
	static async update(id, updateData) {
		// Extract fields to update
		const {
			first_name,
			middle_name,
			last_name,
			gender,
			dob,
			age,
			height,
			weight,
			education,
			birth_place,
			business_job_name,
			type_of_duty,
			anual_income,
			pan_no,
			marital_status,
			phone,
			email,
			address,
			additional_info,
			adhar_card,
			pan_card,
			driving_licence,
			mediclaim,
			rc_book,
			other_file,
		} = updateData;

		// get existing client
		const existingClient = await Client.findById(id);
		if (!existingClient) {
			throw new Error("Client not found");
		}

		// Build update query
		let query = `UPDATE clients SET updated_at = CURRENT_TIMESTAMP`;
		const values = [];
		let paramCount = 1;

		// Add fields to update if they exist
		if (first_name !== undefined) {
			query += `, first_name = $${paramCount++}`;
			values.push(first_name);
		}

		if (middle_name !== undefined) {
			query += `, middle_name = $${paramCount++}`;
			values.push(middle_name);
		}

		if (last_name !== undefined) {
			query += `, last_name = $${paramCount++}`;
			values.push(last_name);
		}

		if (gender !== undefined) {
			query += `, gender = $${paramCount++}`;
			values.push(gender);
		}

		if (dob !== undefined) {
			query += `, dob = $${paramCount++}`;
			values.push(dob);
		}

		if (age !== undefined) {
			query += `, age = $${paramCount++}`;
			values.push(age);
		}

		if (height !== undefined) {
			query += `, height = $${paramCount++}`;
			values.push(height);
		}

		if (weight !== undefined) {
			query += `, weight = $${paramCount++}`;
			values.push(weight);
		}

		if (education !== undefined) {
			query += `, education = $${paramCount++}`;
			values.push(education);
		}

		if (birth_place !== undefined) {
			query += `, birth_place = $${paramCount++}`;
			values.push(birth_place);
		}

		if (business_job_name !== undefined) {
			query += `, business_job_name = $${paramCount++}`;
			values.push(business_job_name);
		}

		if (type_of_duty !== undefined) {
			query += `, type_of_duty = $${paramCount++}`;
			values.push(type_of_duty);
		}

		if (anual_income !== undefined) {
			query += `, anual_income = $${paramCount++}`;
			values.push(anual_income);
		}

		if (pan_no !== undefined) {
			query += `, pan_no = $${paramCount++}`;
			values.push(pan_no);
		}

		if (marital_status !== undefined) {
			query += `, marital_status = $${paramCount++}`;
			values.push(marital_status);
		}

		if (phone !== undefined) {
			query += `, phone = $${paramCount++}`;
			values.push(phone);
		}

		if (email !== undefined) {
			query += `, email = $${paramCount++}`;
			values.push(email);
		}

		if (address !== undefined) {
			query += `, address = $${paramCount++}`;
			values.push(address);
		}

		if (additional_info !== undefined) {
			query += `, additional_info = $${paramCount++}`;
			values.push(additional_info);
		}

		// Add document fields
		if (adhar_card !== undefined) {
			query += `, adhar_card = $${paramCount++}`;
			values.push(adhar_card);
		}

		if (pan_card !== undefined) {
			query += `, pan_card = $${paramCount++}`;
			values.push(pan_card);
		}

		if (driving_licence !== undefined) {
			query += `, driving_licence = $${paramCount++}`;
			values.push(driving_licence);
		}

		if (mediclaim !== undefined) {
			query += `, mediclaim = $${paramCount++}`;
			values.push(mediclaim);
		}

		if (rc_book !== undefined) {
			query += `, rc_book = $${paramCount++}`;
			values.push(rc_book);
		}

		if (other_file !== undefined) {
			query += `, other_file = $${paramCount++}`;
			values.push(other_file);
		}

		// Add WHERE clause
		query += ` WHERE id = $${paramCount++} RETURNING *`;
		values.push(id);

		// Execute update
		const result = await db.query(
			query,
			values.map((value) => {
				if (typeof value === "string") {
					return value.trim();
				}
				return value;
			})
		);
		return result.rows[0];
	}

	/**
	 * Delete client
	 * @param {string} id - Client ID
	 * @param {string} userId - User ID (for isolation)
	 * @returns {Promise<boolean>} - True if deleted
	 */
	static async delete(id, userId) {
		const query =
			"DELETE FROM clients WHERE id = $1 AND user_id = $2 RETURNING id";
		const result = await db.query(query, [id, userId]);

		return result.rowCount > 0;
	}

	/**
	 * Find clients by policy type
	 * @param {string} userId - User ID
	 * @param {string} policyType - Policy type name (vehicle, health, life)
	 * @returns {Promise} - Promise with array of clients
	 */
	static async findByPolicyType(userId, policyType) {
		const query = `
      SELECT DISTINCT c.*
      FROM clients c
      INNER JOIN insurances i ON c.id = i.client_id
      INNER JOIN policy_types pt ON i.policy_type_id = pt.id
      WHERE c.user_id = $1 AND pt.name = $2
      ORDER BY c.created_at DESC
    `;

		const result = await db.query(query, [userId, policyType]);
		return result.rows;
	}

	/**
	 * Find clients with upcoming premium payments
	 * @param {string} userId - User ID
	 * @param {number} withinDays - Days until premium due
	 * @returns {Promise} - Promise with array of clients and their policies
	 */
	static async findWithUpcomingPremiums(userId, withinDays) {
		const query = `
      SELECT 
        c.*, 
        i.id as insurance_id,
        i.policy_number,
        i.premium_amount,
        i.premium_due_date,
        pt.name as policy_type
      FROM clients c
      INNER JOIN insurances i ON c.id = i.client_id
      INNER JOIN policy_types pt ON i.policy_type_id = pt.id
      WHERE 
        c.user_id = $1 
        AND i.is_active = true
        AND i.premium_due_date BETWEEN CURRENT_DATE AND CURRENT_DATE + $2
      ORDER BY i.premium_due_date ASC
    `;

		const result = await db.query(query, [userId, withinDays]);
		return result.rows;
	}

	/**
	 * Check if client with same email or phone exists for a user
	 * @param {string} email - Client email
	 * @param {string} phone - Client phone
	 * @param {string} userId - User ID
	 * @returns {Promise<Object|null>} - Existing client or null
	 */
	static async checkDuplicate(email, phone, userId) {
		const query = `
      SELECT *
      FROM clients
      WHERE user_id = $1 
      AND (email = $2 OR phone = $3)
    `;

		const result = await db.query(query, [userId, email, phone]);
		return result.rows[0] || null;
	}

	static async exists({ where }) {
		const whereClause = Object.keys(where)
			.map((key) => `${key} = $${Object.keys(where).indexOf(key) + 1}`)
			.join(" AND ");
		const query = `SELECT EXISTS (SELECT 1 FROM clients WHERE ${whereClause})`;
		try {
			const result = await db.query(query, Object.values(where));
			return result.rows[0].exists;
		} catch (error) {
			throw error;
		}
	}

	static async getBirthdayClientsOfTheUser(userId){
		const q = `
			SELECT * FROM clients
			WHERE 
				date(dob) = current_date
			AND
				user_id=$1
		`

		try {
			const result = await db.query(q, [userId]);
			return result.rows;
		} catch (error) {
			throw error;
		}
	}

	static async getClientByPhoneAndUserId(clientPhone, userId){
		const query = `
			SELECT c.*
			FROM clients c
			WHERE 
				c.phone = $1
			AND
				c.user_id = $2
		`;

		const result = await db.query(query, [clientPhone, userId]);
		return result.rows[0] || null;
	}
}

module.exports = Client;
