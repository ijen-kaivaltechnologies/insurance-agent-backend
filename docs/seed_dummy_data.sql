-- Dummy seed data for all tables (users, policy_types, clients, policies, file_uploaded)
-- Covers both CURRENT MONTH (including today / due today / expiring soon) and LAST MONTH.
-- Safe to re-run (idempotent).
-- Demo login: email = 'vk.associates@example.com', password = 'secret123'

BEGIN;

-- 1. Users (Auth & User module)
INSERT INTO public.users (id, name, email, password, phone, company_name, created_at, updated_at)
VALUES (
    '11111111-1111-4111-8111-111111111111',
    'VK Associates',
    'vk.associates@example.com',
    '$2a$10$zJYgWMqGpkvfsp63GF8zTegq0rq.uc4W7AZGb2Md32xRdkHs43HUy',
    '9876500001',
    'VK Associates',
    date_trunc('month', CURRENT_DATE) - INTERVAL '2 months',
    CURRENT_TIMESTAMP
)
ON CONFLICT (id) DO NOTHING;

-- 2. Policy Types (1: Life, 2: Health, 3: Motor, 4: Other)
INSERT INTO public.policy_types (id, name, description)
VALUES
    (1, 'Life Insurance', 'Term, endowment, and whole-life insurance plans'),
    (2, 'Health Insurance', 'Mediclaim, family floater, and critical illness plans'),
    (3, 'Motor Insurance', 'Two-wheeler and four-wheeler vehicle insurance'),
    (4, 'Other Insurance', 'Travel, fire, property, and miscellaneous policies')
ON CONFLICT (id) DO NOTHING;

SELECT setval(
    'public.policy_types_id_seq',
    COALESCE((SELECT MAX(id) FROM public.policy_types), 1),
    true
);

-- 3. Clients (3 in current month, 3 in last month; c1 has birthday today for /api/clients/birthdays)
INSERT INTO public.clients (
    id, user_id, first_name, middle_name, last_name, gender, dob, age,
    height, weight, education, birth_place, business_job_name, type_of_duty,
    anual_income, pan_no, marital_status, phone, email, address, additional_info,
    adhar_card, pan_card, driving_licence, mediclaim, rc_book, other_file,
    created_at, updated_at
)
VALUES
    -- Current Month Clients
    (
        '22222222-2222-4222-8222-222222222201',
        '11111111-1111-4111-8111-111111111111',
        'Rahul', 'K', 'Sharma', 'male', CURRENT_DATE, 35,
        175.50, 72.00, 'MBA', 'Indore', 'Sharma Traders', 'Business',
        1300000.00, 'ABCDE1234F', 'married', '9876543210', 'rahul.sharma@example.com',
        '123 MG Road, Indore, MP - 452001', 'Birthday today; interested in Life & Health',
        'uploads/demo/rahul_adhar.pdf', 'uploads/demo/rahul_pan.pdf', NULL, NULL, NULL, NULL,
        date_trunc('month', CURRENT_DATE) + INTERVAL '1 day',
        date_trunc('month', CURRENT_DATE) + INTERVAL '1 day'
    ),
    (
        '22222222-2222-4222-8222-222222222202',
        '11111111-1111-4111-8111-111111111111',
        'Priya', 'S', 'Patel', 'female', '1994-07-14', 32,
        162.00, 56.50, 'B.Tech', 'Ahmedabad', 'Tech Solutions Pvt Ltd', 'Desk Job',
        950000.00, 'FGHIJ5678K', 'single', '9876543211', 'priya.patel@example.com',
        '45 CG Road, Ahmedabad, GJ - 380009', 'Annual payment preference',
        'uploads/demo/priya_adhar.pdf', 'uploads/demo/priya_pan.pdf', NULL, 'uploads/demo/priya_mediclaim.pdf', NULL, NULL,
        date_trunc('month', CURRENT_DATE) + INTERVAL '3 days',
        date_trunc('month', CURRENT_DATE) + INTERVAL '3 days'
    ),
    (
        '22222222-2222-4222-8222-222222222203',
        '11111111-1111-4111-8111-111111111111',
        'Amit', 'R', 'Verma', 'male', '1988-03-22', 38,
        178.00, 78.00, 'B.Com', 'Mumbai', 'Verma Logistics', 'Business',
        1800000.00, 'KLMNO9012P', 'married', '9876543212', 'amit.verma@example.com',
        '78 Link Road, Mumbai, MH - 400053', 'Fleet motor policies client',
        NULL, 'uploads/demo/amit_pan.pdf', 'uploads/demo/amit_dl.pdf', NULL, 'uploads/demo/amit_rc.pdf', NULL,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),
    -- Last Month Clients
    (
        '22222222-2222-4222-8222-222222222204',
        '11111111-1111-4111-8111-111111111111',
        'Sneha', 'M', 'Desai', 'female', '1991-09-10', 35,
        160.00, 55.00, 'CA', 'Pune', 'Desai & Co', 'Desk Job',
        1500000.00, 'PQRST3456U', 'married', '9876543213', 'sneha.desai@example.com',
        '12 FC Road, Pune, MH - 411004', 'Family floater health policy',
        NULL, NULL, NULL, NULL, NULL, NULL,
        date_trunc('month', CURRENT_DATE) - INTERVAL '20 days',
        date_trunc('month', CURRENT_DATE) - INTERVAL '20 days'
    ),
    (
        '22222222-2222-4222-8222-222222222205',
        '11111111-1111-4111-8111-111111111111',
        'Vikram', 'N', 'Joshi', 'male', '1985-12-05', 41,
        172.00, 74.50, 'M.Com', 'Surat', 'Joshi Textiles', 'Business',
        2200000.00, 'UVWXY7890Z', 'married', '9876543214', 'vikram.joshi@example.com',
        '90 Ring Road, Surat, GJ - 395002', 'High sum assured term plan',
        NULL, NULL, NULL, NULL, NULL, NULL,
        date_trunc('month', CURRENT_DATE) - INTERVAL '14 days',
        date_trunc('month', CURRENT_DATE) - INTERVAL '14 days'
    ),
    (
        '22222222-2222-4222-8222-222222222206',
        '11111111-1111-4111-8111-111111111111',
        'Neha', 'A', 'Kulkarni', 'female', '1996-04-18', 30,
        164.00, 58.00, 'BBA', 'Nagpur', 'Kulkarni Studio', 'Business',
        850000.00, 'LMNOP1122Q', 'single', '9876543215', 'neha.kulkarni@example.com',
        '21 Civil Lines, Nagpur, MH - 440001', 'Travel & commercial cover',
        NULL, NULL, NULL, NULL, NULL, 'uploads/demo/neha_other.pdf',
        date_trunc('month', CURRENT_DATE) - INTERVAL '7 days',
        date_trunc('month', CURRENT_DATE) - INTERVAL '7 days'
    )
ON CONFLICT (id) DO NOTHING;

-- 4. Policies (4 in Current Month, 4 in Last Month; covers all 4 policy_types, today collected, due today, expiring soon, expired, and commissions)
WITH seed_policies AS (
    SELECT * FROM (VALUES
        -- === CURRENT MONTH ===
        -- (1) Life Insurance: issued TODAY -> contributes to today_collected & current month commissions
        (
            '22222222-2222-4222-8222-222222222201', '11111111-1111-4111-8111-111111111111', 1,
            'Rahul Sharma', 2500000::numeric, 10010001,
            CURRENT_DATE, (CURRENT_DATE + INTERVAL '1 year')::date, 1, 1::numeric,
            'Jeevan Anand Plus', 'Annual', 'LIC India', 'Life',
            150000::numeric, 18, 9, 9, 177000::numeric, 'uploads/demo/policy_10010001.pdf',
            'Direct', 'Issued today - Life cover',
            NULL, NULL, NULL, NULL, NULL, NULL, NULL::numeric, 27000::numeric, NULL::numeric, NULL::int, NULL::numeric, NULL,
            'uploads/demo/rahul_adhar.pdf', 'uploads/demo/rahul_pan.pdf', NULL, NULL, NULL, NULL,
            1000::numeric, 'Term rider', 500::numeric, 'Critical rider', 300::numeric, 'Accident rider', 0::numeric, NULL, 0::numeric, NULL,
            NULL,
            25000::numeric, 25000::numeric, CURRENT_DATE,
            CURRENT_TIMESTAMP::timestamp
        ),
        -- (2) Health Insurance: current month, DUE TODAY (end_date = CURRENT_DATE) -> populates due_today & total_renewals
        (
            '22222222-2222-4222-8222-222222222202', '11111111-1111-4111-8111-111111111111', 2,
            'Priya Patel', 1000000::numeric, 10010002,
            date_trunc('month', CURRENT_DATE)::date, CURRENT_DATE, 1, 1::numeric,
            'Optima Restore Family', 'Annual', 'HDFC ERGO', 'Health',
            45000::numeric, 18, 18, 18, 53100::numeric, 'uploads/demo/policy_10010002.pdf',
            'Website', 'Due today for renewal',
            NULL, NULL, NULL, NULL, NULL, NULL, NULL::numeric, 8100::numeric, NULL::numeric, NULL::int, NULL::numeric, NULL,
            'uploads/demo/priya_adhar.pdf', 'uploads/demo/priya_pan.pdf', NULL, 'uploads/demo/priya_mediclaim.pdf', NULL, NULL,
            0::numeric, NULL, 1200::numeric, 'Critical illness top-up', 0::numeric, NULL, 0::numeric, NULL, 0::numeric, NULL,
            NULL,
            12000::numeric, 9000::numeric, date_trunc('month', CURRENT_DATE)::date + 1,
            date_trunc('month', CURRENT_DATE) + INTERVAL '1 day'
        ),
        -- (3) Motor Insurance: current month, expiring in 15 days -> populates /api/policies/expiring & total_renewals
        (
            '22222222-2222-4222-8222-222222222203', '11111111-1111-4111-8111-111111111111', 3,
            'Amit Verma', 850000::numeric, 10010003,
            (date_trunc('month', CURRENT_DATE) + INTERVAL '2 days')::date, (CURRENT_DATE + INTERVAL '15 days')::date, 1, 1::numeric,
            'Motor Comprehensive Shield', 'Annual', 'ICICI Lombard', 'Motor',
            32000::numeric, 18, 18, 18, 37760::numeric, 'uploads/demo/policy_10010003.pdf',
            'Dealer Referral', 'Expiring in 15 days',
            'MH02', 'Four Wheeler', 'ENG20260003', 'CHS20260003', 'Private Car', 'Comprehensive', 5400::numeric, 5760::numeric, 0::numeric, 2024, 25::numeric, 'Creta SX(O)',
            NULL, 'uploads/demo/amit_pan.pdf', 'uploads/demo/amit_dl.pdf', NULL, 'uploads/demo/amit_rc.pdf', NULL,
            0::numeric, NULL, 0::numeric, NULL, 500::numeric, 'PA Owner Driver', 0::numeric, NULL, 0::numeric, NULL,
            NULL,
            8000::numeric, 8000::numeric, (date_trunc('month', CURRENT_DATE) + INTERVAL '2 days')::date,
            date_trunc('month', CURRENT_DATE) + INTERVAL '2 days'
        ),
        -- (4) Other Insurance: current month, active next year
        (
            '22222222-2222-4222-8222-222222222204', '11111111-1111-4111-8111-111111111111', 4,
            'Sneha Desai', 1500000::numeric, 10010004,
            (date_trunc('month', CURRENT_DATE) + INTERVAL '3 days')::date, (CURRENT_DATE + INTERVAL '180 days')::date, 1, 1::numeric,
            'Home & Office Protect', 'Annual', 'Bajaj Allianz', 'Other',
            60000::numeric, 18, 18, 18, 70800::numeric, 'uploads/demo/policy_10010004.pdf',
            'Partner', 'Commercial property cover',
            NULL, NULL, NULL, NULL, NULL, NULL, NULL::numeric, 10800::numeric, NULL::numeric, NULL::int, NULL::numeric, NULL,
            NULL, NULL, NULL, NULL, NULL, 'uploads/demo/policy_other_4.pdf',
            0::numeric, NULL, 0::numeric, NULL, 0::numeric, NULL, 0::numeric, NULL, 1000::numeric, 'Burglary add-on',
            'Office Fire & Burglary',
            10000::numeric, 10000::numeric, (date_trunc('month', CURRENT_DATE) + INTERVAL '3 days')::date,
            date_trunc('month', CURRENT_DATE) + INTERVAL '3 days'
        ),

        -- === LAST MONTH ===
        -- (5) Life Insurance: last month, active
        (
            '22222222-2222-4222-8222-222222222205', '11111111-1111-4111-8111-111111111111', 1,
            'Vikram Joshi', 5000000::numeric, 10009001,
            (date_trunc('month', CURRENT_DATE) - INTERVAL '25 days')::date, (CURRENT_DATE + INTERVAL '330 days')::date, 10, 10::numeric,
            'Tech Term Protect', 'Annual', 'LIC India', 'Life',
            95000::numeric, 18, 9, 9, 112100::numeric, 'uploads/demo/policy_10009001.pdf',
            'Direct', 'Last month life policy',
            NULL, NULL, NULL, NULL, NULL, NULL, NULL::numeric, 17100::numeric, NULL::numeric, NULL::int, NULL::numeric, NULL,
            NULL, NULL, NULL, NULL, NULL, NULL,
            1500::numeric, 'Accidental death rider', 0::numeric, NULL, 0::numeric, NULL, 500::numeric, 'Waiver of premium', 0::numeric, NULL,
            NULL,
            20000::numeric, 20000::numeric, (date_trunc('month', CURRENT_DATE) - INTERVAL '25 days')::date,
            date_trunc('month', CURRENT_DATE) - INTERVAL '25 days'
        ),
        -- (6) Health Insurance: last month, EXPIRED 5 days ago -> tests status = 'Expired'
        (
            '22222222-2222-4222-8222-222222222204', '11111111-1111-4111-8111-111111111111', 2,
            'Sneha Desai', 750000::numeric, 10009002,
            (date_trunc('month', CURRENT_DATE) - INTERVAL '20 days')::date, (date_trunc('month', CURRENT_DATE) - INTERVAL '5 days')::date, 1, 1::numeric,
            'Star Comprehensive', 'Annual', 'Star Health', 'Health',
            28000::numeric, 18, 18, 18, 33040::numeric, 'uploads/demo/policy_10009002.pdf',
            'Direct', 'Expired short-term health cover',
            NULL, NULL, NULL, NULL, NULL, NULL, NULL::numeric, 5040::numeric, NULL::numeric, NULL::int, NULL::numeric, NULL,
            NULL, NULL, NULL, NULL, NULL, NULL,
            0::numeric, NULL, 800::numeric, 'Hospital cash', 0::numeric, NULL, 0::numeric, NULL, 0::numeric, NULL,
            NULL,
            7000::numeric, 7000::numeric, (date_trunc('month', CURRENT_DATE) - INTERVAL '20 days')::date,
            date_trunc('month', CURRENT_DATE) - INTERVAL '20 days'
        ),
        -- (7) Motor Insurance: last month, expiring in 10 days
        (
            '22222222-2222-4222-8222-222222222201', '11111111-1111-4111-8111-111111111111', 3,
            'Rahul Sharma', 600000::numeric, 10009003,
            (date_trunc('month', CURRENT_DATE) - INTERVAL '14 days')::date, (CURRENT_DATE + INTERVAL '10 days')::date, 1, 1::numeric,
            'Zero Dep Motor Plan', 'Annual', 'Tata AIG', 'Motor',
            22000::numeric, 18, 18, 18, 25960::numeric, 'uploads/demo/policy_10009003.pdf',
            'Referral', 'Last month motor policy',
            'MP09', 'Four Wheeler', 'ENG20250003', 'CHS20250003', 'Private Car', 'Zero Depreciation', 3416::numeric, 3960::numeric, 0::numeric, 2023, 20::numeric, 'Baleno Alpha',
            NULL, NULL, NULL, NULL, NULL, NULL,
            0::numeric, NULL, 0::numeric, NULL, 0::numeric, NULL, 0::numeric, NULL, 0::numeric, NULL,
            NULL,
            6500::numeric, 5000::numeric, (date_trunc('month', CURRENT_DATE) - INTERVAL '14 days')::date,
            date_trunc('month', CURRENT_DATE) - INTERVAL '14 days'
        ),
        -- (8) Other Insurance: last month, active
        (
            '22222222-2222-4222-8222-222222222206', '11111111-1111-4111-8111-111111111111', 4,
            'Neha Kulkarni', 500000::numeric, 10009004,
            (date_trunc('month', CURRENT_DATE) - INTERVAL '7 days')::date, (CURRENT_DATE + INTERVAL '90 days')::date, 1, 1::numeric,
            'Global Travel Assure', 'One-Time', 'New India Assurance', 'Other',
            18000::numeric, 18, 18, 18, 21240::numeric, 'uploads/demo/policy_10009004.pdf',
            'Walk-in', 'Last month travel policy',
            NULL, NULL, NULL, NULL, NULL, NULL, NULL::numeric, 3240::numeric, NULL::numeric, NULL::int, NULL::numeric, NULL,
            NULL, NULL, NULL, NULL, NULL, 'uploads/demo/neha_other.pdf',
            0::numeric, NULL, 0::numeric, NULL, 0::numeric, NULL, 0::numeric, NULL, 0::numeric, NULL,
            'International Travel',
            4500::numeric, 4500::numeric, (date_trunc('month', CURRENT_DATE) - INTERVAL '7 days')::date,
            date_trunc('month', CURRENT_DATE) - INTERVAL '7 days'
        )
    ) AS t(
        client_id, user_id, policy_type_id, insured_name, sum_insured, policy_num,
        start_date, end_date, term_year, premium_pay_term, plan_name, payment_mode,
        insurance_company_name, policy_type, net_primium, gst_percent,
        gst_2nd_year_percent, gst_3rd_year_percent, total_premium, policy_doc_path,
        refer_name, note, registration_rto, vehicle_type, engine_number,
        chassis_number, vehical_class, insurance_type, tp_premium, gst_amount,
        cng_value, manufacture_year, ncb, model_variant, adhar_card, pan_card,
        driving_licence, mediclaim, rc_book, other_file, term_rider_amount,
        term_rider_note, critical_rider_amount, critical_rider_note,
        accident_rider_amount, accident_rider_note, pwb_rider_amount, pwb_rider_note,
        other_rider_amount, other_rider_note, other_policy_type,
        commission_amount, commission_received, commission_date, created_at
    )
)
INSERT INTO public.policies (
    client_id, user_id, policy_type_id, insured_name, sum_insured, policy_num,
    start_date, end_date, term_year, premium_pay_term, plan_name, payment_mode,
    insurance_company_name, policy_type, net_primium, gst_percent,
    gst_2nd_year_percent, gst_3rd_year_percent, total_premium, policy_doc_path,
    refer_name, note, registration_rto, vehicle_type, engine_number,
    chassis_number, vehical_class, insurance_type, tp_premium, gst_amount,
    cng_value, manufacture_year, ncb, model_variant, adhar_card, pan_card,
    driving_licence, mediclaim, rc_book, other_file, term_rider_amount,
    term_rider_note, critical_rider_amount, critical_rider_note,
    accident_rider_amount, accident_rider_note, pwb_rider_amount, pwb_rider_note,
    other_rider_amount, other_rider_note, other_policy_type,
    commission_amount, commission_received, commission_date, created_at
)
SELECT sp.*
FROM seed_policies sp
WHERE NOT EXISTS (
    SELECT 1 FROM public.policies p
    WHERE p.policy_num = sp.policy_num AND p.client_id = sp.client_id
);

-- 5. File Uploaded (File Upload module - current month & last month)
INSERT INTO public.file_uploaded (md5, relative_path, file_name, uploaded_at)
VALUES
    (
        '11111111111111111111111111111111',
        'uploads/demo/policy_10010001.pdf',
        'policy_10010001.pdf',
        CURRENT_TIMESTAMP
    ),
    (
        '22222222222222222222222222222222',
        'uploads/demo/policy_10009001.pdf',
        'policy_10009001.pdf',
        date_trunc('month', CURRENT_DATE) - INTERVAL '25 days'
    )
ON CONFLICT (md5) DO NOTHING;

COMMIT;
