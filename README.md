# Editor Close Focus

A small Playwright check for an inline editor that should return keyboard focus to its trigger. It waits for the editor to disappear (including an animated exit), verifies the trigger has focus, and optionally presses Tab to check that keyboard navigation continues to the next control.

```js
import { checkEditorClose } from './check.mjs';
await checkEditorClose(page, {
  trigger: page.getByRole('button', { name: 'Edit status' }),
  editor: page.getByRole('listbox'),
  close: () => page.keyboard.press('Escape'),
  next: page.getByRole('button', { name: 'Next field' }),
});
```

Use a locator that becomes hidden or detaches when the exit is complete. Start with the editor closed. Choose the next control only for actions whose expected result is to restore the trigger and then tab forward. The check does not implement restoration or certify accessibility.

Run the synthetic fixtures with Node, Playwright and Microsoft Edge: `node --test check.test.mjs`. Set `CLOSE_BROWSER=webkit` or `CLOSE_BROWSER=chromium` to use a separately installed Playwright browser. The fixtures test an actual CSS exit and a one-frame focus probe in a local page; they are not tests of [Purlay #2523](https://github.com/purlay/purlay/issues/2523) itself.

### When the original control disappeared

For an action such as deleting a row from its menu, pass `focusAfter` explicitly as the expected surviving row or control. The assertion still focuses and opens the original trigger first, but it checks the named destination after the menu closes. It does not automatically focus anything on behalf of the application. Without `focusAfter`, the original trigger is still the required destination. The optional `next` checks the Tab order starting from that destination.
