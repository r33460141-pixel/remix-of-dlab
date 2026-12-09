export function isTypingTarget(target: EventTarget | null): boolean {
  return target instanceof Element && !!target.closest('input, textarea, select, [contenteditable="true"], [role="textbox"]');
}

export function isChatActivation(code: string, repeat: boolean) {
  return !repeat && (code === "KeyT" || code === "Enter");
}