/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Shield, Target, Trophy, AlertTriangle, RefreshCw, Globe, Zap, Share2, Twitter, Facebook, Link as LinkIcon } from 'lucide-react';
import { 
  GAME_WIDTH, 
  GAME_HEIGHT, 
  BATTERY_CONFIGS, 
  CITY_COUNT, 
  SCORE_PER_ROCKET, 
  WIN_SCORE,
  COLORS,
  ROCKET_SPEED_BASE,
  MISSILE_SPEED,
  EXPLOSION_MAX_RADIUS,
  EXPLOSION_GROWTH_RATE,
  PARTICLE_COUNT,
  COMBO_TIMEOUT
} from './constants';
import { 
  Rocket, 
  Missile, 
  Explosion, 
  Battery, 
  City, 
  GameStatus, 
  Particle
} from './types';

const translations = {
  zh: {
    title: "Yemaolv 新星防御",
    start: "进入作战系统",
    restart: "重新部署",
    win: "防线守住！",
    lose: "防线崩溃",
    score: "战绩得分",
    target: "防御目标",
    ammo: "能量储备",
    round: "波次",
    description: "点击屏幕拦截敌方火箭。保护你的城市和炮台！",
    winDesc: "你成功守护了地球！",
    loseDesc: "所有炮台已被摧毁。",
    combo: "连击",
    share: "分享战绩",
    copied: "链接已复制",
  },
  en: {
    title: "Yemaolv Nova Defense",
    start: "Enter Combat System",
    restart: "Redeploy",
    win: "Defense Held!",
    lose: "Defense Collapsed",
    score: "Combat Score",
    target: "Defense Target",
    ammo: "Energy Reserves",
    round: "Wave",
    description: "Click to intercept enemy rockets. Protect your cities and batteries!",
    winDesc: "You successfully defended Earth!",
    loseDesc: "All batteries have been destroyed.",
    combo: "COMBO",
    share: "Share Result",
    copied: "Link copied",
  }
};

// Audio System
class GameAudio {
  private ctx: AudioContext | null = null;

  init() {
    if (!this.ctx) this.ctx = new AudioContext();
  }

  playShoot() {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(400, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(100, this.ctx.currentTime + 0.1);
    gain.gain.setValueAtTime(0.1, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.1);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.1);
  }

  playExplosion() {
    if (!this.ctx) return;
    const noise = this.ctx.createBufferSource();
    const bufferSize = this.ctx.sampleRate * 0.2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1000, this.ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(100, this.ctx.currentTime + 0.2);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.2);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start();
  }

  playHit() {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(800, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1200, this.ctx.currentTime + 0.05);
    gain.gain.setValueAtTime(0.1, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.05);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.05);
  }
}

const audio = new GameAudio();

export default function App() {
  const [lang, setLang] = useState<'zh' | 'en'>('zh');
  const t = translations[lang];

  const [score, setScore] = useState(0);
  const [status, setStatus] = useState<GameStatus>('START');
  const [round, setRound] = useState(1);
  const [combo, setCombo] = useState(0);
  const [showShare, setShowShare] = useState(false);
  const [copied, setCopied] = useState(false);
  
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>(null);
  const lastHitTimeRef = useRef<number>(0);
  
  // Game State Refs
  const rocketsRef = useRef<Rocket[]>([]);
  const missilesRef = useRef<Missile[]>([]);
  const explosionsRef = useRef<Explosion[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const batteriesRef = useRef<Battery[]>(
    BATTERY_CONFIGS.map(b => ({ ...b, y: GAME_HEIGHT - 30, maxAmmo: b.ammo, destroyed: false }))
  );
  const citiesRef = useRef<City[]>(
    Array.from({ length: CITY_COUNT }).map((_, i) => ({
      id: i,
      x: 120 + i * 80 + (i >= 3 ? 120 : 0),
      y: GAME_HEIGHT - 20,
      destroyed: false
    }))
  );

  const createParticles = (x: number, y: number, color: string) => {
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 3 + 1;
      particlesRef.current.push({
        id: Math.random().toString(36).substr(2, 9),
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        maxLife: Math.random() * 0.5 + 0.5,
        color,
        size: Math.random() * 3 + 1
      });
    }
  };

  const initGame = useCallback(() => {
    audio.init();
    setScore(0);
    setRound(1);
    setCombo(0);
    rocketsRef.current = [];
    missilesRef.current = [];
    explosionsRef.current = [];
    particlesRef.current = [];
    batteriesRef.current = BATTERY_CONFIGS.map(b => ({ ...b, y: GAME_HEIGHT - 30, maxAmmo: b.ammo, destroyed: false }));
    citiesRef.current = Array.from({ length: CITY_COUNT }).map((_, i) => ({
      id: i,
      x: 120 + i * 80 + (i >= 3 ? 120 : 0),
      y: GAME_HEIGHT - 20,
      destroyed: false
    }));
    setStatus('PLAYING');
  }, []);

  const spawnRocket = useCallback(() => {
    const startX = Math.random() * GAME_WIDTH;
    const targets = [...citiesRef.current, ...batteriesRef.current].filter(t => !t.destroyed);
    if (targets.length === 0) return;
    
    const target = targets[Math.floor(Math.random() * targets.length)];
    const speed = ROCKET_SPEED_BASE + (round * 0.05);
    
    rocketsRef.current.push({
      id: Math.random().toString(36).substr(2, 9),
      x: startX,
      y: 0,
      targetX: target.x,
      speed,
      angle: Math.atan2(GAME_HEIGHT - 0, target.x - startX),
      acceleration: Math.random() * 0.002,
      wobble: Math.random() * 2,
      wobbleSpeed: Math.random() * 0.05,
      time: 0
    });
  }, [round]);

  const handleCanvasClick = (e: React.MouseEvent | React.TouchEvent) => {
    if (status !== 'PLAYING') return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    
    const scaleX = GAME_WIDTH / rect.width;
    const scaleY = GAME_HEIGHT / rect.height;
    
    const x = (clientX - rect.left) * scaleX;
    const y = (clientY - rect.top) * scaleY;

    const availableBatteries = batteriesRef.current
      .filter(b => !b.destroyed && b.ammo > 0)
      .sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x));

    if (availableBatteries.length > 0) {
      const battery = availableBatteries[0];
      battery.ammo -= 1;
      audio.playShoot();
      
      missilesRef.current.push({
        id: Math.random().toString(36).substr(2, 9),
        startX: battery.x,
        startY: battery.y,
        x: battery.x,
        y: battery.y,
        targetX: x,
        targetY: y,
        progress: 0,
        speed: MISSILE_SPEED
      });
    }
  };

  const update = useCallback(() => {
    if (status !== 'PLAYING') return;

    const now = Date.now();
    if (now - lastHitTimeRef.current > COMBO_TIMEOUT) {
      setCombo(0);
    }

    // 1. Update Rockets
    rocketsRef.current.forEach(r => {
      r.time += 1;
      r.speed += r.acceleration;
      const wobble = Math.sin(r.time * r.wobbleSpeed) * r.wobble;
      r.x += Math.cos(r.angle) * r.speed + wobble;
      r.y += Math.sin(r.angle) * r.speed;

      if (r.y >= GAME_HEIGHT - 20) {
        const hitCity = citiesRef.current.find(c => !c.destroyed && Math.abs(c.x - r.x) < 30);
        if (hitCity) {
          hitCity.destroyed = true;
          createParticles(hitCity.x, hitCity.y, COLORS.CITY);
          audio.playExplosion();
        }
        
        const hitBattery = batteriesRef.current.find(b => !b.destroyed && Math.abs(b.x - r.x) < 40);
        if (hitBattery) {
          hitBattery.destroyed = true;
          createParticles(hitBattery.x, hitBattery.y, COLORS.BATTERY);
          audio.playExplosion();
        }

        r.y = GAME_HEIGHT + 100;
      }
    });
    rocketsRef.current = rocketsRef.current.filter(r => r.y < GAME_HEIGHT);

    // 2. Update Missiles
    missilesRef.current.forEach(m => {
      const dist = Math.sqrt(Math.pow(m.targetX - m.startX, 2) + Math.pow(m.targetY - m.startY, 2));
      const step = m.speed / dist;
      m.progress += step;
      m.x = m.startX + (m.targetX - m.startX) * m.progress;
      m.y = m.startY + (m.targetY - m.startY) * m.progress;

      if (m.progress >= 1) {
        explosionsRef.current.push({
          id: Math.random().toString(36).substr(2, 9),
          x: m.targetX,
          y: m.targetY,
          radius: 0,
          maxRadius: EXPLOSION_MAX_RADIUS,
          growing: true,
          done: false,
          color: COLORS.EXPLOSION
        });
        audio.playExplosion();
      }
    });
    missilesRef.current = missilesRef.current.filter(m => m.progress < 1);

    // 3. Update Explosions
    explosionsRef.current.forEach(e => {
      if (e.growing) {
        e.radius += EXPLOSION_GROWTH_RATE;
        if (e.radius >= e.maxRadius) e.growing = false;
      } else {
        e.radius -= EXPLOSION_GROWTH_RATE * 0.5;
        if (e.radius <= 0) e.done = true;
      }

      rocketsRef.current.forEach(r => {
        const dist = Math.sqrt(Math.pow(r.x - e.x, 2) + Math.pow(r.y - e.y, 2));
        if (dist < e.radius) {
          r.y = GAME_HEIGHT + 100;
          createParticles(r.x, r.y, COLORS.ROCKET);
          audio.playHit();
          
          setScore(prev => {
            const bonus = Math.floor(combo / 5) * 10;
            const newScore = prev + SCORE_PER_ROCKET + bonus;
            if (newScore >= WIN_SCORE) setStatus('WON');
            return newScore;
          });
          setCombo(c => c + 1);
          lastHitTimeRef.current = Date.now();
        }
      });
    });
    explosionsRef.current = explosionsRef.current.filter(e => !e.done);

    // 4. Update Particles
    particlesRef.current.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.02;
    });
    particlesRef.current = particlesRef.current.filter(p => p.life > 0);

    // 5. Check Lose Condition
    if (batteriesRef.current.every(b => b.destroyed) || citiesRef.current.every(c => c.destroyed)) {
      setStatus('LOST');
    }

    // 6. Spawn Rockets
    if (Math.random() < 0.04 + (round * 0.005)) {
      spawnRocket();
    }
  }, [status, round, spawnRocket, combo]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = COLORS.BACKGROUND;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Draw Grid
    ctx.strokeStyle = 'rgba(0, 243, 255, 0.05)';
    ctx.lineWidth = 1;
    for (let x = 0; x < GAME_WIDTH; x += 40) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, GAME_HEIGHT); ctx.stroke();
    }
    for (let y = 0; y < GAME_HEIGHT; y += 40) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(GAME_WIDTH, y); ctx.stroke();
    }

    // Draw Cities
    citiesRef.current.forEach(c => {
      if (c.destroyed) return;
      ctx.shadowBlur = 15;
      ctx.shadowColor = COLORS.CITY;
      ctx.fillStyle = COLORS.CITY;
      ctx.beginPath();
      ctx.roundRect(c.x - 20, c.y - 15, 40, 15, 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    });

    // Draw Batteries
    batteriesRef.current.forEach(b => {
      if (b.destroyed) return;
      ctx.shadowBlur = 20;
      ctx.shadowColor = COLORS.BATTERY;
      ctx.fillStyle = COLORS.BATTERY;
      ctx.beginPath();
      ctx.moveTo(b.x - 30, b.y + 10);
      ctx.lineTo(b.x + 30, b.y + 10);
      ctx.lineTo(b.x + 20, b.y - 10);
      ctx.lineTo(b.x - 20, b.y - 10);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      
      ctx.fillStyle = COLORS.TEXT;
      ctx.font = 'bold 14px "JetBrains Mono"';
      ctx.textAlign = 'center';
      ctx.fillText(b.ammo.toString(), b.x, b.y + 28);
    });

    // Draw Rockets
    rocketsRef.current.forEach(r => {
      ctx.strokeStyle = COLORS.ROCKET;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(r.x, r.y);
      const startX = r.x - Math.cos(r.angle) * 60;
      const startY = r.y - Math.sin(r.angle) * 60;
      ctx.lineTo(startX, Math.max(0, startY));
      ctx.stroke();
      
      ctx.shadowBlur = 10;
      ctx.shadowColor = COLORS.ROCKET;
      ctx.fillStyle = COLORS.ROCKET;
      ctx.beginPath();
      ctx.arc(r.x, r.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    });

    // Draw Missiles
    missilesRef.current.forEach(m => {
      ctx.strokeStyle = COLORS.MISSILE;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(m.startX, m.startY);
      ctx.lineTo(m.x, m.y);
      ctx.stroke();
      ctx.setLineDash([]);
      
      ctx.shadowBlur = 10;
      ctx.shadowColor = COLORS.MISSILE;
      ctx.fillStyle = COLORS.MISSILE;
      ctx.beginPath();
      ctx.arc(m.x, m.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Target X
      ctx.strokeStyle = COLORS.MISSILE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(m.targetX - 8, m.targetY - 8);
      ctx.lineTo(m.targetX + 8, m.targetY + 8);
      ctx.moveTo(m.targetX + 8, m.targetY - 8);
      ctx.lineTo(m.targetX - 8, m.targetY + 8);
      ctx.stroke();
    });

    // Draw Explosions
    explosionsRef.current.forEach(e => {
      const gradient = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.radius);
      gradient.addColorStop(0, 'white');
      gradient.addColorStop(0.3, e.color);
      gradient.addColorStop(1, 'transparent');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
      ctx.fill();
    });

    // Draw Particles
    particlesRef.current.forEach(p => {
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;

  }, []);

  const gameLoop = useCallback(() => {
    update();
    draw();
    requestRef.current = requestAnimationFrame(gameLoop);
  }, [update, draw]);

  useEffect(() => {
    requestRef.current = requestAnimationFrame(gameLoop);
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [gameLoop]);

  const copyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen bg-[#020205] text-white font-sans selection:bg-cyan-500/30 overflow-hidden">
      {/* HUD Header */}
      <header className="fixed top-0 left-0 right-0 p-4 md:p-6 flex justify-between items-center z-50 bg-gradient-to-b from-black/90 to-transparent">
        <div className="flex items-center gap-4">
          <motion.div 
            animate={{ rotate: 360 }}
            transition={{ duration: 20, repeat: Infinity, ease: "linear" }}
            className="p-2 bg-cyan-500 rounded-full shadow-[0_0_20px_rgba(0,243,255,0.5)]"
          >
            <Shield className="w-6 h-6 text-black" />
          </motion.div>
          <div>
            <h1 className="text-xl md:text-2xl font-black tracking-tighter italic uppercase text-cyan-400 drop-shadow-[0_0_10px_rgba(0,243,255,0.5)]">
              {t.title}
            </h1>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 bg-cyan-500 rounded-full animate-pulse" />
              <p className="text-[10px] uppercase tracking-[0.2em] text-cyan-500/80 font-bold">System Online</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 md:gap-8">
          <div className="text-right">
            <p className="text-[10px] uppercase tracking-widest text-neutral-500 font-bold">{t.score}</p>
            <p className="text-2xl md:text-4xl font-mono font-black text-cyan-400 tabular-nums">
              {score.toString().padStart(5, '0')}
            </p>
          </div>
          <button 
            onClick={() => setLang(l => l === 'zh' ? 'en' : 'zh')}
            className="p-2 hover:bg-cyan-500/20 rounded-full transition-all border border-transparent hover:border-cyan-500/50"
          >
            <Globe className="w-5 h-5 text-cyan-500" />
          </button>
        </div>
      </header>

      {/* Combo Display */}
      <AnimatePresence>
        {combo > 1 && (
          <motion.div 
            key={combo}
            initial={{ scale: 0.5, opacity: 0, x: -20 }}
            animate={{ scale: 1, opacity: 1, x: 0 }}
            exit={{ scale: 1.5, opacity: 0 }}
            className="fixed left-6 top-24 z-40 flex flex-col items-start"
          >
            <div className="flex items-center gap-2 px-4 py-2 bg-cyan-500 text-black font-black italic rounded-r-full shadow-[0_0_30px_rgba(0,243,255,0.4)]">
              <Zap className="w-5 h-5 fill-current" />
              <span className="text-2xl">{combo} {t.combo}</span>
            </div>
            <motion.div 
              initial={{ width: "100%" }}
              animate={{ width: "0%" }}
              transition={{ duration: COMBO_TIMEOUT / 1000, ease: "linear" }}
              className="h-1 bg-cyan-400 mt-1"
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Game Area */}
      <main className="relative w-full h-screen flex items-center justify-center">
        <div 
          className="relative aspect-[4/3] w-full max-w-5xl bg-black/40 shadow-[0_0_100px_rgba(0,0,0,1)] border border-cyan-500/10 rounded-2xl overflow-hidden cursor-crosshair"
          onMouseDown={handleCanvasClick}
          onTouchStart={handleCanvasClick}
        >
          <canvas
            ref={canvasRef}
            width={GAME_WIDTH}
            height={GAME_HEIGHT}
            className="w-full h-full object-contain"
          />

          {/* Overlays */}
          <AnimatePresence>
            {status === 'START' && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-[#020205]/95 backdrop-blur-xl flex flex-col items-center justify-center p-8 text-center z-50"
              >
                <motion.div
                  initial={{ y: 40, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ delay: 0.2, type: "spring" }}
                >
                  <div className="relative inline-block mb-6">
                    <h2 className="text-6xl md:text-8xl font-black italic tracking-tighter uppercase text-white drop-shadow-[0_0_30px_rgba(255,255,255,0.3)]">
                      {t.title.split(' ')[0]}
                      <span className="text-cyan-500 block md:inline ml-0 md:ml-4">{t.title.split(' ').slice(1).join(' ')}</span>
                    </h2>
                    <div className="absolute -inset-4 bg-cyan-500/10 blur-3xl -z-10 rounded-full" />
                  </div>
                  
                  <p className="text-neutral-400 max-w-lg mx-auto mb-12 text-lg font-medium leading-relaxed">
                    {t.description}
                  </p>

                  <button 
                    onClick={initGame}
                    className="group relative px-12 py-5 bg-cyan-500 text-black font-black text-xl italic rounded-full overflow-hidden transition-all hover:scale-105 active:scale-95 shadow-[0_0_50px_rgba(0,243,255,0.3)]"
                  >
                    <span className="relative z-10 flex items-center gap-3">
                      <Target className="w-6 h-6" />
                      {t.start}
                    </span>
                    <div className="absolute inset-0 bg-white translate-x-full group-hover:translate-x-0 transition-transform duration-500 opacity-30" />
                  </button>
                </motion.div>
              </motion.div>
            )}

            {(status === 'WON' || status === 'LOST') && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="absolute inset-0 bg-[#020205]/98 backdrop-blur-2xl flex flex-col items-center justify-center p-8 text-center z-50"
              >
                <motion.div
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="max-w-xl w-full"
                >
                  <div className="relative inline-block mb-8">
                    {status === 'WON' ? (
                      <Trophy className="w-24 h-24 text-yellow-400 mx-auto drop-shadow-[0_0_30px_rgba(250,204,21,0.5)]" />
                    ) : (
                      <AlertTriangle className="w-24 h-24 text-red-500 mx-auto drop-shadow-[0_0_30px_rgba(239,68,68,0.5)]" />
                    )}
                  </div>
                  
                  <h2 className={`text-5xl md:text-7xl font-black mb-4 italic tracking-tighter uppercase ${status === 'WON' ? 'text-cyan-400' : 'text-red-500'}`}>
                    {status === 'WON' ? t.win : t.lose}
                  </h2>
                  <p className="text-neutral-400 mb-12 text-xl">
                    {status === 'WON' ? t.winDesc : t.loseDesc}
                  </p>
                  
                  <div className="grid grid-cols-2 gap-4 mb-12">
                    <div className="bg-white/5 rounded-3xl p-8 border border-white/10 backdrop-blur-sm">
                      <p className="text-[10px] uppercase tracking-[0.3em] text-neutral-500 font-black mb-2">{t.score}</p>
                      <p className="text-5xl font-mono font-black text-white tabular-nums">{score}</p>
                    </div>
                    <div className="bg-white/5 rounded-3xl p-8 border border-white/10 backdrop-blur-sm">
                      <p className="text-[10px] uppercase tracking-[0.3em] text-neutral-500 font-black mb-2">{t.round}</p>
                      <p className="text-5xl font-mono font-black text-white tabular-nums">{round}</p>
                    </div>
                  </div>

                  <div className="flex flex-col md:flex-row gap-4 justify-center">
                    <button 
                      onClick={initGame}
                      className="flex items-center justify-center gap-3 px-10 py-5 bg-cyan-500 text-black font-black text-lg italic rounded-full hover:bg-white transition-all active:scale-95 shadow-[0_0_30px_rgba(0,243,255,0.3)]"
                    >
                      <RefreshCw className="w-6 h-6" />
                      {t.restart}
                    </button>
                    <button 
                      onClick={() => setShowShare(true)}
                      className="flex items-center justify-center gap-3 px-10 py-5 bg-white/10 text-white font-black text-lg italic rounded-full hover:bg-white/20 transition-all border border-white/10"
                    >
                      <Share2 className="w-6 h-6" />
                      {t.share}
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* Share Modal */}
      <AnimatePresence>
        {showShare && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/80 backdrop-blur-sm"
            onClick={() => setShowShare(false)}
          >
            <motion.div 
              initial={{ y: 50, scale: 0.9 }}
              animate={{ y: 0, scale: 1 }}
              className="bg-[#0a0a10] border border-white/10 p-8 rounded-[2rem] max-w-sm w-full shadow-2xl"
              onClick={e => e.stopPropagation()}
            >
              <h3 className="text-2xl font-black italic uppercase mb-6 text-center">{t.share}</h3>
              <div className="grid grid-cols-3 gap-4 mb-8">
                <button className="flex flex-col items-center gap-2 p-4 bg-white/5 rounded-2xl hover:bg-[#1DA1F2]/20 transition-colors group">
                  <Twitter className="w-8 h-8 group-hover:text-[#1DA1F2]" />
                  <span className="text-[10px] font-bold">Twitter</span>
                </button>
                <button className="flex flex-col items-center gap-2 p-4 bg-white/5 rounded-2xl hover:bg-[#4267B2]/20 transition-colors group">
                  <Facebook className="w-8 h-8 group-hover:text-[#4267B2]" />
                  <span className="text-[10px] font-bold">Facebook</span>
                </button>
                <button 
                  onClick={copyLink}
                  className="flex flex-col items-center gap-2 p-4 bg-white/5 rounded-2xl hover:bg-cyan-500/20 transition-colors group"
                >
                  <LinkIcon className="w-8 h-8 group-hover:text-cyan-500" />
                  <span className="text-[10px] font-bold">{copied ? t.copied : 'Link'}</span>
                </button>
              </div>
              <button 
                onClick={() => setShowShare(false)}
                className="w-full py-4 bg-white/5 text-neutral-400 font-bold rounded-2xl hover:text-white transition-colors"
              >
                Close
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Footer HUD */}
      <footer className="fixed bottom-0 left-0 right-0 p-6 md:p-10 flex justify-center gap-12 md:gap-24 bg-gradient-to-t from-black/90 to-transparent pointer-events-none">
        <div className="flex flex-col items-center">
          <p className="text-[10px] uppercase tracking-[0.3em] text-neutral-500 font-black mb-4">{t.target}</p>
          <div className="flex gap-2">
            {citiesRef.current.map(c => (
              <div 
                key={c.id} 
                className={`w-4 h-6 rounded-sm transition-all duration-700 ${c.destroyed ? 'bg-red-900/20 border border-red-900/50' : 'bg-yellow-400 shadow-[0_0_15px_rgba(250,204,21,0.6)] border border-yellow-200/50'}`} 
              />
            ))}
          </div>
        </div>

        <div className="flex flex-col items-center">
          <p className="text-[10px] uppercase tracking-[0.3em] text-neutral-500 font-black mb-4">{t.ammo}</p>
          <div className="flex gap-6 md:gap-12">
            {batteriesRef.current.map(b => (
              <div key={b.id} className="flex flex-col items-center">
                <div className="relative w-16 md:w-24 h-2 bg-neutral-900 rounded-full overflow-hidden border border-white/5">
                  <motion.div 
                    className={`h-full ${b.destroyed ? 'bg-red-900' : 'bg-cyan-400 shadow-[0_0_10px_rgba(0,243,255,0.5)]'}`}
                    animate={{ width: `${(b.ammo / b.maxAmmo) * 100}%` }}
                  />
                </div>
                <div className="flex items-center gap-2 mt-2">
                  <span className={`text-xs font-mono font-black ${b.destroyed ? 'text-red-900' : 'text-cyan-500'}`}>
                    {b.ammo.toString().padStart(2, '0')}
                  </span>
                  <div className={`w-1.5 h-1.5 rounded-full ${b.ammo > 0 && !b.destroyed ? 'bg-cyan-500 animate-pulse' : 'bg-neutral-800'}`} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </footer>

      {/* Progress Bar (Top) */}
      <div className="fixed top-0 left-0 right-0 h-1 z-[60]">
        <motion.div 
          className="h-full bg-cyan-500 shadow-[0_0_10px_rgba(0,243,255,0.8)]"
          animate={{ width: `${(score / WIN_SCORE) * 100}%` }}
        />
      </div>

      {/* Scanning Line Effect */}
      <div className="fixed inset-0 pointer-events-none z-10 overflow-hidden opacity-10">
        <motion.div 
          animate={{ y: ["0%", "100%"] }}
          transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
          className="w-full h-[2px] bg-cyan-400 shadow-[0_0_20px_rgba(0,243,255,1)]"
        />
      </div>
    </div>
  );
}
