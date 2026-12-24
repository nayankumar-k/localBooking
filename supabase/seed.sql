-- Seed data for NearSlot local providers (Indiranagar sample coordinates)
INSERT INTO providers (
  name, category, badge, location_mode, location, service_radius_m, area_label,
  timezone, rating, reviews_count, registration_mode, registration_opens_at, registration_closes_at,
  cutoff_before_close_min, min_notice_min, max_advance_days, tags
) VALUES
  (
    'Fade Studio', 'Barber', 'Verified Shop', 'FIXED',
    ST_SetSRID(ST_MakePoint(77.6408, 12.9784), 4326)::geography, 5000, 'Indiranagar',
    'Asia/Kolkata', 4.9, 184, 'ROLLING_DAYS', '08:00', '20:45', 30, 10, 7,
    ARRAY['Sanitized Tools', 'AC', 'Walk-ins OK']
  ),
  (
    'Dr. Meera Clinic', 'Doctor', 'MD Verified', 'FIXED',
    ST_SetSRID(ST_MakePoint(77.6382, 12.9719), 4326)::geography, 5000, 'HAL 2nd Stage',
    'Asia/Kolkata', 4.8, 312, 'SAME_DAY_ONLY', '07:00', '20:30', 20, 15, 0,
    ARRAY['General Physician', 'Family Friendly']
  ),
  (
    'Sora Physio Care', 'Wellness', 'Certified', 'HYBRID',
    ST_SetSRID(ST_MakePoint(77.6495, 12.9688), 4326)::geography, 8000, 'Domlur',
    'Asia/Kolkata', 4.9, 96, 'ROLLING_DAYS', '07:30', '19:30', 30, 30, 14,
    ARRAY['Sports Recovery', 'Home Visit']
  ),
  (
    'Karan Grooming Bar', 'Barber', 'Top Local', 'FIXED',
    ST_SetSRID(ST_MakePoint(77.6245, 12.9610), 4326)::geography, 5000, 'Koramangala',
    'Asia/Kolkata', 4.7, 129, 'ROLLING_DAYS', '09:00', '21:30', 20, 10, 5,
    ARRAY['Late Evening', 'Card / UPI']
  );

-- Seed sample services
INSERT INTO services (provider_id, name, duration_min, buffer_after_min, price)
SELECT id, 'Haircut + Styling', 30, 5, 350 FROM providers WHERE name = 'Fade Studio'
UNION ALL
SELECT id, 'Precision Beard Trim', 15, 5, 150 FROM providers WHERE name = 'Fade Studio'
UNION ALL
SELECT id, 'Haircut + Beard Ritual', 45, 5, 450 FROM providers WHERE name = 'Fade Studio'
UNION ALL
SELECT id, 'General Consultation', 20, 5, 500 FROM providers WHERE name = 'Dr. Meera Clinic'
UNION ALL
SELECT id, 'Follow-up Check', 15, 5, 300 FROM providers WHERE name = 'Dr. Meera Clinic'
UNION ALL
SELECT id, 'Back & Neck Session', 30, 10, 650 FROM providers WHERE name = 'Sora Physio Care'
UNION ALL
SELECT id, 'Classic Taper Cut', 30, 5, 300 FROM providers WHERE name = 'Karan Grooming Bar';
