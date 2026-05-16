export const escapeDriveQuery = (s: string): string =>
  s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
