// Pick a local folder (button or drag and drop) and read the files that match
// `wanted`. Resolves `onFiles({relativePath: Uint8Array}, folderName)`.
// Paths are relative to the folder the user picked. The hint then reads
// "<folder> · N files" (only matching files are read).

import { escape } from "../shell.js";

export function folderPicker(el, { wanted = /.*/, label = "Choose a folder…", hint = "or drop a folder here", onFiles }) {
  el.innerHTML = `<div class="dropzone"><button type="button" class="btn">${escape(label)}</button>
    <span class="hint"> ${escape(hint)}</span><input type="file" webkitdirectory multiple hidden /></div>`;
  const zone = el.querySelector(".dropzone");
  const input = el.querySelector("input");
  const status = el.querySelector(".hint");
  el.querySelector("button").addEventListener("click", () => input.click());

  async function read(entries, root) {
    const files = {};
    const matching = entries.filter(([path]) => wanted.test(path));
    status.textContent = ` ${root} · reading ${matching.length} files…`;
    await Promise.all(matching.map(async ([path, file]) => (files[path] = new Uint8Array(await file.arrayBuffer()))));
    status.textContent = ` ${root} · ${matching.length} files`;
    onFiles(files, root);
  }

  input.addEventListener("change", () => {
    const list = [...input.files];
    if (!list.length) return;
    const root = list[0].webkitRelativePath.split("/")[0];
    read(list.map((f) => [f.webkitRelativePath.slice(root.length + 1), f]), root);
    input.value = "";
  });

  zone.addEventListener("dragover", (e) => {
    e.preventDefault();
    zone.classList.add("over");
  });
  zone.addEventListener("dragleave", () => zone.classList.remove("over"));
  zone.addEventListener("drop", async (e) => {
    e.preventDefault();
    zone.classList.remove("over");
    const entry = [...e.dataTransfer.items].map((i) => i.webkitGetAsEntry?.()).find((x) => x?.isDirectory);
    if (!entry) return;
    const out = [];
    const walk = async (dir, prefix) => {
      const reader = dir.createReader();
      let batch;
      do {
        batch = await new Promise((res, rej) => reader.readEntries(res, rej));
        for (const child of batch) {
          if (child.isDirectory) await walk(child, `${prefix}${child.name}/`);
          else out.push([`${prefix}${child.name}`, await new Promise((res, rej) => child.file(res, rej))]);
        }
      } while (batch.length);
    };
    await walk(entry, "");
    read(out, entry.name);
  });
}
