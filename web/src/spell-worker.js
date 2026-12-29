// Loaded only after the shopkeeper requests suggestions. No network input contains a query.
import * as ort from "./ort.wasm.min.mjs";

ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL("./", self.location.href).href;
async function load() {
    const session = (name) =>
        ort.InferenceSession.create(new URL(name, self.location.href).href, {
            executionProviders: ["wasm"],
        });
    const [vocab, encoder, decoder] = await Promise.all([
        fetch("./vocab.json").then((response) => response.json()),
        session("indicxlit_encoder.onnx"),
        session("indicxlit_decoder_v2.onnx"),
    ]);
    return { vocab, encoder, decoder };
}

function tensor(ids) {
    return new ort.Tensor("int64", BigInt64Array.from(ids, BigInt), [1, ids.length]);
}

// IndicXlit starts decoding with EOS. Keep three prefixes and score their next
// characters with log probabilities so different prefixes can be compared.
async function spell({ vocab, encoder, decoder }, word) {
    const { eos } = vocab.special_tokens;
    const input = ["__hi__", ...word].map((c) => vocab.src.indexOf(c));
    const { encoder_out } = await encoder.run({ src_tokens: tensor([...input, eos]) });
    let beams = [{ ids: [eos], score: 0 }];
    const done = [];
    for (let step = 0; step < 24 && beams.length; step++) {
        const next = [];
        for (const { ids, score } of beams) {
            const { decoder_out } = await decoder.run({ encoder_out, prev_tokens: tensor(ids) });
            const logits = decoder_out.data.subarray(-vocab.tgt.length);
            const max = Math.max(...logits);
            const normalizer = max + Math.log(logits.reduce((sum, x) => sum + Math.exp(x - max), 0));
            const best = Array.from(logits.keys())
                .sort((a, b) => logits[b] - logits[a])
                .slice(0, 3);
            for (const id of best) {
                const value = score + logits[id] - normalizer;
                if (id === eos) {
                    if (step)
                        done.push({
                            word: ids
                                .slice(1)
                                .map((i) => vocab.tgt[i])
                                .join(""),
                            score: value,
                        });
                } else if (/^[\u0900-\u0963]+$/u.test(vocab.tgt[id])) {
                    next.push({ ids: [...ids, id], score: value });
                }
            }
        }
        beams = next.sort((a, b) => b.score - a.score).slice(0, 3);
        done.sort((a, b) => b.score - a.score);
        if (done.length >= 3 && beams[0]?.score <= done[2].score) break;
    }
    return done.slice(0, 3).map((d) => d.word);
}

let model;
self.onmessage = async ({ data }) => {
    try {
        if (!/^[a-z]{3,18}$/.test(data)) throw Error("Invalid word");
        model ??= load();
        self.postMessage(await spell(await model, data));
    } catch {
        self.postMessage(null);
    }
};
