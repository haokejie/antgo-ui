// Classic script in the development head. The module graph itself may be blocked.
const entry = document.currentScript;
if (entry instanceof HTMLScriptElement) {
  const prefix = new URL(".", entry.src).href;
  const seen = new Set<string>();

  // For parser-loaded images browsers can target Document and omit sourceFile.
  function hasComponentImage(url: string): boolean {
    for (const image of document.images) {
      // Chromium can leave currentSrc relative on failure while src is absolute.
      if (
        (image.src === url || image.currentSrc === url) &&
        image.closest("[data-antgo-component]")
      )
        return true;
    }
    return false;
  }

  document.addEventListener("securitypolicyviolation", (event) => {
    if (!event.isTrusted || event.disposition !== "enforce") return;
    const { blockedURI, effectiveDirective, sourceFile, target } = event;
    const asset = blockedURI.startsWith(prefix);
    // Policy text may include the nonce. Application URLs and samples can contain user data.
    let advice: string;
    switch (effectiveDirective) {
      case "connect-src":
        advice = asset
          ? "Resource verification uses fetch. Check that connect-src allows 'self'."
          : "Check that connect-src allows the intended request endpoint.";
        break;
      case "script-src":
      case "script-src-elem":
        advice =
          "Check that the script policy trusts PageProps.Nonce for this response and allows module imports (strict-dynamic).";
        break;
      case "style-src":
      case "style-src-elem":
        advice =
          blockedURI === "inline"
            ? "Check that the style policy includes the nonce supplied as PageProps.Nonce for this response."
            : "Check that the stylesheet policy allows 'self'.";
        break;
      case "img-src":
        advice =
          "Check img-src for the image source, including blob: or data: if used for previews.";
        break;
      default:
        return;
    }
    const key = effectiveDirective + advice;
    if (seen.has(key)) return;
    const managedStyle =
      target instanceof HTMLStyleElement &&
      target.matches(
        "[data-antgo-theme-style],[data-antgo-shared-style],[data-antgo-component-style]",
      );
    if (
      !asset &&
      !managedStyle &&
      !sourceFile.startsWith(prefix) &&
      !(effectiveDirective === "img-src" && hasComponentImage(blockedURI))
    )
      return;
    seen.add(key);
    const file = asset ? blockedURI.slice(prefix.length).split(/[?#]/, 1)[0] : undefined;
    const resource = file && /^[\w.-]+\.(js|css)$/.test(file) ? file : "a resource";
    console.error(`[antgo: CSP] ${effectiveDirective} blocked ${resource}. ${advice}`);
  });
}
