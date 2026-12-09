import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, RefreshCw, Send, Square, Trash2 } from 'lucide-react';

const MAX_VOICE_DURATION_SECONDS = 120;
const MAX_VOICE_FILE_SIZE = 10 * 1024 * 1024;
const RECORDING_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/mp4',
  'audio/ogg;codecs=opus'
];

const formatVoiceDuration = (value) => {
  const seconds = Number.isFinite(Number(value)) ? Math.max(0, Math.floor(Number(value))) : 0;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

export const SupportVoicePlayer = ({ src, durationSeconds, className = '' }) => (
  <div className={`mt-2 flex min-w-0 items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-2.5 py-2 ${className}`}>
    <audio
      controls
      preload="metadata"
      src={src}
      aria-label="Voice message"
      className="h-10 min-w-0 flex-1"
    />
    {durationSeconds > 0 && (
      <span className="shrink-0 text-[10px] tabular-nums text-gray-400">
        {formatVoiceDuration(durationSeconds)}
      </span>
    )}
  </div>
);

export const SupportVoiceRecorder = ({ onSend, disabled = false, className = '' }) => {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceBlob, setVoiceBlob] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState('');
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const discardRef = useRef(false);
  const recordingStartedAtRef = useRef(0);
  const previewUrlRef = useRef('');
  const mountedRef = useRef(true);

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  const clearPreview = useCallback(() => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = '';
    setPreviewUrl('');
    setVoiceBlob(null);
    setRecordingSeconds(0);
  }, []);

  const stopRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder?.state === 'recording') recorder.stop();
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      discardRef.current = true;
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
      stopStream();
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, [stopStream]);

  useEffect(() => {
    if (!isRecording) return undefined;
    const intervalId = window.setInterval(() => {
      const elapsedSeconds = Math.floor((Date.now() - recordingStartedAtRef.current) / 1000);
      setRecordingSeconds(Math.min(elapsedSeconds, MAX_VOICE_DURATION_SECONDS));
      if (elapsedSeconds >= MAX_VOICE_DURATION_SECONDS) stopRecording();
    }, 250);
    return () => window.clearInterval(intervalId);
  }, [isRecording, stopRecording]);

  const startRecording = async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setError('Voice recording is not supported in this browser. Please use a recent browser.');
      return;
    }

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      const mimeType = RECORDING_MIME_TYPES.find((type) => window.MediaRecorder.isTypeSupported(type));
      const recorder = mimeType
        ? new window.MediaRecorder(stream, { mimeType })
        : new window.MediaRecorder(stream);
      chunksRef.current = [];
      discardRef.current = false;
      recordingStartedAtRef.current = Date.now();
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        stopStream();
        recorderRef.current = null;
        if (!mountedRef.current) return;
        setIsRecording(false);
        if (discardRef.current) {
          discardRef.current = false;
          chunksRef.current = [];
          setRecordingSeconds(0);
          return;
        }

        const duration = Math.min(
          Math.round((Date.now() - recordingStartedAtRef.current) / 1000),
          MAX_VOICE_DURATION_SECONDS
        );
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || chunksRef.current[0]?.type || mimeType || 'audio/webm'
        });
        chunksRef.current = [];
        setRecordingSeconds(duration);
        if (duration < 1 || blob.size === 0) {
          setError('Record a voice note for at least one second before sending.');
          return;
        }
        if (blob.size > MAX_VOICE_FILE_SIZE) {
          setError('This voice note is too large to send. Please record a shorter message.');
          return;
        }

        const url = URL.createObjectURL(blob);
        previewUrlRef.current = url;
        setPreviewUrl(url);
        setVoiceBlob(blob);
      };
      recorder.start(250);
      setRecordingSeconds(0);
      setIsRecording(true);
    } catch (recordingError) {
      stream?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      console.error('Unable to start support voice recording.', recordingError);
      setError(recordingError.name === 'NotAllowedError'
        ? 'Microphone access was denied. Allow microphone access and try again.'
        : recordingError.message || 'The microphone could not be started.');
    }
  };

  const discardRecording = () => {
    if (recorderRef.current?.state === 'recording') {
      discardRef.current = true;
      recorderRef.current.stop();
      setIsRecording(false);
      return;
    }
    clearPreview();
    setError('');
  };

  const sendRecording = async () => {
    if (!voiceBlob || isSending || disabled) return;
    setIsSending(true);
    setError('');
    try {
      const result = await onSend(voiceBlob, recordingSeconds);
      if (result !== false) clearPreview();
    } catch (sendError) {
      console.error('Unable to send support voice message.', sendError);
      setError(sendError.message || 'Voice message could not be sent. Please try again.');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className={`flex min-w-0 flex-wrap items-center gap-2 ${className}`}>
      {isRecording ? (
        <div className="flex flex-wrap items-center gap-2" role="status" aria-live="polite">
          <span className="inline-flex items-center gap-2 rounded-lg border border-rose-300/20 bg-rose-300/[0.06] px-3 py-2 text-xs font-semibold text-rose-100">
            <span className="h-2 w-2 animate-pulse rounded-full bg-rose-400" />
            Recording {formatVoiceDuration(recordingSeconds)} / 2:00
          </span>
          <button
            type="button"
            onClick={stopRecording}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-rose-300 px-3 text-xs font-bold text-[#180809] transition hover:bg-rose-200"
          >
            <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            Stop
          </button>
          <button
            type="button"
            onClick={discardRecording}
            aria-label="Cancel recording"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-gray-300 transition hover:border-white/20 hover:bg-white/[0.05]"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : voiceBlob ? (
        <>
          <audio
            controls
            preload="metadata"
            src={previewUrl}
            aria-label="Preview voice message"
            className="h-10 min-w-[min(100%,16rem)] flex-1"
          />
          <button
            type="button"
            onClick={() => void sendRecording()}
            disabled={disabled || isSending}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-cyan-200 px-3.5 text-xs font-extrabold text-[#07100b] transition hover:bg-cyan-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSending
              ? <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
              : <Send className="h-4 w-4" aria-hidden="true" />}
            Send voice
          </button>
          <button
            type="button"
            onClick={discardRecording}
            disabled={isSending}
            aria-label="Discard voice message"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 text-gray-300 transition hover:border-white/20 hover:bg-white/[0.05] disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={() => void startRecording()}
          disabled={disabled}
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-cyan-300/20 bg-cyan-300/[0.06] px-3 text-xs font-semibold text-cyan-100 transition hover:border-cyan-300/35 hover:bg-cyan-300/10 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Mic className="h-4 w-4" aria-hidden="true" />
          Record voice
        </button>
      )}
      {error && <p role="alert" className="basis-full text-xs text-rose-200">{error}</p>}
    </div>
  );
};
