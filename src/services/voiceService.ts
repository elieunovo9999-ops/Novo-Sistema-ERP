/**
 * NEXXUS Voice & Speech Engine
 * Motor de Fala Neural de Alta Fidelidade (Text-to-Speech) e Reconhecimento de Voz (STT)
 * Suporte a Vozes Masculinas Humanas Neurais (Duarte, António, Fábio) via /api/tts
 * com cadência tranquila, dicção executiva e fallback resiliente.
 */

export interface AvailableVoiceOption {
  id: string;
  name: string;
  desc: string;
  lang: string;
  isMale: boolean;
  isNeural: boolean;
}

export const NEURAL_VOICES: AvailableVoiceOption[] = [
  {
    id: 'pt-PT-DuarteNeural',
    name: 'Duarte (Angola / Portugal)',
    desc: 'Voz Masculina Executiva • Madura, Serena e Natural (Recomendada)',
    lang: 'pt-PT',
    isMale: true,
    isNeural: true,
  },
  {
    id: 'pt-BR-AntonioNeural',
    name: 'António (Lusófono)',
    desc: 'Voz Masculina Acolhedora • Grave, Segura e Amigável',
    lang: 'pt-BR',
    isMale: true,
    isNeural: true,
  },
  {
    id: 'pt-BR-FabioNeural',
    name: 'Fábio (Lusófono)',
    desc: 'Voz Masculina Comercial • Ritmo Articulado e Claro',
    lang: 'pt-BR',
    isMale: true,
    isNeural: true,
  },
];

export interface VoiceState {
  isSpeaking: boolean;
  isPaused: boolean;
  isListening: boolean;
  currentSpeakingId: string | null;
  selectedVoiceId: string;
  selectedVoiceName: string;
  speechRate: number; // 0.92 = Tranquilo e pausado
  speechPitch: number; // 0.90 = Tom masculino encorpado
  autoSpeakEnabled: boolean;
  hasSpeechSynthesis: boolean;
  hasSpeechRecognition: boolean;
  availableVoices: AvailableVoiceOption[];
}

type VoiceListener = (state: VoiceState) => void;

class VoiceService {
  private synth: SpeechSynthesis | null = null;
  private recognition: any = null;
  private listeners: Set<VoiceListener> = new Set();
  private currentAudioElement: HTMLAudioElement | null = null;
  private currentUtterance: SpeechSynthesisUtterance | null = null;
  private audioContext: AudioContext | null = null;
  private currentAudioUrl: string | null = null;

  private state: VoiceState = {
    isSpeaking: false,
    isPaused: false,
    isListening: false,
    currentSpeakingId: null,
    selectedVoiceId: 'pt-PT-DuarteNeural',
    selectedVoiceName: 'Duarte (Angola / Portugal) - Masculina Serena',
    speechRate: 0.92, // Cadência calma e tranquila
    speechPitch: 0.90, // Tom masculino encorpado
    autoSpeakEnabled: false,
    hasSpeechSynthesis: false,
    hasSpeechRecognition: false,
    availableVoices: NEURAL_VOICES,
  };

  constructor() {
    if (typeof window !== 'undefined') {
      // Carregar preferências salvas
      const savedAutoSpeak = localStorage.getItem('nexxus_copilot_auto_speak');
      if (savedAutoSpeak !== null) {
        this.state.autoSpeakEnabled = savedAutoSpeak === 'true';
      }

      const savedRate = localStorage.getItem('nexxus_copilot_speech_rate');
      if (savedRate) {
        this.state.speechRate = parseFloat(savedRate) || 0.92;
      }

      const savedPitch = localStorage.getItem('nexxus_copilot_speech_pitch');
      if (savedPitch) {
        this.state.speechPitch = parseFloat(savedPitch) || 0.90;
      }

      const savedVoiceId = localStorage.getItem('nexxus_copilot_selected_voice_id');
      if (savedVoiceId) {
        const found = NEURAL_VOICES.find((v) => v.id === savedVoiceId);
        if (found) {
          this.state.selectedVoiceId = found.id;
          this.state.selectedVoiceName = `${found.name} - ${found.desc.split('•')[0].trim()}`;
        }
      }

      // Inicializar Síntese de Voz local (como fallback offline)
      if ('speechSynthesis' in window) {
        this.synth = window.speechSynthesis;
        this.state.hasSpeechSynthesis = true;
      }

      // Inicializar Reconhecimento de Fala (STT)
      const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRec) {
        this.state.hasSpeechRecognition = true;
        try {
          this.recognition = new SpeechRec();
          this.recognition.continuous = false;
          this.recognition.interimResults = true;
          this.recognition.lang = 'pt-AO';
        } catch (e) {
          console.warn('SpeechRecognition init note:', e);
        }
      }
    }
  }

  public subscribe(listener: VoiceListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    this.listeners.forEach((fn) => fn({ ...this.state }));
  }

  public getState(): VoiceState {
    return { ...this.state };
  }

  public setSelectedVoice(voiceId: string) {
    const found = NEURAL_VOICES.find((v) => v.id === voiceId);
    if (found) {
      this.state.selectedVoiceId = found.id;
      this.state.selectedVoiceName = `${found.name} - ${found.desc.split('•')[0].trim()}`;
      localStorage.setItem('nexxus_copilot_selected_voice_id', found.id);
      this.notify();
    }
  }

  public setAutoSpeak(enabled: boolean) {
    this.state.autoSpeakEnabled = enabled;
    localStorage.setItem('nexxus_copilot_auto_speak', String(enabled));
    if (!enabled && this.state.isSpeaking) {
      this.stop();
    }
    this.notify();
  }

  public setSpeechRate(rate: number) {
    const clamped = Math.max(0.75, Math.min(1.25, rate));
    this.state.speechRate = clamped;
    localStorage.setItem('nexxus_copilot_speech_rate', String(clamped));
    this.notify();
  }

  public setSpeechPitch(pitch: number) {
    const clamped = Math.max(0.75, Math.min(1.2, pitch));
    this.state.speechPitch = clamped;
    localStorage.setItem('nexxus_copilot_speech_pitch', String(clamped));
    this.notify();
  }

  /**
   * Sanitiza e prepara o texto gerado pela IA para fala humana natural, tranquila e elegante
   */
  public cleanTextForSpeech(rawText: string): string {
    if (!rawText) return '';

    let text = rawText;

    // Remover blocos de código ou ação JSON
    text = text.replace(/```[\s\S]*?```/g, '');

    // Remover tags de cabeçalho do motor [Motor de Raciocínio: ...]
    text = text.replace(/\[Motor de Raciocínio:.*?\]/gi, '');
    text = text.replace(/🧠\s*\*\[.*?\]\*/gi, '');

    // Substituir marcadores Markdown
    text = text.replace(/#{1,6}\s+/g, '');
    text = text.replace(/\*\*(.*?)\*\*/g, '$1');
    text = text.replace(/\*(.*?)\*/g, '$1');
    text = text.replace(/__(.*?)__/g, '$1');
    text = text.replace(/_(.*?)_/g, '$1');
    text = text.replace(/`([^`]+)`/g, '$1');

    // Substituir saudações para pontuação amigável e pausada
    text = text.replace(/\bSr\.\s*/gi, 'Senhor ');
    text = text.replace(/\bSra\.\s*/gi, 'Senhora ');

    // Substituir operadores para leitura humana
    text = text.replace(/>\s*(\d+)/g, 'mais de $1');
    text = text.replace(/<\s*(\d+)/g, 'menos de $1');
    text = text.replace(/(\d+)\s*%/g, '$1 por cento');
    text = text.replace(/(\d+)h\b/g, '$1 horas');

    // Converter números com pontos de milhares para evitar leitura de "ponto"
    text = text.replace(/(\d+)\.(\d{3})\.(\d{3})/g, '$1 milhões e $2 mil');
    text = text.replace(/(\d+)\.(\d{3})/g, '$1 mil e $2');

    // Substituir siglas comuns para pronúncia executiva completa
    text = text.replace(/\bKz\/km\b/gi, 'Kwanzas por quilómetro');
    text = text.replace(/\bKz\/L\b/gi, 'Kwanzas por litro');
    text = text.replace(/\bKz\b/gi, 'Kwanzas');
    text = text.replace(/\bkm\b/gi, 'quilómetros');
    text = text.replace(/\bOTs\b/gi, 'Ordens de Trabalho');
    text = text.replace(/\bOT\b/gi, 'Ordem de Trabalho');
    text = text.replace(/\bAGT\b/gi, 'Administração Geral Tributária');
    text = text.replace(/\bCMMS\b/gi, 'C-M-M-S');
    text = text.replace(/\bVOR\b/gi, 'Veículo Fora de Serviço');
    text = text.replace(/\bGPS\b/gi, 'G-P-S');
    text = text.replace(/\bERP\b/gi, 'E-R-P');
    text = text.replace(/\bIA\b/gi, 'Inteligência Artificial');
    text = text.replace(/\bCPK\b/gi, 'Custo por quilómetro');

    // Limpar marcadores de lista / bullets para pausas naturais
    text = text.replace(/^[\s*•\-–—]+\s*/gm, ', ');
    text = text.replace(/:\s*\n+/g, ': ');
    text = text.replace(/\n+/g, '. ');

    // Limpar emojis visuais que atrapalham a fala
    text = text.replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '');

    // Remover múltiplos espaços e pontuações duplicadas
    text = text.replace(/\s+/g, ' ').trim();
    text = text.replace(/\.{2,}/g, '.');
    text = text.replace(/,\s*,/g, ',');

    return text;
  }

  /**
   * Toca um bip suave de confirmação de áudio executivo via Web Audio API
   */
  public playFeedbackChime(type: 'start' | 'stop' | 'success') {
    try {
      if (typeof window === 'undefined') return;
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;

      if (!this.audioContext) {
        this.audioContext = new AudioCtx();
      }

      if (this.audioContext.state === 'suspended') {
        this.audioContext.resume();
      }

      const osc = this.audioContext.createOscillator();
      const gain = this.audioContext.createGain();

      osc.connect(gain);
      gain.connect(this.audioContext.destination);

      const now = this.audioContext.currentTime;

      if (type === 'start') {
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(480, now + 0.12);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.start(now);
        osc.stop(now + 0.15);
      } else if (type === 'stop') {
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.exponentialRampToValueAtTime(220, now + 0.1);
        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.start(now);
        osc.stop(now + 0.12);
      } else {
        osc.frequency.setValueAtTime(392, now);
        osc.frequency.setValueAtTime(523.25, now + 0.08);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.start(now);
        osc.stop(now + 0.2);
      }
    } catch {
      // Ignorar caso navegador silencie
    }
  }

  /**
   * Converte texto em voz falada humana e calma via Síntese Neural Masculina (/api/tts)
   */
  public async speak(
    rawText: string,
    messageId?: string,
    options?: { onStart?: () => void; onEnd?: () => void; onError?: (err: any) => void }
  ): Promise<boolean> {
    // Se já estiver falando a mesma mensagem, alterna para parar
    if (this.state.isSpeaking && this.state.currentSpeakingId === (messageId || 'default')) {
      this.stop();
      return false;
    }

    // Cancelar fala anterior
    this.stop();

    const clean = this.cleanTextForSpeech(rawText);
    if (!clean) return false;

    // Calcular taxa e tom relativos
    const rateString = this.state.speechRate <= 0.86 ? '-15%' : (this.state.speechRate <= 0.94 ? '-8%' : '0%');
    const pitchString = this.state.speechPitch <= 0.88 ? '-6Hz' : (this.state.speechPitch <= 0.94 ? '-3Hz' : '0Hz');

    // 1. Tentar Síntese Neural Masculina (Voz Humana de Alta Fidelidade)
    try {
      this.state.isSpeaking = true;
      this.state.isPaused = false;
      this.state.currentSpeakingId = messageId || 'default';
      this.notify();

      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: clean,
          voice: this.state.selectedVoiceId,
          rate: rateString,
          pitch: pitchString,
        }),
      });

      if (response.ok) {
        const audioBlob = await response.blob();
        if (this.currentAudioUrl) {
          URL.revokeObjectURL(this.currentAudioUrl);
        }
        const audioUrl = URL.createObjectURL(audioBlob);
        this.currentAudioUrl = audioUrl;

        const audio = new Audio(audioUrl);
        this.currentAudioElement = audio;

        audio.onplay = () => {
          this.state.isSpeaking = true;
          this.state.isPaused = false;
          this.notify();
          this.playFeedbackChime('start');
          options?.onStart?.();
        };

        audio.onended = () => {
          this.state.isSpeaking = false;
          this.state.isPaused = false;
          this.state.currentSpeakingId = null;
          this.currentAudioElement = null;
          if (this.currentAudioUrl) {
            URL.revokeObjectURL(this.currentAudioUrl);
            this.currentAudioUrl = null;
          }
          this.notify();
          options?.onEnd?.();
        };

        audio.onerror = (e) => {
          console.warn('Erro ao reproduzir áudio neural, ativando fallback local:', e);
          this.speakBrowserFallback(clean, messageId, options);
        };

        await audio.play();
        return true;
      }
    } catch (apiErr) {
      console.warn('Endpoint /api/tts indisponível, acionando fallback local:', apiErr);
    }

    // 2. Fallback de voz local caso o servidor não responda
    return this.speakBrowserFallback(clean, messageId, options);
  }

  /**
   * Fallback com SpeechSynthesis do navegador
   */
  private speakBrowserFallback(
    cleanText: string,
    messageId?: string,
    options?: { onStart?: () => void; onEnd?: () => void; onError?: (err: any) => void }
  ): boolean {
    if (!this.synth) {
      this.state.isSpeaking = false;
      this.state.currentSpeakingId = null;
      this.notify();
      return false;
    }

    try {
      const utterance = new SpeechSynthesisUtterance(cleanText);
      const allVoices = this.synth.getVoices();
      const ptVoices = allVoices.filter((v) => v.lang.toLowerCase().startsWith('pt'));

      // Procurar qualquer voz que não tenha padrão feminino
      const maleVoice = ptVoices.find((v) => {
        const n = v.name.toLowerCase();
        return (
          n.includes('duarte') ||
          n.includes('daniel') ||
          n.includes('antonio') ||
          n.includes('jorge') ||
          n.includes('ricardo') ||
          n.includes('felipe') ||
          n.includes('male')
        );
      }) || ptVoices[0] || allVoices[0];

      if (maleVoice) {
        utterance.voice = maleVoice;
      }
      utterance.lang = maleVoice?.lang || 'pt-PT';
      utterance.rate = 0.88; // Bem calmo
      utterance.pitch = 0.85; // Tom mais grave para amenizar voz robótica

      utterance.onstart = () => {
        this.state.isSpeaking = true;
        this.state.isPaused = false;
        this.state.currentSpeakingId = messageId || 'default';
        this.notify();
        this.playFeedbackChime('start');
        options?.onStart?.();
      };

      utterance.onend = () => {
        this.state.isSpeaking = false;
        this.state.isPaused = false;
        this.state.currentSpeakingId = null;
        this.currentUtterance = null;
        this.notify();
        options?.onEnd?.();
      };

      utterance.onerror = (e) => {
        this.state.isSpeaking = false;
        this.state.isPaused = false;
        this.state.currentSpeakingId = null;
        this.currentUtterance = null;
        this.notify();
        options?.onError?.(e);
      };

      this.currentUtterance = utterance;
      this.synth.speak(utterance);
      return true;
    } catch (fallbackErr) {
      console.error('Falha no fallback:', fallbackErr);
      this.state.isSpeaking = false;
      this.state.currentSpeakingId = null;
      this.notify();
      return false;
    }
  }

  /**
   * Testa a nova voz masculina neural com saudação humana amigável
   */
  public testVoice() {
    this.speak(
      'Olá, Senhor Diretor. Sou o Copiloto Executivo da NEXXUS. A minha voz foi atualizada para um timbre masculino neural, sereno e amigável, sem qualquer robotização. Posso apresentar o resumo geral do estado da empresa quando desejar.',
      'test-voice'
    );
  }

  /**
   * Pausa a fala atual
   */
  public pause() {
    if (this.currentAudioElement && !this.currentAudioElement.paused) {
      this.currentAudioElement.pause();
      this.state.isPaused = true;
      this.notify();
    } else if (this.synth && this.state.isSpeaking && !this.state.isPaused) {
      this.synth.pause();
      this.state.isPaused = true;
      this.notify();
    }
  }

  /**
   * Retoma a fala pausada
   */
  public resume() {
    if (this.currentAudioElement && this.currentAudioElement.paused) {
      this.currentAudioElement.play();
      this.state.isPaused = false;
      this.notify();
    } else if (this.synth && this.state.isPaused) {
      this.synth.resume();
      this.state.isPaused = false;
      this.notify();
    }
  }

  /**
   * Interrompe qualquer reprodução de áudio imediatamente
   */
  public stop() {
    if (this.currentAudioElement) {
      this.currentAudioElement.pause();
      this.currentAudioElement.currentTime = 0;
      this.currentAudioElement = null;
    }
    if (this.currentAudioUrl) {
      URL.revokeObjectURL(this.currentAudioUrl);
      this.currentAudioUrl = null;
    }
    if (this.synth) {
      this.synth.cancel();
    }
    this.currentUtterance = null;

    const wasSpeaking = this.state.isSpeaking;
    this.state.isSpeaking = false;
    this.state.isPaused = false;
    this.state.currentSpeakingId = null;
    if (wasSpeaking) {
      this.playFeedbackChime('stop');
    }
    this.notify();
  }

  /**
   * Inicia reconhecimento de fala no microfone (Speech-to-Text)
   */
  public startListening(callbacks: {
    onResult: (transcript: string, isFinal: boolean) => void;
    onError?: (err: any) => void;
    onEnd?: () => void;
  }): boolean {
    if (!this.recognition) {
      const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRec) {
        this.recognition = new SpeechRec();
        this.recognition.lang = 'pt-AO';
        this.recognition.interimResults = true;
      } else {
        alert('O seu navegador não suporta reconhecimento de voz por microfone. Pode continuar a digitar normalmente no teclado.');
        return false;
      }
    }

    if (this.state.isListening) {
      this.stopListening();
      return false;
    }

    try {
      if (this.state.isSpeaking) {
        this.stop();
      }

      this.recognition.onstart = () => {
        this.state.isListening = true;
        this.playFeedbackChime('start');
        this.notify();
      };

      this.recognition.onresult = (event: any) => {
        let finalTranscript = '';
        let interimTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          } else {
            interimTranscript += event.results[i][0].transcript;
          }
        }

        const text = finalTranscript || interimTranscript;
        const isFinal = Boolean(finalTranscript);
        callbacks.onResult(text, isFinal);
      };

      this.recognition.onerror = (event: any) => {
        console.warn('SpeechRecognition error:', event.error);
        this.state.isListening = false;
        this.notify();
        callbacks.onError?.(event.error);
      };

      this.recognition.onend = () => {
        this.state.isListening = false;
        this.playFeedbackChime('stop');
        this.notify();
        callbacks.onEnd?.();
      };

      this.recognition.start();
      return true;
    } catch (err) {
      console.warn('Erro ao iniciar reconhecimento de voz:', err);
      this.state.isListening = false;
      this.notify();
      return false;
    }
  }

  public stopListening() {
    if (this.recognition && this.state.isListening) {
      try {
        this.recognition.stop();
      } catch (e) {
        console.debug('Error stopping recognition:', e);
      }
      this.state.isListening = false;
      this.notify();
    }
  }
}

export const voiceService = new VoiceService();
