import { sendReport } from "./net/report";

export function notify(message: string): string {
  return sendReport(message);
}
