import { FrameProcessor } from "@ricky0123/vad-web/dist/frame-processor.js";
import { Silero } from "@ricky0123/vad-web/dist/models/silero.js";
import * as ort from "../spelling/ort.wasm.min.mjs";

export async function detector(signal) {
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmPaths = new URL("../spelling/", import.meta.url).href;
    const model = await Silero.new(ort, async () => {
        const r = await fetch(new URL("silero.onnx", import.meta.url), { signal });
        if (!r.ok) throw Error("Missing voice detector");
        return r.arrayBuffer();
    });
    // Each turn gets a fresh frame buffer. Serialize inference across rapid retries.
    let queue = Promise.resolve();
    const enqueue = (work) => {
        const result = queue.then(work);
        queue = result.catch(() => {});
        return result;
    };
    function release() {
        enqueue(() => model.release());
    }
    if (signal.aborted) {
        release();
        signal.throwIfAborted();
    }
    signal.addEventListener("abort", release, { once: true });
    return () => {
        const vad = new FrameProcessor(
            model.process,
            model.reset_state,
            {
                positiveSpeechThreshold: 0.4,
                negativeSpeechThreshold: 0.24,
                redemptionMs: 700,
                // Keep quiet initial syllables when speech is detected late.
                preSpeechPadMs: 1280,
                minSpeechMs: 150,
                submitUserSpeechOnPause: true,
            },
            32,
        );
        enqueue(() => {
            model.reset_state();
            vad.resume();
        });
        let closed = false;
        return {
            push: (frame, event) => enqueue(() => !closed && vad.process(frame, event)),
            finish: (event) => enqueue(() => !closed && vad.endSegment(event)),
            cancel: () => {
                closed = true;
            },
        };
    };
}
