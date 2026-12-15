// Chuyển giọng nói thành chữ ngay trên máy (không gửi âm thanh đi đâu).
// Mô hình PhoWhisper của VinAI (bản ONNX cho Transformers.js), tải một lần rồi lưu trong trình duyệt.
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';

env.allowLocalModels = false;
env.useBrowserCache = true;

const MODELS = { base: 'huuquyet/PhoWhisper-base', small: 'huuquyet/PhoWhisper-small' };
let asr = null, current = '', useLang = true;

async function load(model, gpu) {
  const key = model + (gpu ? ':gpu' : ':cpu');
  if (asr && current === key) return;
  if (asr) { try { await asr.dispose(); } catch (e) { /* bỏ qua */ } asr = null; current = ''; }
  const files = {};
  const progress_callback = (p) => {
    if (p.status === 'progress' && p.file) {
      files[p.file] = { l: p.loaded || 0, t: p.total || 0 };
      let l = 0, t = 0; for (const f of Object.values(files)) { l += f.l; t += f.t; }
      postMessage({ type: 'loading', loaded: l, total: t });
    }
  };
  const opts = gpu
    ? { device: 'webgpu', dtype: { encoder_model: 'fp32', decoder_model_merged: 'q8' }, progress_callback }
    : { device: 'wasm', dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' }, progress_callback };
  try {
    asr = await pipeline('automatic-speech-recognition', MODELS[model], opts);
  } catch (e) {
    if (!gpu) throw e;
    // Card đồ họa không chạy được thì quay về CPU.
    postMessage({ type: 'note', text: 'Máy không dùng được card đồ họa, chuyển sang chạy bằng CPU.' });
    asr = await pipeline('automatic-speech-recognition', MODELS[model],
      { device: 'wasm', dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' }, progress_callback });
  }
  current = key;
}

self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'load') {
      await load(m.model, m.gpu);
      postMessage({ id: m.id, type: 'ok' });
    } else if (m.type === 'run') {
      await load(m.model, m.gpu);
      let out;
      if (useLang) {
        try { out = await asr(m.audio, { language: 'vietnamese', task: 'transcribe' }); }
        catch (err) { useLang = false; }
      }
      if (!out) out = await asr(m.audio);
      postMessage({ id: m.id, type: 'ok', text: (out && out.text) || '' });
    }
  } catch (err) {
    postMessage({ id: m.id, type: 'err', error: String((err && err.message) || err) });
  }
};
