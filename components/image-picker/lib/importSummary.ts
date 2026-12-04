import type { Dictionary } from "@/lib/i18n/dictionaries";
import type { Formatter } from "@/lib/i18n/format";
import type { GooglePhotosImport } from "../types";

/** "Imported 3 photos. 1 video skipped." plus any early-stop notice. The one text for the toast and the tab. */
export function importSummary(result: GooglePhotosImport, t: Dictionary, f: Formatter): string {
  const p = t.imagePicker;
  const parts = [result.imported > 0 ? f.plural(result.imported, p.photosImported) : p.photosNothingNew];
  if (result.skippedVideos > 0) parts.push(f.plural(result.skippedVideos, p.photosSkippedVideos));
  if (result.skippedOther > 0) parts.push(f.plural(result.skippedOther, p.photosSkippedOther));
  const summary = `${parts.join(". ")}.`;
  return result.notice ? `${summary} ${result.notice}` : summary;
}
