import { t } from "@/lib/i18n";
import { useAdvancedMode } from "@/lib/interface-mode";

/** The label of a row's first-connection button. Simple mode says Add on every row of its Apps modal, keeping
 * Authenticate for an app already added that still needs a sign-in; Advanced says Connect. */
export function useConnectWord(): string {
  return t(useAdvancedMode() ? "connectors.action.connect" : "apps.simple.add");
}
