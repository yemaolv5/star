/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Shield, Target, Trophy, AlertTriangle, RefreshCw, Globe } from 'lucide-react';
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
  EXPLOSION_GROWTH_RATE
} from './constants';
import { 
  Rocket, 
  Missile, 
  Explosion, 
  Battery, 
  City, 
  GameStatus, 
  Point 
} from './types';

const translations = {
  zh: {
    title: "yemaolv新星防御",
    start: "开始游戏",
    restart: "再玩一次",
    win: "任务成功！",
    lose: "防御失败",
    score: "得分",
    target: "目标",
    ammo: "弹药",
    round: "关卡",
    description: "点击屏幕拦截敌方火箭。保护你的城市和炮台！",
    winDesc: "你成功守护了地球！",
    loseDesc: "所有炮台已被摧毁。",
  },
  en: {
    title: "yemaolv Nova Defense",
    start: "Start Game",
    restart: "Play Again",
    win: "Mission Success!",
    lose: "Defense Failed",
    score: "Score",
    target: "Target",
    ammo: "Ammo",
    round: "Round",
    description: "Click to intercept enemy rockets. Protect your cities and batteries!",
    winDesc: "You successfully defended Earth!",
    loseDesc: "All batteries have been destroyed.",
  }
};

export default function App() {
  const [lang, setLang] = useState<'zh' | 'en'>('zh');
  const t = translations[lang];

  const [score, setScore] = useState(0);
  const [status, setStatus] = useState<GameStatus>('START');
  const [round, setRound] = useState(1);
  
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>(null);
  
  // Game State Refs (to avoid closure issues in game loop)
  const rocketsRef = useRef<Rocket[]>([]);
  const missilesRef = useRef<Missile[]>([]);
  const explosionsRef = useRef<Explosion[]>([]);
  const batteriesRef = useRef<Battery[]>(
    BATTERY_CONFIGS.map(b => ({ ...b, y: GAME_HEIGHT - 30, maxAmmo: b.ammo, destroyed: false }))
  );
  const citiesRef = useRef<City[]>(
    Array.from({ length: CITY_COUNT }).map((_, i) => ({
      id: i,
      x: 150 + i * 100 + (i >= 3 ? 100 : 0), // Spread around center battery
      y: GAME_HEIGHT - 20,
      destroyed: false
    }))
  );

  const initGame = useCallback(() => {
    setScore(0);
    setRound(1);
    rocketsRef.current = [];
    missilesRef.current = [];
    explosionsRef.current = [];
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
    const speed = ROCKET_SPEED_BASE + (round * 0.1);
    
    rocketsRef.current.push({
      id: Math.random().toString(36).substr(2, 9),
      x: startX,
      y: 0,
      targetX: target.x,
      speed,
      angle: Math.atan2(GAME_HEIGHT - 0, target.x - startX)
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

    // Find closest available battery
    const availableBatteries = batteriesRef.current
      .filter(b => !b.destroyed && b.ammo > 0)
      .sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x));

    if (availableBatteries.length > 0) {
      const battery = availableBatteries[0];
      battery.ammo -= 1;
      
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

    // 1. Update Rockets
    rocketsRef.current.forEach(r => {
      r.x += Math.cos(r.angle) * r.speed;
      r.y += Math.sin(r.angle) * r.speed;

      // Check collision with ground/targets
      if (r.y >= GAME_HEIGHT - 20) {
        // Find what it hit
        const hitCity = citiesRef.current.find(c => !c.destroyed && Math.abs(c.x - r.x) < 30);
        if (hitCity) hitCity.destroyed = true;
        
        const hitBattery = batteriesRef.current.find(b => !b.destroyed && Math.abs(b.x - r.x) < 40);
        if (hitBattery) hitBattery.destroyed = true;

        // Rocket is gone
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
          done: false
        });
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

      // Check collision with rockets
      rocketsRef.current.forEach(r => {
        const dist = Math.sqrt(Math.pow(r.x - e.x, 2) + Math.pow(r.y - e.y, 2));
        if (dist < e.radius) {
          r.y = GAME_HEIGHT + 100; // Destroy rocket
          setScore(prev => {
            const newScore = prev + SCORE_PER_ROCKET;
            if (newScore >= WIN_SCORE) setStatus('WON');
            return newScore;
          });
        }
      });
    });
    explosionsRef.current = explosionsRef.current.filter(e => !e.done);

    // 4. Check Lose Condition
    if (batteriesRef.current.every(b => b.destroyed)) {
      setStatus('LOST');
    }

    // 5. Spawn Rockets
    if (Math.random() < 0.0416) {
      spawnRocket();
    }
  }, [status, round, spawnRocket]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = COLORS.BACKGROUND;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Draw Cities
    citiesRef.current.forEach(c => {
      if (c.destroyed) return;
      ctx.fillStyle = COLORS.CITY;
      ctx.beginPath();
      ctx.rect(c.x - 20, c.y - 15, 40, 15);
      ctx.fill();
      // Add some windows
      ctx.fillStyle = '#000';
      ctx.fillRect(c.x - 15, c.y - 12, 5, 5);
      ctx.fillRect(c.x + 10, c.y - 12, 5, 5);
    });

    // Draw Batteries
    batteriesRef.current.forEach(b => {
      if (b.destroyed) return;
      ctx.fillStyle = COLORS.BATTERY;
      ctx.beginPath();
      ctx.moveTo(b.x - 30, b.y + 10);
      ctx.lineTo(b.x + 30, b.y + 10);
      ctx.lineTo(b.x + 20, b.y - 10);
      ctx.lineTo(b.x - 20, b.y - 10);
      ctx.closePath();
      ctx.fill();
      
      // Ammo count text
      ctx.fillStyle = COLORS.TEXT;
      ctx.font = '12px Arial';
      ctx.textAlign = 'center';
      ctx.fillText(b.ammo.toString(), b.x, b.y + 25);
    });

    // Draw Rockets
    rocketsRef.current.forEach(r => {
      ctx.strokeStyle = COLORS.ROCKET;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(r.x, r.y);
      // Draw trail
      const startX = r.x - Math.cos(r.angle) * 50;
      const startY = r.y - Math.sin(r.angle) * 50;
      ctx.lineTo(startX, Math.max(0, startY));
      ctx.stroke();
      
      ctx.fillStyle = COLORS.ROCKET;
      ctx.beginPath();
      ctx.arc(r.x, r.y, 4, 0, Math.PI * 2);
      ctx.fill();
    });

    // Draw Missiles
    missilesRef.current.forEach(m => {
      ctx.strokeStyle = COLORS.MISSILE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(m.startX, m.startY);
      ctx.lineTo(m.x, m.y);
      ctx.stroke();
      
      ctx.fillStyle = COLORS.MISSILE;
      ctx.beginPath();
      ctx.arc(m.x, m.y, 4, 0, Math.PI * 2);
      ctx.fill();

      // Target X
      ctx.strokeStyle = COLORS.MISSILE;
      ctx.beginPath();
      ctx.moveTo(m.targetX - 5, m.targetY - 5);
      ctx.lineTo(m.targetX + 5, m.targetY + 5);
      ctx.moveTo(m.targetX + 5, m.targetY - 5);
      ctx.lineTo(m.targetX - 5, m.targetY + 5);
      ctx.stroke();
    });

    // Draw Explosions
    explosionsRef.current.forEach(e => {
      ctx.fillStyle = COLORS.EXPLOSION;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
      ctx.fill();
    });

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

  return (
    <div className="min-h-screen bg-neutral-950 text-white font-sans selection:bg-emerald-500/30">
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 p-4 flex justify-between items-center z-50 bg-gradient-to-b from-black/80 to-transparent">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-emerald-500 rounded-lg shadow-lg shadow-emerald-500/20">
            <Shield className="w-6 h-6 text-black" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">{t.title}</h1>
            <p className="text-[10px] uppercase tracking-widest text-emerald-500 font-semibold opacity-80">Orbital Defense System</p>
          </div>
        </div>

        <div className="flex items-center gap-6">
          <div className="text-right">
            <p className="text-[10px] uppercase tracking-widest text-neutral-500 font-bold">{t.score}</p>
            <p className="text-2xl font-mono font-bold text-emerald-400">{score.toString().padStart(5, '0')}</p>
          </div>
          <button 
            onClick={() => setLang(l => l === 'zh' ? 'en' : 'zh')}
            className="p-2 hover:bg-white/10 rounded-full transition-colors"
          >
            <Globe className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Game Area */}
      <main className="relative w-full h-screen flex items-center justify-center overflow-hidden">
        <div 
          className="relative aspect-[4/3] w-full max-w-4xl bg-black shadow-2xl border border-white/5 rounded-xl overflow-hidden cursor-crosshair"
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
                className="absolute inset-0 bg-black/90 backdrop-blur-sm flex flex-col items-center justify-center p-8 text-center"
              >
                <motion.div
                  initial={{ y: 20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ delay: 0.2 }}
                >
                  <h2 className="text-5xl font-black mb-4 tracking-tighter bg-gradient-to-br from-white to-neutral-500 bg-clip-text text-transparent">
                    {t.title}
                  </h2>
                  <p className="text-neutral-400 max-w-md mb-8 leading-relaxed">
                    {t.description}
                  </p>
                  <button 
                    onClick={initGame}
                    className="group relative px-8 py-4 bg-emerald-500 text-black font-bold rounded-full overflow-hidden transition-all hover:scale-105 active:scale-95 shadow-xl shadow-emerald-500/20"
                  >
                    <span className="relative z-10 flex items-center gap-2">
                      <Target className="w-5 h-5" />
                      {t.start}
                    </span>
                    <div className="absolute inset-0 bg-white translate-y-full group-hover:translate-y-0 transition-transform duration-300 opacity-20" />
                  </button>
                </motion.div>
              </motion.div>
            )}

            {(status === 'WON' || status === 'LOST') && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="absolute inset-0 bg-black/95 backdrop-blur-md flex flex-col items-center justify-center p-8 text-center"
              >
                <motion.div
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="max-w-md"
                >
                  {status === 'WON' ? (
                    <Trophy className="w-20 h-20 text-yellow-400 mx-auto mb-6" />
                  ) : (
                    <AlertTriangle className="w-20 h-20 text-red-500 mx-auto mb-6" />
                  )}
                  
                  <h2 className={`text-4xl font-black mb-2 tracking-tight ${status === 'WON' ? 'text-emerald-400' : 'text-red-500'}`}>
                    {status === 'WON' ? t.win : t.lose}
                  </h2>
                  <p className="text-neutral-400 mb-8">
                    {status === 'WON' ? t.winDesc : t.loseDesc}
                  </p>
                  
                  <div className="bg-white/5 rounded-2xl p-6 mb-8 border border-white/10">
                    <p className="text-xs uppercase tracking-widest text-neutral-500 font-bold mb-1">{t.score}</p>
                    <p className="text-4xl font-mono font-black text-white">{score}</p>
                  </div>

                  <button 
                    onClick={initGame}
                    className="flex items-center gap-2 mx-auto px-8 py-4 bg-white text-black font-bold rounded-full hover:bg-emerald-400 transition-colors active:scale-95"
                  >
                    <RefreshCw className="w-5 h-5" />
                    {t.restart}
                  </button>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* Footer Stats */}
      <footer className="fixed bottom-0 left-0 right-0 p-6 flex justify-center gap-12 bg-gradient-to-t from-black/80 to-transparent pointer-events-none">
        <div className="flex flex-col items-center">
          <p className="text-[10px] uppercase tracking-widest text-neutral-500 font-bold mb-2">{t.target}</p>
          <div className="flex gap-1">
            {citiesRef.current.map(c => (
              <div 
                key={c.id} 
                className={`w-3 h-3 rounded-sm transition-colors duration-500 ${c.destroyed ? 'bg-red-900/50' : 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]'}`} 
              />
            ))}
          </div>
        </div>

        <div className="flex flex-col items-center">
          <p className="text-[10px] uppercase tracking-widest text-neutral-500 font-bold mb-2">{t.ammo}</p>
          <div className="flex gap-4">
            {batteriesRef.current.map(b => (
              <div key={b.id} className="flex flex-col items-center">
                <div className="w-12 h-1 bg-neutral-800 rounded-full overflow-hidden">
                  <motion.div 
                    className={`h-full ${b.destroyed ? 'bg-red-900' : 'bg-emerald-400'}`}
                    animate={{ width: `${(b.ammo / b.maxAmmo) * 100}%` }}
                  />
                </div>
                <span className={`text-[10px] font-mono mt-1 ${b.destroyed ? 'text-red-900' : 'text-neutral-400'}`}>
                  {b.ammo}
                </span>
              </div>
            ))}
          </div>
        </div>
      </footer>

      {/* Background Grid Effect */}
      <div className="fixed inset-0 pointer-events-none opacity-20 z-[-1]">
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:40px_40px]" />
      </div>
    </div>
  );
}
