import { EngineModel, type EngineVoice } from './engineModel';

/** What the browser offers in the thread where sound is calculated; TypeScript does not know about it. */
declare const sampleRate: number;
declare const registerProcessor: (name: string, processor: unknown) => void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}

/** Runs the engine model next to the game, so a slow frame never makes the engine stutter. */
class EngineProcessor extends AudioWorkletProcessor {
  static readonly parameterDescriptors = ['rpm', 'load', 'damage'].map((name) => ({
    name,
    defaultValue: 0,
    automationRate: 'k-rate',
  }));
  private model?: EngineModel;

  constructor(options: { processorOptions: EngineVoice }) {
    super();
    this.model = new EngineModel(sampleRate, options.processorOptions);
    this.port.onmessage = ({ data }: MessageEvent<EngineVoice>) => {
      this.model = new EngineModel(sampleRate, data);
    };
  }
  process(_: unknown, [[out]]: Float32Array[][], { rpm, load, damage }: Record<string, Float32Array>) {
    if (out) this.model?.render(out, { rpm: rpm[0], load: load[0], damage: damage[0] });
    return true;
  }
}
registerProcessor('engine', EngineProcessor);
