/** Whether `text` is one JavaScript identifier, in any script, reserved words included. */
export function isIdentifier(text: string): boolean {
  return /^[\p{ID_Start}$_][\p{ID_Continue}$‌‍]*$/u.test(text);
}
