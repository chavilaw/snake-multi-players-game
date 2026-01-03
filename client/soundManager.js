
class SoundManager {
    constructor() {

        this.soundEffectsEnabled =  true;
        this.sounds = {};
        this.initSounds();
        this.loadSettings();
    }
    
    initSounds() {
        this.sounds.eat = new Audio('/audio/eat.mp3');
        this.sounds.hit = new Audio('/audio/collision.mp3');
        this.sounds.gameStart = new Audio('/audio/start.mp3');
    }
    
    play(soundName) {
        // Check enabled, get sound, play it
        if (!this.soundEffectsEnabled) return;

        const sound = this.sounds[soundName];

        if (!sound) {
            console.error(`Sound ${soundName} not found`);
            return;
        }
        
        sound.play().catch(error => {
            console.error(`Error playing sound ${soundName}: ${error}`);
        });
    }
    
    setSoundEffectsEnabled(enabled) {
        // Update property, save to localStorage
        this.soundEffectsEnabled = enabled;
        localStorage.setItem('soundEffectsEnabled', enabled);
    }
    
    loadSettings() {
        // Read from localStorage
        const enabled = localStorage.getItem('soundEffectsEnabled');

        if (!enabled) {
            return;
        } else {
            this.soundEffectsEnabled = JSON.parse(enabled);
        }
    }
  }
  
  export const soundManager = new SoundManager();