// Copies the whole text. Calls select when the clipboard is missing or refuses.
export type Clipboard = { writeText(text: string): Promise<void> };

export async function copyOrSelect(
  clipboard: Clipboard | undefined,
  text: string,
  select: () => void,
): Promise<boolean> {
  try {
    if (clipboard === undefined) throw new Error("No clipboard");
    await clipboard.writeText(text);
    return true;
  } catch {
    select();
    return false;
  }
}
