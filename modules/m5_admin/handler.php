<?php
declare(strict_types=1);

$rest = trim((string) ($GLOBALS['__route']['rest'] ?? ''), '/');
$method = http_method();
$pdo = db();

function m5_require_admin(PDO $pdo): int
{
    $userId = (int) ($_SESSION['user_id'] ?? 0);

    if ($userId <= 0) {
        send_error(401, 'AUTH_REQUIRED');
    }

    $stmt = $pdo->prepare('SELECT is_admin FROM users WHERE id = ?');
    $stmt->execute([$userId]);

    if ((int) $stmt->fetchColumn() !== 1) {
        send_error(403, 'FORBIDDEN');
    }

    return $userId;
}

function m5_find_product(PDO $pdo, int $id): ?array
{
    $stmt = $pdo->prepare('SELECT id, category_id, name, price, stock FROM products WHERE id = ?');
    $stmt->execute([$id]);
    $row = $stmt->fetch();

    if (!$row) {
        return null;
    }

    return [
        'id' => (int) $row['id'],
        'category_id' => (int) $row['category_id'],
        'name' => $row['name'],
        'price' => (float) $row['price'],
        'stock' => (int) $row['stock'],
    ];
}

function m5_integer(mixed $value, int $min): ?int
{
    if (is_bool($value)) {
        return null;
    }

    $result = filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => $min]]);

    return $result === false ? null : $result;
}

function m5_category_exists(PDO $pdo, int $id): bool
{
    $stmt = $pdo->prepare('SELECT 1 FROM categories WHERE id = ?');
    $stmt->execute([$id]);

    return $stmt->fetchColumn() !== false;
}

function m5_validated_product(PDO $pdo, array $body, int $defaultStock): array
{
    $name = is_string($body['name'] ?? null) ? trim($body['name']) : '';
    $categoryId = m5_integer($body['category_id'] ?? null, 1);
    $price = $body['price'] ?? null;
    $stock = array_key_exists('stock', $body) ? m5_integer($body['stock'], 0) : $defaultStock;
    $fields = [];

    if ($name === '') {
        $fields['name'] = 'required';
    } elseif (!preg_match('/^.{1,100}$/us', $name)) {
        $fields['name'] = 'must be at most 100 characters';
    }

    if ($categoryId === null || !m5_category_exists($pdo, $categoryId)) {
        $fields['category_id'] = 'must be an existing category';
    }

    if (!is_numeric($price) || !is_finite((float) $price) || (float) $price < 0) {
        $fields['price'] = 'must be >= 0';
    }

    if ($stock === null) {
        $fields['stock'] = 'must be >= 0';
    }

    if ($fields) {
        send_error(422, 'VALIDATION', ['fields' => $fields]);
    }

    return [
        'category_id' => $categoryId,
        'name' => $name,
        'price' => (float) $price,
        'stock' => $stock,
    ];
}

function m5_log(PDO $pdo, int $adminId, string $action): void
{
    db_insert_and_get_id($pdo, 'admin_log', [
        'admin_id' => $adminId,
        'action' => $action,
        'created_at' => gmdate('Y-m-d\TH:i:s\Z'),
    ]);
}

$adminId = m5_require_admin($pdo);

if ($method === 'POST' && $rest === 'products') {
        $product = m5_validated_product($pdo, json_body(), 0);

    $pdo->beginTransaction();
    $id = db_insert_and_get_id($pdo, 'products', $product);
    m5_log($pdo, $adminId, "create_product:{$id}");
    $pdo->commit();

    send_json(201, ['id' => $id] + $product);
}

if (preg_match('#^products/(\d+)$#', $rest, $matches)) {
        $id = (int) $matches[1];

    if ($method === 'PUT') {
        $current = m5_find_product($pdo, $id);

        if ($current === null) {
            send_error(404, 'NOT_FOUND');
        }

        $product = m5_validated_product($pdo, json_body(), $current['stock']);

        $pdo->beginTransaction();
        $stmt = $pdo->prepare('UPDATE products SET category_id = ?, name = ?, price = ?, stock = ? WHERE id = ?');
        $stmt->execute([...array_values($product), $id]);
        m5_log($pdo, $adminId, "update_product:{$id}");
        $pdo->commit();

        send_json(200, ['id' => $id] + $product);
    }

    if ($method === 'DELETE') {
        if (m5_find_product($pdo, $id) === null) {
            send_error(404, 'NOT_FOUND');
        }

        try {
            $pdo->beginTransaction();
            $pdo->prepare('DELETE FROM products WHERE id = ?')->execute([$id]);
            m5_log($pdo, $adminId, "delete_product:{$id}");
            $pdo->commit();
        } catch (PDOException $e) {
            $pdo->rollBack();

            if (str_starts_with((string) $e->getCode(), '23')) {
                send_error(409, 'PRODUCT_IN_USE');
            }

            throw $e;
        }

        send_json(200, ['deleted' => true]);
    }
}

if ($method === 'GET' && $rest === 'reports/sales') {
        $rows = $pdo->query('SELECT order_id, user_id, total, created_at FROM v_sales ORDER BY order_id')->fetchAll();

    $data = array_map(static fn (array $row): array => [
        'order_id' => (int) $row['order_id'],
        'user_id' => (int) $row['user_id'],
        'total' => (float) $row['total'],
        'created_at' => $row['created_at'],
    ], $rows);

    send_json(200, [
        'data' => $data,
        'revenue' => round((float) array_sum(array_column($data, 'total')), 2),
    ]);
}

send_error(404, 'NOT_FOUND');