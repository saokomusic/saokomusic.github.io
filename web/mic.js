// Pasa el sonido del micrófono a la página en trozos (para reconocer canciones).
registerProcessor("mic", class extends AudioWorkletProcessor {
  process(i) { if (i[0][0]) this.port.postMessage(i[0][0].slice()); return true; }
});
