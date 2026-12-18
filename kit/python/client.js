// The page's handle on the Python worker.
//
//   const py = startPython({ config, onBoot });   // starts booting immediately
//   await py.ready;                                // resolves when imports are done
//   const r = await py.call("load_session", [location], transfer);
//
// The worker script lives in the kit; a one-line blob worker imports it, so the
// kit can be served from a CDN while the worker still runs as a module.
// Every URL in `config` must be absolute (see worker.js for the fields).

export function startPython({ config, onBoot = () => {} }) {
  const src = new URL("./worker.js", import.meta.url).href;
  const blob = new Blob([`import ${JSON.stringify(src)};`], { type: "text/javascript" });
  const worker = new Worker(URL.createObjectURL(blob), { type: "module", name: "python" });
  const pending = new Map();
  const steps = {};
  let next = 0;
  let resolveReady;
  let rejectReady;
  const ready = new Promise((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });
  ready.catch(() => {});

  worker.onmessage = ({ data }) => {
    if (data.type === "boot") {
      const at = data.at - performance.timeOrigin;
      steps[data.step] = at;
      onBoot(data.step, at, data);
      if (data.step === "library") resolveReady(data);
      if (data.step === "failed") rejectReady(new Error(data.error));
      return;
    }
    const call = pending.get(data.id);
    pending.delete(data.id);
    if (data.error) call.reject(new Error(data.error));
    else {
      const t = data.timing;
      call.resolve(
        Object.assign(data.result ?? {}, {
          [TIMING]: { started: t.started - performance.timeOrigin, finished: t.finished - performance.timeOrigin },
        }),
      );
    }
  };
  worker.onerror = (event) => {
    onBoot("failed", performance.now(), { error: event.message });
    rejectReady(new Error(event.message));
  };
  worker.postMessage({ type: "init", config });

  return {
    ready,
    steps,
    /** Call `fn` in the API module. `transfer`: buffers in `args` to move, not copy. */
    call(fn, args = [], transfer = []) {
      const id = next++;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        worker.postMessage({ id, fn, args }, transfer);
      });
    },
  };
}

/** Symbol under which every call result carries {started, finished} in page time. */
export const TIMING = Symbol("timing");

/** Absolute URL for a path relative to the page (configs need absolute URLs). */
export const here = (path) => new URL(path, document.baseURI).href;
