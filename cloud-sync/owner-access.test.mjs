import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { ownerAccess } from './owner-access.mjs';

const primary = 'owner@example.test', first = 'backup@example.test', other = 'second@elsewhere.test';
const salt = 'ab'.repeat(16);
const digest = email => createHash('sha256').update(salt + ':' + email).digest('hex');
const list = (...emails) => ['v1', salt, ...emails.map(digest)].join(':');
const token = email => ({email, email_verified:true, firebase:{sign_in_provider:'google.com'}});
const policy = ownerAccess(primary, list(first, other));

test('primary sign-in survives an absent or broken backup configuration', () => {
  for(const value of [undefined, '', '*', first, list(first, first), list(first, other, primary), list(first) + ':']) {
    const access = ownerAccess('  '+primary.toUpperCase(), value);
    assert.equal(access.configured, false);
    assert.equal(access.accepts(token(first)), false);
    assert.equal(access.accepts({...token(primary),firebase:undefined}), true);
  }
});
test('two different verified Google login emails share access without rewriting their identity', () => {
  assert.equal(policy.configured, true);
  for (const email of [primary,first,other]) {
    assert.equal(policy.accepts(token(email.toUpperCase())), true);
    assert.equal(policy.accepts({...token(email),email_verified:false}), false);
    assert.equal(policy.accepts({...token(email),email_verified:'true'}), false);
  }
  assert.equal(ownerAccess('',list(first, other)).accepts(token(first)), false);
});
test('backup authorization requires an exact address and Google sign-in', () => {
  for (const email of [null,undefined,'',1,'someone@example.test','backup+1@example.test',first+'.test',' '+first,'*']) {
    assert.equal(policy.accepts(token(email)),false);
  }
  for(const provider of ['password','custom','anonymous',undefined]) {
    assert.equal(policy.accepts({...token(first),firebase:{sign_in_provider:provider}}),false);
  }
  assert.equal(policy.accepts({email:first,email_verified:true}),false);
  assert.equal(ownerAccess(primary,list(other)).accepts(token(first)),false);
});
