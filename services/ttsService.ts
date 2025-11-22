
export class GoogleTTSService {
    private static audioQueue: string[] = [];
    private static currentAudio: HTMLAudioElement | null = null;
    private static isPlaying: boolean = false;
    private static onStopCallback: (() => void) | null = null;

    // 1. Clean Text: Remove Emojis and formatting to make it readable
    private static cleanText(text: string): string {
        if (!text) return "";
        // Remove Markdown (*, #, `)
        let cleaned = text.replace(/[*#`_]/g, '');
        // Remove Emojis (Simple unicode range approach)
        cleaned = cleaned.replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2700}-\u{27BF}]/gu, '');
        // Normalize
        return cleaned.replace(/\s+/g, ' ').trim();
    }

    // 2. Split Text: Google TTS limits around ~200 chars per request.
    // We split by punctuation to keep sentences natural.
    private static splitText(text: string): string[] {
        const MAX_LENGTH = 150;
        const sentences = text.match(/[^.!?\n]+[.!?\n]*/g) || [text];
        const chunks: string[] = [];

        for (let sentence of sentences) {
            sentence = sentence.trim();
            if (sentence.length === 0) continue;

            if (sentence.length <= MAX_LENGTH) {
                chunks.push(sentence);
            } else {
                // If sentence is too long (e.g. no punctuation), split by comma or space
                const subParts = sentence.match(new RegExp(`.{1,${MAX_LENGTH}}(\\s|$)`, 'g')) || [sentence];
                subParts.forEach(p => chunks.push(p.trim()));
            }
        }
        return chunks;
    }

    // 3. Play Logic
    static speak(text: string, onStop?: () => void) {
        // Stop current if any
        this.stop();
        this.onStopCallback = onStop || null;

        const clean = this.cleanText(text);
        this.audioQueue = this.splitText(clean);
        this.isPlaying = true;

        this.playNextChunk();
    }

    static stop() {
        this.isPlaying = false;
        this.audioQueue = [];
        if (this.currentAudio) {
            this.currentAudio.pause();
            this.currentAudio = null;
        }
        if (this.onStopCallback) {
            this.onStopCallback();
            this.onStopCallback = null;
        }
    }

    private static playNextChunk() {
        if (!this.isPlaying || this.audioQueue.length === 0) {
            this.stop();
            return;
        }

        const textPart = this.audioQueue.shift();
        if (!textPart) return;

        // Google Translate TTS Endpoint (unofficial but stable)
        // tl=vi (Vietnamese), client=tw-ob (bypass captcha sometimes)
        const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(textPart)}&tl=vi&client=tw-ob`;

        this.currentAudio = new Audio(url);
        
        // Handle next chunk when this one ends
        this.currentAudio.onended = () => {
            this.playNextChunk();
        };

        // Error handling (skip chunk if fail)
        this.currentAudio.onerror = () => {
            console.error("Lỗi tải âm thanh chunk này, bỏ qua...");
            this.playNextChunk();
        };

        this.currentAudio.play().catch(err => {
            console.error("Autoplay bị chặn:", err);
            this.stop();
            alert("Trình duyệt đã chặn tự động phát. Vui lòng thử bấm lại.");
        });
    }
}
