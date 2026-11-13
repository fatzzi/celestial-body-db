// Screen: Activity Log  (admin only, READ only: the table is written only by the audit trigger)
const router = require('express').Router();
const { query } = require('../db');
const { adminOnly } = require('../auth');

router.get('/', adminOnly, async (req, res) => {
  const { rows } = await query(
    `SELECT l.log_id, l.table_name, l.operation, l.record_id, l.changed_at,
            COALESCE(u.username, 'system') AS changed_by,
            l.old_data, l.new_data
     FROM   activity_log l
     LEFT JOIN app_user u ON u.user_id = l.changed_by
     WHERE  ($1::text IS NULL OR l.table_name = $1)
     ORDER  BY l.changed_at DESC, l.log_id DESC
     LIMIT  200`,
    [req.query.table || null]
  );
  res.ok(rows);
});

module.exports = router;
