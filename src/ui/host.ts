/** The layer above the canvas that holds the menus and toolbars. */
export function uiHost(): HTMLElement {
  const host = document.querySelector<HTMLElement>('#ui');
  if (!host) throw new Error('The page has no <div id="ui">.');
  return host;
}
