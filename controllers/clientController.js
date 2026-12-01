const Client = require("../models/client");
const Policy = require("../models/policies");
const db = require("../config/db");
const { logger } = require("../utils/logger");
const path = require("path");
const fs = require("fs");
const { parse } = require("csv-parse");
const env = require("../config/env");
const { getRelativePath, cleanValue, parseInputFile } = require("../utils/helpers");

const CLIENT_DOCUMENT_FIELDS = [
	"adhar_card",
	"pan_card",
	"driving_licence",
	"mediclaim",
	"rc_book",
	"other_file",
];

const POLICY_DOCUMENT_FIELDS = ["policy_doc_path", ...CLIENT_DOCUMENT_FIELDS];

/**
 * Normalize a stored file path for file_uploaded lookup.
 */
function normalizeUploadPath(docPath) {
	if (!docPath) return null;
	const cleaned = String(docPath).trim().replace(/^\/+/, "");
	if (!cleaned) return null;
	return cleaned.startsWith(`${env.uploadsDir}/`)
		? cleaned
		: `${env.uploadsDir}/${cleaned}`;
}

/**
 * Fetch file_uploaded metadata indexed by relative_path for all non-empty paths.
 */
async function fetchFileMetadataMap(rawPaths) {
	const candidates = new Set();
	for (const p of rawPaths) {
		if (!p) continue;
		const trimmed = String(p).trim();
		if (!trimmed) continue;
		candidates.add(trimmed);
		const normalized = normalizeUploadPath(trimmed);
		if (normalized) candidates.add(normalized);
	}

	if (candidates.size === 0) return new Map();

	const { rows } = await db.query(
		"SELECT md5, relative_path, file_name, uploaded_at FROM file_uploaded WHERE relative_path = ANY($1::text[])",
		[Array.from(candidates)]
	);

	const map = new Map();
	for (const row of rows) {
		map.set(row.relative_path, row);
	}
	return map;
}

const DOCUMENT_LABELS = {
	adhar_card: "Adhar Card",
	pan_card: "PAN Card",
	driving_licence: "Driving Licence",
	mediclaim: "Mediclaim",
	rc_book: "RC Book",
	other_file: "Other File",
	policy_doc_path: "Policy Document",
};

/**
 * Format file size in bytes into a human-readable string (e.g., "1.5 MB").
 */
function formatFileSize(bytes) {
	if (bytes === null || bytes === undefined || isNaN(bytes)) return null;
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Safely read file size from disk if the uploaded file exists locally.
 */
function getLocalFileSize(normalizedPath) {
	if (!normalizedPath) return null;
	try {
		const absPath = path.join(__dirname, "..", normalizedPath);
		if (fs.existsSync(absPath)) {
			return fs.statSync(absPath).size;
		}
	} catch (_) {
		// Ignore disk stat errors and return null
	}
	return null;
}

/**
 * Extract structured document entries from a client or policy record.
 */
function extractDocumentEntries(record, fields, fileMetaMap, extra = {}) {
	const entries = [];
	for (const field of fields) {
		const rawPath = record[field];
		if (!rawPath || !String(rawPath).trim()) continue;
		const trimmed = String(rawPath).trim();
		const normalized = normalizeUploadPath(trimmed);
		const fileMeta = fileMetaMap.get(trimmed) || fileMetaMap.get(normalized) || null;
		const fileName = fileMeta ? fileMeta.file_name : path.basename(trimmed);
		const fileExt = path.extname(fileName).replace(".", "").toUpperCase() || null;
		const fileSize = getLocalFileSize(normalized);
		entries.push({
			document_type: field,
			label: DOCUMENT_LABELS[field] || field,
			path: trimmed,
			download_url: normalized ? `/${normalized}` : null,
			file_name: fileName,
			file_ext: fileExt,
			file_size: fileSize,
			file_size_label: formatFileSize(fileSize),
			md5: fileMeta ? fileMeta.md5 : null,
			uploaded_at: (fileMeta && fileMeta.uploaded_at) || record.created_at || null,
			...extra,
		});
	}
	return entries;
}

/**
 * Compute whole-day difference (targetDate - today) in local calendar days.
 */
function getDayDiffFromToday(dateValue, today) {
	if (!dateValue) return null;
	const target = new Date(dateValue);
	target.setHours(0, 0, 0, 0);
	return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

/**
 * Compute Active / Expired status from policy end_date.
 */
function getPolicyStatus(endDate) {
	if (!endDate) return "Active";
	const today = new Date();
	today.setHours(0, 0, 0, 0);
	const diff = getDayDiffFromToday(endDate, today);
	return diff >= 0 ? "Active" : "Expired";
}

/**
 * Create a new client
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware
 */
const createClient = async (req, res, next) => {
	try {
		// Extract client data from form fields
		const clientData = {
			first_name: req.body.first_name,
			middle_name: req.body.middle_name,
			last_name: req.body.last_name,
			gender: req.body.gender,
			dob: req.body.dob,
			age: req.body.age ? parseInt(req.body.age) : null,
			height: req.body.height ? parseFloat(req.body.height) : null,
			weight: req.body.weight ? parseFloat(req.body.weight) : null,
			education: req.body.education,
			birth_place: req.body.birth_place,
			business_job_name: req.body.business_job_name,
			type_of_duty: req.body.type_of_duty,
			anual_income: req.body.anual_income
				? parseFloat(req.body.anual_income)
				: null,
			pan_no: req.body.pan_no,
			marital_status: req.body.marital_status,
			phone: req.body.phone,
			email: req.body.email,
			address: req.body.address,
			additional_info: req.body.additional_info,
			user_id: req.user.id,

			adhar_card: null,
			pan_card: null,
			driving_licence: null,
			mediclaim: null,
			rc_book: null,
			other_file: null,
		};

		console.log(req.files);

		// check if client already exists
		const exists = await Client.exists({
			where: { email: req.body.email, user_id: req.user.id },
		});

		if (exists) {
			return res.status(400).json({
				success: false,
				message: "Client with this email already exists",
			});
		}

		// check if user with the phone exists
		const phoneExists = await Client.exists({
			where: { phone: req.body.phone, user_id: req.user.id },
		});
		if (phoneExists) {
			return res.status(400).json({
				success: false,
				message: "Client with this phone already exists",
			});
		}

		// Also check for files uploaded via multer middleware
		if (req.files) {
			// Store file paths for each document type
			if (req.files.adhar_card && req.files.adhar_card.length > 0) {
				clientData.adhar_card = getRelativePath(req.files.adhar_card[0].path);
			}

			if (req.files.pan_card && req.files.pan_card.length > 0) {
				clientData.pan_card = getRelativePath(req.files.pan_card[0].path);
			}

			if (req.files.driving_licence && req.files.driving_licence.length > 0) {
				clientData.driving_licence = getRelativePath(
					req.files.driving_licence[0].path
				);
			}

			if (req.files.mediclaim && req.files.mediclaim.length > 0) {
				clientData.mediclaim = getRelativePath(req.files.mediclaim[0].path);
			}

			if (req.files.rc_book && req.files.rc_book.length > 0) {
				clientData.rc_book = getRelativePath(req.files.rc_book[0].path);
			}

			if (req.files.other_file && req.files.other_file.length > 0) {
				clientData.other_file = getRelativePath(req.files.other_file[0].path);
			}
		}

		// Create client
		const client = await Client.create(clientData);

		logger.info(`Client created: ${client.id} by user ${req.user.id}`);

		res.status(201).json({
			success: true,
			message: "Client created successfully",
			data: client,
		});
	} catch (error) {
		console.log(error);
		logger.error(`Create client error: ${error.message}`);
		next(error);
	}
};

/**
 * Upload document for a client
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware
 */
const uploadClientDocument = async (req, res, next) => {
	try {
		const { id } = req.params; // Client ID

		// Check if client exists and belongs to user
		const client = await Client.findById(id, req.user.id);
		if (!client) {
			return res.status(404).json({
				success: false,
				message: "Client not found",
			});
		}

		// Files were uploaded via multer middleware
		if (!req.files || req.files.length === 0) {
			return res.status(400).json({
				success: false,
				message: "No files uploaded",
			});
		}

		// Create document records for each file
		const documents = [];

		for (const file of req.files) {
			// Create document record
			const documentData = {
				client_id: id,
				document_type: req.body.document_type || null,
				document_name: req.body.document_name || file.originalname,
				document_url: getRelativePath(file.path),
				file_size: file.size,
				mime_type: file.mimetype,
			};

			const document = await Client.addDocument(id, documentData);
			documents.push(document);
		}

		logger.info(
			`${documents.length} documents uploaded for client: ${id} by user ${req.user.id}`
		);

		res.status(201).json({
			success: true,
			message: `${documents.length} documents uploaded successfully`,
			data: documents,
		});
	} catch (error) {
		logger.error(`Upload document error: ${error.message}`);
		next(error);
	}
};

/**
 * Get all clients for a user with optional filters
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware
 */
const getAllClients = async (req, res, next) => {
	try {
		const { search, limit } = req.query;

		// Calculate offset for pagination
		const page = isNaN(parseInt(req.query.page, 10))
			? 0
			: parseInt(req.query.page, 10);
		const offset = page * limit;

		// Get clients with filters
		const clients = await Client.findAll(req.user.id, {
			search,
			limit,
			offset,
		});

		res.status(200).json({
			success: true,
			count: clients.length,
			data: clients,
		});
	} catch (error) {
		logger.error(`Get all clients error: ${error.message}`);
		next(error);
	}
};

/**
 * Get client by ID with full profile details, policies, policy documents, and summary metrics
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware
 */
const getClientById = async (req, res, next) => {
	try {
		const renewalDays =
			req.query.renewal_days !== undefined
				? parseInt(req.query.renewal_days, 10)
				: 30;
		const validRenewalDays =
			!isNaN(renewalDays) && renewalDays >= 0 ? renewalDays : 30;

		const client = await Client.findById(req.params.id, req.user.id);

		if (!client) {
			return res.status(404).json({
				success: false,
				message: "Client not found",
			});
		}

		const policies = await Policy.getByClientId(client.id, req.user.id);

		const allPaths = [
			...CLIENT_DOCUMENT_FIELDS.map((f) => client[f]),
			...policies.flatMap((p) => POLICY_DOCUMENT_FIELDS.map((f) => p[f])),
		];
		const fileMetaMap = await fetchFileMetadataMap(allPaths);

		const profileDocuments = extractDocumentEntries(
			client,
			CLIENT_DOCUMENT_FIELDS,
			fileMetaMap,
			{ source: "client_profile" }
		);

		const policyDocuments = [];
		const upcomingRenewalsList = [];
		const overdueRenewalsList = [];
		const today = new Date();
		today.setHours(0, 0, 0, 0);

		let activePolicies = 0;
		let expiredPolicies = 0;
		let dueTodayCount = 0;
		let totalSumInsured = 0;
		let totalPremium = 0;
		let totalCommissionAmount = 0;
		let totalCommissionReceived = 0;

		const enrichedPolicies = policies.map((policy) => {
			const status = getPolicyStatus(policy.end_date);
			if (status === "Active") activePolicies++;
			else expiredPolicies++;

			const dayDiff = getDayDiffFromToday(policy.end_date, today);
			const policyTypeName = policy.policy_type_name || policy.policy_type || null;

			if (dayDiff !== null) {
				if (dayDiff === 0) {
					dueTodayCount++;
				}
				if (dayDiff >= 0 && dayDiff <= validRenewalDays) {
					upcomingRenewalsList.push({
						policy_id: policy.id,
						policy_type_id: policy.policy_type_id,
						policy_type_name: policyTypeName,
						policy_num: policy.policy_num,
						plan_name: policy.plan_name,
						insurance_company_name: policy.insurance_company_name,
						sum_insured: policy.sum_insured !== null && policy.sum_insured !== undefined ? Number(policy.sum_insured) : 0,
						total_premium: policy.total_premium !== null && policy.total_premium !== undefined ? Number(policy.total_premium) : 0,
						start_date: policy.start_date,
						end_date: policy.end_date,
						days_remaining: dayDiff,
						renewal_label:
							dayDiff === 0
								? "Due Today"
								: `in ${dayDiff} ${dayDiff === 1 ? "Day" : "Days"}`,
						client_phone: client.phone,
					});
				} else if (dayDiff < 0) {
					const overdueDays = Math.abs(dayDiff);
					overdueRenewalsList.push({
						policy_id: policy.id,
						policy_type_id: policy.policy_type_id,
						policy_type_name: policyTypeName,
						policy_num: policy.policy_num,
						plan_name: policy.plan_name,
						insurance_company_name: policy.insurance_company_name,
						sum_insured: policy.sum_insured !== null && policy.sum_insured !== undefined ? Number(policy.sum_insured) : 0,
						total_premium: policy.total_premium !== null && policy.total_premium !== undefined ? Number(policy.total_premium) : 0,
						start_date: policy.start_date,
						end_date: policy.end_date,
						overdue_days: overdueDays,
						renewal_label: `Overdue by ${overdueDays} ${overdueDays === 1 ? "day" : "days"}`,
						client_phone: client.phone,
					});
				}
			}

			totalSumInsured += Number(policy.sum_insured || 0);
			totalPremium += Number(policy.total_premium || 0);
			totalCommissionAmount += Number(policy.commission_amount || 0);
			totalCommissionReceived += Number(policy.commission_received || 0);

			const docs = extractDocumentEntries(
				policy,
				POLICY_DOCUMENT_FIELDS,
				fileMetaMap,
				{
					source: "policy",
					policy_id: policy.id,
					policy_num: policy.policy_num,
					plan_name: policy.plan_name,
				}
			);
			policyDocuments.push(...docs);

			return {
				...policy,
				policy_type_name: policyTypeName,
				status,
				documents: docs,
				vehicle_details: {
					registration_rto: policy.registration_rto || null,
					vehicle_type: policy.vehicle_type || null,
					engine_number: policy.engine_number || null,
					chassis_number: policy.chassis_number || null,
					vehical_class: policy.vehical_class || null,
					insurance_type: policy.insurance_type || null,
					tp_premium: policy.tp_premium !== null && policy.tp_premium !== undefined ? Number(policy.tp_premium) : null,
					cng_value: policy.cng_value !== null && policy.cng_value !== undefined ? Number(policy.cng_value) : null,
					manufacture_year: policy.manufacture_year || null,
					ncb: policy.ncb !== null && policy.ncb !== undefined ? Number(policy.ncb) : null,
					model_variant: policy.model_variant || null,
				},
				riders: {
					term_rider: {
						amount: Number(policy.term_rider_amount || 0),
						note: policy.term_rider_note || null,
					},
					critical_rider: {
						amount: Number(policy.critical_rider_amount || 0),
						note: policy.critical_rider_note || null,
					},
					accident_rider: {
						amount: Number(policy.accident_rider_amount || 0),
						note: policy.accident_rider_note || null,
					},
					pwb_rider: {
						amount: Number(policy.pwb_rider_amount || 0),
						note: policy.pwb_rider_note || null,
					},
					other_rider: {
						amount: Number(policy.other_rider_amount || 0),
						note: policy.other_rider_note || null,
					},
				},
				commission_details: {
					commission_amount: Number(policy.commission_amount || 0),
					commission_received: Number(policy.commission_received || 0),
					commission_pending: Math.max(
						Number(policy.commission_amount || 0) -
							Number(policy.commission_received || 0),
						0
					),
					commission_date: policy.commission_date || null,
				},
			};
		});

		upcomingRenewalsList.sort((a, b) => a.days_remaining - b.days_remaining);
		overdueRenewalsList.sort((a, b) => a.overdue_days - b.overdue_days);

		const fullName = [client.first_name, client.middle_name, client.last_name]
			.filter((part) => part && String(part).trim() !== "")
			.join(" ");

		res.status(200).json({
			success: true,
			data: {
				...client,
				full_name: fullName,
				overview: {
					personal_information: {
						full_name: fullName,
						first_name: client.first_name,
						middle_name: client.middle_name || null,
						last_name: client.last_name,
						phone: client.phone,
						email: client.email || null,
						gender: client.gender || null,
						height: client.height !== null && client.height !== undefined ? Number(client.height) : null,
						weight: client.weight !== null && client.weight !== undefined ? Number(client.weight) : null,
						dob: client.dob || null,
						age: client.age !== null && client.age !== undefined ? Number(client.age) : null,
						marital_status: client.marital_status || null,
						birth_place: client.birth_place || null,
					},
					professional_information: {
						education: client.education || null,
						business_job_name: client.business_job_name || null,
						type_of_duty: client.type_of_duty || null,
						anual_income: client.anual_income !== null && client.anual_income !== undefined ? Number(client.anual_income) : null,
						pan_no: client.pan_no || null,
						address: client.address || null,
						additional_info: client.additional_info || null,
					},
					uploaded_documents: profileDocuments,
					client_added_on: client.created_at || null,
				},
				policy_summary: {
					total_policies: policies.length,
					active_policies: activePolicies,
					expired_policies: expiredPolicies,
					upcoming_renewals: upcomingRenewalsList.length,
					overdue_renewals: overdueRenewalsList.length,
					due_today: dueTodayCount,
					total_sum_insured: totalSumInsured,
					total_premium: totalPremium,
					total_commission_amount: totalCommissionAmount,
					total_commission_received: totalCommissionReceived,
				},
				renewals: {
					renewal_days: validRenewalDays,
					upcoming_count: upcomingRenewalsList.length,
					overdue_count: overdueRenewalsList.length,
					due_today_count: dueTodayCount,
					upcoming: upcomingRenewalsList,
					overdue: overdueRenewalsList,
				},
				documents: {
					profile_documents: profileDocuments,
					policy_documents: policyDocuments,
					all_documents: [...profileDocuments, ...policyDocuments],
				},
				policies: enrichedPolicies,
			},
		});
	} catch (error) {
		logger.error(`Get client by ID error: ${error.message}`);
		next(error);
	}
};

/**
 * Update client
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware
 */
const updateClient = async (req, res, next) => {
	try {
		// Check if client exists
		const exists = await Client.findById(req.params.id);

		if (!exists) {
			return res.status(404).json({
				success: false,
				message: "Client not found",
			});
		}

		const uploadedFileKeys = Object.keys(req.files);
		const filesToDelete = [];

		for (const fieldname of uploadedFileKeys) {
			const file = req.files[fieldname][0];
			const destination_path = file.path.split(env.uploadsDir)[1];
			req.body[fieldname] = destination_path;

			exists[fieldname] && filesToDelete.push(exists[fieldname]);
		}

		// Update client
		const updatedClient = await Client.update(req.params.id, req.body);

		logger.info(`Client updated: ${req.params.id} by user ${req.user.id}`);

		// Delete old files
		for (const file of filesToDelete) {
			const filePath = path.join(__dirname, "..", env.uploadsDir, file);
			if (fs.existsSync(filePath)) {
				logger.info(`Deleting file: ${filePath}`);
				fs.unlinkSync(filePath);
				logger.info(`File deleted: ${filePath}`);
			}
		}

		res.status(200).json({
			success: true,
			message: "Client updated successfully",
			data: updatedClient,
		});
	} catch (error) {
		logger.error(`Update client error: ${error.message}`);
		next(error);
	}
};

/**
 * Delete client
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware
 */
const deleteClient = async (req, res, next) => {
	try {
		const result = await Client.delete(req.params.id, req.user.id);

		if (!result) {
			return res.status(404).json({
				success: false,
				message: "Client not found",
			});
		}

		logger.info(`Client deleted: ${req.params.id} by user ${req.user.id}`);

		res.status(200).json({
			success: true,
			message: "Client deleted successfully",
		});
	} catch (error) {
		logger.error(`Delete client error: ${error.message}`);
		next(error);
	}
};

/**
 * Get clients by policy type
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware
 */
const getClientsByPolicyType = async (req, res, next) => {
	try {
		const { type } = req.params;

		// Validate policy type
		if (!["vehicle", "health", "life"].includes(type)) {
			return res.status(400).json({
				success: false,
				message: "Invalid policy type. Must be vehicle, health, or life",
			});
		}

		const clients = await Client.findByPolicyType(req.user.id, type);

		res.status(200).json({
			success: true,
			count: clients.length,
			data: clients,
		});
	} catch (error) {
		logger.error(`Get clients by policy type error: ${error.message}`);
		next(error);
	}
};

/**
 * Get clients with upcoming premium due dates
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware
 */
const getClientsPremiumDue = async (req, res, next) => {
	try {
		const within = parseInt(req.query.within) || 7;

		const clients = await Client.findWithUpcomingPremiums(req.user.id, within);

		res.status(200).json({
			success: true,
			count: clients.length,
			data: clients,
		});
	} catch (error) {
		logger.error(`Get clients premium due error: ${error.message}`);
		next(error);
	}
};

/**
 * Add document to client
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware
 */
const addClientDocument = async (req, res, next) => {
	try {
		const { id } = req.params; // Client ID

		// Check if client exists and belongs to user
		const client = await Client.findById(id, req.user.id);
		if (!client) {
			return res.status(404).json({
				success: false,
				message: "Client not found",
			});
		}

		// Add document to client
		const documentData = {
			...req.body,
			client_id: id,
		};

		const document = await Client.addDocument(id, documentData);

		logger.info(`Document added to client: ${id} by user ${req.user.id}`);

		res.status(201).json({
			success: true,
			message: "Document added successfully",
			data: document,
		});
	} catch (error) {
		logger.error(`Add document error: ${error.message}`);
		next(error);
	}
};

/**
 * Delete client document
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware
 */
const deleteClientDocument = async (req, res, next) => {
	try {
		const { clientId, documentId } = req.params;

		// Check if client exists and belongs to user
		const client = await Client.findById(clientId, req.user.id);
		if (!client) {
			return res.status(404).json({
				success: false,
				message: "Client not found",
			});
		}

		// Delete document
		const deleted = await Client.deleteDocument(documentId, clientId);

		if (!deleted) {
			return res.status(404).json({
				success: false,
				message: "Document not found",
			});
		}

		logger.info(
			`Document deleted: ${documentId} from client ${clientId} by user ${req.user.id}`
		);

		res.status(200).json({
			success: true,
			message: "Document deleted successfully",
		});
	} catch (error) {
		logger.error(`Delete document error: ${error.message}`);
		next(error);
	}
};

/**
 * Get client documents
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware
 */
const getClientDocuments = async (req, res, next) => {
	try {
		const { id } = req.params; // Client ID

		// Check if client exists and belongs to user
		const client = await Client.findById(id, req.user.id);
		if (!client) {
			return res.status(404).json({
				success: false,
				message: "Client not found",
			});
		}

		// Get client documents
		const documents = await Client.getDocuments(id);

		res.status(200).json({
			success: true,
			count: documents.length,
			data: documents,
		});
	} catch (error) {
		logger.error(`Get client documents error: ${error.message}`);
		next(error);
	}
};

/**
 * Create multiple clients at once
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const createBulkClients = async (req, res) => {
	try {
		const { clients } = req.body;
		const createdClients = [];
		const errors = [];

		// Process each client
		for (const clientData of clients) {
			try {
				// Add user_id to client data
				const fullClientData = {
					...clientData,
					user_id: req.user.id,
				};

				// Create client
				const client = await Client.create(fullClientData);
				createdClients.push(client);
			} catch (error) {
				errors.push({
					data: clientData,
					error: error.message,
				});
			}
		}

		// Return results
		res.json({
			success: true,
			created: createdClients.length,
			failed: errors.length,
			clients: createdClients,
			errors: errors,
		});
	} catch (error) {
		console.error("Bulk client creation error:", error);
		res.status(500).json({ error: "Internal server error" });
	}
};

/**
 * Import clients from CSV file
 * @param {Object} req - Express request object with CSV file
 * @param {Object} res - Express response object
 */
const importClientsFromCsv = async (req, res) => {
	try {
		if (!req.file) {
			return res.status(400).json({ error: "No CSV file uploaded" });
		}

		console.log("File received:", req.file.path);
		const records = [];
		const errors = [];
		const duplicates = [];

		// Read file content
		const rows = await parseInputFile(req.file.path);

		console.log("Total rows:", rows.length);

		for (const record of rows) {
			console.log("Processing record:", JSON.stringify(record, null, 2));

			try {
				// Check for duplicate client
				const existingClient = await Client.exists({
					where: { email: record.email },
				});
				if (existingClient) {
					console.log("Duplicate email found:", record.email);
					duplicates.push({
						data: record,
						existingClient: {
							id: existingClient.id,
							email: existingClient.email,
							phone: existingClient.phone,
						},
					});
					continue; // Skip this record
				}

				const phoneExists = await Client.exists({
					where: { phone: record.phone },
				});
				if (phoneExists) {
					console.log("Duplicate phone found:", record.phone);
					duplicates.push({
						data: record
					});
					continue; // Skip this record
				}

				// validate phone and email using regex
				const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
				const phoneRegex = /^\d{10}$/;

				if (record.email && !emailRegex.test(record.email)) {
					console.log("Invalid email:", {
						email: record.email,
						phone: record.phone,
					});
					errors.push({
						data: record,
						error: "Invalid email",
					});
					continue; // Skip this record
				}


				if (!phoneRegex.test(record.phone)) {
					console.log("Invalid phone:", {
						email: record.email,
						phone: record.phone,
					});
					errors.push({
						data: record,
						error: "Invalid phone",
					});
					continue; // Skip this record
				}

				// Transform CSV data to match client model
				const clientData = {
					user_id: req.user.id,
					first_name: cleanValue(record.first_name),
					middle_name: cleanValue(record.middle_name || null),
					last_name: cleanValue(record.last_name),
					gender: cleanValue(record.gender),
					dob: cleanValue(record.dob),
					age: cleanValue(record.age),
					height: cleanValue(record.height),
					weight: cleanValue(record.weight),
					education: cleanValue(record.education),
					birth_place: cleanValue(record.birth_place),
					business_job_name: cleanValue(record.business_job_name),
					type_of_duty: cleanValue(record.type_of_duty),
					anual_income: cleanValue(record.anual_income) || 0,
					pan_no: cleanValue(record.pan_no),
					marital_status: cleanValue(record.marital_status),
					phone: cleanValue(record.phone),
					email: cleanValue(record.email),
					address: cleanValue(record.address),
					additional_info: cleanValue(record.additional_info || null),
					adhar_card: cleanValue(record.adhar_card),
					pan_card: cleanValue(record.pan_card),
					driving_licence: cleanValue(record.driving_licence),
					mediclaim: cleanValue(record.mediclaim),
					rc_book: cleanValue(record.rc_book),
					other_file: cleanValue(record.other_file),
				};


				console.log(
					"Creating client with data:",
					JSON.stringify(clientData, null, 2)
				);
				// Create client
				const client = await Client.create(clientData);
				console.log("Client created successfully:", client.id);
				records.push(client);
			} catch (error) {
				console.error("Error creating client:", error);
				errors.push({
					data: record,
					error: error.message,
				});
			}
		}

		// Clean up the temporary file
		fs.unlinkSync(req.file.path);
		console.log("Temporary file cleaned up");

		// Send final response
		const response = {
			success: true,
			created: records.length,
			failed: errors.length,
			skipped: duplicates.length,
			clients: records,
			errors: errors,
			duplicates: duplicates,
		};

		res.json(response);
	} catch (error) {
		console.error("CSV import error:", error);
		// Clean up the temporary file if it exists
		if (req.file && req.file.path) {
			try {
				fs.unlinkSync(req.file.path);
				console.log("Temporary file cleaned up after error");
			} catch (e) {
				console.error("Error deleting temporary file:", e);
			}
		}
		res.status(500).json({ error: "Internal server error" });
	}
};

const getClientsByBirthday = async (req, res) => {
	const userId = req.user.id;

	const d = await Client.getBirthdayClientsOfTheUser(userId);
	res.json({
		data: d,
	});
};

module.exports = {
	createClient,
	uploadClientDocument,
	getAllClients,
	getClientById,
	updateClient,
	deleteClient,
	getClientsByPolicyType,
	getClientsPremiumDue,
	addClientDocument,
	deleteClientDocument,
	getClientDocuments,
	createBulkClients,
	importClientsFromCsv,
	getClientsByBirthday,
};
