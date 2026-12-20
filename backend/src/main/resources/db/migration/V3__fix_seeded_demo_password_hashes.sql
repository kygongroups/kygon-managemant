-- Ensure initial seeded accounts have a valid BCrypt hash for 'Kygon@2026'
-- Only updates rows still holding the V2 placeholder hash (never overwrites user-changed passwords)
UPDATE users
SET password_hash = '$2a$10$wa8JKmjJsquz9ChC.0AexO1BLOzN6K3K2JZQQ85p/yngswK9QhbXO'
WHERE password_hash = '$2a$10$8K1p/a0dL1LXMIgoEDFrwOfMQ1j/h9f6tU3jW8K4E3Z3V2x2Q2f9y';

