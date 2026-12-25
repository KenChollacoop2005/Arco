import test from 'node:test';
import assert from 'node:assert/strict';
import { restoreFor, liftNoticeSql, restoreSql } from '../tools/restore-resident.js';

// Ken, Run M12: a resident noticed by a bug is restored exactly as before
test('restore: a resident still living there only loses the notice; home, plan and facts stay', () => {
  const sql = restoreFor({ id: 19, user_id: 3, status: 'arcology' });
  assert.equal(sql, liftNoticeSql(19, 3));
  assert.equal(sql, "UPDATE owned_residents SET notice_at = NULL, leaves_at = NULL WHERE id = 19 AND user_id = 3 AND status <> 'former';");
  assert.doesNotMatch(sql, /arcologies|status =|warned|grace|revealed/, 'nothing else on the account');
});

test('restore: a resident who already left goes back to the Collection, unhoused, so the player can rehouse', () => {
  const sql = restoreFor({ id: 19, user_id: 3, status: 'former' });
  assert.equal(sql, restoreSql(19, 3));
  assert.match(sql, /status = 'collection', notice_at = NULL, leaves_at = NULL, left_at = NULL/);
  assert.match(sql, /json_remove\(filed, '\$\.residents\.o19'\)/);
});
