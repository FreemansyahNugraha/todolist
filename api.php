<?php
require __DIR__ . '/config.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function out($data, int $code = 200): void
{
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function clean(array $in): array
{
    $title = trim((string)($in['title'] ?? ''));
    if ($title === '') {
        out(['error' => 'Judul tidak boleh kosong'], 422);
    }
    $priority = in_array($in['priority'] ?? '', ['low', 'medium', 'high'], true) ? $in['priority'] : 'medium';
    $category = trim((string)($in['category'] ?? ''));
    $category = $category === '' ? 'Umum' : $category;
    $due = $in['due_date'] ?? null;
    $due = (is_string($due) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $due)) ? $due : null;
    $desc = trim((string)($in['description'] ?? ''));

    return [
        'title'       => mb_substr($title, 0, 255),
        'description' => $desc === '' ? null : mb_substr($desc, 0, 5000),
        'priority'    => $priority,
        'category'    => mb_substr($category, 0, 50),
        'due_date'    => $due,
    ];
}

function cast(array $r): array
{
    $r['id'] = (int)$r['id'];
    $r['is_done'] = (bool)$r['is_done'];
    $r['position'] = (int)$r['position'];
    return $r;
}

function find(PDO $pdo, int $id): array
{
    $st = $pdo->prepare('SELECT * FROM tasks WHERE id = ?');
    $st->execute([$id]);
    $row = $st->fetch();
    if (!$row) {
        out(['error' => 'Tugas tidak ditemukan'], 404);
    }
    return cast($row);
}

function nextPosition(PDO $pdo): int
{
    return (int)$pdo->query('SELECT COALESCE(MAX(position), 0) + 1 FROM tasks')->fetchColumn();
}

function insertTask(PDO $pdo, array $f, bool $done = false): int
{
    $st = $pdo->prepare('INSERT INTO tasks (title, description, priority, category, due_date, is_done, completed_at, position)
                         VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    $st->execute([
        $f['title'], $f['description'], $f['priority'], $f['category'], $f['due_date'],
        $done ? 1 : 0, $done ? date('Y-m-d H:i:s') : null, nextPosition($pdo),
    ]);
    return (int)$pdo->lastInsertId();
}

$action = $_GET['action'] ?? 'list';
$in = json_decode(file_get_contents('php://input') ?: '[]', true);
$in = is_array($in) ? $in : [];

try {
    $pdo = db();

    switch ($action) {
        case 'list':
            $rows = $pdo->query('SELECT * FROM tasks ORDER BY position ASC, id ASC')->fetchAll();
            out(array_map('cast', $rows));

        case 'create':
            $id = insertTask($pdo, clean($in), !empty($in['is_done']));
            out(find($pdo, $id), 201);

        case 'update':
            $id = (int)($in['id'] ?? 0);
            find($pdo, $id);
            $f = clean($in);
            $st = $pdo->prepare('UPDATE tasks SET title=?, description=?, priority=?, category=?, due_date=? WHERE id=?');
            $st->execute([$f['title'], $f['description'], $f['priority'], $f['category'], $f['due_date'], $id]);
            out(find($pdo, $id));

        case 'toggle':
            $id = (int)($in['id'] ?? 0);
            find($pdo, $id);
            $pdo->prepare('UPDATE tasks SET is_done = 1 - is_done,
                           completed_at = IF(is_done = 1, NOW(), NULL) WHERE id = ?')->execute([$id]);
            out(find($pdo, $id));

        case 'delete':
            $id = (int)($in['id'] ?? 0);
            $pdo->prepare('DELETE FROM tasks WHERE id = ?')->execute([$id]);
            out(['ok' => true]);

        case 'reorder':
            $ids = array_values(array_filter(array_map('intval', (array)($in['ids'] ?? []))));
            $pdo->beginTransaction();
            $st = $pdo->prepare('UPDATE tasks SET position = ? WHERE id = ?');
            foreach ($ids as $i => $id) {
                $st->execute([$i + 1, $id]);
            }
            $pdo->commit();
            out(['ok' => true]);

        case 'bulk':
            $ids = array_values(array_filter(array_map('intval', (array)($in['ids'] ?? []))));
            $op = $in['op'] ?? '';
            if (!$ids) {
                out(['error' => 'Tidak ada tugas dipilih'], 422);
            }
            $ph = implode(',', array_fill(0, count($ids), '?'));
            if ($op === 'done') {
                $pdo->prepare("UPDATE tasks SET is_done = 1, completed_at = NOW() WHERE is_done = 0 AND id IN ($ph)")->execute($ids);
            } elseif ($op === 'undone') {
                $pdo->prepare("UPDATE tasks SET is_done = 0, completed_at = NULL WHERE id IN ($ph)")->execute($ids);
            } elseif ($op === 'delete') {
                $pdo->prepare("DELETE FROM tasks WHERE id IN ($ph)")->execute($ids);
            } else {
                out(['error' => 'Operasi tidak dikenal'], 422);
            }
            out(['ok' => true]);

        case 'clear_completed':
            $n = $pdo->exec('DELETE FROM tasks WHERE is_done = 1');
            out(['ok' => true, 'deleted' => $n]);

        case 'import':
            $items = (array)($in['tasks'] ?? []);
            $count = 0;
            $pdo->beginTransaction();
            foreach ($items as $item) {
                if (!is_array($item) || trim((string)($item['title'] ?? '')) === '') {
                    continue;
                }
                insertTask($pdo, clean($item), !empty($item['is_done']));
                $count++;
            }
            $pdo->commit();
            out(['ok' => true, 'imported' => $count]);

        default:
            out(['error' => 'Aksi tidak dikenal'], 400);
    }
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    out(['error' => 'Server error: ' . $e->getMessage()], 500);
}
