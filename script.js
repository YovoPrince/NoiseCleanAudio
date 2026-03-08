// === DOM ELEMENTS ===
const recordButton = document.getElementById("recordButton");
const recordStatus = document.getElementById("recordStatus");
const fileInput = document.getElementById("fileInput");
const cleanButton = document.getElementById("cleanButton");
const preview = document.querySelector(".preview");
const canvas = document.getElementById("voiceVisualizer");
const canvasCtx = canvas.getContext("2d");
const fileNameDisplay = document.getElementById("fileName");

// === GLOBAL VARIABLES ===
let mediaRecorder;
let audioChunks = [];
let isRecording = false;
let audioContext = new (window.AudioContext || window.webkitAudioContext)();
let uploadedBlob;
let lastBlob;
let visualizerAnimationId;

// === REUSABLE WAVEFORM FUNCTION ===
function animateWave(audioElem, canvasElem){
    const canvasCtx = canvasElem.getContext("2d");
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const source = audioCtx.createMediaElementSource(audioElem);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);
    analyser.connect(audioCtx.destination);
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    function draw(){
        if(audioElem.paused || audioElem.ended){
            canvasCtx.clearRect(0,0,canvasElem.width,canvasElem.height);
            return;
        }
        requestAnimationFrame(draw);

        analyser.getByteFrequencyData(dataArray);

        canvasCtx.fillStyle = "rgba(0,0,0,0.1)";
        canvasCtx.fillRect(0,0,canvasElem.width,canvasElem.height);

        const barWidth = (canvasElem.width / bufferLength) * 2.5;
        let x = 0;
        for(let i=0;i<bufferLength;i++){
            const barHeight = dataArray[i]/2;
            canvasCtx.fillStyle = `rgb(${barHeight+100},50,255)`;
            canvasCtx.fillRect(x, canvasElem.height-barHeight, barWidth, barHeight);
            x+=barWidth+1;
        }
    }

    audioElem.addEventListener("play", ()=>{
        if(audioCtx.state === "suspended") audioCtx.resume();
        draw();
    });
}

// === RECORDING ===
recordButton.addEventListener("click", async () => {
    if (!isRecording) {
        if(audioContext.state === "suspended") await audioContext.resume();
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

        // Setup analyzer for waveform
        const sourceStream = audioContext.createMediaStreamSource(stream);
        const analyser = audioContext.createAnalyser();
        analyser.fftSize = 256;
        sourceStream.connect(analyser);
        const bufferLength = analyser.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);

        function drawVisualizer() {
            canvasCtx.fillStyle = "rgba(0,0,0,0.1)";
            canvasCtx.fillRect(0, 0, canvas.width, canvas.height);

            const barWidth = (canvas.width / bufferLength) * 2.5;
            let x = 0;
            analyser.getByteFrequencyData(dataArray);

            for (let i = 0; i < bufferLength; i++) {
                const barHeight = dataArray[i] / 2;
                canvasCtx.fillStyle = `rgb(${barHeight+100},50,255)`;
                canvasCtx.fillRect(x, canvas.height - barHeight, barWidth, barHeight);
                x += barWidth + 1;
            }

            visualizerAnimationId = requestAnimationFrame(drawVisualizer);
        }

        drawVisualizer();

        // MediaRecorder setup
        mediaRecorder = new MediaRecorder(stream);
        audioChunks = [];
        mediaRecorder.ondataavailable = e => audioChunks.push(e.data);
        mediaRecorder.onstop = () => {
            const blob = new Blob(audioChunks, { type: "audio/mp3" });
            lastBlob = blob;
            uploadedBlob = blob;
            const url = URL.createObjectURL(blob);

            // Show recorded audio + waveform
            const previewAudio = document.createElement("audio");
            previewAudio.controls = true;
            previewAudio.src = url;

            const waveCanvas = document.createElement("canvas");
            waveCanvas.width = preview.offsetWidth;
            waveCanvas.height = 50;

            preview.innerHTML = "Recorded Audio:";
            preview.appendChild(waveCanvas);
            preview.appendChild(previewAudio);

            animateWave(previewAudio, waveCanvas);

            recordStatus.textContent = "Recording stopped";
            recordButton.textContent = "Start Recording";
            recordButton.classList.remove("recording");
            isRecording = false;

            cancelAnimationFrame(visualizerAnimationId);
            canvasCtx.clearRect(0, 0, canvas.width, canvas.height);
        };

        mediaRecorder.start();
        isRecording = true;
        recordStatus.textContent = "Recording...";
        recordButton.textContent = "Stop Recording";
        recordButton.classList.add("recording");

    } else {
        mediaRecorder.stop();
    }
});

// === FILE UPLOAD ===
fileInput.addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if(!file) return;

    fileNameDisplay.textContent = file.name;
    uploadedBlob = file;
    lastBlob = file;

    preview.innerHTML = "Audio loaded and ready:";

    const previewAudio = document.createElement("audio");
    previewAudio.controls = true;
    previewAudio.src = URL.createObjectURL(file);

    const waveCanvas = document.createElement("canvas");
    waveCanvas.width = preview.offsetWidth;
originalCanvas.width = preview.offsetWidth;
enhancedCanvas.width = preview.offsetWidth;

    preview.appendChild(waveCanvas);
    preview.appendChild(previewAudio);

    animateWave(previewAudio, waveCanvas);
});

// === NOISE REMOVAL & VOICE ENHANCEMENT WITH BEFORE/AFTER ===
cleanButton.addEventListener("click", async () => {
    if(!lastBlob) return alert("No recording or upload yet!");
    if(audioContext.state === "suspended") await audioContext.resume();

    const arrayBuffer = await lastBlob.arrayBuffer();
    const decoded = await audioContext.decodeAudioData(arrayBuffer);

    const offlineContext = new OfflineAudioContext(decoded.numberOfChannels, decoded.length, decoded.sampleRate);
    const source = offlineContext.createBufferSource();
    source.buffer = decoded;

    // Band-pass filter (voice frequencies)
    const filter = offlineContext.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1000;
    filter.Q.value = 1;

    // Gain boost
    const gainNode = offlineContext.createGain();
    gainNode.gain.value = 1.5;

    // Connect nodes
    source.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(offlineContext.destination);
    source.start();

    const renderedBuffer = await offlineContext.startRendering();
    const enhancedBlob = bufferToWave(renderedBuffer, renderedBuffer.length);
    const enhancedURL = URL.createObjectURL(enhancedBlob);

    preview.innerHTML = "<h3>Before & After:</h3>";

    // Original audio + waveform
    const originalAudio = document.createElement("audio");
    originalAudio.controls = true;
    originalAudio.src = URL.createObjectURL(lastBlob);

    const originalCanvas = document.createElement("canvas");
    originalCanvas.width = preview.offsetWidth;
    originalCanvas.height = 50;

    preview.appendChild(originalCanvas);
    preview.appendChild(originalAudio);
    animateWave(originalAudio, originalCanvas);

    // Enhanced audio + waveform
    const enhancedAudio = document.createElement("audio");
    enhancedAudio.controls = true;
    enhancedAudio.src = enhancedURL;

    const enhancedCanvas = document.createElement("canvas");
    enhancedCanvas.width = preview.offsetWidth;
    enhancedCanvas.height = 50;

    preview.appendChild(enhancedCanvas);
    preview.appendChild(enhancedAudio);
    animateWave(enhancedAudio, enhancedCanvas);

    // Download link
    const downloadLink = document.createElement("a");
    downloadLink.href = enhancedURL;
    downloadLink.download = "enhanced_audio.wav";
    downloadLink.textContent = "Download Enhanced Audio";
    downloadLink.style.display = "block";
    downloadLink.style.marginTop = "10px";

    preview.appendChild(downloadLink);
});

// === HELPER: Convert AudioBuffer to WAV ===
function bufferToWave(abuffer, len) {
    const numOfChan = abuffer.numberOfChannels,
          length = len * numOfChan * 2 + 44,
          buffer = new ArrayBuffer(length),
          view = new DataView(buffer),
          channels = [],
          sampleRate = abuffer.sampleRate;
    let offset = 0, pos = 0;

    function setUint16(data){ view.setUint16(pos, data, true); pos+=2; }
    function setUint32(data){ view.setUint32(pos, data, true); pos+=4; }

    setUint32(0x46464952); setUint32(length - 8); setUint32(0x45564157);
    setUint32(0x20746d66); setUint32(16); setUint16(1); setUint16(numOfChan);
    setUint32(sampleRate); setUint32(sampleRate*numOfChan*2); setUint16(numOfChan*2); setUint16(16);
    setUint32(0x61746164); setUint32(length - pos - 4);

    for(let i=0;i<numOfChan;i++) channels.push(abuffer.getChannelData(i));

    while(pos<length){
        for(let i=0;i<numOfChan;i++){
            let sample = Math.max(-1, Math.min(1, channels[i][offset]));
            view.setInt16(pos, sample<0? sample*0x8000 : sample*0x7FFF, true);
            pos+=2;
        }
        offset++;
    }

    return new Blob([buffer], {type:"audio/wav"});
}