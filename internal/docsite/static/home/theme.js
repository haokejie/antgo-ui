(() => {
  const rendered = document.currentScript.dataset.dark === "true" ? "dark" : "light";
  const system = matchMedia("(prefers-color-scheme: dark)");

  function read(name) {
    const entry = document.cookie.split("; ").find((item) => item.startsWith(name + "="));
    return entry?.slice(name.length + 1);
  }

  function save(name, value, persistent) {
    const age = persistent ? "; Max-Age=31536000" : "";
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = name + "=" + value + "; Path=/; SameSite=Lax" + age + secure;
    return read(name) === value;
  }

  function sync(initial = false) {
    const choice = read("antgo_theme");
    if (choice === "light" || choice === "dark") {
      if (!initial && choice !== rendered) location.reload();
      return;
    }
    const current = system.matches ? "dark" : "light";
    if (current === rendered) return;

    // Only retry a fresh navigation if the request can carry new information.
    if (read("antgo_system_theme") === current) {
      if (!initial) location.reload();
    } else if (save("antgo_system_theme", current, false)) {
      location.reload();
    }
  }

  sync(true);
  system.addEventListener("change", () => sync());
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) sync();
  });
  document.addEventListener("DOMContentLoaded", () => {
    const toggle = document.querySelector(".docs-masthead [data-theme-choice]");
    toggle?.addEventListener("click", () => {
      if (save("antgo_theme", toggle.dataset.themeChoice, true)) location.reload();
    });
  });
})();
