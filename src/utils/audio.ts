/**
 * Web Audio API synthesizer for clean, modern click sound feedback.
 * Uses lazy initialization to prevent browser autoplay blocks.
 */

let audioCtx: AudioContext | null = null;

export function playClickSound(type: 'number' | 'operator' | 'action') {
  try {
    // Lazy-initialize context on first user gesture
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
    }

    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }

    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    const now = audioCtx.currentTime;

    if (type === 'number') {
      // Very high pitched, ultra short modern tick
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1200, now);
      osc.frequency.exponentialRampToValueAtTime(800, now + 0.03);
      
      gainNode.gain.setValueAtTime(0.015, now);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);
      
      osc.start(now);
      osc.stop(now + 0.03);
    } else if (type === 'operator') {
      // Slightly lower pitched tick
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1000, now);
      osc.frequency.exponentialRampToValueAtTime(600, now + 0.04);
      
      gainNode.gain.setValueAtTime(0.02, now);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
      
      osc.start(now);
      osc.stop(now + 0.04);
    } else if (type === 'action') {
      // Gentle double pop or soft high-to-low sweeping tick
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1400, now);
      osc.frequency.exponentialRampToValueAtTime(300, now + 0.06);
      
      gainNode.gain.setValueAtTime(0.012, now);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      
      osc.start(now);
      osc.stop(now + 0.06);
    }
  } catch (e) {
    // Fail silently if Web Audio is unsupported or blocked
    console.debug('Audio feedback not available', e);
  }
}
