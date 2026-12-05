const { body, validationResult, param, query } = require('express-validator');

/**
 * Validate request and return errors if any
 */
const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array().map(error => ({
        field: error.path,
        message: error.msg
      }))
    });
  }
  next();
};


// User validation rules
const userValidationRules = {
  register: [
    body('name').notEmpty().withMessage('Name is required'),
    body('email').isEmail().withMessage('Valid email is required'),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters long'),
    body('phone').optional().isMobilePhone().withMessage('Valid phone number is required')
  ],
  login: [
    body('email').isEmail().withMessage('Valid email is required'),
    body('password').notEmpty().withMessage('Password is required')
  ]
};

// Client validation rules
const clientValidationRules = {
  create: [
    body('first_name').notEmpty().withMessage('First name is required'),
    body('last_name').notEmpty().withMessage('Last name is required'),
    body('gender').optional({ nullable: true }).isIn(['male', 'female', 'other']).withMessage('Gender must be male, female, or other'),
    body('dob').optional({ nullable: true }).isDate().withMessage('Date of birth must be a valid date'),
    body('age').optional({ nullable: true }).isInt({ min: 0, max: 120 }).withMessage('Age must be between 0 and 120'),
    body('height').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('Height must be a positive number'),
    body('weight').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('Weight must be a positive number'),
    body('education').optional({ nullable: true }).isString().withMessage('Education must be a string'),
    body('birth_place').optional({ nullable: true }).isString().withMessage('Birth place must be a string'),
    body('business_job_name').optional({ nullable: true }).isString().withMessage('Business/job name must be a string'),
    body('type_of_duty').optional({ nullable: true }).isString().withMessage('Type of duty must be a string'),
    body('anual_income').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('Annual income must be a positive number'),
    body('pan_no').optional({ nullable: true }).isString().withMessage('PAN number must be a string'),
    body('marital_status').optional({ nullable: true }).isIn(['single', 'married', 'divorced', 'widowed']).withMessage('Invalid marital status'),
    body('phone').notEmpty().withMessage('Phone is required'),
    body('email').optional({ nullable: true }).isEmail().withMessage('Valid email is required'),
    body('address').optional({ nullable: true }).isString().withMessage('Address must be a string'),
    body('additional_info').optional({ nullable: true }).isString().withMessage('Additional info must be a string'),
    body('adhar_card').optional({ nullable: true }).isString().withMessage('Adhar card path must be a string'),
    body('pan_card').optional({ nullable: true }).isString().withMessage('PAN card path must be a string'),
    body('driving_licence').optional({ nullable: true }).isString().withMessage('Driving licence path must be a string'),
    body('mediclaim').optional({ nullable: true }).isString().withMessage('Mediclaim path must be a string'),
    body('rc_book').optional({ nullable: true }).isString().withMessage('RC book path must be a string'),
    body('other_file').optional({ nullable: true }).isString().withMessage('Other file path must be a string')
  ],
  update: [
    param('id').isUUID().withMessage('Valid client ID is required'),
    body('first_name').optional().notEmpty().withMessage('First name cannot be empty'),
    body('last_name').optional().notEmpty().withMessage('Last name cannot be empty'),
    body('gender').optional().isIn(['male', 'female', 'other']).withMessage('Gender must be male, female, or other'),
    body('dob').optional().isDate().withMessage('Date of birth must be a valid date'),
    body('age').optional().isInt({ min: 0, max: 120 }).withMessage('Age must be between 0 and 120'),
    body('height').optional().isFloat({ min: 0 }).withMessage('Height must be a positive number'),
    body('weight').optional().isFloat({ min: 0 }).withMessage('Weight must be a positive number'),
    body('education').optional().isString().withMessage('Education must be a string'),
    body('birth_place').optional().isString().withMessage('Birth place must be a string'),
    body('business_job_name').optional().isString().withMessage('Business/job name must be a string'),
    body('type_of_duty').optional().isString().withMessage('Type of duty must be a string'),
    body('anual_income').optional().isFloat({ min: 0 }).withMessage('Annual income must be a positive number'),
    body('pan_no').optional().isString().withMessage('PAN number must be a string'),
    body('marital_status').optional().isIn(['single', 'married', 'divorced', 'widowed']).withMessage('Invalid marital status'),
    body('phone').optional().notEmpty().withMessage('Phone cannot be empty'),
    body('email').optional().isEmail().withMessage('Valid email is required'),
    body('address').optional().isString().withMessage('Address must be a string'),
    body('additional_info').optional().isString().withMessage('Additional info must be a string')
  ],
  getOne: [
    param('id').isUUID().withMessage('Valid client ID is required')
  ],
  delete: [
    param('id').isUUID().withMessage('Valid client ID is required')
  ],
  search: [
    query('search').optional().isString(),
    query('status').optional().isIn(['active', 'inactive']).withMessage('Status must be active or inactive')
  ],
  addDocument: [
    param('id').isUUID().withMessage('Valid client ID is required'),
    body('document_type').notEmpty().withMessage('Document type is required')
      .isIn(['adhar card', 'pan card', 'driving license', 'mediclaim', 'rc book', 'other']).withMessage('Document type must be one of: adhar card, pan card, driving license, medi claim'),
    body('document_name').optional().isString().withMessage('Document name must be a string'),
    body('document_url').notEmpty().withMessage('Document URL is required')
  ],
  deleteDocument: [
    param('clientId').isUUID().withMessage('Valid client ID is required'),
    param('documentId').isUUID().withMessage('Valid document ID is required')
  ],
  uploadDocument: [
    param('id').isUUID().withMessage('Valid client ID is required'),
    body('document_type').notEmpty().withMessage('Document type is required')
      .isIn(['adhar card', 'pan card', 'driving license', 'mediclaim', 'rc book', 'other']).withMessage('Document type must be one of: adhar card, pan card, driving license, medi claim'),
    body('document_name').optional().isString().withMessage('Document name must be a string')
  ]
};

const policyValidationRules = {
  create: [
    body('client_id').isUUID().withMessage('Valid client ID is required'),
    body('policy_type_id').isInt({ min: 1 }).withMessage('Valid policy type ID is required'),
    body('policy_num').optional({ nullable: true }).isInt().withMessage('Policy number must be an integer'),
    body('start_date').optional({ nullable: true }).isDate().withMessage('Start date must be a valid date'),
    body('end_date').optional({ nullable: true }).isDate().withMessage('End date must be a valid date'),
    body('term_year').optional({ nullable: true }).isInt({ min: 0 }).withMessage('Term year must be a non-negative integer'),
    body('gst_percent').optional({ nullable: true }).isInt({ min: 0 }).withMessage('GST percent must be a non-negative integer'),
    body('gst_2nd_year_percent').optional({ nullable: true }).isInt({ min: 0 }).withMessage('Second year GST percent must be a non-negative integer'),
    body('gst_3rd_year_percent').optional({ nullable: true }).isInt({ min: 0 }).withMessage('Third year GST percent must be a non-negative integer'),
    body('manufacture_year').optional({ nullable: true }).isInt({ min: 0 }).withMessage('Manufacture year must be a non-negative integer'),
    body('sum_insured').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('Sum insured must be a non-negative number'),
    body('premium_pay_term').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('Premium pay term must be a non-negative number'),
    body('net_primium').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('Net premium must be a non-negative number'),
    body('total_premium').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('Total premium must be a non-negative number'),
    body('term_rider_amount').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('Term rider amount must be a non-negative number'),
    body('critical_rider_amount').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('Critical rider amount must be a non-negative number'),
    body('accident_rider_amount').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('Accident rider amount must be a non-negative number'),
    body('pwb_rider_amount').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('PWB rider amount must be a non-negative number'),
    body('other_rider_amount').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('Other rider amount must be a non-negative number'),
    body('tp_premium').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('TP premium must be a non-negative number'),
    body('gst_amount').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('GST amount must be a non-negative number'),
    body('cng_value').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('CNG value must be a non-negative number'),
    body('ncb').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('NCB must be a non-negative number'),
    body('commission_amount').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('Commission amount must be a non-negative number'),
    body('commission_received').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('Commission received must be a non-negative number'),
    body('commission_date').optional({ nullable: true }).isDate().withMessage('Commission date must be a valid date'),
    ...[
      'insured_name',
      'plan_name',
      'payment_mode',
      'insurance_company_name',
      'policy_type',
      'refer_name',
      'note',
      'term_rider_note',
      'critical_rider_note',
      'accident_rider_note',
      'pwb_rider_note',
      'other_rider_note',
      'registration_rto',
      'vehicle_type',
      'engine_number',
      'chassis_number',
      'vehical_class',
      'insurance_type',
      'model_variant',
      'policy_doc_path',
      'adhar_card',
      'pan_card',
      'driving_licence',
      'mediclaim',
      'rc_book',
      'other_file'
    ].map((field) =>
      body(field).optional({ nullable: true }).isString().withMessage(`${field} must be a string`)
    )
  ]
};

// Insurance validation rules
const insuranceValidationRules = {
  create: [
    body('client_id').isUUID().withMessage('Valid client ID is required'),
    body('policy_type_id').isUUID().withMessage('Valid policy type ID is required'),
    body('policy_number').notEmpty().withMessage('Policy number is required'),
    body('start_date').isDate().withMessage('Valid start date is required'),
    body('end_date').isDate().withMessage('Valid end date is required'),
    body('premium_amount').isFloat({ min: 0 }).withMessage('Premium amount must be a positive number'),
    body('premium_due_date').isDate().withMessage('Valid premium due date is required')
  ],
  update: [
    param('id').isUUID().withMessage('Valid insurance ID is required'),
    body('client_id').optional().isUUID().withMessage('Valid client ID is required'),
    body('policy_type_id').optional().isUUID().withMessage('Valid policy type ID is required'),
    body('policy_number').optional().notEmpty().withMessage('Policy number cannot be empty'),
    body('start_date').optional().isDate().withMessage('Valid start date is required'),
    body('end_date').optional().isDate().withMessage('Valid end date is required'),
    body('premium_amount').optional().isFloat({ min: 0 }).withMessage('Premium amount must be a positive number'),
    body('premium_due_date').optional().isDate().withMessage('Valid premium due date is required'),
    body('is_active').optional().isBoolean().withMessage('is_active must be a boolean')
  ],
  getOne: [
    param('id').isUUID().withMessage('Valid insurance ID is required')
  ],
  delete: [
    param('id').isUUID().withMessage('Valid insurance ID is required')
  ]
};

// Notification validation rules
const notificationValidationRules = {
  sendWhatsApp: [
    body('client_id').isUUID().withMessage('Valid client ID is required'),
    body('message').notEmpty().withMessage('Message is required')
  ]
};

const updateProfileValidator = [
	body("name")
		.optional()
		.isString()
		.withMessage("Name must be a string")
		.isLength({ max: 100 })
		.withMessage("Name must be at most 100 characters")
		.trim()
		.escape(),

	body("email")
		.optional()
		.isEmail()
		.withMessage("Invalid email")
		.normalizeEmail(),

	body("phone")
		.optional()
		.isMobilePhone("any")
		.withMessage("Invalid phone number")
		.trim(),

	body("company_name")
		.optional()
		.isString()
		.withMessage("Company name must be a string")
		.isLength({ max: 100 })
		.withMessage("Company name must be at most 100 characters")
		.trim()
		.escape(),
];

module.exports = {
	validate,
	userValidationRules,
	clientValidationRules,
	policyValidationRules,
	insuranceValidationRules,
	notificationValidationRules,
	updateProfileValidator,
};