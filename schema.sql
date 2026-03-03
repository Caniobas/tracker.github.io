-- Create Database
CREATE DATABASE IF NOT EXISTS smartpillow_pulse;
USE smartpillow_pulse;
-- =============================================
-- Users Table (for authentication)
-- =============================================
CREATE TABLE IF NOT EXISTS users (
    id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    INDEX idx_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- =============================================
-- Profiles Table (user profile information)
-- =============================================
CREATE TABLE IF NOT EXISTS profiles (
    id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
    user_id CHAR(36) NOT NULL UNIQUE,
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- =============================================
-- Pillow Readings Table (sensor data from ESP32)
-- =============================================
CREATE TABLE IF NOT EXISTS pillow_readings (
    id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
    presence BOOLEAN DEFAULT FALSE,
    snore_detected BOOLEAN DEFAULT FALSE,
    fsr_left INT DEFAULT 0,
    fsr_middle INT DEFAULT 0,
    fsr_right INT DEFAULT 0,
    motor_status VARCHAR(20) DEFAULT 'OFF',
    melody_status VARCHAR(20) DEFAULT 'IDLE',
    snore_level VARCHAR(20) DEFAULT 'LOW',
    sleep_position VARCHAR(20),
    vibration_time TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    INDEX idx_created_at (created_at DESC),
    INDEX idx_snore_detected (snore_detected),
    INDEX idx_presence (presence)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- =============================================
-- Sleep Sessions Table (aggregated sleep data)
-- =============================================
CREATE TABLE IF NOT EXISTS sleep_sessions (
    id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
    user_id CHAR(36),
    session_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    duration_minutes INT NOT NULL,
    snore_count INT DEFAULT 0,
    avg_snore_level VARCHAR(20) DEFAULT 'LOW',
    dominant_position VARCHAR(20),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_user_date (user_id, session_date DESC),
    INDEX idx_session_date (session_date DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- =============================================
-- Stored Procedures
-- =============================================
-- Get latest reading
DELIMITER //
CREATE PROCEDURE IF NOT EXISTS sp_get_latest_reading()
BEGIN
    SELECT * FROM pillow_readings 
    ORDER BY created_at DESC 
    LIMIT 1;
END //
DELIMITER ;
-- Get recent readings
DELIMITER //
CREATE PROCEDURE IF NOT EXISTS sp_get_recent_readings(IN p_limit INT)
BEGIN
    SELECT * FROM pillow_readings 
    ORDER BY created_at DESC 
    LIMIT p_limit;
END //
DELIMITER ;
-- Insert reading from ESP32
DELIMITER //
CREATE PROCEDURE IF NOT EXISTS sp_insert_reading(
    IN p_presence BOOLEAN,
    IN p_snore_detected BOOLEAN,
    IN p_fsr_left INT,
    IN p_fsr_middle INT,
    IN p_fsr_right INT,
    IN p_motor_status VARCHAR(20),
    IN p_melody_status VARCHAR(20),
    IN p_snore_level VARCHAR(20),
    IN p_vibration_time TIMESTAMP
)
BEGIN
    DECLARE v_sleep_position VARCHAR(20);
    
    -- Determine sleep position based on FSR values
    IF p_fsr_middle > p_fsr_left AND p_fsr_middle > p_fsr_right THEN
        SET v_sleep_position = 'Middle';
    ELSEIF p_fsr_left > p_fsr_right THEN
        SET v_sleep_position = 'Left';
    ELSEIF p_fsr_right > p_fsr_left THEN
        SET v_sleep_position = 'Right';
    ELSE
        SET v_sleep_position = 'Unknown';
    END IF;
    
    INSERT INTO pillow_readings (
        presence, snore_detected, fsr_left, fsr_middle, fsr_right,
        motor_status, melody_status, snore_level, sleep_position, vibration_time
    ) VALUES (
        p_presence, p_snore_detected, p_fsr_left, p_fsr_middle, p_fsr_right,
        p_motor_status, p_melody_status, p_snore_level, v_sleep_position, p_vibration_time
    );
    
    SELECT LAST_INSERT_ID() as id;
END //
DELIMITER ;
-- Get sleep history for a user
DELIMITER //
CREATE PROCEDURE IF NOT EXISTS sp_get_sleep_history(
    IN p_user_id CHAR(36),
    IN p_start_date DATE,
    IN p_end_date DATE
)
BEGIN
    SELECT * FROM sleep_sessions 
    WHERE user_id = p_user_id 
    AND session_date BETWEEN p_start_date AND p_end_date
    ORDER BY session_date DESC;
END //
DELIMITER ;
-- =============================================
-- Triggers
-- =============================================
-- Trigger to create profile when user is created
DELIMITER //
CREATE TRIGGER IF NOT EXISTS trg_create_profile_after_user
AFTER INSERT ON users
FOR EACH ROW
BEGIN
    INSERT INTO profiles (user_id) VALUES (NEW.id);
END //
DELIMITER ;
-- =============================================
-- Sample Data (for testing)
-- =============================================
-- Insert sample user
INSERT INTO users (id, email, password_hash) VALUES 
(UUID(), 'demo@smartpillow.com', '$2b$10$demohashedpassword');
-- Insert sample readings
INSERT INTO pillow_readings (presence, snore_detected, fsr_left, fsr_middle, fsr_right, motor_status, melody_status, snore_level, sleep_position) VALUES
(TRUE, FALSE, 1200, 2500, 1100, 'OFF', 'IDLE', 'LOW', 'Middle'),
(TRUE, TRUE, 1800, 1500, 1200, 'ON', 'PLAYING', 'MEDIUM', 'Left'),
(TRUE, FALSE, 1100, 1300, 2200, 'OFF', 'IDLE', 'LOW', 'Right'),
(FALSE, FALSE, 0, 0, 0, 'OFF', 'IDLE', 'LOW', NULL);
-- =============================================
-- Views
-- =============================================
-- View for daily snore summary
CREATE OR REPLACE VIEW v_daily_snore_summary AS
SELECT 
    DATE(created_at) as date,
    COUNT(*) as total_readings,
    SUM(CASE WHEN snore_detected THEN 1 ELSE 0 END) as snore_count,
    MAX(snore_level) as max_snore_level
FROM pillow_readings
WHERE presence = TRUE
GROUP BY DATE(created_at)
ORDER BY date DESC;
-- View for position statistics
CREATE OR REPLACE VIEW v_position_stats AS
SELECT 
    sleep_position,
    COUNT(*) as count,
    ROUND(COUNT(*) * 100.0 / (SELECT COUNT(*) FROM pillow_readings WHERE sleep_position IS NOT NULL), 2) as percentage
FROM pillow_readings
WHERE sleep_position IS NOT NULL
GROUP BY sleep_position
ORDER BY count DESC;
