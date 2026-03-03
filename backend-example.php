<?php
/**
 * SmartPillow Pulse - PHP Backend Example
 * 
 * This is a simple PHP backend to connect the standalone HTML/JS
 * frontend to a MySQL database.
 * 
 * Requirements:
 * - PHP 7.4 or higher
 * - MySQL 5.7 or higher
 * - PDO extension
 */
// Database configuration
$DB_HOST = 'localhost';
$DB_NAME = 'smartpillow_pulse';
$DB_USER = 'root';
$DB_PASS = '';
// CORS Headers
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Content-Type: application/json');
// Handle preflight
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}
// Database connection
try {
    $pdo = new PDO(
        "mysql:host=$DB_HOST;dbname=$DB_NAME;charset=utf8mb4",
        $DB_USER,
        $DB_PASS,
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC
        ]
    );
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Database connection failed']);
    exit();
}
// Router
$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$method = $_SERVER['REQUEST_METHOD'];
// Routes
switch (true) {
    // Get latest reading
    case $uri === '/api/readings/latest' && $method === 'GET':
        $stmt = $pdo->query('SELECT * FROM pillow_readings ORDER BY created_at DESC LIMIT 1');
        $reading = $stmt->fetch();
        echo json_encode($reading ?: null);
        break;
    // Get recent readings
    case preg_match('/^\/api\/readings\/recent/', $uri) && $method === 'GET':
        $limit = isset($_GET['limit']) ? (int)$_GET['limit'] : 10;
        $stmt = $pdo->prepare('SELECT * FROM pillow_readings ORDER BY created_at DESC LIMIT ?');
        $stmt->execute([$limit]);
        echo json_encode($stmt->fetchAll());
        break;
    // Insert new reading (ESP32 endpoint)
    case $uri === '/api/esp32-data' && $method === 'POST':
        $body = json_decode(file_get_contents('php://input'), true);
        
        // Determine sleep position
        $fsrLeft = $body['fsrLeft'] ?? 0;
        $fsrMiddle = $body['fsrMiddle'] ?? 0;
        $fsrRight = $body['fsrRight'] ?? 0;
        
        if ($fsrMiddle > $fsrLeft && $fsrMiddle > $fsrRight) {
            $sleepPosition = 'Middle';
        } elseif ($fsrLeft > $fsrRight) {
            $sleepPosition = 'Left';
        } elseif ($fsrRight > $fsrLeft) {
            $sleepPosition = 'Right';
        } else {
            $sleepPosition = 'Unknown';
        }
        
        $stmt = $pdo->prepare('
            INSERT INTO pillow_readings 
            (presence, snore_detected, fsr_left, fsr_middle, fsr_right, 
             motor_status, melody_status, snore_level, sleep_position, vibration_time)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ');
        
        $stmt->execute([
            $body['presence'] ?? false,
            $body['snoreDetected'] ?? false,
            $fsrLeft,
            $fsrMiddle,
            $fsrRight,
            $body['motorStatus'] ?? 'OFF',
            $body['melodyStatus'] ?? 'IDLE',
            $body['snoreLevel'] ?? 'LOW',
            $sleepPosition,
            $body['vibrationTime'] ?? null
        ]);
        
        echo json_encode(['success' => true, 'id' => $pdo->lastInsertId()]);
        break;
    // Get sleep history
    case $uri === '/api/history' && $method === 'GET':
        $stmt = $pdo->query('SELECT * FROM sleep_sessions ORDER BY session_date DESC');
        echo json_encode($stmt->fetchAll());
        break;
    // Get daily snore summary
    case $uri === '/api/stats/daily' && $method === 'GET':
        $stmt = $pdo->query('SELECT * FROM v_daily_snore_summary LIMIT 30');
        echo json_encode($stmt->fetchAll());
        break;
    // 404 Not Found
    default:
        http_response_code(404);
        echo json_encode(['error' => 'Not found']);
        break;
}
