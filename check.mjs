import assert from 'node:assert/strict';

export async function checkEditorClose(page, { trigger, editor, next, close, focusAfter = trigger, timeout = 1500 }) {
  await trigger.focus({ timeout });
  await page.keyboard.press('Enter');
  await editor.waitFor({ state: 'visible', timeout });
  await close();
  await editor.waitFor({ state: 'hidden', timeout });
  assert.ok(await focusAfter.evaluate(el => el === el.ownerDocument.activeElement, undefined, { timeout }),
    focusAfter === trigger ? 'Editor closed without restoring focus to its trigger'
      : 'Editor closed without moving focus to the expected control');
  if (next) {
    await page.keyboard.press('Tab');
    assert.ok(await next.evaluate(el => el === el.ownerDocument.activeElement, undefined, { timeout }),
      'Tab after closing did not reach the next control');
  }
}
