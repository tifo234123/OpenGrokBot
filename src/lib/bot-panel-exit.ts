type Ask = (exit: () => void) => void;

let ask: Ask | null = null;

/** The open bot panel holds unsaved edits: `next` runs an exit only once the person has agreed to lose them. Null
 * when it holds none, so every exit goes through at once. */
export function holdBotPanelExits(next: Ask | null): void {
  ask = next;
}

interface PanelPlace {
  settingsOpen: boolean;
  selectedId: string | null;
}

/** Whether the bot panel on screen `before` is closed or belongs to another bot `after`. */
export function takesBotPanelAway(before: PanelPlace, after: PanelPlace): boolean {
  return before.settingsOpen && (!after.settingsOpen || after.selectedId !== before.selectedId);
}

/** A dispatch that asks first when an action would take away a bot panel holding unsaved edits, wherever the action
 * comes from: the chat header's pill, another bot picked in the sidebar, a page opened over the chat, the phone's
 * back. A refused action is dropped. */
export function askingBeforeBotPanelLeaves<A>(dispatch: (action: A) => void, takesAway: (action: A) => boolean): (action: A) => void {
  return (action) => {
    if (ask && takesAway(action)) ask(() => dispatch(action));
    else dispatch(action);
  };
}
