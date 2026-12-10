<?php
declare(strict_types=1);

/**
 * ITCS333 - M4 Orders / Checkout
 * POST /api/orders       - Checkout
 * GET  /api/orders       - Order history
 * GET  /api/orders/{id}  - Order details
 */

$rest = trim((string)($GLOBALS['__route']['rest'] ?? ''), '/');
$method = http_method();
$pdo = db();

/**
 * Check whether a user is logged in.
 */
function m4_require_user(): int
{
    if (empty($_SESSION['user_id'])) {
        send_error(401, 'AUTH_REQUIRED');
    }

    return (int) $_SESSION['user_id'];
}

/**
 * Generate order timestamp.
 */
function m4_now(): string
{
    return gmdate('Y-m-d\TH:i:s\Z');
}

/**
 * Return an order together with its items.
 */
function m4_order_with_items(PDO $pdo, array $order): array
{
    $stmt = $pdo->prepare(
        'SELECT product_id, qty, unit_price
         FROM order_items
         WHERE order_id = ?
         ORDER BY id'
    );

    $stmt->execute([(int) $order['id']]);

    $items = array_map(
        fn($item) => [
            'product_id' => (int) $item['product_id'],
            'qty' => (int) $item['qty'],
            'unit_price' => (float) $item['unit_price'],
        ],
        $stmt->fetchAll()
    );

    return [
        'id' => (int) $order['id'],
        'user_id' => (int) $order['user_id'],
        'total' => (float) $order['total'],
        'created_at' => $order['created_at'],
        'items' => $items,
    ];
}

/**
 * POST /api/orders
 * Checkout the current user's cart.
 */
if ($method === 'POST' && $rest === '') {
    $userId = m4_require_user();

    try {
        $pdo->beginTransaction();

        $stmt = $pdo->prepare(
            'SELECT c.product_id, c.qty, p.price, p.stock
             FROM cart_items c
             JOIN products p ON p.id = c.product_id
             WHERE c.user_id = ?
             ORDER BY c.id'
        );

        $stmt->execute([$userId]);
        $lines = $stmt->fetchAll();

        if (!$lines) {
            $pdo->rollBack();
            send_error(400, 'CART_EMPTY');
        }

        $total = 0.0;

        foreach ($lines as $line) {
            if ((int) $line['qty'] > (int) $line['stock']) {
                $pdo->rollBack();

                send_error(409, 'INSUFFICIENT_STOCK', [
                    'product_id' => (int) $line['product_id'],
                ]);
            }

            $total += (float) $line['price'] * (int) $line['qty'];
        }

        $total = round($total, 2);
        $createdAt = m4_now();

        $orderId = db_insert_and_get_id($pdo, 'orders', [
            'user_id' => $userId,
            'total' => $total,
            'created_at' => $createdAt,
        ]);

        $insertItem = $pdo->prepare(
            'INSERT INTO order_items
             (order_id, product_id, qty, unit_price)
             VALUES (?, ?, ?, ?)'
        );

        $decreaseStock = $pdo->prepare(
            'UPDATE products
             SET stock = stock - ?
             WHERE id = ? AND stock >= ?'
        );

        foreach ($lines as $line) {
            $productId = (int) $line['product_id'];
            $qty = (int) $line['qty'];
            $price = (float) $line['price'];

            $decreaseStock->execute([$qty, $productId, $qty]);

            if ($decreaseStock->rowCount() !== 1) {
                $pdo->rollBack();

                send_error(409, 'INSUFFICIENT_STOCK', [
                    'product_id' => $productId,
                ]);
            }

            $insertItem->execute([
                $orderId,
                $productId,
                $qty,
                $price,
            ]);
        }

        $clearCart = $pdo->prepare(
            'DELETE FROM cart_items WHERE user_id = ?'
        );

        $clearCart->execute([$userId]);

        $pdo->commit();

        $order = [
            'id' => $orderId,
            'user_id' => $userId,
            'total' => $total,
            'created_at' => $createdAt,
        ];

        send_json(201, m4_order_with_items($pdo, $order));

    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }

        throw $e;
    }
}

/**
 * GET /api/orders
 * Get the current user's order history.
 */
if ($method === 'GET' && $rest === '') {
    $userId = m4_require_user();

    $stmt = $pdo->prepare(
        'SELECT id, total, created_at
         FROM orders
         WHERE user_id = ?
         ORDER BY id DESC'
    );

    $stmt->execute([$userId]);

    $orders = array_map(
        fn($order) => [
            'id' => (int) $order['id'],
            'total' => (float) $order['total'],
            'created_at' => $order['created_at'],
        ],
        $stmt->fetchAll()
    );

    send_json(200, ['data' => $orders]);
}

/**
 * GET /api/orders/{id}
 * Get one order, if the user owns it or is an admin.
 */
if ($method === 'GET' && preg_match('#^(\d+)$#', $rest, $matches)) {
    $userId = m4_require_user();
    $orderId = (int) $matches[1];

    $stmt = $pdo->prepare(
        'SELECT * FROM orders WHERE id = ?'
    );

    $stmt->execute([$orderId]);
    $order = $stmt->fetch();

    if (!$order) {
        send_error(404, 'NOT_FOUND');
    }

    $adminStmt = $pdo->prepare(
        'SELECT is_admin FROM users WHERE id = ?'
    );

    $adminStmt->execute([$userId]);
    $isAdmin = (int) ($adminStmt->fetch()['is_admin'] ?? 0) === 1;

    if ((int) $order['user_id'] !== $userId && !$isAdmin) {
        send_error(403, 'FORBIDDEN');
    }

    send_json(200, m4_order_with_items($pdo, $order));
}

/**
 * Unknown endpoint.
 */
send_error(404, 'NOT_FOUND');
