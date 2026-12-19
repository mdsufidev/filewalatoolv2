/**
 * neuralWorkerScript.ts
 * Background Web Worker script for 100% client-side GFPGAN face restoration.
 * Offloads heavy generative neural networks to an isolated worker thread using WebGPU / WASM,
 * ensuring the main UI thread never freezes.
 */

export const NEURAL_WORKER_CODE = `
var ortInstance = null;
var modelSessions = {};
var webGpuBlacklisted = {};

var CACHE_NAME = 'filewala-neural-models-v1';
var ORT_CDN = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/ort.all.min.js';
var WASM_PATH = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';

async function loadOrtInWorker() {
  if (ortInstance) return ortInstance;
  if (typeof self.ort !== 'undefined') {
    ortInstance = self.ort;
    return ortInstance;
  }
  importScripts(ORT_CDN);
  var ort = self.ort;
  if (!ort) throw new Error('Failed to bind self.ort in Worker');
  ort.env.wasm.wasmPaths = WASM_PATH;
  ort.env.wasm.simd = true;
  var isIsolated = typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated;
  var halfCores = Math.min(4, Math.max(2, Math.floor(((self.navigator && self.navigator.hardwareConcurrency) || 4) / 2)));
  ort.env.wasm.numThreads = isIsolated ? halfCores : 1;
  ort.env.wasm.proxy = false;
  ortInstance = ort;
  return ortInstance;
}

async function fetchModelWithProgress(url, cache, onProgress, timeoutMs) {
  var controller = null;
  var timer = null;
  if (timeoutMs && typeof AbortController !== 'undefined') {
    controller = new AbortController();
    timer = setTimeout(function() { controller.abort(); }, timeoutMs);
  }

  try {
    var response = await fetch(url, controller ? { signal: controller.signal } : {});
    if (timer) clearTimeout(timer);
    if (!response.ok) throw new Error('HTTP ' + response.status + ' fetching model');

    var total = parseInt(response.headers.get('content-length') || '0', 10);
    if (!response.body || total === 0) {
      var buf = await response.arrayBuffer();
      if (cache) {
        try { await cache.put(url, new Response(buf.slice(0))); } catch (e) {}
      }
      return buf;
    }

    var reader = response.body.getReader();
    var received = 0;
    var chunks = [];
    while (true) {
      var res = await reader.read();
      if (res.done) break;
      chunks.push(res.value);
      received += res.value.length;
      var pct = Math.min(55, 10 + Math.round((received / total) * 45));
      var mb = (received / (1024 * 1024)).toFixed(1);
      var totalMb = (total / (1024 * 1024)).toFixed(1);
      onProgress(pct, 'Downloading Face Model (' + mb + ' / ' + totalMb + ' MB)...');
    }
    var combined = new Uint8Array(received);
    var offset = 0;
    for (var i = 0; i < chunks.length; i++) {
      combined.set(chunks[i], offset);
      offset += chunks[i].length;
    }
    var finalBuf = combined.buffer;
    if (cache) {
      try { await cache.put(url, new Response(finalBuf.slice(0))); } catch (e) {}
    }
    return finalBuf;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function getModelBufferInWorker(url, onProgress) {
  var mirrorUrl = url.replace('https://huggingface.co/', 'https://hf-mirror.com/');
  if (typeof self.caches !== 'undefined') {
    try {
      var cache = await self.caches.open(CACHE_NAME);
      var matched = await cache.match(url);
      if (!matched && mirrorUrl !== url) matched = await cache.match(mirrorUrl);
      if (matched) {
        onProgress(30, 'Loaded AI weights from local cache');
        return await matched.arrayBuffer();
      }
      onProgress(10, 'Downloading quantized AI model from CDN...');
      try {
        return await fetchModelWithProgress(url, cache, onProgress, 10000);
      } catch (errPrimary) {
        if (mirrorUrl !== url) {
          console.warn('Primary HF download slow/failed, switching to mirror:', errPrimary);
          onProgress(12, 'Switching to backup AI mirror...');
          return await fetchModelWithProgress(mirrorUrl, cache, onProgress, 45000);
        }
        throw errPrimary;
      }
    } catch (e) {
      console.warn('Cache error in worker, falling back to direct fetch', e);
    }
  }
  try {
    var r = await fetch(url);
    if (r.ok) return await r.arrayBuffer();
  } catch (errDirect) {}
  if (mirrorUrl !== url) {
    var mr = await fetch(mirrorUrl);
    if (!mr.ok) throw new Error('HTTP ' + mr.status + ' fetching AI model');
    return await mr.arrayBuffer();
  }
  throw new Error('Failed to fetch AI model from CDN');
}

async function getSessionInWorker(modelKey, modelUrl, hasWebGPU, onProgress) {
  if (webGpuBlacklisted[modelKey]) hasWebGPU = false;
  var key = modelKey + '_' + (hasWebGPU ? 'gpu' : 'wasm');
  if (modelSessions[key]) return modelSessions[key];

  var ort = await loadOrtInWorker();
  var buffer = await getModelBufferInWorker(modelUrl, onProgress);

  onProgress(60, hasWebGPU ? 'Compiling WebGPU AI Shaders...' : 'Initializing SIMD WASM CPU Engine...');

  var session = null;
  var optLevel = modelKey === 'nafnet-deblur' ? 'basic' : 'all';
  var wasmBackupBuffer = buffer.slice(0);
  if (hasWebGPU && typeof self.navigator !== 'undefined' && self.navigator.gpu) {
    try {
      session = await ort.InferenceSession.create(buffer, {
        executionProviders: ['webgpu', 'wasm'],
        graphOptimizationLevel: optLevel
      });
    } catch (err) {
      console.warn('Worker WebGPU session init failed, falling back to WASM:', err);
    }
  }

  if (!session) {
    session = await ort.InferenceSession.create(wasmBackupBuffer, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: optLevel
    });
  }

  modelSessions[key] = session;
  return session;
}

self.onmessage = async function(e) {
  var msg = e.data;
  if (!msg) return;

  if (msg.type === 'release_session') {
    var targetPrefix = (msg.modelKey || '') + '_';
    for (var sk in modelSessions) {
      if (sk.indexOf(targetPrefix) === 0 && modelSessions[sk]) {
        try {
          if (typeof modelSessions[sk].release === 'function') {
            await modelSessions[sk].release();
          }
        } catch (relErr) {}
        delete modelSessions[sk];
      }
    }
    self.postMessage({ type: 'released', id: msg.id });
    return;
  }

  if (msg.type !== 'restore_patch') return;

  var id = msg.id;
  var patchBuffer = msg.patchBuffer;
  var patchDim = msg.patchDim || 512;
  var patchW = msg.patchWidth || patchDim;
  var patchH = msg.patchHeight || patchDim;
  var modelKey = msg.modelKey;
  var modelUrl = msg.modelUrl;
  var hasWebGPU = !!msg.hasWebGPU;
  var inputRange = msg.inputRange || 'minus1_1';

  function sendProgress(pct, stage) {
    self.postMessage({ type: 'progress', id: id, percent: pct, stage: stage });
  }

  try {
    sendProgress(12, 'Preparing tensor in background...');

    var patchData = new Uint8ClampedArray(patchBuffer);
    var planeSize = patchW * patchH;
    var plane2 = planeSize * 2;
    var float32Data = new Float32Array(3 * planeSize);
    if (inputRange === 'zero_1') {
      var inv255 = 1.0 / 255.0;
      for (var i = 0; i < planeSize; i++) {
        var idx0 = i * 4;
        float32Data[i] = patchData[idx0] * inv255;
        float32Data[planeSize + i] = patchData[idx0 + 1] * inv255;
        float32Data[plane2 + i] = patchData[idx0 + 2] * inv255;
      }
    } else {
      var inv1275 = 1.0 / 127.5;
      // GFPGAN expects [-1.0, 1.0] range
      for (var i = 0; i < planeSize; i++) {
        var idx = i * 4;
        float32Data[i] = patchData[idx] * inv1275 - 1.0;
        float32Data[planeSize + i] = patchData[idx + 1] * inv1275 - 1.0;
        float32Data[plane2 + i] = patchData[idx + 2] * inv1275 - 1.0;
      }
    }

    var session = await getSessionInWorker(modelKey, modelUrl, hasWebGPU, sendProgress);
    var ort = ortInstance;
    var inputTensor = new ort.Tensor('float32', float32Data, [1, 3, patchH, patchW]);

    sendProgress(70, 'Running Generative Face Prior reconstruction...');

    var inputName = session.inputNames[0];
    var outputName = session.outputNames[0];
    var feeds = {};
    feeds[inputName] = inputTensor;

    // Handle extra inputs if any
    if (session.inputNames.length > 1) {
      for (var k = 1; k < session.inputNames.length; k++) {
        var extraName = session.inputNames[k];
        feeds[extraName] = new ort.Tensor('float64', new Float64Array([0.7]), [1]);
      }
    }

    async function executeWorkerInference(targetSession, targetFeeds) {
      try {
        return await targetSession.run(targetFeeds);
      } catch (runErr) {
        var errMsg = (runErr && runErr.message) || String(runErr);
        // Automatic type rectification if model expects float instead of double or vice versa
        if (errMsg.indexOf('expected: (tensor(double))') !== -1 || errMsg.indexOf('expected: (tensor(float))') !== -1) {
          var useDouble = errMsg.indexOf('expected: (tensor(double))') !== -1;
          for (var j = 1; j < targetSession.inputNames.length; j++) {
            var extraInput = targetSession.inputNames[j];
            targetFeeds[extraInput] = useDouble
              ? new ort.Tensor('float64', new Float64Array([0.7]), [1])
              : new ort.Tensor('float32', new Float32Array([0.7]), [1]);
          }
          return await targetSession.run(targetFeeds);
        }
        throw runErr;
      }
    }

    var results = null;
    var usedWebGPU = hasWebGPU;
    try {
      results = await executeWorkerInference(session, feeds);
    } catch (runErr) {
      if (usedWebGPU) {
        console.warn('Worker WebGPU run failed, falling back to CPU WASM:', runErr);
        webGpuBlacklisted[modelKey] = true;
        var gpuKey = modelKey + '_gpu';
        if (modelSessions[gpuKey]) {
          try { if (typeof modelSessions[gpuKey].release === 'function') await modelSessions[gpuKey].release(); } catch (e) {}
          delete modelSessions[gpuKey];
        }
        sendProgress(75, 'Switching to CPU WebAssembly in background...');
        var wasmSession = await getSessionInWorker(modelKey, modelUrl, false, sendProgress);
        results = await executeWorkerInference(wasmSession, feeds);
        usedWebGPU = false;
      } else {
        throw runErr;
      }
    }

    sendProgress(90, 'Unpacking photorealistic facial features...');

    // Function to extract output tensor and decode with automatic layout & stripe correction
    async function decodeInferenceResults(currResults, currSession, isWebGpuAttempt) {
      var outputTensor = null;
      if (currResults['output']) outputTensor = currResults['output'];
      else if (currResults['y']) outputTensor = currResults['y'];
      else if (currResults['graph_output_cast_0']) outputTensor = currResults['graph_output_cast_0'];

      if (!outputTensor) {
        for (var outKey in currResults) {
          var cand = currResults[outKey];
          if (cand && cand.data && cand.data.length >= patchW * patchH * 3) {
            outputTensor = cand;
            break;
          }
        }
      }

      if (!outputTensor) {
        outputTensor = currResults[currSession.outputNames[0]];
      }

      var outData = outputTensor.data;
      var dims = outputTensor.dims || [];

      var outPatchW = patchW;
      var outPatchH = patchH;
      var explicitNHWC = false;
      var hasExplicitLayout = false;

      if (dims && dims.length === 4) {
        if (dims[3] === 3) {
          explicitNHWC = true;
          hasExplicitLayout = true;
          outPatchH = dims[1];
          outPatchW = dims[2];
        } else if (dims[1] === 3) {
          explicitNHWC = false;
          hasExplicitLayout = true;
          outPatchH = dims[2];
          outPatchW = dims[3];
        }
      }

      // Dynamic output range detection across the full tensor (handles [-1, 1], [0, 1], [0, 255])
      var minVal = 999999;
      var maxVal = -999999;
      var sampleStep = Math.max(1, Math.floor(outData.length / 4096));
      for (var m = 0; m < outData.length; m += sampleStep) {
        var val = outData[m];
        if (val < minVal) minVal = val;
        if (val > maxVal) maxVal = val;
      }

      var isMinusOne = inputRange !== 'zero_1' && minVal < -0.15;
      var isZeroOne = !isMinusOne && maxVal <= 2.0;

      function toU8(v) {
        var px;
        if (isMinusOne) {
          px = Math.round((v + 1.0) * 127.5);
        } else if (isZeroOne) {
          px = Math.round(v * 255.0);
        } else {
          px = Math.round(v);
        }
        return px < 0 ? 0 : px > 255 ? 255 : px;
      }

      var totalPixels = outPatchW * outPatchH;

      function unpackPlanarNCHW() {
        var buf = new Uint8ClampedArray(totalPixels * 4);
        var pSize = totalPixels;
        for (var p = 0; p < pSize; p++) {
          var d = p * 4;
          buf[d]     = toU8(outData[p]);
          buf[d + 1] = toU8(outData[pSize + p]);
          buf[d + 2] = toU8(outData[pSize * 2 + p]);
          buf[d + 3] = 255;
        }
        return buf;
      }

      function unpackInterleavedNHWC() {
        var buf = new Uint8ClampedArray(totalPixels * 4);
        for (var p = 0; p < totalPixels; p++) {
          var s = p * 3;
          var d = p * 4;
          buf[d]     = toU8(outData[s]);
          buf[d + 1] = toU8(outData[s + 1]);
          buf[d + 2] = toU8(outData[s + 2]);
          buf[d + 3] = 255;
        }
        return buf;
      }

      function measureStripeRatio(buf) {
        var sampleYStart = Math.round(outPatchH * 0.35);
        var sampleYEnd = Math.round(outPatchH * 0.65);
        var horizGrad = 0;
        var vertGrad = 0;
        var count = 0;

        for (var y = sampleYStart; y < sampleYEnd; y += 4) {
          for (var x = 64; x < outPatchW - 64; x += 4) {
            var idx = (y * outPatchW + x) * 4;
            var idxRight = (y * outPatchW + (x + 1)) * 4;
            var idxDown = ((y + 1) * outPatchW + x) * 4;

            var lum = 0.299 * buf[idx] + 0.587 * buf[idx + 1] + 0.114 * buf[idx + 2];
            var lumRight = 0.299 * buf[idxRight] + 0.587 * buf[idxRight + 1] + 0.114 * buf[idxRight + 2];
            var lumDown = 0.299 * buf[idxDown] + 0.587 * buf[idxDown + 1] + 0.114 * buf[idxDown + 2];

            horizGrad += Math.abs(lum - lumRight);
            vertGrad += Math.abs(lum - lumDown);
            count++;
          }
        }
        if (count === 0) return 1.0;
        var avgH = horizGrad / count;
        var avgV = vertGrad / count;
        if (avgV < 1.0) return avgH > 10.0 ? 99.0 : 1.0;
        return avgH / avgV;
      }

      var outRgba = explicitNHWC ? unpackInterleavedNHWC() : unpackPlanarNCHW();
      var stripeRatio = measureStripeRatio(outRgba);

      // Only swap NCHW/NHWC when tensor dims did not explicitly specify channel axis
      if (!hasExplicitLayout && stripeRatio > 3.5) {
        var altRgba = explicitNHWC ? unpackPlanarNCHW() : unpackInterleavedNHWC();
        var altStripeRatio = measureStripeRatio(altRgba);
        if (altStripeRatio < stripeRatio) {
          outRgba = altRgba;
          stripeRatio = altStripeRatio;
        }
      }

      // If still severely striped and WebGPU was used, re-run with safe WASM!
      if (isWebGpuAttempt && stripeRatio > 4.0) {
        console.warn('[NeuralWorker] WebGPU driver shader produced vertical striped distortion (ratio ' + stripeRatio.toFixed(1) + '). Re-running on clean CPU WASM...');
        webGpuBlacklisted[modelKey] = true;
        sendProgress(76, 'Switching to Clean CPU Engine (clearing GPU lines)...');
        var wasmSafeSession = await getSessionInWorker(modelKey, modelUrl, false, sendProgress);
        var wasmSafeResults = await executeWorkerInference(wasmSafeSession, feeds);
        return await decodeInferenceResults(wasmSafeResults, wasmSafeSession, false);
      }

      return { outRgba: outRgba, width: outPatchW, height: outPatchH };
    }

    var decoded = await decodeInferenceResults(results, session, usedWebGPU);
    try {
      if (inputTensor && typeof inputTensor.dispose === 'function') inputTensor.dispose();
      if (results) {
        for (var rk in results) {
          if (results[rk] && typeof results[rk].dispose === 'function') results[rk].dispose();
        }
      }
    } catch (dispErr) {}
    var outRgba = decoded.outRgba;
    var outPatchW = decoded.width;
    var outPatchH = decoded.height;

        sendProgress(96, 'Finalizing Studio-grade restored face...');

    self.postMessage(
      {
        type: 'complete',
        id: id,
        buffer: outRgba.buffer,
        width: outPatchW,
        height: outPatchH
      },
      [outRgba.buffer]
    );
  } catch (err) {
    self.postMessage({ type: 'error', id: id, error: (err && err.message) || String(err) });
  }
};
`;
