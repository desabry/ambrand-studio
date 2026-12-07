<?php
// db_connect.php
// Database credentials come from environment variables (never commit them).
// Set DB_HOST, DB_USER, DB_PASS and DB_NAME in your hosting control panel,
// or in a local backend/config.php that is git-ignored.
if (file_exists(__DIR__ . '/config.php')) {
    require __DIR__ . '/config.php';
}
$servername = getenv('DB_HOST') ?: '';
$username = getenv('DB_USER') ?: '';
$password = getenv('DB_PASS') ?: '';
$dbname = getenv('DB_NAME') ?: '';

try {
    $conn = new PDO("mysql:host=$servername;dbname=$dbname", $username, $password);
    // set the PDO error mode to exception
    $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $conn->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
} catch(PDOException $e) {
    // If it fails to connect, output json error for API compatibility
    header('Content-Type: application/json');
    http_response_code(500);
    error_log('DB connection failed: ' . $e->getMessage());
    echo json_encode(['error' => 'Database connection failed']);
    exit();
}
?>
