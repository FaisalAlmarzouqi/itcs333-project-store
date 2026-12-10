<?php
declare(strict_types=1);

/**
 * M1_AUTH — Authentication Module
 * Handles registration, login, logout and current user.
 */

$rest = $GLOBALS['__route']['rest'] ?? '';
$method = http_method();
$pdo = db();

/**
 * Find a user using their username.
 */
function m1_find_user(PDO $pdo, string $username): ?array
{
    $stmt = $pdo->prepare(
        'SELECT id, username, password_hash, is_admin
         FROM users
         WHERE username = ?'
    );

    $stmt->execute([$username]);
    $user = $stmt->fetch();

    return $user ?: null;
}

/**
 * Return public user information (never expose password_hash).
 */
function m1_public_user(array $user): array
{
    return [
        'id' => (int) $user['id'],
        'username' => $user['username'],
        'is_admin' => (int) $user['is_admin']
    ];
}

/**
 * Handle authentication endpoints.
 */
switch (true) {

    // REGISTER
    case $method === 'POST' && $rest === '/register': {

        $body = json_body();

        $username = trim((string) ($body['username'] ?? ''));
        $password = (string) ($body['password'] ?? '');

        // Normal registration defaults to a regular user.
        $isAdmin = !empty($body['is_admin']) ? 1 : 0;

        // Validate required fields.
        $fields = [];

        if ($username === '') {
            $fields['username'] = 'required';
        }

        if ($password === '') {
            $fields['password'] = 'required';
        }

        if (!empty($fields)) {
            send_error(422, 'VALIDATION', [
                'fields' => $fields
            ]);
        }

        // Check whether username already exists.
        if (m1_find_user($pdo, $username)) {
            send_error(409, 'USERNAME_TAKEN');
        }

        // Hash password before storing it.
        $hashedPassword = password_hash(
            $password,
            PASSWORD_DEFAULT
        );

        // Insert new user.
        $id = db_insert_and_get_id($pdo, 'users', [
            'username' => $username,
            'password_hash' => $hashedPassword,
            'is_admin' => $isAdmin
        ]);

        send_json(201, [
            'id' => $id,
            'username' => $username,
            'is_admin' => $isAdmin
        ]);
    }


    // LOGIN
    case $method === 'POST' && $rest === '/login': {

        $body = json_body();

        $username = (string) ($body['username'] ?? '');
        $password = (string) ($body['password'] ?? '');

        // Find account.
        $user = m1_find_user($pdo, $username);

        // Verify credentials.
        if (
            !$user ||
            !password_verify($password, $user['password_hash'])
        ) {
            send_error(401, 'INVALID_CREDENTIALS');
        }

        // Regenerate session ID for security.
        session_regenerate_id(true);

        // Save authenticated user in session.
        $_SESSION['user_id'] = (int) $user['id'];
        $_SESSION['username'] = $user['username'];

        // Return user information and session marker.
        send_json(200, m1_public_user($user) + [
            'token' => session_id()
        ]);
    }


    // LOGOUT
    case $method === 'POST' && $rest === '/logout': {

        // Clear session data.
        $_SESSION = [];

        // Destroy session.
        session_destroy();

        send_json(200, [
            'ok' => true
        ]);
    }


    // CURRENT USER (ME)
    case $method === 'GET' && $rest === '/me': {

        // Check whether user is logged in.
        if (empty($_SESSION['user_id'])) {
            send_error(401, 'AUTH_REQUIRED');
        }

        // Retrieve current user from database.
        $stmt = $pdo->prepare(
            'SELECT id, username, is_admin
             FROM users
             WHERE id = ?'
        );

        $stmt->execute([
            (int) $_SESSION['user_id']
        ]);

        $user = $stmt->fetch();

        if (!$user) {
            send_error(401, 'AUTH_REQUIRED');
        }

        send_json(200, m1_public_user($user));
    }


    // UNKNOWN ENDPOINT
    default: {
        send_error(404, 'NOT_FOUND');
    }
}
