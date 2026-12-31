// Standalone speech command. Input text and output samples only live in RAM.
// SPDX-License-Identifier: GPL-3.0-or-later
import ESpeakNG from "./espeak-ng.js";
self.onmessage = async ({data}) => {
    try {
        const engine = await ESpeakNG({
            arguments: ["-v", "hi", "-s", "150", "-w", "reply.wav", "--", data],
            print: () => {}, printErr: () => {},
        });
        const wav = engine.FS.readFile("reply.wav");
        if (wav.length < 46) throw Error("empty");
        self.postMessage(wav.buffer, [wav.buffer]);
    } catch {
        self.postMessage(null);
    }
};
