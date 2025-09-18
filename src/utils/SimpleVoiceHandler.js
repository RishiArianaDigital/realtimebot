/**
 * Simple Voice Handler - Connects to the simple audio server for voice communication
 */

class SimpleVoiceHandler {
    constructor() {
        this.ws = null;
        this.mediaRecorder = null;
        this.audioContext = null;
        this.isRecording = false;
        this.isConnected = false;
        this.audioQueue = [];
        this.isPlayingAudio = false;
        this.nextPlayTime = 0;

        // Event callbacks
        this.onConnectionChange = null;
        this.onError = null;
        this.onLog = null;
    }

    async connect() {
        try {
            if (this.onLog) this.onLog('Connecting to voice server...', 'info');

            this.ws = new WebSocket('ws://localhost:8003/simple-voice');

            this.ws.onopen = () => {
                this.isConnected = true;
                if (this.onConnectionChange) this.onConnectionChange(true);
                if (this.onLog) this.onLog('✅ Connected to voice server', 'success');
            };

            this.ws.onmessage = (event) => {
                const data = JSON.parse(event.data);
                this.handleServerMessage(data);
            };

            this.ws.onclose = () => {
                this.isConnected = false;
                if (this.onConnectionChange) this.onConnectionChange(false);
                if (this.onLog) this.onLog('❌ Disconnected from voice server', 'error');
            };

            this.ws.onerror = (error) => {
                if (this.onError) this.onError(`WebSocket error: ${error}`);
            };

        } catch (error) {
            if (this.onError) this.onError(`Connection error: ${error}`);
        }
    }

    handleServerMessage(data) {
        if (data.type === 'openai_event') {
            const event = data.event;
            const eventType = event.type;

            if (eventType === 'input_audio_buffer.speech_started') {
                if (this.onLog) this.onLog('🎤 Speech detected', 'info');
            } else if (eventType === 'input_audio_buffer.speech_stopped') {
                if (this.onLog) this.onLog('🤐 Speech stopped', 'info');
            } else if (eventType === 'response.audio.delta') {
                if (this.onLog) this.onLog('🔊 Receiving audio response', 'info');
            } else if (eventType === 'session.created') {
                if (this.onLog) this.onLog('🎉 Voice session ready', 'success');
            }

        } else if (data.type === 'audio') {
            // Play audio from OpenAI
            this.playAudio(data.data);
        }
    }

    async startRecording() {
        if (!this.isConnected) {
            if (this.onError) this.onError('Not connected to voice server');
            return;
        }

        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    sampleRate: 24000,
                    channelCount: 1,
                    echoCancellation: true,
                    noiseSuppression: true
                }
            });

            // Set up Audio Context for PCM16 processing
            if (!this.audioContext) {
                this.audioContext = new (window.AudioContext || window.webkitAudioContext)({
                    sampleRate: 24000
                });
            }

            // Create audio processor for PCM16 conversion
            const source = this.audioContext.createMediaStreamSource(stream);
            const processor = this.audioContext.createScriptProcessor(4096, 1, 1);

            processor.onaudioprocess = (event) => {
                if (!this.isRecording || !this.isConnected) {
                    return; // Skip processing if not recording or not connected
                }

                const inputBuffer = event.inputBuffer;
                const inputData = inputBuffer.getChannelData(0);

                // Check for actual audio signal (not just silence)
                let hasSignal = false;
                for (let i = 0; i < inputData.length; i++) {
                    if (Math.abs(inputData[i]) > 0.01) {
                        hasSignal = true;
                        break;
                    }
                }

                if (!hasSignal) {
                    return; // Skip silent audio
                }

                // Convert Float32 to PCM16
                const pcm16Buffer = new Int16Array(inputData.length);
                for (let i = 0; i < inputData.length; i++) {
                    pcm16Buffer[i] = Math.max(-32768, Math.min(32767, inputData[i] * 32767));
                }

                // Send PCM16 data to server
                this.sendAudioToServer(pcm16Buffer);
            };

            source.connect(processor);
            processor.connect(this.audioContext.destination);

            this.isRecording = true;
            this.processor = processor;
            this.mediaStream = stream;

            if (this.onLog) this.onLog('🎤 Voice recording started', 'success');

        } catch (error) {
            if (this.onError) this.onError(`Recording error: ${error.message}`);
        }
    }

    stopRecording() {
        if (this.mediaStream) {
            this.mediaStream.getTracks().forEach(track => track.stop());
            this.mediaStream = null;
        }

        if (this.processor) {
            this.processor.disconnect();
            this.processor = null;
        }

        if (this.audioContext) {
            this.audioContext.close();
            this.audioContext = null;
        }

        this.isRecording = false;

        if (this.onLog) this.onLog('🛑 Voice recording stopped', 'info');
    }

    sendAudioToServer(pcm16Buffer) {
        try {
            if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
                if (this.onError) this.onError('WebSocket not connected');
                return;
            }

            if (!pcm16Buffer || pcm16Buffer.length === 0) {
                return; // Skip empty buffers
            }

            // Convert PCM16 to base64
            const bytes = new Uint8Array(pcm16Buffer.buffer);
            const base64Audio = btoa(String.fromCharCode(...bytes));

            if (base64Audio.length === 0) {
                return; // Skip empty audio data
            }

            this.ws.send(JSON.stringify({
                type: 'audio',
                data: base64Audio
            }));

        } catch (error) {
            if (this.onError) this.onError(`Send audio error: ${error.message}`);
        }
    }

    async playAudio(base64Audio) {
        try {
            if (!this.audioContext) {
                this.audioContext = new (window.AudioContext || window.webkitAudioContext)({
                    sampleRate: 24000
                });
                await this.audioContext.resume();
            }

            // Decode base64 to raw bytes
            const binaryString = atob(base64Audio);
            const bytes = new Uint8Array(binaryString.length);
            for (let i = 0; i < binaryString.length; i++) {
                bytes[i] = binaryString.charCodeAt(i);
            }

            // Convert bytes to PCM16 samples (Little-endian)
            const samples = new Int16Array(bytes.buffer);

            // Create AudioBuffer and convert PCM16 to Float32
            const audioBuffer = this.audioContext.createBuffer(1, samples.length, 24000);
            const channelData = audioBuffer.getChannelData(0);

            // Convert PCM16 to Float32
            for (let i = 0; i < samples.length; i++) {
                channelData[i] = samples[i] / 32768.0;
            }

            // Queue this audio chunk for sequential playback
            this.audioQueue.push(audioBuffer);

            // Start playing if not already playing
            if (!this.isPlayingAudio) {
                this.playNextChunk();
            }

            if (this.onLog) this.onLog(`🎵 Playing audio response`, 'success');

        } catch (error) {
            if (this.onError) this.onError(`Audio play error: ${error.message}`);
        }
    }

    playNextChunk() {
        if (this.audioQueue.length === 0) {
            this.isPlayingAudio = false;
            this.nextPlayTime = 0;
            return;
        }

        this.isPlayingAudio = true;

        // Get next audio chunk
        const audioBuffer = this.audioQueue.shift();

        const source = this.audioContext.createBufferSource();
        source.buffer = audioBuffer;

        // Add gain node for volume control
        const gainNode = this.audioContext.createGain();
        gainNode.gain.value = 1.0;
        source.connect(gainNode);
        gainNode.connect(this.audioContext.destination);

        // Calculate when to start this chunk for seamless playback
        const currentTime = this.audioContext.currentTime;
        const startTime = Math.max(currentTime, this.nextPlayTime);

        // Update next play time
        this.nextPlayTime = startTime + audioBuffer.duration;

        // Schedule next chunk when this one finishes
        source.onended = () => {
            this.playNextChunk();
        };

        source.start(startTime);
    }

    disconnect() {
        this.stopRecording();

        if (this.ws) {
            this.ws.close();
            this.ws = null;
        }

        this.isConnected = false;
        if (this.onConnectionChange) this.onConnectionChange(false);
    }

    // Getter methods
    get connected() {
        return this.isConnected;
    }

    get recording() {
        return this.isRecording;
    }
}

export default SimpleVoiceHandler;