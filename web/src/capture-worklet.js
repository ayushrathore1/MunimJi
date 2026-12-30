// Dedicated AudioWorkletProcessor to capture 16 kHz mono PCM in 512-sample frames
// off the main thread without writing anything to disk.
class MunimCaptureProcessor extends AudioWorkletProcessor {
    constructor() {
        super();
        this.buffer = new Float32Array(512);
        this.offset = 0;
    }

    process(inputs) {
        const input = inputs[0]?.[0];
        if (!input) return true;
        let i = 0;
        while (i < input.length) {
            const space = 512 - this.offset;
            const take = Math.min(space, input.length - i);
            this.buffer.set(input.subarray(i, i + take), this.offset);
            this.offset += take;
            i += take;
            if (this.offset === 512) {
                const frame = this.buffer;
                this.port.postMessage(frame, [frame.buffer]);
                this.buffer = new Float32Array(512);
                this.offset = 0;
            }
        }
        return true;
    }
}

registerProcessor("munim-capture", MunimCaptureProcessor);
