// Runs before the page does, in the same world as the check (look.js), and hears what the browser refuses to load or send.
(() => {
  const refused = [];
  globalThis.refused = refused;
  document.addEventListener("securitypolicyviolation", (e) => {
    if (e.disposition === "enforce" && refused.length < 50)
      refused.push({ rule: e.effectiveDirective, address: e.blockedURI });
  });
})()
