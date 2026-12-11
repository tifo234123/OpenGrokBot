import os from "node:os";

/** Lays the system material under the window, or takes it away (null). False when the system has none to give: Windows
 * before 11 22H2 refuses acrylic, and the page then keeps its own stand-in. */
export function wearMaterial(win, material, platform = process.platform, release = os.release()) {
  try {
    if (platform === "win32") {
      if (typeof win.setBackgroundMaterial !== "function") return false;
      const build = Number(release.split(".")[2] ?? 0);
      if (material && build < 22621) return false;
      win.setBackgroundMaterial(material ?? "none");
      return Boolean(material);
    }
    if (platform === "darwin") {
      win.setVibrancy(material, { animationDuration: 0 });
      return Boolean(material);
    }
  } catch {}
  return false;
}
