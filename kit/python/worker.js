// Pyodide in a module worker. The page sends one {type: "init", config}, then
// {id, fn, args} calls; every reply is plain data with binary fields transferred.
//
// Boot, in order, each step reported as it ends:
//   runtime   loadPyodide (the package files start downloading meanwhile, at
//             low priority, so the session's own files go first)
//   packages  loadPackage(config.packages)
//   library   app wheels unpacked (no micropip), modules written, imports done
//
// config: {
//   pyodide:   index URL ending in "/" (default: jsDelivr, the version below)
//   packages:  Pyodide built-ins to load, e.g. ["numpy", "pandas", "pyarrow"]
//   wheels:    absolute URL of a JSON list of wheel names, resolved against it
//   files:     [{path, url}] extra files to write (e.g. an API module)
//   path:      directories to prepend to sys.path
//   env:       environment variables set before importing
//   imports:   modules to import (and time) during boot
//   api:       the module whose functions answer calls
//   prefetch:  start downloading package files during runtime start (default true)
// }

const DEFAULT_PYODIDE = "https://cdn.jsdelivr.net/pyodide/v314.0.0/full/";
const now = () => performance.timeOrigin + performance.now();
const report = (step, extra = {}) => postMessage({ type: "boot", step, at: now(), ...extra });

const fetchBytes = (url, init) =>
  fetch(url, init).then((r) => {
    if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
    return r.arrayBuffer();
  });

// Every file loadPackage(packages) will ask for, from the lock file, fetched
// now so it is in the HTTP cache (or in flight) when Pyodide asks for it.
async function prefetchPackages(index, packages) {
  const lock = await (await fetch(`${index}pyodide-lock.json`)).json();
  const files = new Set();
  const visit = (name) => {
    const pkg = lock.packages[name] ?? lock.packages[name.toLowerCase()];
    if (!pkg || files.has(pkg.file_name)) return;
    files.add(pkg.file_name);
    pkg.depends.forEach(visit);
  };
  packages.forEach(visit);
  await Promise.all([...files].map((f) => fetch(index + f, { priority: "low" }).then((r) => r.arrayBuffer())));
  report("prefetched", { files: files.size });
}

async function boot(config) {
  const index = config.pyodide ?? DEFAULT_PYODIDE;
  const packages = config.packages ?? [];
  const wheels = config.wheels
    ? fetch(config.wheels)
        .then((r) => r.json())
        .then((names) => Promise.all(names.map((n) => fetchBytes(new URL(n, config.wheels)))))
    : Promise.resolve([]);
  const files = Promise.all((config.files ?? []).map((f) => fetch(f.url).then((r) => r.text()).then((text) => ({ ...f, text }))));
  const prefetch = config.prefetch === false ? null : prefetchPackages(index, packages).catch(() => {});

  const { loadPyodide } = await import(`${index}pyodide.mjs`);
  const pyodide = await loadPyodide({ indexURL: index });
  report("runtime");

  await pyodide.loadPackage(packages, { messageCallback: () => {} });
  report("packages");

  for (const buf of await wheels) pyodide.unpackArchive(buf, "wheel");
  for (const f of await files) {
    pyodide.FS.mkdirTree(f.path.slice(0, f.path.lastIndexOf("/")) || "/");
    pyodide.FS.writeFile(f.path, f.text);
  }
  pyodide.globals.set("_kit_env", pyodide.toPy(config.env ?? {}));
  pyodide.globals.set("_kit_path", pyodide.toPy(config.path ?? []));
  pyodide.globals.set("_kit_imports", pyodide.toPy(config.imports ?? []));
  const imports = JSON.parse(
    pyodide.runPython(`
import importlib, json, os, sys, time
os.environ.update(_kit_env)
sys.path[:0] = list(_kit_path)
_out = []
for _m in _kit_imports:
    _t = time.perf_counter(); importlib.import_module(_m)
    _out.append([_m, round((time.perf_counter() - _t) * 1000)])
json.dumps(_out)`),
  );
  await prefetch;
  const api = pyodide.pyimport(config.api);
  report("library", { imports });
  return { pyodide, api };
}

function transferables(value, out = []) {
  if (ArrayBuffer.isView(value)) out.push(value.buffer);
  else if (value && typeof value === "object") for (const v of Object.values(value)) transferables(v, out);
  return out;
}

let ready = null;

self.onmessage = async ({ data }) => {
  if (data.type === "init") {
    ready = boot(data.config).catch((err) => {
      report("failed", { error: String(err?.message ?? err) });
      throw err;
    });
    return;
  }
  const { id, fn, args = [] } = data;
  try {
    const { api } = await ready;
    const started = now();
    const proxy = await api[fn](...args);
    let result = proxy;
    if (proxy && typeof proxy.toJs === "function") {
      result = proxy.toJs({ dict_converter: Object.fromEntries, create_pyproxies: false });
      proxy.destroy();
    }
    const timing = { started, finished: now() };
    postMessage({ id, result, timing }, transferables(result));
  } catch (err) {
    postMessage({ id, error: String(err?.message ?? err) });
  }
};
