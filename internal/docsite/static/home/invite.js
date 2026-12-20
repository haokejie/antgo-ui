(() => {
  const demo = document.getElementById("invite");
  const form = demo.querySelector("form");
  const reopen = demo.querySelector(".docs-invite-reopen");

  demo.querySelector("#invite-close").addEventListener("click", () => {
    form.hidden = true;
    reopen.hidden = false;
    reopen.querySelector("button").focus();
  });
  demo.querySelector("#invite-open").addEventListener("click", () => {
    reopen.hidden = true;
    form.hidden = false;
    form.querySelector("input").focus();
  });

  const notice = demo.querySelector("output");
  let timer;
  async function copy(text, success) {
    try {
      await navigator.clipboard.writeText(text);
      notice.textContent = success;
    } catch {
      window.prompt("请手动复制", text);
      return;
    }
    clearTimeout(timer);
    timer = setTimeout(() => {
      notice.textContent = "";
    }, 1800);
  }
  demo.querySelector("#invite-copy").addEventListener("click", () => {
    const lines = Array.from(demo.querySelectorAll("code"), (line) => line.textContent);
    copy(lines.join("\n"), "代码已复制");
  });
  demo.querySelector("#invite-link").addEventListener("click", () => {
    copy(new URL("#invite", location.href).href, "已复制示例链接");
  });
})();
