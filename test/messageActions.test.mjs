import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createActionHandler, messageActions, REPLY, READ } from '../src/utils/messageActions.js';

const data = { conversationId: 'a'.repeat(24), messageId: 'b'.repeat(24), accountId: 'c'.repeat(24) };
const response = (actionIdentifier, userText, content = { data }) => ({
  actionIdentifier, userText, notification: { request: { content } },
});
const base = '/conversations/' + data.conversationId;
function fixture() {
  const calls = [];
  const handle = createActionHandler({
    post: async (url, body) => calls.push([url, body]),
    dismiss: async id => calls.push(['dismiss', id]),
    notifyFailure: async () => assert.fail('unexpected error'),
  });
  return { calls, handle };
}

test('category enables Android inline text and mark read with foreground fallback', () => {
  const [reply, read] = messageActions(false);
  assert.equal(reply.textInput.submitButtonTitle, 'Send');
  assert.equal(reply.options.opensAppToForeground, false);
  assert.equal(read.identifier, READ);
  assert.equal(messageActions(true)[1].options.opensAppToForeground, true);
});

test('task and listener delivery send one reply, mark read and clear the matching stack', async () => {
  const { calls, handle } = fixture();
  await Promise.all([handle(response(REPLY, ' Hi ', { dataString: JSON.stringify(data) })), handle(response(REPLY, ' Hi '))]);
  assert.deepEqual(calls, [
    [base + '/messages', { type: 'text', text: 'Hi', clientId: 'push-' + data.messageId, accountId: data.accountId }],
    [base + '/read', { accountId: data.accountId }], ['dismiss', data.conversationId],
  ]);
});

test('read does not send text and ignores invalid responses', async () => {
  const { calls, handle } = fixture();
  await handle(response(REPLY, '   '));
  await handle(response(READ, '', { data: { moment: true } }));
  await handle(response('default'));
  await handle(response(READ));
  assert.deepEqual(calls, [[base + '/read', { accountId: data.accountId }], ['dismiss', data.conversationId]]);
});

test('failed reply leaves the unread stack intact and reports failure', async () => {
  const handle = createActionHandler({
    post: async () => { throw new Error('offline'); },
    dismiss: () => assert.fail('should not dismiss'),
    notifyFailure: async text => assert.match(text, /reply/),
  });
  await handle(response(REPLY, 'test'));
});
