const sample = document.getElementById("space-size");
if (sample) {
  const controls = document.getElementById(sample.id + "-size");
  const custom = document.getElementById(sample.id + "-custom");
  const updateGap = () => {
    const index = [...controls.querySelectorAll("input")].findIndex((item) => item.checked);
    const presets = ["var(--ant-margin-xs)", "var(--ant-margin)", "var(--ant-margin-lg)"];
    custom.hidden = index !== presets.length;
    if (custom.hidden) {
      sample.style.gap = presets[index];
    } else {
      const slider = custom.querySelector("[role=slider]");
      sample.style.gap = slider.getAttribute("aria-valuenow") + "px";
    }
  };
  controls.addEventListener("change", updateGap);
  new MutationObserver(updateGap).observe(custom, { subtree: true, attributeFilter: ["aria-valuenow"] });
}
