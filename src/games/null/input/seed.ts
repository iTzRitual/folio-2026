export function editSeed(canvas: HTMLCanvasElement, seed: string, commit: (value: string) => void, finish: () => void) {
  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-label", "Edit run seed");
  Object.assign(dialog.style, {
    position: "fixed", inset: "0", margin: "auto", padding: "0", border: "none",
    maxWidth: "none", maxHeight: "none", width: "100%", height: "100%",
    background: "#010a05e8", color: "#89fdaa", font: "700 16px NullMono, monospace",
  });
  const form = document.createElement("form");
  Object.assign(form.style, {
    width: "min(90%, 30rem)", border: "1px dashed #7cde99", background: "#06150b", padding: "clamp(16px, 4vw, 32px)",
    position: "absolute", left: "50%", top: "48%", transform: "translate(-50%, -50%)",
  });
  const label = document.createElement("label");
  label.textContent = "RUN SEED";
  const input = document.createElement("input");
  Object.assign(input.style, {
    font: "inherit", padding: "10px", color: "#cbffda", background: "#041309", display: "block",
    width: "100%", margin: "24px 0", outlineColor: "#89fdaa", border: "1px solid #53a76a",
  });
  input.type = "text";
  input.maxLength = 24;
  input.autocapitalize = "none";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.value = seed;
  input.required = true;
  input.pattern = ".*\\S.*";
  input.title = "Enter up to 24 characters.";
  label.append(input);
  form.append(label);
  const close = () => {
    if (!dialog.isConnected) return;
    dialog.close();
    dialog.remove();
    finish();
  };
  for (const confirm of [false, true]) {
    const button = document.createElement("button");
    button.type = confirm ? "submit" : "button";
    Object.assign(button.style, {
      font: "inherit", padding: "12px", color: confirm ? "#041309" : "#89fdaa", minHeight: "44px",
      background: confirm ? "#89fdaa" : "transparent", cursor: "pointer", width: "50%",
    });
    button.textContent = confirm ? "Use seed" : "Cancel";
    if (!confirm) button.onclick = close;
    form.append(button);
  }
  form.onsubmit = event => {
    event.preventDefault();
    const value = input.value.trim().slice(0, 24);
    if (!value) return;
    commit(value);
    close();
  };
  dialog.oncancel = event => {
    event.preventDefault();
    close();
  };
  dialog.onkeydown = event => {
    if (event.key !== "Escape" || event.isComposing) return;
    event.preventDefault();
    event.stopPropagation();
    close();
  };
  dialog.append(form);
  canvas.parentElement!.append(dialog);
  dialog.showModal();
  input.focus({ preventScroll: true });
  input.select();
  return close;
}
